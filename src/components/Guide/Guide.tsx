import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import type { Channel, Programme } from '../../../shared/types';
import { dayStart, nearestIndex, visibleRows } from '../../lib/guide';
import { formatDay, formatTime } from '../../lib/time';
import { useApp } from '../../state/AppState';
import { useEpg } from '../../state/EpgState';
import { Button } from '../Button/Button';
import { EmptyState } from '../EmptyState/EmptyState';
import { FilterChips } from '../FilterChips/FilterChips';
import { GuideRow } from '../GuideRow/GuideRow';
import { IconButton } from '../IconButton/IconButton';
import { ProgrammeDetails } from '../ProgrammeDetails/ProgrammeDetails';
import styles from './Guide.module.css';

const DAYS = 8;
const MIN = 60_000;
type DayId = `${number}`;

export interface GuideProps {
  onClose: () => void;
}

interface Selection {
  channel: Channel;
  programme: Programme;
}

function dayLabel(offset: number, start: number): string {
  if (offset === 0) return 'Heute';
  if (offset === 1) return 'Morgen';
  return formatDay(start);
}

function cssPx(el: HTMLElement, name: string): number {
  return Number.parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;
}

export default function Guide({ onClose }: GuideProps): ReactElement {
  const { list, current, play, snapshot } = useApp();
  const { now } = useEpg();
  const [day, setDay] = useState(0);
  const [range, setRange] = useState<{ from: number; data: Record<string, Programme[]> }>({ from: 0, data: {} });
  const [selected, setSelected] = useState<Selection | null>(null);
  const [frame, setFrame] = useState({ scrollTop: 0, viewport: 0, rowHeight: 0 });
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<{ row: number; at: number } | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const updatedAt = snapshot?.epg.updatedAt ?? null;

  const today = dayStart(now, 0);
  const from = dayStart(today, day);
  const to = dayStart(today, day + 1);
  const minutes = Math.round((to - from) / MIN);
  const loaded = range.from === from;
  const data = loaded ? range.data : {};
  const latest = useRef({ now, from, list, currentId: current?.id });
  useLayoutEffect(() => {
    latest.current = { now, from, list, currentId: current?.id };
  });

  useEffect(() => {
    let cancelled = false;
    void window.colintv.epg.range(from, to).then((data) => {
      if (!cancelled) setRange({ from, data });
    });
    return () => {
      cancelled = true;
    };
  }, [from, to, updatedAt]);

  const pxPerMin = useRef(0);
  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    // Wechselt der Maßstab (Breakpoint), dieselbe Uhrzeit am linken Rand behalten.
    const px = cssPx(el, '--guide-px-per-min');
    if (pxPerMin.current > 0 && px > 0 && px !== pxPerMin.current) el.scrollLeft = (el.scrollLeft * px) / pxPerMin.current;
    pxPerMin.current = px;
    setFrame({ scrollTop: el.scrollTop, viewport: el.clientHeight, rowHeight: cssPx(el, '--size-guide-row') });
  }, []);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = (): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      el.removeEventListener('scroll', onScroll);
    };
  }, [measure]);

  /** Heute: auf „jetzt“ ausrichten, andere Tage: auf 18 Uhr; senkrecht auf den laufenden Sender. */
  const scrollToNow = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const { now: at0, from: start, list: rows, currentId } = latest.current;
    const at = at0 >= start && at0 < start + 24 * 60 * MIN ? at0 : start + 18 * 60 * MIN;
    el.scrollLeft = Math.max(0, ((at - start) / MIN) * cssPx(el, '--guide-px-per-min') - el.clientWidth * 0.2);
    const row = Math.max(0, rows.findIndex((c) => c.id === currentId));
    el.scrollTop = Math.max(0, row * cssPx(el, '--size-guide-row') - el.clientHeight / 3);
    pendingFocus.current = { row, at };
    measure();
  }, [measure]);

  // Nur beim Öffnen und beim Tageswechsel ausrichten – nicht bei jeder Datenänderung.
  useLayoutEffect(() => {
    scrollToNow();
  }, [day, scrollToNow]);

  // Nach dem Rendern der Zielzeile den Fokus setzen (Öffnen, Tageswechsel, ↑/↓).
  useEffect(() => {
    const target = pendingFocus.current;
    const el = scrollerRef.current;
    if (!target || !el || !loaded) return;
    const channel = list[target.row];
    if (!channel) return;
    const i = nearestIndex(data[channel.id] ?? [], target.at);
    const block = el.querySelector<HTMLElement>(`[data-row="${target.row}"][data-index="${i}"]`);
    const fallback = el.querySelector<HTMLElement>(`[data-guide-row="${channel.id}"] button`);
    const focusable = block ?? fallback;
    if (!focusable) return;
    pendingFocus.current = null;
    focusable.focus({ preventScroll: true });
    focusable.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || el.dataset.row === undefined) return;
    const row = Number(el.dataset.row);
    const index = Number(el.dataset.index);
    const mid = (Number(el.dataset.start) + Number(el.dataset.stop)) / 2;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = scrollerRef.current?.querySelector<HTMLElement>(`[data-row="${row}"][data-index="${index + (e.key === 'ArrowLeft' ? -1 : 1)}"]`);
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const target = row + (e.key === 'ArrowUp' ? -1 : 1);
      if (target < 0 || target >= list.length) return;
      pendingFocus.current = { row: target, at: Math.min(Math.max(mid, from), to - 1) };
      rerender();
    }
  };

  const select = useCallback((channel: Channel, programme: Programme) => {
    lastFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelected({ channel, programme });
  }, []);

  const closeDetails = (): void => {
    setSelected(null);
    lastFocus.current?.focus({ preventScroll: true });
  };

  // Esc auch ohne Fokus im Dialog (z. B. nach Klick auf eine freie Fläche): erst Details, dann Guide.
  const onWindowEscape = useEffectEvent((e: globalThis.KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    if (selected) closeDetails();
    else onClose();
  });
  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent): void => onWindowEscape(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const playAndClose = useCallback(
    (id: string) => {
      play(id);
      onClose();
    },
    [play, onClose],
  );

  const ticks = useMemo(() => Array.from({ length: Math.ceil(minutes / 30) }, (_, i) => i * 30), [minutes]);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i): { id: DayId; label: string } => ({ id: `${i}`, label: dayLabel(i, dayStart(today, i)) })), [today]);
  const { first, last } = visibleRows({ ...frame, count: list.length });
  const showNow = now >= from && now < to;

  return (
    <div className={styles.guide} role="dialog" aria-modal="true" aria-labelledby="guide-title" onKeyDown={onKeyDown}>
      <header className={styles.header}>
        <h1 id="guide-title" className={styles.title}>
          Programm
        </h1>
        <div className={styles.days}>
          <FilterChips<DayId> label="Tag" value={`${day}`} onChange={(id) => setDay(Number(id))} options={days} scroll />
        </div>
        <div className={styles.tools}>
          <Button
            variant="secondary"
            size="sm"
            icon="clock"
            onClick={() => {
              if (day === 0) scrollToNow();
              else setDay(0);
            }}
          >
            Jetzt
          </Button>
          <IconButton icon="close" label="Schließen (Esc)" onClick={onClose} />
        </div>
      </header>
      {list.length === 0 ? (
        <EmptyState icon="guide" title="Keine Sender in dieser Liste">
          Wähle eine andere Liste oder blende Sender in den Einstellungen ein.
        </EmptyState>
      ) : (
        <div ref={scrollerRef} className={styles.scroller} tabIndex={-1}>
          <div className={styles.canvas} style={{ '--rows': list.length, '--minutes': minutes }}>
            <div className={styles.axis}>
              <div className={styles.corner}>{formatDay(from)}</div>
              <div className={styles.ticks}>
                {ticks.map((m) => (
                  <span key={m} className={styles.tick} style={{ '--offset': m }} data-hour={m % 60 === 0}>
                    {formatTime(from + m * MIN)}
                  </span>
                ))}
                {showNow && <span className={styles.nowMarker} style={{ '--offset': (now - from) / MIN }} aria-hidden="true" />}
              </div>
            </div>
            {list.slice(first, last).map((c, i) => (
              <GuideRow
                key={c.id}
                index={first + i}
                channel={c}
                programmes={data[c.id] ?? []}
                from={from}
                to={to}
                now={now}
                active={c.id === current?.id}
                onPlay={playAndClose}
                onSelect={select}
              />
            ))}
            {showNow && <span className={styles.nowLine} style={{ '--offset': (now - from) / MIN }} aria-hidden="true" />}
          </div>
          {!updatedAt && <p className={styles.hint}>Noch keine Programmdaten. Trage in den Einstellungen unter „Programm“ eine XMLTV-Quelle ein.</p>}
        </div>
      )}
      {selected && (
        <ProgrammeDetails
          channel={selected.channel}
          programme={selected.programme}
          now={now}
          onClose={closeDetails}
          onPlay={() => playAndClose(selected.channel.id)}
        />
      )}
    </div>
  );
}
