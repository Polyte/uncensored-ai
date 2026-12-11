import React from 'react';
import { useStore } from '../stores';

export const StatusBar: React.FC = () => {
  const {
    workspace,
    chatMessages,
    isChatLoading,
    chatError,
    theme,
    error,
  } = useStore();

  const [notifications, setNotifications] = React.useState<Array<{
    id: string;
    message: string;
    type: 'info' | 'success' | 'error' | 'warning';
    timestamp: number;
  }>>([]);

  // Add a notification
  const addNotification = (message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
    const id = `notify-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setNotifications((prev) => [
      ...prev,
      { id, message, type, timestamp: Date.now() },
    ]);
    // Auto-remove after 5 seconds
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  };

  return (
    <footer className="status-bar">
      {/* Left: Workspace info */}
      <div className="status-bar-left">
        {/* Current file / workspace */}
        {workspace.rootPath && (
          <div className="status-bar-item">
            <span>{workspace.rootPath.split('/').pop() || 'Zeu IDE'}</span>
          </div>
        )}
        
        {/* Git status */}
        {workspace.rootPath && (
          <div className="status-bar-item git-status">
            <span>🌿 master</span>
          </div>
        )}
      </div>

      {/* Center: Status indicators */}
      <div className="status-bar-center">
        {/* Caps Lock indicator */}
        <div className="status-bar-item caps-indicator" title="Caps Lock">
          {/* Would show Caps Lock state */}
        </div>
        
        {/* Num Lock indicator */}
        <div className="status-bar-item num-indicator" title="Num Lock">
          {/* Would show Num Lock state */}
        </div>
      </div>

      {/* Right: Chat and notifications */}
      <div className="status-bar-right">
        {/* Chat indicator */}
        <div className="status-bar-item chat-indicator" 
             onClick={() => /* open chat */}
             title="Toggle AI Chat">
          {isChatLoading ? '🤖 Thinking' : '🤖 AI'}
        </div>
        
        {/* Error indicator */}
        {chatError && (
          <div className="status-bar-item error-indicator" title={chatError}>
            ⚠️
          </div>
        )}
        
        {/* Notification count */}
        {notifications.length > 0 && (
          <div className="status-bar-item notification-count">
            {notifications.length > 99 ? '99+' : notifications.length}
          </div>
        )}
      </div>
    </footer>
  );
};