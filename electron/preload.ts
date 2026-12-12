import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('colintv', {});
