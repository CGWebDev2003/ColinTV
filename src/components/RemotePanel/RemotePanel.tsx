import { lazy, Suspense, useState, type FormEvent, type ReactElement } from 'react';
import { DEFAULT_REMOTE_URL } from '../../../shared/defaults';
import type { RemoteDevice } from '../../../shared/types';
import { ipcErrorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/time';
import { useApp } from '../../state/AppState';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { TextField } from '../TextField/TextField';
import styles from './RemotePanel.module.css';

const RemotePairDialog = lazy(() => import('../RemotePairDialog/RemotePairDialog'));

function UrlForm({ current }: { current: string }): ReactElement {
  const { notify } = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = draft ?? current;

  const save = async (url: string): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await window.colintv.settings.update({ remoteUrl: url.trim() });
      setDraft(null);
      notify('success', 'Adresse der Fernbedienungs-App gespeichert.');
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    void save(value);
  };

  return (
    <form className={styles.card} onSubmit={submit} noValidate>
      <TextField
        label="Adresse der Fernbedienungs-App"
        type="url"
        inputMode="url"
        value={value}
        onChange={(e) => setDraft(e.currentTarget.value)}
        error={error}
        hint="Wo ColinTV Remote läuft. Sie vermittelt nur den Verbindungsaufbau."
      />
      <div className={styles.actions}>
        <Button type="submit" variant="primary" icon="check" loading={saving} disabled={value.trim() === current}>
          Speichern
        </Button>
        {current !== DEFAULT_REMOTE_URL && (
          <Button variant="ghost" icon="refresh" disabled={saving} onClick={() => void save(DEFAULT_REMOTE_URL)}>
            Standardadresse verwenden
          </Button>
        )}
      </div>
    </form>
  );
}

function DeviceRow({ device, connected }: { device: RemoteDevice; connected: boolean }): ReactElement {
  const { notify } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  const remove = async (): Promise<void> => {
    if (!confirming) {
      setConfirming(true);
      window.setTimeout(() => setConfirming(false), 4000);
      return;
    }
    setRemoving(true);
    try {
      await window.colintv.remote.removeDevice(device.id);
      notify('info', `${device.name} wurde entfernt.`);
    } catch (err) {
      setRemoving(false);
      notify('error', ipcErrorMessage(err));
    }
  };

  return (
    <li className={styles.device}>
      <span className={styles.deviceIcon} data-connected={connected}>
        <Icon name="remote" />
      </span>
      <div className={styles.info}>
        <p className={styles.name}>{device.name}</p>
        <p className={styles.meta}>
          {connected ? (
            <span className={styles.online}>Verbunden</span>
          ) : device.lastSeenAt ? (
            `Zuletzt verbunden: ${formatDateTime(device.lastSeenAt)}`
          ) : (
            'Noch nicht verbunden'
          )}
          {' · '}gekoppelt am {formatDateTime(device.pairedAt)}
        </p>
      </div>
      <IconButton
        icon="trash"
        label={confirming ? `${device.name} wirklich entfernen?` : `${device.name} entfernen`}
        variant={confirming ? 'solid' : 'ghost'}
        loading={removing}
        onClick={() => void remove()}
      />
    </li>
  );
}

/** Einstellungen › Fernbedienung: gekoppelte Handys, neues Handy koppeln, Adresse der Fernbedienungs-App. */
export function RemotePanel(): ReactElement {
  const { snapshot } = useApp();
  const [pairing, setPairing] = useState(false);
  const remote = snapshot?.remote;
  const devices = remote?.devices ?? [];
  const connected = new Set(remote?.connected ?? []);

  return (
    <div className={styles.panel}>
      <section className={styles.section} aria-labelledby="remote-devices">
        <h3 id="remote-devices" className={styles.heading}>
          Gekoppelte Handys
        </h3>
        <p className={styles.lead}>
          Mit ColinTV Remote wird ein Handy zur Fernbedienung: umschalten, Lautstärke, Senderliste und was gerade läuft. Handy und Rechner verbinden sich direkt,
          am besten im selben WLAN.
        </p>
        {devices.length > 0 ? (
          <ul className={styles.devices}>
            {devices.map((d) => (
              <DeviceRow key={d.id} device={d} connected={connected.has(d.id)} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>Noch kein Handy gekoppelt.</p>
        )}
        <div className={styles.actions}>
          <Button variant="primary" icon="remote" onClick={() => setPairing(true)}>
            Handy koppeln
          </Button>
        </div>
        {remote?.error && (
          <p className={styles.error}>
            <Icon name="alert" size="sm" /> {remote.error}
          </p>
        )}
      </section>

      <section className={styles.section} aria-labelledby="remote-url">
        <h3 id="remote-url" className={styles.heading}>
          Fernbedienungs-App
        </h3>
        <UrlForm current={remote?.serverUrl ?? DEFAULT_REMOTE_URL} />
      </section>

      {pairing && (
        <Suspense fallback={null}>
          <RemotePairDialog onClose={() => setPairing(false)} />
        </Suspense>
      )}
    </div>
  );
}
