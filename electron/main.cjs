const { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, net, screen, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable, pipeline } = require("node:stream");
const { pathToFileURL } = require("node:url");

const PORT = 20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
const DIST = path.join(__dirname, "dist");
const SERVER = ["index.mjs", "index.js"].map((f) => path.join(DIST, "server", f)).find((f) => fs.existsSync(f));
const CLIENT = SERVER ? path.join(DIST, "client") : DIST;

const INK_COLORS = [
  { label: "Crimson", hex: "#E53935" },
  { label: "Cobalt", hex: "#2563EB" },
  { label: "Emerald", hex: "#10B981" },
  { label: "Amber", hex: "#F59E0B" },
  { label: "Charcoal", hex: "#1E293B" },
  { label: "White", hex: "#FFFFFF" },
];

const PEN_SIZES = [
  { label: "Fine", width: 2.5 },
  { label: "Medium", width: 4.5 },
  { label: "Bold", width: 8 },
];

let overlayWindow = null;
let tray = null;
let overlayState = { mode: "idle", color: "#E53935", strokeWidth: 4.5, hasItems: false };

async function fileResponse(file, range) {
  const { size } = fs.statSync(file);
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
  const start = from ? Number(from) : Math.max(size - Number(to || size), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  const partial = Boolean(from || to) && start <= end;
  const response = await net.fetch(pathToFileURL(file).href, partial ? { headers: { range: `bytes=${start}-${end}` } } : undefined);
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  const headers = { "content-type": type, "accept-ranges": "bytes", "content-length": String(partial ? end - start + 1 : size) };
  if (partial) headers["content-range"] = `bytes ${start}-${end}/${size}`;
  return new Response(response.body, { status: partial ? 206 : 200, headers });
}

let appServer;
async function respond(req) {
  const url = new URL(req.url, `http://${HOST}`);
  const file = path.join(CLIENT, decodeURIComponent(url.pathname));
  if (file.startsWith(CLIENT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return fileResponse(file, req.headers.range);
  }
  if (!SERVER) return fileResponse(path.join(CLIENT, "index.html"));
  appServer ??= (await import(pathToFileURL(SERVER).href)).default;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers, body });
  const response = await appServer.fetch(request, {}, { waitUntil() {}, passThroughOnException() {} });
  const responseHeaders = new Headers(response.headers);
  for (const name of ["content-encoding", "content-length", "transfer-encoding"]) responseHeaders.delete(name);
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

const server = http.createServer(async (req, res) => {
  const site = req.headers["sec-fetch-site"];
  const navigation = req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
  if (req.headers.host !== HOST || (site && site !== "same-origin" && site !== "none" && !navigation)) return res.writeHead(403).end();
  try {
    const response = await respond(req);
    const headers = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);
    if (response.body) pipeline(Readable.fromWeb(response.body), res, () => {});
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end(String(error));
  }
});

function sendCommand(cmd) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  overlayWindow.webContents.send("overlay:command", cmd);
}

function setWindowInteractive(interactive) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (interactive) {
    overlayWindow.setIgnoreMouseEvents(false);
    overlayWindow.setAlwaysOnTop(true, "screen-saver");
    overlayWindow.show();
    overlayWindow.focus();
  } else {
    overlayWindow.setIgnoreMouseEvents(true, { forward: true });
    overlayWindow.blur();
  }
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: "Drawing Mode",
      accelerator: "Ctrl+Shift+P",
      type: "checkbox",
      checked: overlayState.mode === "draw",
      click: () => sendCommand({ type: "toggle-draw" }),
    },
    {
      label: "Text Mode",
      accelerator: "Ctrl+T",
      type: "checkbox",
      checked: overlayState.mode === "text",
      click: () => sendCommand({ type: "enter-text" }),
    },
    { type: "separator" },
    {
      label: "Ink Color",
      submenu: INK_COLORS.map((c) => ({
        label: c.label,
        type: "radio",
        checked: overlayState.color === c.hex,
        click: () => sendCommand({ type: "set-color", color: c.hex }),
      })),
    },
    {
      label: "Pen Size",
      submenu: PEN_SIZES.map((s) => ({
        label: s.label,
        type: "radio",
        checked: overlayState.strokeWidth === s.width,
        click: () => sendCommand({ type: "set-width", width: s.width }),
      })),
    },
    { type: "separator" },
    {
      label: "Undo",
      accelerator: "Ctrl+Z",
      enabled: overlayState.hasItems,
      click: () => sendCommand({ type: "undo" }),
    },
    {
      label: "Clear Screen",
      enabled: overlayState.hasItems,
      click: () => sendCommand({ type: "clear" }),
    },
    { type: "separator" },
    { label: "Quit Inkveil", click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const iconPath = path.join(__dirname, "tray-icon.png");
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath)
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip("Inkveil — Ctrl+Shift+P to draw");
  tray.on("click", () => sendCommand({ type: "toggle-draw" }));
  rebuildTrayMenu();
}

function createWindow() {
  const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
  overlayWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    backgroundColor: "#00000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  overlayWindow.setAlwaysOnTop(true, "screen-saver");
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  overlayWindow.loadURL(`http://${HOST}/`);

  screen.on("display-metrics-changed", () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    overlayWindow.setBounds(screen.getPrimaryDisplay().bounds);
  });
}

ipcMain.on("overlay:set-interactive", (_event, interactive) => {
  setWindowInteractive(Boolean(interactive));
});

ipcMain.on("overlay:sync-state", (_event, nextState) => {
  overlayState = { ...overlayState, ...nextState };
  rebuildTrayMenu();
});

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    const own = `${URL.parse(contents.getURL())?.origin}/`;
    if (url === "about:blank" || url.startsWith(own) || url.startsWith(`blob:${own}`)) return { action: "allow" };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
});

if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  sendCommand({ type: "toggle-draw" });
});
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());

app.whenReady().then(() => {
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true });
  }
  server.once("error", (error) => {
    dialog.showErrorBox(app.getName(), `Could not start: port ${PORT} is in use (${error.code}).`);
    app.quit();
  });
  server.listen(PORT, "127.0.0.1", () => {
    createWindow();
    createTray();
    globalShortcut.register("CommandOrControl+Shift+P", () => {
      sendCommand({ type: "toggle-draw" });
    });

    let lastUndoAt = 0;
    globalShortcut.register("CommandOrControl+Z", () => {
      const now = Date.now();
      if (now - lastUndoAt <= 450) {
        lastUndoAt = 0;
        sendCommand({ type: "clear" });
      } else {
        lastUndoAt = now;
        sendCommand({ type: "undo" });
      }
    });
  });
});