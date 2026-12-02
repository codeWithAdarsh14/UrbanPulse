import React from 'react';
import './NotificationHistoryList.css';

function formatHistoryTime(dateInput) {
  if (!dateInput) return 'earlier';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'earlier';

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getHistoryMeta(item) {
  if (item.entityType === 'event' || item.type === 'NEW_EVENT' || item.type === 'EVENT_CREATED') {
    return {
      kind: 'event',
      chip: item.isHistoricalRecord ? 'History • Event' : 'Read • Event',
    };
  }
  return {
    kind: 'issue',
    chip: item.isHistoricalRecord ? 'History • Issue' : 'Read • Issue',
  };
}

/**
 * NotificationHistoryList
 * Renders older / read notifications and historical civic activity from MongoDB
 * so the notification panel always displays meaningful activity.
 */
export default function NotificationHistoryList({
  items = [],
  loading = false,
  onSelectItem,
  showSectionHeader = true,
}) {
  if (loading && items.length === 0) {
    return (
      <div className="up-notif-hist-loading">
        Loading notification history...
      </div>
    );
  }

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="up-notif-hist-section">
      {showSectionHeader && (
        <div className="up-notif-hist-divider">
          <span>Notification History</span>
          <span className="up-notif-hist-count">{items.length}</span>
        </div>
      )}

      {items.map((item) => {
        const itemId = item._id || item.id;
        const meta = getHistoryMeta(item);

        return (
          <div
            key={itemId}
            className="up-notif-pop-item read up-notif-hist-item"
            onClick={() => onSelectItem && onSelectItem(item)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (onSelectItem) onSelectItem(item);
              }
            }}
          >
            <div className={`up-notif-pop-icon up-notif-pop-icon--${meta.kind === 'event' ? 'event' : 'incident'}`}>
              {meta.kind === 'event' ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              )}
            </div>

            <div className="up-notif-pop-content">
              <div className="up-notif-pop-meta-top">
                <span className="up-notif-hist-chip">{meta.chip}</span>
                <span className="up-notif-pop-time">{formatHistoryTime(item.createdAt)}</span>
              </div>
              <div className="up-notif-pop-heading">{item.title}</div>
              <div className="up-notif-pop-desc">{item.message}</div>
              <div className="up-notif-pop-actions-row">
                <span className="up-notif-pop-action-link">
                  {item.actionLabel || (meta.kind === 'event' ? 'View Event' : 'View Issue')} →
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
