import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { formatPairingCode } from '../../../shared/remote-protocol';
import type { QrCodeData } from '../../../shared/types';
import { ipcErrorMessage } from '../../lib/errors';
import { formatTime } from '../../lib/time';
import { useNow } from '../../hooks/useNow';
import { useApp } from '../../state/AppState';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { Spinner } from '../Spinner/Spinner';
import styles from './RemotePairDialog.module.css';

export interface RemotePairDialogProps {
  onClose: () => void;
}

/** Ruhezone um den QR-Code in Modulen (Kameras brauchen hellen Rand). */
const QUIET = 2;

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function QrCode({ qr, label }: { qr: QrCodeData; label: string }): ReactElement {
  const { size, path } = qr;
  return (
    <svg
      className={styles.qr}
      viewBox={`${-QUIET} ${-QUIET} ${size + QUIET * 2} ${size + QUIET * 2}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect className={styles.qrLight} x={-QUIET} y={-QUIET} width={size + QUIET * 2} height={size + QUIET * 2} />
      <path className={styles.qrDark} d={path} />
    </svg>
  );
}

type Phase = { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; message: string };

/**
 * Koppeln eines Handys in zwei Schritten: Der erste QR-Code öffnet die Fernbedienungs-App (zum Installieren auf dem
 * Home-Bildschirm), der zweite koppelt; alternativ der Zahlencode. Gilt, bis sich ein Handy meldet.
 */
export default function RemotePairDialog({ onClose }: RemotePairDialogProps): ReactElement {
  const titleId = useId();
  const { snapshot } = useApp();
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [openedAt] = useState(() => Date.now());
  const now = useNow(1000);
  const succeeded = useRef(false);
  const remote = snapshot?.remote;
  const pairing = remote?.pairing ?? null;
  const paired = remote?.lastPaired && remote.lastPaired.at >= openedAt ? remote.lastPaired : null;
  const expired = phase.kind === 'ready' && !paired && (pairing === null || pairing.expiresAt <= now);

  // Jeder Versuch holt einen neuen Code; beim Schließen ohne Erfolg verfällt er.
  const [attempt, setAttempt] = useState(0);
  const retry = (): void => {
    setPhase({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    let alive = true;
    window.colintv.remote.startPairing().then(
      () => {
        if (alive) setPhase({ kind: 'ready' });
      },
      (err: unknown) => {
        if (alive) setPhase({ kind: 'error', message: ipcErrorMessage(err) });
      },
    );
    return () => {
      alive = false;
      if (!succeeded.current) void window.colintv.remote.cancelPairing();
    };
  }, [attempt]);

  useEffect(() => {
    if (paired) succeeded.current = true;
  }, [paired]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    onClose();
  };

  return (
    <div className={styles.backdrop} onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKeyDown}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            Handy als Fernbedienung
          </h2>
          <IconButton icon="close" label="Schließen (Esc)" onClick={onClose} />
        </header>

        <div className={styles.body} aria-live="polite">
          {paired ? (
            <div className={styles.done}>
              <span className={styles.doneIcon}>
                <Icon name="check" size="lg" />
              </span>
              <p className={styles.doneTitle}>{paired.name} ist gekoppelt</p>
              <p className={styles.lead}>Das Handy steuert jetzt ColinTV. Beim nächsten Öffnen der App verbindet es sich von selbst.</p>
            </div>
          ) : phase.kind === 'error' ? (
            <div className={styles.problem}>
              <p className={styles.error}>
                <Icon name="alert" size="sm" /> {phase.message}
              </p>
              <p className={styles.lead}>Die Adresse der Fernbedienungs-App steht unter Einstellungen › Fernbedienung.</p>
            </div>
          ) : phase.kind === 'loading' || !pairing ? (
            expired ? (
              <p className={styles.lead}>{remote?.error ?? 'Der Code ist abgelaufen.'}</p>
            ) : (
              <div className={styles.loading}>
                <Spinner label="Code wird geholt" />
              </div>
            )
          ) : (
            <div className={styles.pairing}>
              <ol className={styles.steps}>
                <li className={styles.step}>
                  <h3 className={styles.stepTitle}>
                    <span className={styles.stepNumber} aria-hidden="true">
                      1
                    </span>
                    Fernbedienung öffnen
                  </h3>
                  <QrCode qr={pairing.appQr} label="QR-Code für die Fernbedienungs-App" />
                  <p className={styles.stepText}>
                    Mit der Handy-Kamera scannen oder <strong className={styles.host}>{hostOf(pairing.appUrl)}</strong> aufrufen. Über „Zum
                    Home-Bildschirm“ wird sie zur App.
                  </p>
                </li>
                <li className={styles.step} data-expired={expired}>
                  <h3 className={styles.stepTitle}>
                    <span className={styles.stepNumber} aria-hidden="true">
                      2
                    </span>
                    Handy koppeln
                  </h3>
                  <QrCode qr={pairing.qr} label="QR-Code zum Koppeln" />
                  <p className={styles.stepText}>Diesen QR-Code scannen oder in der Fernbedienung den Code eintippen:</p>
                  <span className={styles.digits} data-testid="remote-code">
                    {formatPairingCode(pairing.code)}
                  </span>
                </li>
              </ol>
              <p className={styles.lead}>
                Am besten ist das Handy im selben WLAN wie dieser Rechner. Danach schaltet es um, regelt die Lautstärke und zeigt, was gerade läuft.
              </p>
              <p className={styles.expiry}>
                {expired ? (
                  'Der Code ist abgelaufen.'
                ) : (
                  <>
                    <Spinner size="sm" label="" /> Warte auf das Handy · Code gültig bis {formatTime(pairing.expiresAt)}
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        <footer className={styles.footer}>
          {paired ? (
            <Button variant="primary" icon="check" autoFocus onClick={onClose}>
              Fertig
            </Button>
          ) : (
            <>
              {(phase.kind === 'error' || expired) && (
                <Button variant="primary" icon="refresh" onClick={retry}>
                  {phase.kind === 'error' ? 'Erneut versuchen' : 'Neuen Code holen'}
                </Button>
              )}
              <Button variant="ghost" autoFocus onClick={onClose}>
                Abbrechen
              </Button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
