import { Capacitor } from '@capacitor/core';

const PROD_WEB_URL = 'https://projeto-gps-mytracklist.vercel.app';

/** Endereço do site: no app nativo não existe "origin" web, então usa o site publicado. */
export function getWebBaseUrl() {
  const configured = import.meta.env.VITE_WEB_APP_URL;
  if (Capacitor.isNativePlatform()) return (configured || PROD_WEB_URL).replace(/\/+$/, '');
  if (typeof window !== 'undefined' && /^https?:/.test(window.location.origin)) return window.location.origin;
  return (configured || PROD_WEB_URL).replace(/\/+$/, '');
}

/**
 * Link curto de uma review: /r/:id passa pela função de prévia do Vercel (título, nota e capa
 * aparecem no WhatsApp/Instagram) e redireciona para a página /review/:id.
 */
export function getPublicReviewUrl(reviewId) {
  return `${getWebBaseUrl()}/r/${reviewId}`;
}
