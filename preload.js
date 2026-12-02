'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appointPen', {
  onDrawingModeChanged(callback) {
    const handler = (_event, isDrawing) => callback(isDrawing);
    ipcRenderer.on('drawing-mode-changed', handler);
    return () => ipcRenderer.removeListener('drawing-mode-changed', handler);
  },

  onTrayAction(callback) {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('tray-action', handler);
    return () => ipcRenderer.removeListener('tray-action', handler);
  },

  onDisplayResized(callback) {
    const handler = (_event, bounds) => callback(bounds);
    ipcRenderer.on('display-resized', handler);
    return () => ipcRenderer.removeListener('display-resized', handler);
  },

  onGlobalUndo(callback) {
    const handler = () => callback();
    ipcRenderer.on('global-undo', handler);
    return () => ipcRenderer.removeListener('global-undo', handler);
  },

  setDrawingMode(enabled) {
    ipcRenderer.send('set-drawing-mode', Boolean(enabled));
  },

  notifyToolChanged(tool) {
    ipcRenderer.send('tool-changed', tool);
  },

  captureAnnotatedScreen() {
    return ipcRenderer.invoke('capture-annotated-screen');
  },

  quitApp() {
    ipcRenderer.send('quit-app');
  }
});
