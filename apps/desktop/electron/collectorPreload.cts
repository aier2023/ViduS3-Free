import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('__vidus3Collector', {
  emitEvent(event: Record<string, unknown>) {
    ipcRenderer.send('collector:event', event);
  },
});