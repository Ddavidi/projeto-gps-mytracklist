import { Capacitor } from '@capacitor/core';
import api from '../services/api';

const NATIVE_TOKEN_KEY = 'mtl_native_push_token';

/**
 * Notificações push:
 * - No navegador / PWA: Web Push (VAPID + Service Worker).
 * - No app nativo Android / iOS (Capacitor): Firebase Cloud Messaging (@capacitor/push-notifications).
 */
export function isPushSupported() {
  if (Capacitor.isNativePlatform()) return true;
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function getRegistration() {
  return (await navigator.serviceWorker.getRegistration('/sw.js')) || navigator.serviceWorker.register('/sw.js');
}

async function getNativePushPlugin() {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  return PushNotifications;
}

/** 'unsupported' | 'unavailable' (servidor sem push) | 'denied' | 'enabled' | 'disabled' */
export async function getPushState() {
  if (!isPushSupported()) return 'unsupported';

  if (Capacitor.isNativePlatform()) {
    try {
      const { data } = await api.get('/push/native/status');
      if (!data?.enabled) return 'unavailable';
    } catch {
      return 'unavailable';
    }
    try {
      const PushNotifications = await getNativePushPlugin();
      const perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'denied') return 'denied';
      const savedToken = localStorage.getItem(NATIVE_TOKEN_KEY);
      return perm.receive === 'granted' && savedToken ? 'enabled' : 'disabled';
    } catch {
      return 'unavailable';
    }
  }

  if (Notification.permission === 'denied') return 'denied';
  try {
    await api.get('/push/public-key');
  } catch {
    return 'unavailable';
  }
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return sub && Notification.permission === 'granted' ? 'enabled' : 'disabled';
}

export async function enablePush() {
  if (Capacitor.isNativePlatform()) {
    const PushNotifications = await getNativePushPlugin();
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') {
      return perm.receive === 'denied' ? 'denied' : 'disabled';
    }

    const token = await new Promise((resolve, reject) => {
      let settled = false;
      let regHandle = null;
      let errHandle = null;
      const cleanup = () => {
        if (regHandle) regHandle.remove().catch(() => {});
        if (errHandle) errHandle.remove().catch(() => {});
      };
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Tempo esgotado ao registrar aparelho no Firebase.'));
        }
      }, 10000);

      PushNotifications.addListener('registration', (t) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve(t.value);
      }).then((h) => { regHandle = h; });

      PushNotifications.addListener('registrationError', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(err);
      }).then((h) => { errHandle = h; });

      PushNotifications.register().catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          cleanup();
          reject(err);
        }
      });
    });

    await api.post('/push/native/register', {
      token,
      platform: Capacitor.getPlatform(),
    });
    localStorage.setItem(NATIVE_TOKEN_KEY, token);
    return 'enabled';
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'disabled';
  const { data } = await api.get('/push/public-key');
  const reg = await getRegistration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(data.publicKey) }));
  await api.post('/push/subscribe', { subscription: sub.toJSON() });
  return 'enabled';
}

export async function disablePush() {
  if (Capacitor.isNativePlatform()) {
    const savedToken = localStorage.getItem(NATIVE_TOKEN_KEY);
    if (savedToken) {
      await api.post('/push/native/unregister', { token: savedToken }).catch(() => {});
      localStorage.removeItem(NATIVE_TOKEN_KEY);
    }
    try {
      const PushNotifications = await getNativePushPlugin();
      if (typeof PushNotifications.unregister === 'function') {
        await PushNotifications.unregister();
      }
    } catch {
      // ignora se o aparelho não tiver FCM ativo
    }
    return 'disabled';
  }

  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) {
    await api.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  return 'disabled';
}
