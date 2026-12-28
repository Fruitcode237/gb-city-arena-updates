// Schmale Brücke zwischen Spiel und Hülle: nur Update-Stand lesen, nachsehen und neu starten. Sonst nichts.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("gbApp", {
  onUpdate: (cb) => { ipcRenderer.on("update", (_e, s) => cb(s)); ipcRenderer.send("update-state"); },
  check: () => ipcRenderer.send("update-check"),
  install: () => ipcRenderer.send("update-install"),
});
