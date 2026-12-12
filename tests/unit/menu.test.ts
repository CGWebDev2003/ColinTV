import type { MenuItemConstructorOptions } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { macMenuTemplate } from '../../electron/menu';

vi.mock('electron', () => ({ Menu: {} }));

function roles(items: MenuItemConstructorOptions[]): string[] {
  return items.flatMap((item) => [...(item.role ? [item.role] : []), ...(Array.isArray(item.submenu) ? roles(item.submenu) : [])]);
}

describe('macMenuTemplate', () => {
  const template = macMenuTemplate('ColinTV');

  it('offers editing shortcuts for text fields and the usual app and window commands', () => {
    expect(roles(template)).toEqual(
      expect.arrayContaining(['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll', 'about', 'hide', 'quit', 'minimize', 'close']),
    );
  });

  it('has no reload and no developer tools', () => {
    const forbidden = ['reload', 'forceReload', 'toggleDevTools', 'viewMenu'];
    expect(roles(template).filter((role) => forbidden.includes(role))).toEqual([]);
  });

  it('names the app menu and its commands after the app in German', () => {
    const [appMenu] = template;
    expect(appMenu?.label).toBe('ColinTV');
    const items = Array.isArray(appMenu?.submenu) ? appMenu.submenu : [];
    expect(items.find((item) => item.role === 'quit')?.label).toBe('ColinTV beenden');
  });
});
