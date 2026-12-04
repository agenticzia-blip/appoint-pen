const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronOverlay", {
  isElectron: true,
  setInteractive(interactive) {
    ipcRenderer.send("overlay:set-interactive", Boolean(interactive));
  },
  syncState(state) {
    ipcRenderer.send("overlay:sync-state", state);
  },
  onCommand(handler) {
    const listener = (_event, cmd) => handler(cmd);
    ipcRenderer.on("overlay:command", listener);
    return () => ipcRenderer.removeListener("overlay:command", listener);
  },
});