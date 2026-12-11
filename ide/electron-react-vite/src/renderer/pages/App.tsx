import React, { useEffect, useState } from 'react';
import { useStore } from '@/stores';
import { useZeu } from '@/hooks/useZeu';
import { CommandPalette } from '@/components/CommandPalette';
import { StatusBar } from '@/components/StatusBar';
import { ActivityBar } from '@/components/ActivityBar';
import { Sidebar } from '@/components/Sidebar';
import { EditorArea } from '@/components/EditorArea';
import { BottomPanel } from '@/components/BottomPanel';
import { ThemeToggle } from '@/components/ThemeToggle';
import { zeuIPCApi } from '@/preload';

export const App: React.FC = () => {
  // Initialize Zeu connection
  useZeu();

  // Store state
  const {
    // Workbench state
    isLoading,
    error,
    // AI chat state
    chatMessages,
    isChatLoading,
    sendMessage,
    appendMessage,
    // Workspace state
    workspace,
    setWorkspace,
    // Theme
    theme,
    setTheme,
    // Sidebar state
    sidebarOpen,
    setSidebarOpen,
    // Command palette
    commandPaletteOpen,
    setCommandPaletteOpen,
    // Search state
    searchQuery,
    setSearchQuery,
  } = useStore();

  // Initialize Zeu IPC connection on mount
  useEffect(() => {
    // Check backend connection
    zeuIPCApi.checkApiKeys().then((result: any) => {
      if (result?.success) {
        console.log('Zeu IDE backend services:', result);
      }
    });

    // Listen for messages from the backend
    const cleanup = window.addEventListener('zeu:message', (event: Event) => {
      const { detail } = event as CustomEvent;
      console.log('Zeu IDE backend message:', detail);
      // Handle incoming messages from backend
      if (detail?.type === 'chat-response' && detail?.content) {
        appendMessage(detail.content, detail.role);
      }
    });

    return () => {
      window.removeEventListener('zeu:message', cleanup);
    };
  }, []);

  // Handle keyboard shortcut for command palette
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setCommandPaletteOpen]);

  return (
    <div className="app">
      {/* Top Bar */}
      <header className="top-bar">
        <h1 className="title">Zeu Electron IDE</h1>
        <div className="top-bar-right">
          <ThemeToggle 
            theme={theme} 
            setTheme={setTheme} 
            isDark={theme === 'dark'}
          />
          <button
            className="btn btn-icon"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Open Command Palette (Ctrl+Shift+P)"
          >
            ✦
          </button>
        </div>
      </header>

      {/* Activity Bar */}
      <aside className="activity-bar">
        <ActivityBar 
          onSelect={setWorkspace} 
          theme={theme} 
          isDark={theme === 'dark'}
        />
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        {/* Sidebar */}
        <Sidebar 
          open={sidebarOpen} 
          setOpen={setSidebarOpen} 
          theme={theme} 
          isDark={theme === 'dark'}
        />

        {/* Editor Area */}
        <EditorArea 
          theme={theme} 
          isDark={theme === 'dark'}
          onCopy={handleCopy}
          onPaste={handlePaste}
        />
      </main>

      {/* Bottom Panel */}
      <BottomPanel 
        theme={theme} 
        isDark={theme === 'dark'}
        chatMessages={chatMessages}
        sendMessage={sendMessage}
        appendMessage={appendMessage}
        isChatLoading={isChatLoading}
      />

      {/* Command Palette (modal) */}
      {commandPaletteOpen && (
        <CommandPalette
          open={commandPaletteOpen}
          setOpen={setCommandPaletteOpen}
          onSelect={handleCommandSelect}
        />
      )}
    </div>
  );
};

export default App;
