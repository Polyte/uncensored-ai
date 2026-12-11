import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import * as url from 'url';
import { execFile } from 'child_process';

// --- IPC Handlers ---

// Handle Git commands
ipcMain.handle('zeu:git-command', async (event: any, { command, cwd }: any) => {
  try {
    return await new Promise((resolve, reject) => {
      execFile('git', [command], { cwd }, (error: any, stdout: any, stderr: any) => {
        if (error) {
          reject(new Error(stderr || error.message));
        } else {
          resolve({ success: true, output: stdout, error: stderr });
        }
      });
    });
  } catch (error: any) {
    return { success: false, error: error.message || 'Git command failed' };
  }
});

// Check API keys status
ipcMain.handle('zeu:check-keys', async () => {
  try {
    const groqKeys = Object.entries(process.env)
      .filter(([key]) => /^GROQ_API_KEY(?:_\d+)?$/.test(key) && process.env[key])
      .length;

    return {
      success: true,
      groqApiKeysConfigured: groqKeys > 0,
      multionApiKeyConfigured: !!process.env.MULTION_API_KEY,
      tavilyApiKeyConfigured: !!process.env.TAVILY_API_KEY,
      braveApiKeyConfigured: !!process.env.BRAVE_API_KEY,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
});

// Handle renderer console messages
ipcMain.on('zeu:renderer-console', (event: any, ...args: any[]) => {
  console.log('[Renderer]', ...args);
});

// Handle connection status from renderer
ipcMain.on('zeu:connection-check', (event: any) => {
  event.returnValue = {
    connected: true,
    services: {
      groq: !!process.env.GROQ_API_KEY,
      web: true, // Theia backend is running
      multion: !!process.env.MULTION_API_KEY,
    },
  };
});

// --- Electron App Setup ---

let mainWindow: BrowserWindow | null;
let tray: Tray | null;

function createWindow() {
  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.ts'),
      contextIsolation: true,
      // Enable node integration only for the preload script
      nodeIntegration: false,
      // Secure: contextBridge handles all IPC
      webSecurity: true,
    },
    title: 'Zeu Electron IDE',
  });

  // Load the React app
  const startUrl =
    process.env.VITE_DEV_SERVER_URL ||
    url.format({
      pathname: path.join(__dirname, '../renderer/dist/index.html'),
      protocol: 'file:',
      slashes: true,
    });

  mainWindow.loadURL(startUrl);

  // Open devtools in development
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
  }

  // Emitted when the window is closed
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Application events
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'macOS') {
    app.quit();
  }
});

// Export app instance for tests
export { app, mainWindow };