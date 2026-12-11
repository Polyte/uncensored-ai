import { createStore } from 'zustand/vanilla';
import { persist, createJSONStorage } from 'zustand/middleware';

// Types for store state
type ThemeMode = 'light' | 'dark' | 'high-contrast';

interface EditorState {
  value: string;
  language: string;
  filename: string;
  isModified: boolean;
}

interface WorkspaceState {
  rootPath: string | null;
  recentFolders: string[];
  openFiles: Map<string, EditorState>;
}

interface ChatState {
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  isLoading: boolean;
  error: string | null;
}

interface SearchState {
  query: string;
  filters: {
    caseSensitive: boolean;
    wholeWord: boolean;
    regex: boolean;
  };
}

// Define the full state interface
interface ZeuIDEState {
  // Theme
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;

  // Sidebar
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  // Workspace
  workspace: WorkspaceState;
  setWorkspace: (rootPath: string, recentFolders?: string[]) => void;
  openFiles: Map<string, EditorState>;
  setOpenFile: (path: string, editorState: EditorState) => void;
  closeFile: (path: string) => void;

  // Chat/AI
  chatMessages: ChatState;
  setChatMessages: (messages: ChatState) => void;
  addChatMessage: (role: 'user' | 'assistant' | 'system', content: string) => void;
  isChatLoading: boolean;
  setIsChatLoading: (loading: boolean) => void;
  chatError: string | null;
  setChatError: (error: string | null) => void;

  // Search
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchFilters: SearchState;
  setSearchFilters: (filters: Partial<SearchState>) => void;

  // Loading state
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;

  // Error
  error: string | null;
  setError: (error: string | null) => void;
}

// Create the store
export const useStore = createStore<ZeuIDEState>()(
  persist(
    (set) => ({
      // Initial state
      theme: 'dark',
      setTheme: (mode: ThemeMode) => set({ theme: mode }),

      sidebarOpen: true,
      setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),

      workspace: {
        rootPath: null,
        recentFolders: [],
        openFiles: new Map(),
      },
      setWorkspace: (rootPath: string, recentFolders?: string[]) =>
        set({ workspace: { rootPath, recentFolders } }),

      openFiles: new Map(),
      setOpenFile: (path: string, editorState: EditorState) =>
        set((state) => {
          const newFiles = new Map(state.openFiles);
          newFiles.set(path, editorState);
          return { openFiles: newFiles };
        }),

      closeFile: (path: string) =>
        set((state) => {
          const newFiles = new Map(state.openFiles);
          newFiles.delete(path);
          return { openFiles: newFiles };
        }),

      chatMessages: {
        messages: [],
        isLoading: false,
        error: null,
      },
      setChatMessages: (messages: ChatState) => set({ chatMessages: messages }),

      isChatLoading: false,
      setIsChatLoading: (loading: boolean) => set({ isChatLoading: loading }),

      chatError: null,
      setChatError: (error: string | null) => set({ chatError: error }),

      searchQuery: '',
      setSearchQuery: (query: string) => set({ searchQuery: query }),

      searchFilters: {
        caseSensitive: false,
        wholeWord: false,
        regex: false,
      },
      setSearchFilters: (filters: Partial<SearchState>) =>
        set((state) => ({
          searchFilters: { ...state.searchFilters, ...filters },
        })),

      isLoading: false,
      setIsLoading: (loading: boolean) => set({ isLoading: loading }),

      error: null,
      setError: (error: string | null) => set({ error }),
    }),

    {
      name: 'zeu-ide-storage',
      storage: createJSONStorage<ZeuIDEState>(() => localStorage),
    }
  )
);
