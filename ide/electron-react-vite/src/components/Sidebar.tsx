import React, { useEffect } from 'react';
import { useStore } from '../stores';
import { useZeu } from '../hooks/useZeu';

export const Sidebar: React.FC<{
  open: boolean;
  setOpen: (open: boolean) => void;
  theme: 'light' | 'dark' | 'high-contrast';
  isDark: boolean;
}> = ({ open, setOpen, theme, isDark }) => {
  const themeClass = isDark ? 'dark' : 'light';
  const { sidebarOpen, setSidebarOpen } = useStore();
  
  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
    setOpen(!open);
  };

  return (
    <aside className={`sidebar sidebar-${themeClass}`}>
      <div className="sidebar-header">
        <h2>Zeu IDE</h2>
        <button
          className="sidebar-toggle"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
          style={{
            position: 'absolute',
            right: 8,
            top: 8,
            background: 'none',
            border: 'none',
            color: 'var(--muted-foreground)',
            cursor: 'pointer',
            padding: 4,
            borderRadius: 4,
          }}
        >
          ≡
        </button>
        <button
          className="sidebar-close"
          onClick={() => setOpen(false)}
          aria-label="Close sidebar"
          style={{
            position: 'absolute',
            right: 40,
            top: 8,
            background: 'none',
            border: 'none',
            color: 'var(--muted-foreground)',
            cursor: 'pointer',
            padding: 4,
            borderRadius: 4,
          }}
        >
          ✕
        </button>
      </div>
      
      <div className="sidebar-content">
        {/* Quick Access */}
        <div className="sidebar-quick-access">
          <h3>Quick Access</h3>
          <div className="quick-access-items">
            {/* Recent folders and files would go here */}
            <div className="quick-access-item" onClick={() => console.log('Open recent')}>
              Recent
            </div>
            <div className="quick-access-item" onClick={() => console.log('New file')}>
              New File
            </div>
          </div>
        </div>
        
        {/* File Explorer */}
        <div className="file-explorer">
          <h3>Explorer</h3>
          <div className="explorer-toolbar">
            <button className="toolbar-btn" onClick={() => console.log('New file')}>+ New</button>
            <button className="toolbar-btn" onClick={() => console.log('New folder')}>+ Folder</button>
          </div>
          <div className="explorer-list">
            {/* File list would be rendered here */}
            <div className="file-item" onClick={() => console.log('Open file')}>
              <span className="file-icon">📄</span>
              <span className="file-name">package.json</span>
            </div>
            <div className="file-item" onClick={() => console.log('Open folder')}>
              <span className="file-icon">📁</span>
              <span className="file-name">src</span>
            </div>
          </div>
        </div>
        
        {/* Search within workspace */}
        <div className="workspace-search">
          <h3>Search</h3>
          <div className="search-box">
            <input
              type="text"
              placeholder="Search in workspace"
              onChange={(e) => console.log('Search:', e.target.value)}
              style={{ width: '100%', padding: '6px', borderRadius: 4, marginBottom: '4px' }}
            />
            <button className="search-btn" style={{ padding: '6px 12px' }}>Search</button>
          </div>
        </div>
      </div>
      
      {/* Sidebar footer */}
      <div className="sidebar-footer">
        <small>Zeu Electron IDE {process.env.npm_version || '0.1.0'}</small>
      </div>
    </aside>
  );
};

export default Sidebar;