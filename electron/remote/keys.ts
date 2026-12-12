import type { RemoteKey } from '../../shared/remote-protocol';

/**
 * Tasten der Fernbedienung als Accelerator-Codes für webContents.sendInputEvent().
 * Sie kommen im Renderer wie echte Tastendrücke an: gleiche Wirkung wie auf der Tastatur, und Vollbild darf starten.
 * „Sender +“ ist der nächste Platz (↓ in der Senderliste), „Sender −“ der vorige (↑).
 */
export const KEY_CODES: Record<RemoteKey, string> = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  ok: 'Enter',
  back: 'Escape',
  channelUp: 'Down',
  channelDown: 'Up',
  previous: 'Backspace',
  volumeUp: 'Plus',
  volumeDown: '-',
  mute: 'M',
  fullscreen: 'F',
  mini: 'P',
  guide: 'G',
  list: 'S',
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
};
