import Hls, { type ErrorData } from 'hls.js';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { allStreams, playOrder } from '../../shared/streams';
import type { Channel } from '../../shared/types';
import { shouldRetryFragment } from '../lib/hlsRetry';
import { nextAfterFailure, startCycle } from '../lib/streamCycle';

export type PlayerPhase = 'idle' | 'loading' | 'playing' | 'retrying' | 'offline';

export interface PlayerCallbacks {
  /** Eine Adresse spielt; `url` ist die Adresse, die tatsächlich läuft (Haupt- oder Ausweich-Adresse). */
  onPlaying: (channelId: string, url: string) => void;
  onOffline: (channelId: string) => void;
}

export interface PlayerState {
  phase: PlayerPhase;
  /** Neuversuch-Runde: 0 = erster Durchgang über alle Adressen */
  attempt: number;
  /** Index der Adresse, die gerade versucht wird oder läuft (in der Abspielreihenfolge) */
  stream: number;
  /** Anzahl der Adressen des Senders */
  streams: number;
  retry: () => void;
}

/** Verzögerungen vor der 1. und 2. Neuversuch-Runde über alle Adressen, danach gilt der Sender als offline. */
export const RETRY_DELAYS_MS = [1000, 3000] as const;
export const START_TIMEOUT_MS = 15_000;

const DIRECT_MEDIA = /\.(mp4|webm|ogg|mp3|aac)(\?|$)/i;

/**
 * Spielt den Stream eines Senders mit hls.js ab. Erkennt Fehler und Timeouts und wechselt dann sofort
 * zur nächsten Adresse des Senders (Ausweich-Adressen, siehe streamCycle). Haben alle Adressen
 * versagt, folgen kurze Neuversuch-Runden, danach meldet der Hook den Sender als offline.
 * Ein Senderwechsel beendet alle Vorgänge des alten Senders.
 */
export function useHlsPlayer(videoRef: RefObject<HTMLVideoElement | null>, channel: Channel | null, callbacks: PlayerCallbacks): PlayerState {
  const [phase, setPhase] = useState<PlayerPhase>('idle');
  const [attempt, setAttempt] = useState(0);
  const [stream, setStream] = useState(0);
  const [streams, setStreams] = useState(1);
  const [retryToken, setRetryToken] = useState(0);
  const cbRef = useRef(callbacks);
  const channelRef = useRef(channel);
  useLayoutEffect(() => {
    cbRef.current = callbacks;
    channelRef.current = channel;
  });

  const channelId = channel?.id ?? null;
  // Neustart nur, wenn sich die Adressen ändern – nicht, wenn sich nur die gemerkte Adresse ändert.
  const streamsKey = channel ? allStreams(channel).map((v) => v.url).join('\n') : null;

  useEffect(() => {
    const video = videoRef.current;
    const current = channelRef.current;
    if (!video || !channelId || !streamsKey || !current) {
      setPhase('idle');
      return;
    }
    const order = playOrder(current);
    let cycle = startCycle();
    let disposed = false;
    let live = false;
    let hls: Hls | null = null;
    let mediaRecovered = false;
    let timer: number | undefined;

    const clearTimer = (): void => window.clearTimeout(timer);
    const teardown = (): void => {
      hls?.destroy();
      hls = null;
      video.removeAttribute('src');
      video.load();
    };

    // Nur ein Fehler pro Versuch zählt: Zwischen zwei Versuchen (Warten, prepare) ist live = false.
    const fail = (): void => {
      if (disposed || !live) return;
      live = false;
      clearTimer();
      teardown();
      const step = nextAfterFailure(cycle, order.length, RETRY_DELAYS_MS);
      if (step.kind === 'offline') {
        setPhase('offline');
        cbRef.current.onOffline(channelId);
        return;
      }
      cycle = step.cycle;
      setStream(cycle.index);
      setAttempt(cycle.round);
      if (step.kind === 'next') {
        void start();
        return;
      }
      setPhase('retrying');
      timer = window.setTimeout(() => void start(), step.delayMs);
    };

    const onPlaying = (): void => {
      const variant = order[cycle.index];
      if (disposed || !variant) return;
      clearTimer();
      cycle = startCycle(cycle.index);
      setAttempt(0);
      setPhase('playing');
      cbRef.current.onPlaying(channelId, variant.url);
    };
    const onVideoError = (): void => {
      if (!hls) fail();
    };

    const start = async (): Promise<void> => {
      const variant = order[cycle.index];
      if (!variant) return;
      const url = variant.url;
      await window.colintv.player.prepare(channelId, url);
      if (disposed) return;
      live = true;
      setPhase(cycle.round === 0 ? 'loading' : 'retrying');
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
    setStream(0);
    setStreams(order.length);
    void start();

    return () => {
      disposed = true;
      clearTimer();
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', onVideoError);
      teardown();
    };
  }, [videoRef, channelId, streamsKey, retryToken]);

  return { phase, attempt, stream, streams, retry: () => setRetryToken((t) => t + 1) };
}
