// Hülle für Windows: zeigt das Spiel in einem eigenen Fenster und hält es über GitHub Releases aktuell.
const { app, BrowserWindow, Menu, ipcMain, session, shell } = require("electron");
const path = require("node:path");
const probe = process.argv.includes("--probe");
const REPO = "https://github.com/Fruitcode237/gb-city-arena-updates";
// Ton ohne vorherigen Klick, starke Grafikkarte bevorzugen, Gastgeber rechnet auch im Hintergrund weiter.
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("force_high_performance_gpu");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
if (probe) app.commandLine.appendSwitch("enable-unsafe-swiftshader");
let win = null;
if (!probe && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(start);
  app.on("window-all-closed", () => app.quit());
}
function start() {
  Menu.setApplicationMenu(null);
  const allowed = new Set(["pointerLock", "fullscreen", "clipboard-sanitized-write"]);
  session.defaultSession.setPermissionRequestHandler((_w, what, ok) => ok(allowed.has(what)));
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 600, backgroundColor: "#0b1714", show: !probe, title: "Grotenbrood-Arena",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, preload: path.join(__dirname, "preload.cjs") },
  });
  if (!probe) win.maximize();
  win.on("page-title-updated", (e) => e.preventDefault());
  // Fremde Seiten öffnen sich nie im Spielfenster, im Browser nur das eigene Repository.
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith(`${REPO}/`)) void shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("before-input-event", (e, i) => { if (i.type === "keyDown" && (i.key === "F11" || (i.key === "Enter" && i.alt))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  void win.loadFile(path.join(__dirname, "spiel", "gb-city-arena.html"));
  if (probe) void check(); else updates();
}
/** Stand des Updates für die Anzeige im Spiel: ruht, sucht, aktuell, lädt, bereit, fehler. */
let state = { phase: "ruht", version: app.getVersion(), next: "", percent: 0 };
function tell(more) {
  state = { ...state, ...more };
  if (win && !win.isDestroyed()) win.webContents.send("update", state);
}
function updates() {
  ipcMain.on("update-state", () => tell({}));
  if (!app.isPackaged) return;
  const { autoUpdater } = require("electron-updater");
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-available", ({ version }) => tell({ phase: "lädt", next: version, percent: 0 }));
  autoUpdater.on("update-not-available", () => tell({ phase: "aktuell" }));
  autoUpdater.on("download-progress", ({ percent }) => tell({ phase: "lädt", percent: Math.floor(percent) }));
  autoUpdater.on("update-downloaded", ({ version }) => tell({ phase: "bereit", next: version, percent: 100 }));
  // Kein Netz oder GitHub nicht erreichbar: Das Spiel läuft mit der vorhandenen Version weiter, die Anzeige sagt es.
  autoUpdater.on("error", () => { if (state.phase !== "bereit") tell({ phase: "fehler" }); });
  const look = () => {
    if (state.phase === "sucht" || state.phase === "lädt" || state.phase === "bereit") return;
    tell({ phase: "sucht" });
    autoUpdater.checkForUpdates().catch(() => { if (state.phase !== "bereit") tell({ phase: "fehler" }); });
  };
  ipcMain.on("update-check", look);
  ipcMain.on("update-install", () => { if (state.phase === "bereit") autoUpdater.quitAndInstall(true, true); });
  look();
  setInterval(look, 60 * 60 * 1000);
}
/** Probelauf beim Bauen: Läuft das Spiel in der fertigen EXE? Endet mit 0 oder 1. */
async function check() {
  const until = Date.now() + 90000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1000));
    const ok = await win.webContents.executeJavaScript("!!(window.gb && gb.world.tick > 5 && window.gbApp && document.querySelector('#play'))").catch(() => false);
    if (ok) { app.exit(0); return; }
  }
  app.exit(1);
}
