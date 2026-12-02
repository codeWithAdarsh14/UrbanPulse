/**
 * NotificationContext
 * Provides persisted notifications from MongoDB, real-time Socket.IO updates,
 * unread count tracking, and read/mark-all-read synchronization across the app.
 */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { getAuthToken } from '../services/authService';
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/notificationService';
import { fetchNotificationHistory } from '../services/notificationHistoryService';
import {
  connectNotificationSocket,
  disconnectNotificationSocket,
} from '../services/socketService';

const NotificationContext = createContext(null);

function normalizeId(item) {
  return String(item?._id || item?.id || '');
}

function sortNewestFirst(items) {
  return [...items].sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });
}

export function NotificationProvider({ user, onIncomingNotification, children }) {
  const [notifications, setNotifications] = useState([]);
  const [history, setHistory] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

  const knownIdsRef = useRef(new Set());
  const onIncomingRef = useRef(onIncomingNotification);
  useEffect(() => {
    onIncomingRef.current = onIncomingNotification;
  }, [onIncomingNotification]);

  const userId = user?._id || user?.id || null;

  const refreshNotifications = useCallback(async () => {
    const token = getAuthToken();
    if (!token || !userId) {
      knownIdsRef.current = new Set();
      setNotifications([]);
      setHistory([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    setHistoryLoading(true);
    try {
      const [notifRes, historyRes] = await Promise.all([
        fetchNotifications({ page: 1, limit: 50 }),
        fetchNotificationHistory({ limit: 30 }).catch(() => ({ history: [] })),
      ]);

      const sorted = sortNewestFirst(notifRes.notifications || []);
      knownIdsRef.current = new Set(sorted.map(normalizeId).filter(Boolean));
      setNotifications(sorted);
      setHistory(sortNewestFirst(historyRes.history || []));
      setUnreadCount(
        typeof notifRes.unreadCount === 'number'
          ? notifRes.unreadCount
          : sorted.filter((n) => !n.read).length
      );
    } catch (err) {
      console.warn('Unable to load persisted notifications:', err?.message || err);
    } finally {
      setLoading(false);
      setHistoryLoading(false);
    }
  }, [userId]);

  // Load initial notifications and attach Socket.IO listener when user logs in
  useEffect(() => {
    const token = getAuthToken();
    if (!userId || !token) {
      knownIdsRef.current = new Set();
      setNotifications([]);
      setUnreadCount(0);
      setSocketConnected(false);
      disconnectNotificationSocket();
      return;
    }

    refreshNotifications();

    const socket = connectNotificationSocket(token);
    if (!socket) return;

    const handleConnect = () => {
      setSocketConnected(true);
      refreshNotifications();
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleNewNotification = (incoming) => {
      if (!incoming) return;
      const incomingId = normalizeId(incoming);
      if (!incomingId || knownIdsRef.current.has(incomingId)) {
        return;
      }

      knownIdsRef.current.add(incomingId);

      setNotifications((prev) => {
        if (prev.some((n) => normalizeId(n) === incomingId)) {
          return prev;
        }
        return sortNewestFirst([incoming, ...prev]);
      });

      if (!incoming.read) {
        setUnreadCount((prev) => prev + 1);
      }

      if (typeof onIncomingRef.current === 'function') {
        onIncomingRef.current(incoming);
      }
    };

    const handleNotificationRead = ({ notificationId, unreadCount: serverUnread }) => {
      if (!notificationId) return;
      setNotifications((prev) =>
        prev.map((n) => (normalizeId(n) === String(notificationId) ? { ...n, read: true } : n))
      );
      if (typeof serverUnread === 'number') {
        setUnreadCount(serverUnread);
      }
    };

    const handleNotificationReadAll = () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('notification:new', handleNewNotification);
    socket.on('notification:read', handleNotificationRead);
    socket.on('notification:read-all', handleNotificationReadAll);

    if (socket.connected) {
      setSocketConnected(true);
    }

    // Fallback periodic sync if Socket.IO is temporarily disconnected
    const fallbackTimer = setInterval(() => {
      if (!socket.connected) {
        refreshNotifications();
      }
    }, 20000);

    return () => {
      clearInterval(fallbackTimer);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('notification:new', handleNewNotification);
      socket.off('notification:read', handleNotificationRead);
      socket.off('notification:read-all', handleNotificationReadAll);
    };
  }, [userId, refreshNotifications]);

  const markAsRead = useCallback(async (notificationId) => {
    const idStr = String(notificationId || '');
    if (!idStr) return;

    // Optimistic update outside updater side-effects
    setNotifications((prev) =>
      prev.map((n) => (normalizeId(n) === idStr ? { ...n, read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      const res = await markNotificationRead(idStr);
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch (err) {
      console.warn('Failed to persist notification read status:', err?.message || err);
      refreshNotifications();
    }
  }, [refreshNotifications]);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);

    try {
      await markAllNotificationsRead();
    } catch (err) {
      console.warn('Failed to mark all notifications as read:', err?.message || err);
      refreshNotifications();
    }
  }, [refreshNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        history,
        unreadCount,
        loading,
        historyLoading,
        socketConnected,
        markAsRead,
        markAllAsRead,
        refreshNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return ctx;
}
