import { useEffect, useState } from 'react';

// Types for Zeu connection
interface ZeuAPI {
  checkApiKeys: () => Promise<{
    groqApiKeysConfigured: boolean;
    multionApiKeyConfigured: boolean;
    tavilyApiKeyConfigured: boolean;
    braveApiKeyConfigured: boolean;
  }>;
  onMessage: (callback: (message: any) => void) => () => void;
  requestChat: (messages: any, tools?: any) => Promise<any>;
  webSearch: (query: string, maxResults?: number) => Promise<any>;
  fetchUrl: (url: string, maxChars?: number) => Promise<any>;
  browseWeb: (instruction: string, options?: any) => Promise<any>;
  getSystemPrompt: () => Promise<string>;
  runGitCommand: (command: string, cwd?: string) => Promise<any>;
  readFile: (path: string) => Promise<string>;
  writeFile: (path: string, content: string) => Promise<void>;
}

// Initialize Zeu connection
export const useZeu = (): {
  api: ZeuAPI | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  sendMessage: (content: string, role?: 'user' | 'assistant') => Promise<void>;
  webSearch: (query: string, maxResults?: number) => Promise<void>;
  fetchUrl: (url: string, maxChars?: number) => Promise<void>;
  browseWeb: (instruction: string, options?: any) => Promise<void>;
  getSystemPrompt: () => Promise<string>;
} => {
  const [api, setApi] = useState<ZeuAPI | null>(null);
  const [connected, setConnected] = useState<boolean>(false);

  // Establish IPC connection on mount
  useEffect(() => {
    // Check if zeuIPC is available (from preload)
    if ((window as any).zeuIPC) {
      const zeuApi: ZeuAPI = (window as any).zeuIPC;
      setApi(zeuApi);
      setConnected(true);
      
      // Listen for backend messages
      const cleanup = zeuApi.onMessage((message: any) => {
        console.log('Zeu backend message:', message);
        // Handle incoming messages
      });
      
      return () => {
        cleanup();
      };
    } else {
      // zeuIPC not available yet - wait and retry
      const checkInterval = setInterval(() => {
        if ((window as any).zeuIPC) {
          clearInterval(checkInterval);
          setApi((window as any).zeuIPC as ZeuAPI);
          setConnected(true);
        }
      }, 500);
      
      return () => clearInterval(checkInterval);
    }
  }, []);

  // Send message to AI assistant
  const sendMessage = async (content: string, role: 'user' | 'assistant' = 'user') => {
    if (!api) throw new Error('Zeu not connected');
    
    setApi?.({
      isChatLoading: true,
      chatError: null,
    });
    
    try {
      const result = await api.requestChat(
        [{ role, content }],
        // Tools available to the agent
        [
          { name: 'web_search', description: 'Search the live web' },
          { name: 'fetch_url', description: 'Fetch a web page' },
          { name: 'browse_web', description: 'Browser automation' },
        ]
      );
      
      // Handle response
      if (result?.content) {
        // Append assistant message
        // This will be handled by the parent component
      }
      
    } catch (error: any) {
      console.error('Zeu chat error:', error);
    } finally {
      setApi?.({
        isChatLoading: false,
      });
    }
  };

  // Web search
  const webSearch = async (query: string, maxResults = 5) => {
    if (!api) return;
    const result = await api.webSearch(query, maxResults);
    console.log('Web search results:', result);
  };

  // Fetch URL
  const fetchUrl = async (url: string, maxChars = 4000) => {
    if (!api) return;
    const result = await api.fetchUrl(url, maxChars);
    console.log('Fetch URL result:', result);
  };

  // Browse web
  const browseWeb = async (instruction: string, options?: any) => {
    if (!api) return;
    const result = await api.browseWeb(instruction, options);
    console.log('Browse web result:', result);
  };

  // Get system prompt
  const getSystemPrompt = async () => {
    if (!api) return '';
    const result = await api.getSystemPrompt();
    return result?.success ? result?.prompt : '';
  };

  return {
    api,
    connect: () => setConnected(true),
    disconnect: () => setConnected(false),
    sendMessage,
    webSearch,
    fetchUrl,
    browseWeb,
    getSystemPrompt,
  };
};

export default useZeu;