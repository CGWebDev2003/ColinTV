import Hls, { type ErrorData } from 'hls.js';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Channel } from '../../shared/types';
import { shouldRetryFragment } from '../lib/hlsRetry';

export type PlayerPhase = 'idle' | 'loading' | 'playing' | 'retrying' | 'offline';

export interface PlayerCallbacks {
  onPlaying: (channelId: string) => void;
  onOffline: (channelId: string) => void;
}

export interface PlayerState {
  phase: PlayerPhase;
  attempt: number;
  retry: () => void;
}

/** Verzögerungen vor dem 1. und 2. Neuversuch, danach gilt der Sender als offline. */
export const RETRY_DELAYS_MS = [1000, 3000] as const;
export const START_TIMEOUT_MS = 15_000;

const DIRECT_MEDIA = /\.(mp4|webm|ogg|mp3|aac)(\?|$)/i;

/**
 * Spielt den Stream eines Senders mit hls.js ab. Erkennt Fehler und Timeouts, versucht es kurz erneut
 * und meldet den Sender danach als offline. Ein Senderwechsel beendet alle Vorgänge des alten Senders.
 */
export function useHlsPlayer(videoRef: RefObject<HTMLVideoElement | null>, channel: Channel | null, callbacks: PlayerCallbacks): PlayerState {
  const [phase, setPhase] = useState<PlayerPhase>('idle');
  const [attempt, setAttempt] = useState(0);
  const [retryToken, setRetryToken] = useState(0);
  const cbRef = useRef(callbacks);
  useLayoutEffect(() => {
    cbRef.current = callbacks;
  });

  const channelId = channel?.id ?? null;
  const url = channel?.url ?? null;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channelId || !url) {
      setPhase('idle');
      return;
    }
    let disposed = false;
    let hls: Hls | null = null;
    let tries = 0;
    let mediaRecovered = false;
    let timer: number | undefined;

    const clearTimer = (): void => window.clearTimeout(timer);
    const teardown = (): void => {
      hls?.destroy();
      hls = null;
      video.removeAttribute('src');
      video.load();
    };

    const fail = (): void => {
      if (disposed) return;
      clearTimer();
      teardown();
      const delay = RETRY_DELAYS_MS[tries];
      if (delay !== undefined) {
        tries += 1;
        setAttempt(tries);
        setPhase('retrying');
        timer = window.setTimeout(() => void start(), delay);
      } else {
        setPhase('offline');
        cbRef.current.onOffline(channelId);
      }
    };

    const onPlaying = (): void => {
      if (disposed) return;
      clearTimer();
      tries = 0;
      setAttempt(0);
      setPhase('playing');
      cbRef.current.onPlaying(channelId);
    };
    const onVideoError = (): void => {
      if (!hls) fail();
    };

    const start = async (): Promise<void> => {
      await window.colintv.player.prepare(channelId);
      if (disposed) return;
      setPhase(tries === 0 ? 'loading' : 'retrying');
      clearTimer();
      timer = window.setTimeout(fail, START_TIMEOUT_MS);
      mediaRecovered = false;

      if (DIRECT_MEDIA.test(url) || !Hls.isSupported()) {
        video.src = url;
        void video.play().catch(() => undefined);
        return;
      }
      const instance = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 30,
        manifestLoadPolicy: {
          default: { maxTimeToFirstByteMs: 10_000, maxLoadTimeMs: 15_000, timeoutRetry: null, errorRetry: { maxNumRetry: 1, retryDelayMs: 500, maxRetryDelayMs: 1000 } },
        },
        playlistLoadPolicy: {
          default: {
            maxTimeToFirstByteMs: 10_000,
            maxLoadTimeMs: 15_000,
            timeoutRetry: { maxNumRetry: 2, retryDelayMs: 0, maxRetryDelayMs: 0 },
            errorRetry: { maxNumRetry: 3, retryDelayMs: 500, maxRetryDelayMs: 4000, shouldRetry: shouldRetryFragment },
          },
        },
        fragLoadPolicy: {
          default: {
            maxTimeToFirstByteMs: 10_000,
            maxLoadTimeMs: 30_000,
            timeoutRetry: { maxNumRetry: 2, retryDelayMs: 0, maxRetryDelayMs: 0 },
            errorRetry: { maxNumRetry: 4, retryDelayMs: 500, maxRetryDelayMs: 4000, shouldRetry: shouldRetryFragment },
          },
        },
      });
      hls = instance;
      instance.on(Hls.Events.ERROR, (_event, data: ErrorData) => {
        if (disposed || hls !== instance || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
          mediaRecovered = true;
          instance.recoverMediaError();
          return;
        }
        fail();
      });
      instance.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!disposed) void video.play().catch(() => undefined);
      });
      instance.loadSource(url);
      instance.attachMedia(video);
    };

    video.addEventListener('playing', onPlaying);
    video.addEventListener('error', onVideoError);
    setAttempt(0);
    void start();

    return () => {
      disposed = true;
      clearTimer();
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', onVideoError);
      teardown();
    };
  }, [videoRef, channelId, url, retryToken]);

  return { phase, attempt, retry: () => setRetryToken((t) => t + 1) };
}
