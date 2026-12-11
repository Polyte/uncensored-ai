import React from 'react';
import { useStore } from '../stores';

export const ThemeToggle: React.FC<{
  theme: 'light' | 'dark' | 'high-contrast';
  setTheme: (mode: 'light' | 'dark' | 'high-contrast') => void;
  isDark: boolean;
}> = ({ theme, setTheme, isDark }) => {
  const handleClick = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    // Persist preference
    localStorage.setItem('zeu-ide-theme', newTheme);
  };

  return (
    <button
      className="theme-toggle"
      onClick={handleClick}
      aria-label="Toggle theme"
      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      style={{
        padding: '6px 12px',
        border: '1px solid var(--border)',
        borderRadius: '4px',
        background: 'transparent',
        color: 'var(--muted-foreground)',
        cursor: 'pointer',
        fontSize: '0.85em',
        transition: 'color 0.2s, background 0.2s',
      }}
    >
      {theme === 'dark' ? '☀' : '🌙'}
    </button>
  );
};

export default ThemeToggle;