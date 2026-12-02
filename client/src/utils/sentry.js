/**
 * Envio leve de erros do frontend para o Sentry via HTTP Envelope API.
 * Ativa automaticamente quando VITE_SENTRY_DSN está definida.
 */
function parseDsn(dsn) {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+/, '');
    const publicKey = url.username;
    if (!projectId || !publicKey) return null;
    return {
      envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
      publicKey,
    };
  } catch {
    return null;
  }
}

export function captureClientException(err, extra = {}) {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  const parsed = parseDsn(dsn);
  if (!parsed) return;

  const error = err instanceof Error ? err : new Error(String(err));
  const eventId = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const header = JSON.stringify({ event_id: eventId, dsn });
  const itemHeader = JSON.stringify({ type: 'event' });
  const payload = JSON.stringify({
    event_id: eventId,
    level: 'error',
    platform: 'javascript',
    environment: import.meta.env.MODE || 'production',
    message: error.message,
    exception: {
      values: [{ type: error.name || 'Error', value: error.message }],
    },
    extra: { ...extra, stack: error.stack, url: typeof window !== 'undefined' ? window.location.href : '' },
  });

  fetch(parsed.envelopeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=mytracklist-web/1.0`,
    },
    body: `${header}\n${itemHeader}\n${payload}`,
  }).catch(() => {});
}
