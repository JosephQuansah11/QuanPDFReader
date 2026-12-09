const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');

let embeddedHttpServer = null;
let mainWindow = null;

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      let val = line.slice(eqIndex + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.warn(`Could not read env file at ${filePath}:`, err);
  }
}

function loadDesktopEnv() {
  const exeDir = path.dirname(app.getPath('exe'));
  const userDataDir = app.getPath('userData');
  const candidates = [
    path.join(exeDir, '.env'),
    path.join(userDataDir, '.env'),
    path.resolve(__dirname, '..', '.env'),
  ];
  for (const candidate of candidates) {
    parseEnvFile(candidate);
  }
}

async function createDesktopWindow() {
  loadDesktopEnv();

  process.env.FOLIOPRESS_EMBEDDED = 'true';
  process.env.NODE_ENV = 'production';

  const { startServer } = require(path.join(__dirname, 'app', 'server.cjs'));
  const distPath = path.join(__dirname, 'app', 'dist');

  const { httpServer, port } = await startServer({
    port: 0,
    host: '127.0.0.1',
    production: true,
    distPath,
  });

  embeddedHttpServer = httpServer;
  const appUrl = `http://127.0.0.1:${port}`;
  const iconPath = path.join(__dirname, 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 420,
    minHeight: 640,
    title: 'FolioPress',
    autoHideMenuBar: true,
    backgroundColor: '#F6F2EA',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(appUrl)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  await mainWindow.loadURL(appUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createDesktopWindow().catch((err) => {
      console.error('Failed to launch FolioPress desktop app:', err);
      app.quit();
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createDesktopWindow().catch(console.error);
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (embeddedHttpServer) {
    embeddedHttpServer.close();
    embeddedHttpServer = null;
  }
});
