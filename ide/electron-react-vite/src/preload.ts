// Bridge between React renderer and Theia backend services
// Uses Electron's contextBridge for secure IPC

import { contextBridge, ipcRenderer } from 'electron';

// Define safe IPC endpoints for the renderer
contextBridge.exposeInMainWorld('zeuIPC', {
  // Language model requests
  requestChat: (messages: any, tools?: any) =>
    ipcRenderer.invoke('zeu:request-chat', { messages, tools }),

  // Web tools
  webSearch: (query: string, maxResults?: number) =>
    ipcRenderer.invoke('zeu:web-search', { query, maxResults }),

  fetchUrl: (url: string, maxChars?: number) =>
    ipcRenderer.invoke('zeu:fetch-url', { url, maxChars }),

  browseWeb: (instruction: string, options?: any) =>
    ipcRenderer.invoke('zeu:browse-web', { instruction, options }),

  // System prompt preservation
  getSystemPrompt: () => ipcRenderer.invoke('zeu:get-system-prompt'),

  // Git operations
  runGitCommand: (command: string, cwd?: string) =>
    ipcRenderer.invoke('zeu:git-command', { command, cwd }),

  // File operations
  readFile: (path: string) => ipcRenderer.invoke('zeu:read-file', path),
  writeFile: (path: string, content: string) =>
    ipcRenderer.invoke('zeu:write-file', { path, content }),

  // Status checks
  checkApiKeys: () => ipcRenderer.invoke('zeu:check-keys'),

  // Event subscriptions
  onMessage: (callback: (message: any) => void) => {
    const handler = (event: Electron.IpcMessageEvent, data: any) => {
      callback(data);
    };
    ipcRenderer.on('zeu:message', handler);
    return () => {
      ipcRenderer.removeListener('zeu:message', handler);
    };
  },
});

// Export type for TypeScript
export interface ZeuIPC {
  requestChat: (messages: any, tools?: any) => Promise<any>;
  webSearch: (query: string, maxResults?: number) => Promise<any>;
  fetchUrl: (url: string, maxChars?: number) => Promise<any>;
  browseWeb: (instruction: string, options?: any) => Promise<any>;
  getSystemPrompt: () => Promise<string>;
  runGitCommand: (command: string, cwd?: string) => Promise<any>;
  readFile: (path: string) => Promise<string>;
  writeFile: (path: string, content: string) => Promise<void>;
  checkApiKeys: () => Promise<{ [key: string]: boolean }>;
  onMessage: (callback: (message: any) => void) => () => void;
}

// Export the exposed API for runtime access
export const zeuIPCApi = {
  requestChat: (messages: any, tools?: any) =>
    ipcRenderer.invoke('zeu:request-chat', { messages, tools }),
  webSearch: (query: string, maxResults?: number) =>
    ipcRenderer.invoke('zeu:web-search', { query, maxResults }),
  fetchUrl: (url: string, maxChars?: number) =>
    ipcRenderer.invoke('zeu:fetch-url', { url, maxChars }),
  browseWeb: (instruction: string, options?: any) =>
    ipcRenderer.invoke('zeu:browse-web', { instruction, options }),
  getSystemPrompt: () => ipcRenderer.invoke('zeu:get-system-prompt'),
  runGitCommand: (command: string, cwd?: string) =>
    ipcRenderer.invoke('zeu:git-command', { command, cwd }),
  readFile: (path: string) => ipcRenderer.invoke('zeu:read-file', path),
  writeFile: (path: string, content: string) =>
    ipcRenderer.invoke('zeu:write-file', { path, content }),
  checkApiKeys: () => ipcRenderer.invoke('zeu:check-keys'),
};
