import React from 'react';
import { useStore } from '../stores';
import { useZeu } from '../hooks/useZeu';

interface ActivityItem {
  id: string;
  icon: string;
  title: string;
  description?: string;
  shortcut?: string;
  category: 'explorer' | 'search' | 'sourcecontrol' | 'debug' | 'extensions' | 'testing' | 'account' | 'settings';
  onSelect?: () => void;
}

const ACTIVITY_ITEMS: ActivityItem[] = [
  // Explorer
  {
    id: 'explorer',
    icon: 'folder',
    title: 'Explorer',
    description: 'Open folders and manage files',
    category: 'explorer',
    onSelect: () => console.log('Explorer selected'),
  },
  // Search
  {
    id: 'search',
    icon: 'search',
    title: 'Search',
    description: 'Search across all workspace files',
    category: 'search',
    onSelect: () => console.log('Search selected'),
  },
  // Source Control
  {
    id: 'sourcecontrol',
    icon: 'git-branch',
    title: 'Source Control',
    description: 'Git repository detection and version control',
    category: 'sourcecontrol',
    onSelect: () => console.log('Source Control selected'),
  },
  // Debug
  {
    id: 'debug',
    icon: 'bug',
    title: 'Run and Debug',
    description: 'Launch configurations and breakpoints',
    category: 'debug',
    onSelect: () => console.log('Debug selected'),
  },
  // Extensions
  {
    id: 'extensions',
    icon: 'extensions',
    title: 'Extensions',
    description: 'Browse installed extensions',
    category: 'extensions',
    onSelect: () => console.log('Extensions selected'),
  },
  // Testing
  {
    id: 'testing',
    icon: 'test-tube',
    title: 'Testing',
    description: 'Run and manage tests',
    category: 'testing',
    onSelect: () => console.log('Testing selected'),
  },
  // Account
  {
    id: 'account',
    icon: 'user',
    title: 'Account',
    description: 'User settings and preferences',
    category: 'account',
    onSelect: () => console.log('Account selected'),
  },
  // Settings
  {
    id: 'settings',
    icon: 'settings',
    title: 'Settings',
    description: 'Configure Zeu IDE appearance and behavior',
    category: 'settings',
    onSelect: () => console.log('Settings selected'),
  },
];

export const ActivityBar: React.FC<{
  onSelect: (id: string) => void;
  theme: 'light' | 'dark' | 'high-contrast';
  isDark: boolean;
}> = ({ onSelect, theme, isDark }) => {
  const themeClass = isDark ? 'dark' : 'light';

  const itemStyle = {
    cursor: 'pointer',
    padding: '8px 16px',
    margin: '2px 0',
    borderRadius: '2px',
    background: item.id === 'explorer' && isDark ? 'rgba(0, 0, 0, 0.1)' : 'transparent',
    transition: 'background 0.2s',
    whiteSpace: 'nowrap',
  };

  return (
    <aside className={`activity-bar activity-bar-${themeClass}`}>
      <div className="activity-bar-container">
        {ACTIVITY_ITEMS.map((item) => (
          <div
            key={item.id}
            className="activity-bar-item"
            onClick={() => onSelect?.(item.id)}
            style={itemStyle}
            title={item.title}
          >
            <span className="activity-icon" style={{ marginRight: '8px' }}>
              {item.icon}
            </span>
            <span>{item.title}</span>
            {item.shortcut && (
              <span className="activity-shortcut" style={{
                marginLeft: 'auto',
                color: 'var(--muted-foreground)',
                fontSize: '0.8em',
              }}>
                {item.shortcut}
              </span>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
};

export default ActivityBar;
