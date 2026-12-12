import { useEffect, useEffectEvent } from 'react';
import { ALL_CHANNELS } from '../../shared/defaults';
import { DigitBuffer } from '../lib/digits';
import { byNumber } from '../lib/zap';
import { useApp } from '../state/AppState';
import { useOsd } from '../state/OsdState';

export interface KeyboardOptions {
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  exitFullscreen: () => void;
  /** S: Senderliste ein- und ausklappen (im Vollbild: als Overlay zeigen/verbergen) */
  toggleSidebar: () => void;
  /** Im Miniplayer sind Vollbild, Programm und Senderliste aus (F, G, S). */
  isMini: boolean;
  /** P: Miniplayer ein- und ausschalten */
  toggleMini: () => void;
  exitMini: () => void;
}

/** Tasten, die im Miniplayer nichts tun: Vollbild, Programm, Senderliste. */
const NOT_IN_MINI = new Set(['f', 'g', 's']);

const DIGIT_DELAY_MS = 1500;
const MESSAGE_MS = 2000;
const VOLUME_STEP = 0.05;
const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file', 'range']);
const SLIDER_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

/**
 * Tasten, die das fokussierte Element selbst braucht: Texteingaben, Schieberegler und Menüs.
 * Esc gehört nie dem Feld – wer es selbst braucht (Menü, Senderplatz-Feld), hält es vorher an.
 */
function ownsKey(target: EventTarget | null, key: string): boolean {
  if (key === 'Escape' || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target.closest('[role="menu"]')) return true;
  if (target instanceof HTMLInputElement) return target.type === 'range' ? SLIDER_KEYS.has(key) : !NON_TEXT_INPUTS.has(target.type);
  return false;
}

/**
 * Fernbedienung auf der Tastatur: ↑/↓ zappen, Ziffern wählen einen Platz, F Vollbild, M stumm,
 * G Programm, S Senderliste, P Miniplayer, Backspace letzter Sender, +/- Lautstärke, Esc zurück.
 */
export function useKeyboard({ isFullscreen, toggleFullscreen, exitFullscreen, toggleSidebar, isMini, toggleMini, exitMini }: KeyboardOptions): void {
  const { snapshot, list, view, setView, zapBy, playPrevious, play, volume, muted, setVolume, toggleMute, setActiveList } = useApp();
  const { show, hide } = useOsd();

  const onNumber = useEffectEvent((n: number) => {
    const channel = snapshot ? byNumber(snapshot.channels, n) : null;
    if (!channel) {
      show({ kind: 'message', text: `Platz ${n} nicht belegt` }, MESSAGE_MS);
      return;
    }
    // Liegt der Platz nicht in der aktiven Favoritenliste, zurück zu „Alle Sender“, damit ↑/↓ danach stimmen.
    if (!list.some((c) => c.id === channel.id)) setActiveList(ALL_CHANNELS);
    play(channel.id);
  });

  const onKey = useEffectEvent((e: KeyboardEvent, digits: DigitBuffer) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || ownsKey(e.target, e.key)) return;
    const key = e.key;

    if (view === 'settings') {
      if (key === 'Escape') {
        e.preventDefault();
        setView('tv');
      }
      return;
    }
    if (view === 'guide') {
      if (key.toLowerCase() === 'g' && !e.repeat) {
        e.preventDefault();
        setView('tv');
      }
      return;
    }

    if (/^[0-9]$/.test(key)) {
      e.preventDefault();
      if (e.repeat) return;
      const value = digits.push(Number(key));
      if (value) show({ kind: 'digits', digits: value }, 0);
      return;
    }
    if (key === 'Enter' && digits.value !== '') {
      e.preventDefault();
      digits.commit();
      return;
    }
    if (key === 'Escape') {
      if (digits.value !== '') {
        digits.clear();
        hide();
      } else if (isMini) exitMini();
      else if (isFullscreen) exitFullscreen();
      else return;
      e.preventDefault();
      return;
    }

    switch (key) {
      case 'ArrowUp':
      case 'ArrowDown':
        digits.clear();
        zapBy(key === 'ArrowUp' ? -1 : 1);
        break;
      case '+':
      case '-': {
        const next = Math.round(Math.min(Math.max(volume + (key === '+' ? VOLUME_STEP : -VOLUME_STEP), 0), 1) * 100) / 100;
        setVolume(next);
        show({ kind: 'message', text: `Lautstärke ${Math.round(next * 100)} %` }, MESSAGE_MS);
        break;
      }
      case 'Backspace':
        if (e.repeat) return;
        digits.clear();
        playPrevious();
        break;
      default:
        if (e.repeat || (isMini && NOT_IN_MINI.has(key.toLowerCase()))) return;
        switch (key.toLowerCase()) {
          case 'f':
            toggleFullscreen();
            break;
          case 'm':
            toggleMute();
            show({ kind: 'message', text: muted ? 'Ton an' : 'Ton aus' }, MESSAGE_MS);
            break;
          case 'g':
            digits.clear();
            hide();
            setView('guide');
            break;
          case 's':
            toggleSidebar();
            break;
          case 'p':
            toggleMini();
            break;
          default:
            return;
        }
    }
    e.preventDefault();
  });

  useEffect(() => {
    const digits = new DigitBuffer((n) => onNumber(n), DIGIT_DELAY_MS);
    const handler = (e: KeyboardEvent): void => onKey(e, digits);
    window.addEventListener('keydown', handler);
    return () => {
      digits.clear();
      window.removeEventListener('keydown', handler);
    };
  }, []);
}
