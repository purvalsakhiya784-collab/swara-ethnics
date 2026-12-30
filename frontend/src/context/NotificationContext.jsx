import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { io } from 'socket.io-client';
import api, { isJwtExpired } from '../utils/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const NotificationContext = createContext(null);

const resolveSocketUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || '';
  if (/^https?:\/\//i.test(apiUrl)) {
    return apiUrl.replace(/\/api\/?$/i, '');
  }
  return undefined;
};

export const formatUnreadBadge = (count) => {
  const num = Number(count) || 0;
  if (num <= 0) return '';
  if (num > 99) return '99+';
  return String(num);
};

export function NotificationProvider({ children }) {
  const { user, isAuthenticated, isAdmin, sessionReady } = useAuth();
  const { showToast } = useToast();

  const [unreadCount, setUnreadCount] = useState(0);
  const [customerNotifications, setCustomerNotifications] = useState([]);
  const [customerUnreadCount, setCustomerUnreadCount] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [latestOrderUpdate, setLatestOrderUpdate] = useState(null);
  const [latestAdminNotification, setLatestAdminNotification] = useState(null);
  const [lastCustomerSyncAt, setLastCustomerSyncAt] = useState(0);
  const [reconnectTick, setReconnectTick] = useState(0);

  const socketRef = useRef(null);
  const seenEventsRef = useRef(new Set());
  const bfcacheDisconnectedRef = useRef(false);

  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated || !isAdmin || !sessionReady || !user?.token || isJwtExpired(user.token)) {
      setUnreadCount(0);
      return 0;
    }
    try {
      const { data } = await api.get('/admin/notifications/unread-count');
      const count = Number(data?.unreadCount) || 0;
      setUnreadCount(count);
      return count;
    } catch {
      return null;
    }
  }, [isAuthenticated, isAdmin, sessionReady, user?.token]);

  const fetchCustomerNotifications = useCallback(
    async ({ limit = 10, throwOnError = false } = {}) => {
      if (!isAuthenticated || isAdmin || !sessionReady || !user?.token || isJwtExpired(user.token)) {
        setCustomerNotifications([]);
        setCustomerUnreadCount(0);
        return [];
      }
      try {
        const { data } = await api.get('/notifications', { params: { limit } });
        const list = Array.isArray(data?.notifications) ? data.notifications : [];
        setCustomerNotifications(list);
        if (typeof data?.unreadCount === 'number') {
          setCustomerUnreadCount(data.unreadCount);
        }
        return list;
      } catch (err) {
        if (throwOnError) throw err;
        return [];
      }
    },
    [isAuthenticated, isAdmin, sessionReady, user?.token]
  );

  const fetchCustomerUnreadCount = useCallback(async () => {
    if (!isAuthenticated || isAdmin || !sessionReady || !user?.token || isJwtExpired(user.token)) {
      setCustomerUnreadCount(0);
      return 0;
    }
    try {
      const { data } = await api.get('/notifications/unread-count');
      const count = Number(data?.unreadCount) || 0;
      setCustomerUnreadCount(count);
      return count;
    } catch {
      return null;
    }
  }, [isAuthenticated, isAdmin, sessionReady, user?.token]);

  const markCustomerNotificationRead = useCallback(
    async (notificationId) => {
      if (!isAuthenticated || isAdmin || !notificationId) return;
      try {
        const { data } = await api.patch(`/notifications/${notificationId}/read`);
        setCustomerNotifications((prev) =>
          prev.map((n) => (n._id === notificationId ? { ...n, isRead: true } : n))
        );
        if (typeof data?.unreadCount === 'number') {
          setCustomerUnreadCount(data.unreadCount);
        }
      } catch {
        // ignore transient error
      }
    },
    [isAuthenticated, isAdmin]
  );

  const markAllCustomerNotificationsRead = useCallback(async () => {
    if (!isAuthenticated || isAdmin) return;
    try {
      await api.patch('/notifications/read-all');
      setCustomerNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setCustomerUnreadCount(0);
    } catch {
      // ignore transient error
    }
  }, [isAuthenticated, isAdmin]);

  const deleteCustomerNotification = useCallback(
    async (notificationId) => {
      if (!isAuthenticated || isAdmin || !notificationId) return;
      try {
        const { data } = await api.delete(`/notifications/${notificationId}`);
        setCustomerNotifications((prev) => prev.filter((n) => n._id !== notificationId));
        if (typeof data?.unreadCount === 'number') {
          setCustomerUnreadCount(data.unreadCount);
        }
      } catch {
        // ignore transient error
      }
    },
    [isAuthenticated, isAdmin]
  );

  const deleteReadCustomerNotifications = useCallback(async () => {
    if (!isAuthenticated || isAdmin) return;
    try {
      await api.delete('/notifications/read');
      setCustomerNotifications((prev) => prev.filter((n) => !n.isRead));
    } catch {
      // ignore transient error
    }
  }, [isAuthenticated, isAdmin]);

  const markNotificationRead = useCallback(
    async (notificationId) => {
      if (!isAuthenticated || !isAdmin || !notificationId) return;
      try {
        const { data } = await api.put(`/admin/notifications/${notificationId}/read`);
        if (typeof data?.unreadCount === 'number') {
          setUnreadCount(data.unreadCount);
        }
      } catch {
        // ignore transient error
      }
    },
    [isAuthenticated, isAdmin]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!isAuthenticated || !isAdmin) return;
    try {
      const { data } = await api.put('/admin/notifications/read-all');
      setUnreadCount(Number(data?.unreadCount) || 0);
    } catch {
      // ignore transient error
    }
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    if (!sessionReady) return undefined;

    if (!isAuthenticated || !user?.token || isJwtExpired(user.token)) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      bfcacheDisconnectedRef.current = false;
      setSocketConnected(false);
      setUnreadCount(0);
      setCustomerNotifications([]);
      setCustomerUnreadCount(0);
      setLatestOrderUpdate(null);
      setLatestAdminNotification(null);
      return undefined;
    }

    if (isAdmin) {
      fetchUnreadCount();
    } else {
      fetchCustomerNotifications({ limit: 8 });
    }

    const socketUrl = resolveSocketUrl();
    const socket = io(socketUrl, {
      auth: { token: user.token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    const handleConnect = () => {
      bfcacheDisconnectedRef.current = false;
      setSocketConnected(true);
      setReconnectTick((t) => t + 1);
      if (isAdmin) {
        fetchUnreadCount();
      } else {
        fetchCustomerUnreadCount();
      }
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleConnectError = (err) => {
      setSocketConnected(false);
      const msg = String(err?.message || '');
      if (
        /Authentication required|Invalid authentication token|Session expired|Account not found or inactive/i.test(
          msg
        )
      ) {
        socket.disconnect();
        sessionStorage.removeItem('rangoli_auth');
        localStorage.removeItem('rangoli_auth');
        window.dispatchEvent(new CustomEvent('swara:auth-unauthorized'));
      }
    };

    const handleAdminNotification = (payload) => {
      if (!isAdmin) return;
      const notif = payload?.notification;
      const key = notif?.eventKey || notif?._id || `${Date.now()}`;
      if (seenEventsRef.current.has(`admin:${key}`)) return;
      seenEventsRef.current.add(`admin:${key}`);
      if (seenEventsRef.current.size > 200) {
        seenEventsRef.current.clear();
      }

      setUnreadCount((c) => c + 1);
      setLatestAdminNotification(notif || { timestamp: Date.now() });
      if (notif?.title) {
        showToast(notif.title, 'info');
      }
    };

    const handleAdminCustomerUpdated = () => {
      if (!isAdmin) return;
      setLastCustomerSyncAt(Date.now());
    };

    const handleOrderStatusUpdated = (payload) => {
      const updatedOrder = payload?.order;
      if (!updatedOrder?._id) return;

      const dedupeKey = `order:${updatedOrder._id}:${updatedOrder.orderStatus}:${updatedOrder.updatedAt || ''}`;
      if (seenEventsRef.current.has(dedupeKey)) return;
      seenEventsRef.current.add(dedupeKey);
      if (seenEventsRef.current.size > 200) {
        seenEventsRef.current.clear();
      }

      setLatestOrderUpdate({ order: updatedOrder, receivedAt: Date.now() });
      showToast(
        `Order ${updatedOrder.orderId} is now ${updatedOrder.orderStatus}`,
        'info'
      );
    };

    const handleCustomerNotification = (payload) => {
      if (isAdmin) return;
      const notif = payload?.notification;
      if (!notif?._id) return;
      const key = `cust:${notif._id}`;
      if (seenEventsRef.current.has(key)) return;
      seenEventsRef.current.add(key);
      if (seenEventsRef.current.size > 200) {
        seenEventsRef.current.clear();
      }
      setCustomerNotifications((prev) => [notif, ...prev].slice(0, 20));
      setCustomerUnreadCount((c) => c + 1);
      if (notif.title) {
        showToast(notif.title, 'info');
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('admin:notification', handleAdminNotification);
    socket.on('admin:customerUpdated', handleAdminCustomerUpdated);
    socket.on('order:statusUpdated', handleOrderStatusUpdated);
    socket.on('customer:notification', handleCustomerNotification);

    const handlePageHide = () => {
      if (socketRef.current) {
        bfcacheDisconnectedRef.current = true;
        socketRef.current.disconnect();
      }
    };

    const handlePageShow = (event) => {
      if (event?.persisted || bfcacheDisconnectedRef.current) {
        bfcacheDisconnectedRef.current = false;
        if (
          socketRef.current &&
          !socketRef.current.connected &&
          !isJwtExpired(user.token)
        ) {
          socketRef.current.connect();
        }
        if (isAdmin) {
          fetchUnreadCount();
        }
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('admin:notification', handleAdminNotification);
      socket.off('admin:customerUpdated', handleAdminCustomerUpdated);
      socket.off('order:statusUpdated', handleOrderStatusUpdated);
      socket.off('customer:notification', handleCustomerNotification);
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [
    sessionReady,
    isAuthenticated,
    isAdmin,
    user?.token,
    fetchUnreadCount,
    fetchCustomerNotifications,
    fetchCustomerUnreadCount,
    showToast,
  ]);

  // Fallback polling ONLY when real-time socket is unavailable
  useEffect(() => {
    if (!sessionReady || !isAuthenticated || socketConnected) return undefined;
    const interval = setInterval(() => {
      if (isAdmin) {
        fetchUnreadCount();
      } else {
        fetchCustomerUnreadCount();
        setReconnectTick((t) => t + 1);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [
    sessionReady,
    isAuthenticated,
    isAdmin,
    socketConnected,
    fetchUnreadCount,
    fetchCustomerUnreadCount,
  ]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        unreadBadge: formatUnreadBadge(unreadCount),
        customerNotifications,
        customerUnreadCount,
        customerUnreadBadge: formatUnreadBadge(customerUnreadCount),
        socketConnected,
        reconnectTick,
        latestOrderUpdate,
        latestAdminNotification,
        lastCustomerSyncAt,
        fetchUnreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        setUnreadCount,
        fetchCustomerNotifications,
        markCustomerNotificationRead,
        markAllCustomerNotificationsRead,
        deleteCustomerNotification,
        deleteReadCustomerNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return ctx;
}
