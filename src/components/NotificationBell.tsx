import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '@/lib/api';
import { useRealtime } from '@/lib/RealtimeContext';
import type { View } from '@/lib/DataContext';

export function NotificationBell({ onNavigate }: { onNavigate: (view: View) => void }) {
  const { socket, connected } = useRealtime();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const seenNotificationIds = useRef(new Set<string>());
  const liveNotificationRevision = useRef(0);

  useEffect(() => {
    const loadNotifications = () => {
      const revisionAtRequest = liveNotificationRevision.current;
      fetchNotifications()
      .then((result) => {
        result.notifications.forEach((notification) => seenNotificationIds.current.add(notification.id));
        setError(null);
        setNotifications((current) => {
          const byId = new Map(current.map((item) => [item.id, item]));
          for (const notification of result.notifications) byId.set(notification.id, notification);
          return [...byId.values()].sort((a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          ).slice(0, 100);
        });
        setUnreadCount((current) => liveNotificationRevision.current === revisionAtRequest
          ? result.unreadCount
          : Math.max(current, result.unreadCount));
      })
      .catch((cause: unknown) => {
        console.error('Could not load notifications:', cause);
        setError('Could not load notifications.');
      });
    };
    loadNotifications();
    socket?.on('connect', loadNotifications);
    return () => {
      socket?.off('connect', loadNotifications);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) return;
    const addNotification = (notification: NotificationItem) => {
      if (seenNotificationIds.current.has(notification.id)) return;
      seenNotificationIds.current.add(notification.id);
      liveNotificationRevision.current += 1;
      setNotifications((current) => [notification, ...current].slice(0, 100));
      if (!notification.readAt) {
        setUnreadCount((count) => count + 1);
      }
      if (
        browserPermission === 'granted' &&
        document.visibilityState !== 'visible'
      ) {
        const browserNotification = new Notification('Pulsework', {
          body: notification.message,
          tag: notification.id,
        });
        browserNotification.onclick = () => {
          window.focus();
          onNavigate(notification.taskId ? 'tasks' : 'team');
          browserNotification.close();
        };
      }
    };
    socket.on('new_notification', addNotification);
    return () => {
      socket.off('new_notification', addNotification);
    };
  }, [socket, browserPermission, onNavigate]);

  async function enableBrowserNotifications() {
    if (!('Notification' in window)) {
      setBrowserPermission('unsupported');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setBrowserPermission(permission);
      setError(null);
    } catch (cause) {
      console.error('Could not enable browser notifications:', cause);
      setError('Could not enable browser notifications.');
    }
  }

  async function markRead(notification: NotificationItem) {
    if (notification.readAt) return;
    try {
      const updated = await markNotificationRead(notification.id);
      setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item));
      setUnreadCount((count) => Math.max(0, count - 1));
      setError(null);
    } catch (cause) {
      console.error('Could not mark notification as read:', cause);
      setError('Could not mark notification as read.');
    }
  }

  function openNotification(notification: NotificationItem) {
    if (!notification.readAt) void markRead(notification);
    onNavigate(notification.taskId ? 'tasks' : 'team');
    setOpen(false);
  }

  async function markAllRead() {
    try {
      await markAllNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? readAt })));
      setUnreadCount(0);
      const inbox = await fetchNotifications();
      setNotifications(inbox.notifications);
      setUnreadCount(inbox.unreadCount);
      inbox.notifications.forEach((notification) => seenNotificationIds.current.add(notification.id));
      setError(null);
    } catch (cause) {
      console.error('Could not mark notifications as read:', cause);
      setError('Could not mark notifications as read.');
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-600 hover:bg-amber-50 hover:text-red-600"
        title={connected ? 'Realtime connected' : 'Realtime reconnecting'}
      >
        <Bell className="h-4 w-4" />
        <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-amber-500'}`} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-[9px] font-bold leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          aria-label="Notifications"
          className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-amber-100 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-amber-100 px-4 py-3">
            <h2 className="text-sm font-bold text-neutral-900">Notifications</h2>
            <div className="flex items-center gap-3">
              {browserPermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void enableBrowserNotifications()}
                  className="text-[11px] font-semibold text-neutral-500 hover:text-red-600"
                >
                  Enable alerts
                </button>
              )}
              {browserPermission === 'granted' && (
                <span className="text-[10px] font-semibold text-green-600">Alerts on</span>
              )}
              {browserPermission === 'denied' && (
                <span className="text-[10px] font-semibold text-neutral-400">Alerts blocked</span>
              )}
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-orange-600 disabled:text-neutral-300"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            </div>
          </div>
          {error && <p role="alert" className="px-4 py-2 text-xs text-red-600">{error}</p>}
          <ul className="max-h-96 divide-y divide-amber-50 overflow-y-auto">
            {notifications.length === 0 ? (
              <li className="px-4 py-8 text-center text-xs text-neutral-400">You’re all caught up.</li>
            ) : notifications.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => openNotification(notification)}
                  className={`w-full px-4 py-3 text-left hover:bg-amber-50 ${notification.readAt ? 'bg-white' : 'bg-orange-50/60'}`}
                >
                  <span className="block text-xs leading-relaxed text-neutral-800">{notification.message}</span>
                  <time className="mt-1 block text-[10px] text-neutral-400">
                    {new Date(notification.createdAt).toLocaleString()}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
