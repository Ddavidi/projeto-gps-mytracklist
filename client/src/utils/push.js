import { Capacitor } from '@capacitor/core';
import api from '../services/api';

/**
 * Notificações push no navegador (Web Push). Funciona no Chrome/Edge/Firefox, no Android pelo
 * navegador e no iPhone com o site instalado na tela de início (iOS 16.4+).
 * No app Android (Capacitor) o WebView não tem Web Push: lá é preciso o Firebase (FCM).
 */
export function isPushSupported() {
  if (Capacitor.isNativePlatform()) return false;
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

/** 'unsupported' | 'unavailable' (servidor sem push) | 'denied' | 'enabled' | 'disabled' */
export async function getPushState() {
  if (!isPushSupported()) return 'unsupported';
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
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) {
    await api.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  return 'disabled';
}
