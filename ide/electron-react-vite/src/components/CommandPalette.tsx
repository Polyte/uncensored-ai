import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../stores';

interface Command {
  id: string;
  title: string;
  description?: string;
  shortcut?: string;
  category: 'file' | 'edit' | 'view' | 'navigate' | 'terminal' | 'git' | 'ai' | 'settings';
}

const SUGGESTED_COMMANDS: Command[] = [
  // File operations
  { id: 'file.new', title: 'New File', category: 'file', shortcut: 'Ctrl+N' },
  { id: 'file.new-folder', title: 'New Folder', category: 'file', shortcut: 'Ctrl+Shift+N' },
  { id: 'file.open', title: 'Open File...', category: 'file', shortcut: 'Ctrl+O' },
  { id: 'file.save', title: 'Save', category: 'file', shortcut: 'Ctrl+S' },
  { id: 'file.save-as', title: 'Save As...', category: 'file', shortcut: 'Ctrl+Shift+S' },
  { id: 'file.close', title: 'Close Editor', category: 'file', shortcut: 'Ctrl+W' },
  
  // Edit operations
  { id: 'edit.undo', title: 'Undo', category: 'edit', shortcut: 'Ctrl+Z' },
  { id: 'edit.redo', title: 'Redo', category: 'edit', shortcut: 'Ctrl+Y' },
  { id: 'edit.cut', title: 'Cut', category: 'edit', shortcut: 'Ctrl+X' },
  { id: 'edit.copy', title: 'Copy', category: 'edit', shortcut: 'Ctrl+C' },
  { id: 'edit.paste', title: 'Paste', category: 'edit', shortcut: 'Ctrl+V' },
  
  // Navigation
  { id: 'navigate.go-to-line', title: 'Go to Line...', category: 'navigate', shortcut: 'Ctrl+G' },
  { id: 'navigate.find', title: 'Find', category: 'navigate', shortcut: 'Ctrl+F' },
  { id: 'navigate.replace', title: 'Replace', category: 'navigate', shortcut: 'Ctrl+H' },
  
  // Git operations
  { id: 'git.commit', title: 'Commit Changes', category: 'git', shortcut: 'Ctrl+Enter' },
  { id: 'git.stage', title: 'Stage Changes', category: 'git' },
  { id: 'git.push', title: 'Push', category: 'git' },
  { id: 'git.pull', title: 'Pull', category: 'git' },
  
  // Terminal
  { id: 'terminal.new', title: 'New Terminal', category: 'terminal', shortcut: 'Ctrl+Shift+\\`' },
  { id: 'terminal.split', title: 'Split Terminal', category: 'terminal' },
  
  // AI Assistant
  { id: 'ai.chat', title: 'Chat with AI', category: 'ai' },
  { id: 'ai.explain', title: 'Explain Code', category: 'ai' },
  { id: 'ai.generate', title: 'Generate Code', category: 'ai' },
];

export const CommandPalette: React.FC<{
  open: boolean;
  setOpen: (open: boolean) => void;
  onSelect: (commandId: string) => void;
}> = ({ open, setOpen, onSelect }) => {
  const { searchQuery, setSearchQuery } = useStore();
  
  const [filteredCommands, setFilteredCommands] = useState<Command[]>(SUGGESTED_COMMANDS);
  const [inputValue, setInputValue] = useState<string>('');
  const [isTyping, setIsTyping] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Filter commands based on search query
  useEffect(() => {
    const query = searchQuery.toLowerCase();
    if (!query) {
      setFilteredCommands(SUGGESTED_COMMANDS);
      setInputValue('');
      return;
    }
    
    const results = SUGGESTED_COMMANDS.filter((cmd) => 
      cmd.title.toLowerCase().includes(query) || 
      cmd.id.toLowerCase().includes(query) ||
      (cmd.description && cmd.description.toLowerCase().includes(query))
    );
    setFilteredCommands(results);
  }, [searchQuery]);

  // Handle command selection
  const handleSelect = (command: Command) => {
    setInputValue('');
    setSearchQuery('');
    setFilteredCommands(SUGGESTED_COMMANDS);
    setIsTyping(false);
    onSelect(command.id);
  };

  // Escape to close
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div className="command-palette-overlay" 
         onClick={(e) => e.target === event.currentTarget && setOpen(false)}
         style={{ display: open ? 'block' : 'none' }}>
      <div className="command-palette-container">
        <div className="command-palette-header">
          <span>Command Palette (Ctrl+Shift+P)</span>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close Command Palette"
            style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
        
        <div className="command-palette-search">
          <input
            ref={inputRef}
            type="text"
            placeholder="Type command or press Ctrl+Shift+P"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setOpen(false);
              }
              if (e.key === 'Enter') {
                // Execute selected command
                if (filteredCommands.length > 0) {
                  const cmd = filteredCommands[0];
                  onSelect(cmd.id);
                }
                setOpen(false);
              }
            }}
            defaultValue={searchQuery}
            onInput={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
        </div>
        
        {filteredCommands.length > 0 && (
          <div className="command-palette-results">
            {filteredCommands.slice(0, 15).map((cmd) => (
              <div
                key={cmd.id}
                className="command-palette-item"
                onClick={() => onSelect(cmd)}
                style={{
                  cursor: 'pointer',
                  padding: '8px 12px',
                  margin: '2px 0',
                  borderRadius: '4px',
                  background: inputValue === cmd.id.toLowerCase() ? 'rgba(0, 123, 255, 0.1)' : 'transparent',
                  transition: 'background 0.2s',
                }}
                style={{ whiteSpace: 'nowrap' }}
                onMouseOver={() => {/* highlight */}}
                style={{ userSelect: 'none' }}
              >
                <span className="command-shortcut" style={{ marginLeft: 'auto', color: 'var(--muted-foreground)', fontSize: '0.8em' }}>
                  {cmd.shortcut || ''}
                </span>
                <span>{cmd.title}</span>
                {cmd.description && <span className="command-desc">{cmd.description}</span>}
              </div>
            ))}
          </div>
        )}
        
        {filteredCommands.length === 0 && inputValue.length > 0 && (
          <div className="command-palette-no-results">
            No commands found. Try a different search.
          </div>
        )}
      </div>
    </div>
  );
};

export default CommandPalette;