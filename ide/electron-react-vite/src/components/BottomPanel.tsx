import React, { useEffect, useState } from 'react';
import { useStore } from '../stores';
import { useZeu } from '../hooks/useZeu';
import 'xterm/css/xterm.css';

// Import xterm.js
import { Terminal } from 'xterm';

// Import theme CSS
import '../styles/terminal.css';

interface BottomPanelProps {
  theme: 'light' | 'dark' | 'high-contrast';
  isDark: boolean;
  chatMessages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  sendMessage: (content: string, role?: 'user' | 'assistant') => void;
  appendMessage: (content: string, role: 'user' | 'assistant') => void;
  isChatLoading: boolean;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  theme,
  isDark,
  chatMessages,
  sendMessage,
  appendMessage,
  isChatLoading,
}) => {
  const [activeTab, setActiveTab] = useState<'terminal' | 'output' | 'debug' | 'problems'>('terminal');
  const [terminal, setTerminal] = useState<Terminal | null>(null);
  const [terminalId, setTerminalId] = useState<string>('');
  const [terminalProcess, setTerminalProcess] = useState<NodeJS.Timeout | null>(null);

  // Terminal state
  const [cwd, setCwd] = useState<string>(process.cwd());
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [inputValue, setInputValue] = useState<string>('');

  // Chat state from parent
  const [showChat, setShowChat] = useState(false);

  // Initialize xterm.js terminal
  useEffect(() => {
    if (!window.Terminal) {
      import('xterm').then(({ Terminal }) => {
        const term = new Terminal({
          cursorBlink: true,
          cursorStyle: 'block',
          theme: isDark ? 'xterm-dark' : 'xterm-light',
          themeURL: undefined,
          screenKeys: true,
          convertEol: true,
          fontFamily: 'SF Mono, Menlo, Monaco, monospace',
          fontSize: 14,
          wordSeparator: /[ \t.()[\\]{}`"',;:]/g,
          cursorBlinkSpeed: 750,
        });

        setTerminal(term);
        setTerminalId(`terminal-${Date.now()}`);

        const terminalContainer = document.getElementById(`terminal-${terminalId}`);
        if (terminalContainer) {
          terminal.open(terminalContainer);
        }

        const handleInput = (input: string) => {
          setInputValue('');
          console.log('Terminal input:', input);
          executeCommand(input);
        };

        term.onData(handleInput);

        term.on('fit', () => {
          term.resize(terminalContainer.clientWidth, terminalContainer.clientHeight);
        });
      });
      return;
    }

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      theme: isDark ? 'xterm-dark' : 'xterm-light',
      screenKeys: true,
      convertEol: true,
      fontFamily: 'SF Mono, Menlo, Monaco, monospace',
      fontSize: 14,
      wordSeparator: /[ \t.()[\\]{}`"',;:]/g,
      cursorBlinkSpeed: 750,
    });

    setTerminal(term);
    setTerminalId(`terminal-${Date.now()}`);

    const terminalContainer = document.getElementById(`terminal-${terminalId}`);
    if (terminalContainer) {
      terminal.open(terminalContainer);
    }

    const handleInput = (input: string) => {
      setInputValue('');
      executeCommand(input);
    };

    term.onData(handleInput);

    term.on('fit', () => {
      term.resize(terminalContainer.clientWidth, terminalContainer.clientHeight);
    });

    return () => {
      term.dispose();
    };
  }, [isDark]);

  // Execute a command in the terminal
  const executeCommand = (command: string) => {
    setHistory((prev) => {
      const newHistory = [...prev, command];
      return newHistory.length > 50 ? newHistory.slice(-50) : newHistory;
    });
    setHistoryIndex(history.length);

    const cmd = command.trim();
    if (!cmd) return;

    if (cmd === 'exit' || cmd === 'quit') return;

    console.log('Executing:', cmd);

    appendMessage(`> ${cmd}`, 'user');
  };

  // Handle terminal fit
  useEffect(() => {
    if (terminal && document.getElementById(`terminal-${terminalId}`)) {
      terminal.fit();
    }
  }, [terminal]);

  // Keydown handler for terminal input
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        const cmd = inputValue.trim();
        if (cmd) {
          setInputValue('');
          executeCommand(cmd);
        }
        event.preventDefault();
      } else if (event.key === 'ArrowUp') {
        if (historyIndex > 0) {
          setHistoryIndex(prev => prev - 1);
          if (terminal) {
            terminal.setValue(history[historyIndex - 1] || '');
          }
        }
      } else if (event.key === 'ArrowDown') {
        if (historyIndex < history.length) {
          setHistoryIndex(prev => prev + 1);
          if (terminal) {
            terminal.setValue(history[historyIndex] || '');
          }
        }
      }
    };

    const terminalContainer = document.getElementById(`terminal-${terminalId}`);
    if (terminalContainer) {
      terminalContainer.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      terminalContainer?.removeEventListener('keydown', handleKeyDown);
    };
  }, [terminal, history, historyIndex]);

  // Render terminal
  const renderTerminal = () => {
    if (!terminal) return null;

    return (
      <div id={`terminal-${terminalId}`} style={{
        position: 'relative',
        height: '100%',
        width: '100%',
        overflow: 'hidden',
      }} />
    );
  };

  // Render chat section
  const renderChat = () => {
    return (
      <div className="bottom-panel-chat" style={{ display: showChat ? 'block' : 'none' }}>
        <div className="chat-header">
          <span>Zeu AI Chat</span>
          <button
            onClick={() => setShowChat(false)}
            style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer' }}
            aria-label="Close chat"
          >
            ✕
          </button>
        </div>

        <div className="chat-messages" style={{ height: 'calc(100% - 80px)', overflowY: 'auto', padding: '8px' }}>
          {chatMessages.map((msg, index) => (
            <div key={index} className="chat-message" style={{
              marginBottom: '8px',
              padding: '6px 10px',
              borderRadius: '4px',
              ...(msg.role === 'user' ? { background: 'rgba(0, 123, 255, 0.1)' } : { background: 'rgba(255, 255, 255, 0.05)' })
            }}>
              <span className="chat-message-author" style={{ fontWeight: 'bold', fontSize: '0.85em' }}>
                {msg.role === 'user' ? 'You' : 'Zeu'}
              </span>
              <span className="chat-message-content" style={{ marginLeft: '10px' }}>
                {msg.content}
              </span>
            </div>
          ))}
          {isChatLoading && (
            <div style={{
              marginBottom: '8px',
              padding: '6px 10px',
              borderRadius: '4px',
              background: 'rgba(0, 123, 255, 0.05)',
              textAlign: 'center'
            }}>
              <span>Zeu is thinking...</span>
            </div>
          )}
        </div>

        <div className="chat-input-area" style={{ padding: '8px', borderTop: '1px solid var(--border)' }}>
          <div className="input-group">
            <input
              type="text"
              placeholder="Type a message..."
              onChange={(e) => {}}
              disabled={isChatLoading}
              style={{
                flex: 1,
                padding: '6px 12px',
                border: '1px solid var(--border)',
                borderRadius: '20px',
                fontSize: '0.9em',
              }}
            />
            <button
              onClick={() => {
                const input = (event.target as HTMLInputElement).previousElementSibling;
                const value = input?.value || '';
                if (value.trim()) {
                  sendMessage(value);
                  appendMessage(value, 'user');
                  input.value = '';
                }
              }}
              style={{
                padding: '6px 16px',
                border: '1px solid var(--border)',
                borderRadius: '20px',
                marginLeft: '8px',
                background: 'var(--primary)',
                color: 'white',
                cursor: 'pointer',
              }}
            >
              Send
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bottom-panel" style={{ background: theme === 'dark' ? 'var(--background)' : 'var(--light-background)' }}>
      {/* Tab buttons */}
      <div className="bottom-panel-tabs">
        <button
          className={`bottom-panel-tab ${activeTab === 'terminal' ? 'active' : ''}`}
          onClick={() => setActiveTab('terminal')}
          style={{
            padding: '8px 16px',
            border: 'none',
            borderRadius: '4px 4px 0 0',
            background: activeTab === 'terminal' ? 'var(--primary-light)' : 'transparent',
            color: activeTab === 'terminal' ? 'var(--primary)' : 'var(--muted-foreground)',
            cursor: 'pointer',
            marginRight: '2px',
          }}
        >
          Terminal
        </button>
        <button
          className={`bottom-panel-tab ${activeTab === 'output' ? 'active' : ''}`}
          onClick={() => setActiveTab('output')}
          style={{
            padding: '8px 16px',
            border: 'none',
            borderRadius: '0',
            background: activeTab === 'output' ? 'var(--primary-light)' : 'transparent',
            color: activeTab === 'output' ? 'var(--primary)' : 'var(--muted-foreground)',
            cursor: 'pointer',
            marginRight: '2px',
          }}
        >
          Output
        </button>
        <button
          className={`bottom-panel-tab ${activeTab === 'debug' ? 'active' : ''}`}
          onClick={() => setActiveTab('debug')}
          style={{
            padding: '8px 16px',
            border: 'none',
            borderRadius: '0',
            background: activeTab === 'debug' ? 'var(--primary-light)' : 'transparent',
            color: activeTab === 'debug' ? 'var(--primary)' : 'var(--muted-foreground)',
            cursor: 'pointer',
            marginRight: '2px',
          }}
        >
          Debug
        </button>
        <button
          className={`bottom-panel-tab ${activeTab === 'problems' ? 'active' : ''}`}
          onClick={() => setActiveTab('problems')}
          style={{
            padding: '8px 16px',
            border: 'none',
            borderRadius: '0',
            background: activeTab === 'problems' ? 'var(--primary-light)' : 'transparent',
            color: activeTab === 'problems' ? 'var(--primary)' : 'var(--muted-foreground)',
            cursor: 'pointer',
            marginRight: '2px',
          }}
        >
          Problems
        </button>
      </div>

      {/* Tab content */}
      <div className="bottom-panel-content">
        {/* Terminal tab */}
        {activeTab === 'terminal' && renderTerminal()}

        {/* Chat tab (when toggled) */}
        {showChat && <div style={{ padding: '16x' }}>{renderChat()}</div>}

        {/* Output tab */}
        {activeTab === 'output' && (
          <div style={{ padding: '16px', height: '100%', overflowY: 'auto' }}>
            <h4>Output</h4>
            <p>Output will appear here...</p>
          </div>
        )}

        {/* Debug tab */}
        {activeTab === 'debug' && (
          <div style={{ padding: '16px', height: '100%', overflowY: 'auto' }}>
            <h4>Debug Console</h4>
            <p>Debug console will appear here...</p>
          </div>
        )}

        {/* Problems tab */}
        {activeTab === 'problems' && (
          <div style={{ padding: '16px', height: '100%', overflowY: 'auto' }}>
            <h4>Problems</h4>
            <p>Problems will appear here...</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default BottomPanel;
