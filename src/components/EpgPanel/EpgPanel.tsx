import { useEffect, useMemo, useState, type FormEvent, type ReactElement } from 'react';
import type { Channel, EpgStatus, XmltvChannelInfo } from '../../../shared/types';
import { DEFAULT_EPG_URL } from '../../../shared/defaults';
import { ipcErrorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/time';
import { useApp } from '../../state/AppState';
import { useEpg } from '../../state/EpgState';
import { Button } from '../Button/Button';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { FilterChips } from '../FilterChips/FilterChips';
import { Spinner } from '../Spinner/Spinner';
import { TextField } from '../TextField/TextField';
import styles from './EpgPanel.module.css';

const PICK_LIMIT = 8;
type Filter = 'all' | 'missing';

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
      await window.colintv.settings.update({ epgUrl: url.trim() });
      setDraft(null);
      notify('success', 'EPG-Adresse gespeichert. Das Programm wird neu geladen.');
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
      <TextField label="XMLTV-Adresse (.xml oder .xml.gz)" type="url" inputMode="url" value={value} onChange={(e) => setDraft(e.currentTarget.value)} error={error} />
      <div className={styles.actions}>
        <Button type="submit" variant="primary" icon="check" loading={saving} disabled={value.trim() === current}>
          Speichern
        </Button>
        {current !== DEFAULT_EPG_URL && (
          <Button variant="ghost" icon="refresh" disabled={saving} onClick={() => void save(DEFAULT_EPG_URL)}>
            Standardquelle verwenden
          </Button>
        )}
      </div>
    </form>
  );
}

function StatusCard({ status }: { status: EpgStatus }): ReactElement {
  const loading = status.state === 'loading';
  return (
    <div className={styles.card} aria-live="polite">
      <div className={styles.status} data-state={status.state}>
        {loading ? <Spinner size="sm" label="" /> : null}
        <span>
          {loading && 'Programmdaten werden geladen …'}
          {status.state === 'error' && `Aktualisierung fehlgeschlagen: ${status.error ?? 'unbekannter Fehler'}`}
          {status.state === 'idle' && (status.updatedAt ? `Zuletzt aktualisiert: ${formatDateTime(status.updatedAt)}` : 'Noch keine Programmdaten geladen.')}
        </span>
      </div>
      <p className={styles.lead}>
        {status.matched} von {status.total} sichtbaren Sendern haben Programmdaten. Aktualisierung automatisch einmal täglich.
      </p>
      <div className={styles.actions}>
        <Button icon="refresh" loading={loading} onClick={() => void window.colintv.epg.refresh()}>
          Jetzt aktualisieren
        </Button>
      </div>
    </div>
  );
}

interface PickerProps {
  channel: Channel;
  xmltv: XmltvChannelInfo[];
  onDone: () => void;
}

function Picker({ channel, xmltv, onDone }: PickerProps): ReactElement {
  const [query, setQuery] = useState(channel.name.replace(/\s*[([].*$/, ''));
  const q = query.trim().toLowerCase();
  const results = q ? xmltv.filter((x) => x.id.toLowerCase().includes(q) || x.names.some((n) => n.toLowerCase().includes(q))).slice(0, PICK_LIMIT) : [];
  const assign = (epgId: string | null): void => {
    void window.colintv.channels.setEpgOverride(channel.id, epgId);
    onDone();
  };
  return (
    <div className={styles.picker}>
      <TextField label={`Programm für ${channel.name} suchen`} type="search" autoFocus value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
      {q && results.length === 0 && <p className={styles.lead}>Kein Sender in der XMLTV-Quelle gefunden.</p>}
      {results.length > 0 && (
        <ul className={styles.results} aria-label="Treffer in der XMLTV-Quelle">
          {results.map((x) => (
            <li key={x.id}>
              <button type="button" className={styles.result} onClick={() => assign(x.id)}>
                <span className={styles.resultName}>{x.names[0] ?? x.id}</span>
                <span className={styles.resultId}>{x.id}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        {channel.epgOverride && (
          <Button variant="secondary" size="sm" onClick={() => assign(null)}>
            Automatisch zuordnen
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onDone}>
          Abbrechen
        </Button>
      </div>
    </div>
  );
}

export function EpgPanel(): ReactElement {
  const { snapshot } = useApp();
  const { nowNext } = useEpg();
  const [xmltv, setXmltv] = useState<XmltvChannelInfo[]>([]);
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const updatedAt = snapshot?.epg.updatedAt ?? null;
  const channels = useMemo(() => (snapshot?.channels ?? []).filter((c) => !c.hidden), [snapshot]);

  useEffect(() => {
    let cancelled = false;
    void window.colintv.epg.channels().then((list) => {
      if (!cancelled) setXmltv(list);
    });
    return () => {
      cancelled = true;
    };
  }, [updatedAt]);

  useEffect(() => {
    let cancelled = false;
    void window.colintv.epg.assignments().then((map) => {
      if (!cancelled) setAssigned(map);
    });
    return () => {
      cancelled = true;
    };
  }, [updatedAt, channels]);

  const nameOf = useMemo(() => new Map(xmltv.map((x) => [x.id, x.names[0] ?? x.id])), [xmltv]);
  if (!snapshot) return <Spinner label="Lädt" />;

  const missing = channels.filter((c) => !nowNext[c.id]);
  const q = query.trim().toLowerCase();
  const shown = (filter === 'missing' ? missing : channels).filter((c) => !q || c.name.toLowerCase().includes(q));

  return (
    <div className={styles.panel}>
      <section className={styles.section}>
        <h3 className={styles.heading}>Quelle</h3>
        <p className={styles.lead}>Frei verfügbare XMLTV-Datei mit dem Fernsehprogramm. Große Dateien werden gestreamt; gespeichert werden nur Sendungen deiner Sender.</p>
        <UrlForm key={snapshot.settings.epgUrl} current={snapshot.settings.epgUrl} />
        <StatusCard status={snapshot.epg} />
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Zuordnung</h3>
        <p className={styles.lead}>Sender werden über die tvg-id und den Namen automatisch zugeordnet. Passt etwas nicht, wähle hier den richtigen Eintrag der XMLTV-Quelle.</p>
        <div className={styles.toolbar}>
          <TextField label="Sender suchen" type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
          <FilterChips
            label="Filter"
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: 'Alle', count: channels.length },
              { id: 'missing', label: 'Ohne Programm', count: missing.length },
            ]}
          />
        </div>
        <ul className={styles.rows} aria-label="EPG-Zuordnung">
          {shown.map((c) => {
            const epgId = assigned[c.id];
            return (
              <li key={c.id} className={styles.row} data-epg-row={c.id}>
                <div className={styles.rowMain}>
                  <span className={styles.number}>{c.number}</span>
                  <ChannelLogo name={c.name} logo={c.logo} size="sm" />
                  <span className={styles.text}>
                    <span className={styles.name}>{c.name}</span>
                    <span className={styles.meta} data-missing={!nowNext[c.id]}>
                      {epgId ? `${nameOf.get(epgId) ?? epgId}${c.epgOverride ? ' · manuell' : ''}` : 'Keine Zuordnung'}
                      {epgId && !nowNext[c.id] ? ' · keine aktuellen Sendungen' : ''}
                    </span>
                  </span>
                  <Button variant="ghost" size="sm" disabled={xmltv.length === 0} onClick={() => setEditing(editing === c.id ? null : c.id)} aria-expanded={editing === c.id}>
                    Zuordnen
                  </Button>
                </div>
                {editing === c.id && <Picker channel={c} xmltv={xmltv} onDone={() => setEditing(null)} />}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
