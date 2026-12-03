'use strict';

const path = require('node:path');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  globalShortcut,
  ipcMain,
  screen,
  desktopCapturer,
  clipboard,
  nativeImage
} = require('electron');

const HOTKEY_TOGGLE = 'CommandOrControl+Shift+P';

let mainWindow = null;
let tray = null;
let isDrawingMode = true;
let activeTool = 'pen'; // 'pen' | 'highlighter' | 'text'

// Prevent multiple simultaneous overlay instances
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
}

function getPrimaryBounds() {
  const display = screen.getPrimaryDisplay();
  return {
    display,
    bounds: display.bounds
  };
}

function createOverlayWindow() {
  const { bounds } = getPrimaryBounds();

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    title: '',
    transparent: true,
    frame: false,
    thickFrame: false,
    fullscreen: false,
    autoHideMenuBar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    enableLargerThanScreen: true,
    focusable: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.once('ready-to-show', () => {
    setDrawingMode(true);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Re-sync overlay dimensions if monitor resolution or scaling changes
  screen.on('display-metrics-changed', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const { bounds: nextBounds } = getPrimaryBounds();
    mainWindow.setBounds(nextBounds);
    mainWindow.setMenuBarVisibility(false);
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.webContents.send('display-resized', nextBounds);
  });
}

function setDrawingMode(enabled) {
  isDrawingMode = Boolean(enabled);
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (isDrawingMode) {
    mainWindow.setIgnoreMouseEvents(false);
    mainWindow.setMenuBarVisibility(false);
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    } else {
      mainWindow.showInactive();
    }
    mainWindow.focus();
  } else {
    // Full mouse pass-through: clicks, scrolls, and drags go straight to underlying windows
    mainWindow.setIgnoreMouseEvents(true);
    mainWindow.blur();
  }

  mainWindow.webContents.send('drawing-mode-changed', isDrawingMode);
  updateTrayMenu();
}

function sendTrayAction(action) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('tray-action', action);
}

function updateTrayMenu() {
  if (!tray) return;

  const contextMenu = Menu.buildFromTemplate([
    {
      label: isDrawingMode ? 'Toggle Pen (Active — Ctrl+Shift+P)' : 'Toggle Pen (Off — Ctrl+Shift+P)',
      type: 'checkbox',
      checked: isDrawingMode && activeTool !== 'text',
      click: () => {
        if (isDrawingMode && activeTool === 'text') {
          activeTool = 'pen';
          sendTrayAction('toggle-pen');
        } else {
          activeTool = 'pen';
          setDrawingMode(!isDrawingMode);
          if (isDrawingMode) {
            sendTrayAction('toggle-pen');
          }
        }
      }
    },
    {
      label: 'Toggle Text (Ctrl+T)',
      type: 'checkbox',
      checked: isDrawingMode && activeTool === 'text',
      click: () => {
        if (!isDrawingMode) {
          activeTool = 'text';
          setDrawingMode(true);
          sendTrayAction('toggle-text');
        } else if (activeTool === 'text') {
          activeTool = 'pen';
          sendTrayAction('toggle-pen');
        } else {
          activeTool = 'text';
          sendTrayAction('toggle-text');
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Clear Screen (Ctrl+Shift+X)',
      click: () => {
        sendTrayAction('clear-screen');
      }
    },
    { type: 'separator' },
    {
      label: 'Quit AppointPen',
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
  tray.setToolTip(
    `AppointPen — ${isDrawingMode ? 'Drawing Mode ON' : 'Pass-Through Mode (Ctrl+Shift+P)'}`
  );
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');
  const trayIcon = nativeImage.createFromPath(iconPath);
  tray = new Tray(trayIcon.isEmpty() ? nativeImage.createEmpty() : trayIcon);

  tray.on('click', () => {
    setDrawingMode(!isDrawingMode);
  });

  updateTrayMenu();
}

function registerShortcuts() {
  const registered = globalShortcut.register(HOTKEY_TOGGLE, () => {
    setDrawingMode(!isDrawingMode);
  });

  if (!registered) {
    console.warn(`Failed to register global hotkey: ${HOTKEY_TOGGLE}`);
  }

  // Allow Ctrl+Z to undo annotations even when the bar is hidden (pass-through mode)
  globalShortcut.register('CommandOrControl+Z', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('global-undo');
    }
  });
}

function setupIpc() {
  ipcMain.on('set-drawing-mode', (_event, enabled) => {
    setDrawingMode(Boolean(enabled));
  });

  ipcMain.on('tool-changed', (_event, tool) => {
    if (tool === 'pen' || tool === 'highlighter' || tool === 'text') {
      activeTool = tool;
      updateTrayMenu();
    }
  });

  ipcMain.on('quit-app', () => {
    app.quit();
  });

  ipcMain.handle('capture-annotated-screen', async () => {
    try {
      const { display } = getPrimaryBounds();
      const scaleFactor = display.scaleFactor || 1;
      const physWidth = Math.max(1, Math.round(display.size.width * scaleFactor));
      const physHeight = Math.max(1, Math.round(display.size.height * scaleFactor));

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: physWidth, height: physHeight }
      });

      const targetSource =
        sources.find((src) => String(src.display_id) === String(display.id)) ||
        sources[0];

      if (targetSource && !targetSource.thumbnail.isEmpty()) {
        clipboard.writeImage(targetSource.thumbnail);
        return { ok: true, width: physWidth, height: physHeight };
      }

      if (mainWindow && !mainWindow.isDestroyed()) {
        const fallbackImage = await mainWindow.webContents.capturePage();
        clipboard.writeImage(fallbackImage);
        return { ok: true, fallback: true };
      }

      return { ok: false, error: 'No screen source available for capture.' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    setDrawingMode(true);
  }
});

app.whenReady().then(() => {
  setupIpc();
  createOverlayWindow();
  createTray();
  registerShortcuts();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  // Keep alive only if tray is active; exit cleanly when closed explicitly
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
