import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNotifications } from '../../context/NotificationContext';
import NotificationHistoryList from './NotificationHistoryList';
import './NotificationPopUp.css';

function formatRelativeTime(dateInput) {
  if (!dateInput) return 'just now';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'recently';

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTypeMeta(type) {
  switch (type) {
    case 'EVENT_CREATED':
      return { label: 'Event Created', styleKey: 'success-event', kind: 'event' };
    case 'NEW_EVENT':
      return { label: 'New Event', styleKey: 'event', kind: 'event' };
    case 'ISSUE_REPORTED':
      return { label: 'Issue Submitted', styleKey: 'success-issue', kind: 'incident' };
    case 'NEW_ISSUE':
    default:
      return { label: 'New Issue', styleKey: 'incident', kind: 'incident' };
  }
}

/**
 * NotificationPopUp Component — TopBar Notification Bell & Popover System
 * Renders persisted per-user notifications from MongoDB via NotificationContext
 * with real-time Socket.IO updates, unread count badge, read/unread distinction,
 * mark-as-read actions, and deep navigation to events/issues.
 */
export default function NotificationPopUp({
  onOpenSettings,
  onNavigateToNotification,
  reopenSignal = 0,
}) {
  const {
    notifications,
    history,
    unreadCount,
    loading,
    historyLoading,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'unread' | 'history'
  const notifRef = useRef(null);

  // Deduplicate historical activity against live notifications already displayed above
  const historicalRecordsOnly = useMemo(() => {
    const existingKeys = new Set(
      notifications.map((n) => `${n.entityType}:${String(n.relatedId)}`)
    );
    return (history || []).filter(
      (item) => item.isHistoricalRecord && !existingKeys.has(`${item.entityType}:${String(item.relatedId)}`)
    );
  }, [notifications, history]);

  // Combined History tab items: user's read notifications + past civic events & issues
  const fullHistoryItems = useMemo(() => {
    const readUserNotifs = notifications.filter((n) => Boolean(n.read));
    const existingIds = new Set(readUserNotifs.map((n) => String(n._id || n.id)));
    const extraHistory = (history || []).filter((h) => !existingIds.has(String(h._id || h.id)));
    return [...readUserNotifs, ...extraHistory].sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });
  }, [notifications, history]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  // Re-open notification drawer when returning from issue details
  useEffect(() => {
    if (reopenSignal > 0) {
      setIsOpen(true);
      refreshNotifications();
    }
  }, [reopenSignal, refreshNotifications]);

  // Click outside to dismiss popover
  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleToggleOpen = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      refreshNotifications();
    }
  };

  const handleNotificationClick = async (notif) => {
    const notifId = notif._id || notif.id;
    if (!notif.read && notifId) {
      await markAsRead(notifId);
    }
    setIsOpen(false);
    if (onNavigateToNotification) {
      onNavigateToNotification(notif);
    }
  };

  const handleMarkSingleRead = (e, notifId) => {
    e.stopPropagation();
    if (notifId) {
      markAsRead(notifId);
    }
  };

  const displayCount = unreadCount > 99 ? '99+' : unreadCount;

  return (
    <div className="up-notification-popup-wrap" ref={notifRef}>
      {/* Bell Button */}
      <button
        type="button"
        className={`up-notification-popup-bell ${isOpen ? 'active' : ''}`}
        title="Notifications"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        onClick={handleToggleOpen}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {unreadCount > 0 && (
          <span className="up-notification-popup-count" aria-label={`${unreadCount} unread notifications`}>
            <span className="up-notification-popup-ping" />
            <span className="up-notification-popup-count-num">{displayCount}</span>
          </span>
        )}
      </button>

      {/* Pop-up Dropdown Card */}
      {isOpen && (
        <div className="up-notification-popup-card" role="dialog" aria-label="Notifications Panel">
          {/* Header */}
          <div className="up-notif-pop-header">
            <div className="up-notif-pop-title-area">
              <span className="up-notif-pop-title">Notifications</span>
              {unreadCount > 0 && (
                <span className="up-notif-pop-badge">{unreadCount} Unread</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="up-notif-pop-mark-read"
                onClick={markAllAsRead}
              >
                Mark all as read
              </button>
            )}
          </div>

          {/* Filter Tabs: All / Unread / History */}
          <div className="up-notif-pop-tabs" role="tablist" aria-label="Notification filters">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              className={`up-notif-pop-tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              All ({notifications.length + historicalRecordsOnly.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'unread'}
              className={`up-notif-pop-tab ${activeTab === 'unread' ? 'active' : ''}`}
              onClick={() => setActiveTab('unread')}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              className={`up-notif-pop-tab ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => setActiveTab('history')}
            >
              History ({fullHistoryItems.length})
            </button>
          </div>

          {/* Notification Items List */}
          <div className="up-notif-pop-list">
            {activeTab === 'history' ? (
              fullHistoryItems.length === 0 && !historyLoading ? (
                <div className="up-notif-pop-empty">
                  No past notification history recorded yet.
                </div>
              ) : (
                <NotificationHistoryList
                  items={fullHistoryItems}
                  loading={historyLoading}
                  onSelectItem={handleNotificationClick}
                  showSectionHeader={false}
                />
              )
            ) : activeTab === 'unread' && unreadNotifications.length === 0 ? (
              <div className="up-notif-pop-empty">
                <div style={{ marginBottom: '8px' }}>You are all caught up!</div>
                <button
                  type="button"
                  className="up-notif-pop-mark-read"
                  onClick={() => setActiveTab('history')}
                >
                  View Notification History →
                </button>
              </div>
            ) : loading && notifications.length === 0 && historicalRecordsOnly.length === 0 ? (
              <div className="up-notif-pop-empty">
                Loading notifications...
              </div>
            ) : notifications.length === 0 && historicalRecordsOnly.length === 0 ? (
              <div className="up-notif-pop-empty">
                No notifications yet. New events and civic issues will appear here in real time.
              </div>
            ) : (
              <>
                {(activeTab === 'unread' ? unreadNotifications : notifications).map((notif) => {
                  const notifId = notif._id || notif.id;
                  const meta = getTypeMeta(notif.type);
                  const isUnread = !notif.read;

                  return (
                    <div
                      key={notifId}
                      className={`up-notif-pop-item ${isUnread ? 'unread' : 'read'}`}
                      onClick={() => handleNotificationClick(notif)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleNotificationClick(notif);
                        }
                      }}
                    >
                      <div className={`up-notif-pop-icon up-notif-pop-icon--${meta.styleKey}`}>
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
                          <span className={`up-notif-pop-type-chip up-notif-pop-type-chip--${meta.styleKey}`}>
                            {meta.label}
                          </span>
                          <span className="up-notif-pop-time">{formatRelativeTime(notif.createdAt)}</span>
                        </div>
                        <div className="up-notif-pop-heading">{notif.title}</div>
                        <div className="up-notif-pop-desc">{notif.message}</div>
                        <div className="up-notif-pop-actions-row">
                          <span className="up-notif-pop-action-link">
                            {notif.actionLabel || (meta.kind === 'event' ? 'View Event' : 'View Issue')} →
                          </span>
                          {isUnread && (
                            <button
                              type="button"
                              className="up-notif-pop-single-read"
                              onClick={(e) => handleMarkSingleRead(e, notifId)}
                              title="Mark as read"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {activeTab === 'all' && (
                  <NotificationHistoryList
                    items={historicalRecordsOnly}
                    loading={historyLoading}
                    onSelectItem={handleNotificationClick}
                    showSectionHeader={true}
                  />
                )}
              </>
            )}
          </div>

          {/* Footer with settings shortcut & close */}
          <div className="up-notif-pop-footer">
            {onOpenSettings && (
              <button
                type="button"
                className="up-notif-pop-config-btn"
                onClick={() => {
                  setIsOpen(false);
                  onOpenSettings();
                }}
              >
                Alert Settings
              </button>
            )}
            <button
              type="button"
              className="up-notif-pop-close-btn"
              onClick={() => setIsOpen(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
