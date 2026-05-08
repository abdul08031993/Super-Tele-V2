const { app, BrowserWindow } = require('electron');
const path = require('path');
const url = require('url');

// We use the local backend
const backend = require('../backend/server.js');

let mainWindow;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'SuperTele — Telegram Blast Tool',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    show: false, // Show after backend starts
  });

  mainWindow.setMenuBarVisibility(false);

  // Determine path
  const startUrl = process.env.ELECTRON_START_URL || url.format({
    pathname: path.join(__dirname, '../frontend/dist/index.html'),
    protocol: 'file:',
    slashes: true
  });

  try {
    // Start backend server
    console.log('Starting internal backend server...');
    const port = await backend.start();
    console.log(`Backend started on port ${port}`);
    
    mainWindow.loadURL(startUrl);

    mainWindow.once('ready-to-show', () => {
      mainWindow.show();
    });
  } catch (error) {
    console.error('Failed to start backend:', error);
    app.quit();
  }

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', function () {
  app.quit();
});

app.on('before-quit', () => {
  if (backend.server) backend.server.close();
  process.exit(0);
});

app.on('activate', function () {
  if (mainWindow === null) {
    createWindow();
  }
});
