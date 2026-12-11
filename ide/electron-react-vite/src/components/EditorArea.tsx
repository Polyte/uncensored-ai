import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../stores';
import { useZeu } from '../hooks/useZeu';

// Import Monaco Editor CSS and initialize
import 'monaco-editor/css/monaco.css';

interface EditorProps {
  theme: 'light' | 'dark' | 'high-contrast';
  isDark: boolean;
  onCopy?: () => void;
  onPaste?: () => void;
}

export const EditorArea: React.FC<EditorProps> = ({ theme, isDark, onCopy, onPaste }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [editorValue, setEditorValue] = useState<string>('# Zeu Electron IDE\n\n// Welcome to your new IDE!\n// Start by opening a folder or creating a new file.\n\n// Supported languages:\n// - JavaScript\n// - TypeScript\n// - Python\n// - HTML\n// - CSS\n// - JSON\n\n// Quick start:\n// 1. Open a folder: Ctrl+Shift+P → File: Open Folder\n// 2. Create a new file: Ctrl+N\n// 3. Start coding!\n// 4. Use Ctrl+Shift+P for the Command Palette\n// 5. Ctrl+` to open the integrated terminal');

  // Initialize Monaco Editor on mount
  useEffect(() => {
    if (!window.monaco) return;

    const editor = window.monaco.editor.create(editorRef.current!, {
      value: editorValue,
      language: 'typescript',
      theme: isDark ? 'vs-dark' : 'vs',
      automaticLayout: true,
      fontSize: 14,
      fontFamily: 'SF Mono, Menlo, Monaco, monospace',
      minimap: {
        enabled: true,
        scale: 'auto',
      },
      formatOnType: true,
      automaticBrackets: true,
      roundedSelection: true,
      cursorSmoothCaretAnimation: true,
      cursorSmoothAnimation: 50,
      scrollBeyondLastLine: false,
      parameter: true,
      renameOnType: true,
      selectOnLineMajor: true,
      wordBasedSuggestions: true,
      suggestOnTriggerCharacters: true,
      detectIndentation: true,
      overnight: false,
    });

    // Handle window resize
    window.addEventListener('resize', () => {
      editor?.layout();
    });

    return () => {
      window.removeEventListener('resize', () => editor?.layout());
    };
  }, [isDark]);

  // Connect to Zustand store for file operations
  const { openFiles, setOpenFile, closeFile } = useStore();

  // Read-only mode for now - will be expanded in later stages
  // The editor is connected to the store for future two-way binding

  return (
    <div className="editor-area" style={{ height: '100%', width: '100%' }}>
      {/* Monaco Editor container will be rendered by useEffect */}
      <div ref={editorRef} style={{ height: '100%', width: '100%' }} />

      {/* Overlay for empty state */}
      {editorValue.trim() === '' && theme === 'dark' && (
        <div className="empty-editor-state">
          <span>New File</span>
          <p>Start by typing or open an existing file.</p>
        </div>
      )}
    </div>
  );
};

export default EditorArea;
