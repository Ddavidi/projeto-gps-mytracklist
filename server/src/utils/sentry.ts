import crypto from 'crypto';

/**
 * Envio leve de erros para o Sentry via HTTP Envelope API (sem dependências pesadas).
 * Ativa automaticamente assim que a variável SENTRY_DSN estiver definida no ambiente.
 */
function parseDsn(dsn: string) {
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

export function captureServerException(err: unknown, context: Record<string, unknown> = {}): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  const parsed = parseDsn(dsn);
  if (!parsed) return;

  const error = err instanceof Error ? err : new Error(String(err));
  const eventId = crypto.randomBytes(16).toString('hex');
  const header = JSON.stringify({ event_id: eventId, dsn });
  const itemHeader = JSON.stringify({ type: 'event' });
  const payload = JSON.stringify({
    event_id: eventId,
    level: 'error',
    platform: 'node',
    environment: process.env.APP_ENV || process.env.NODE_ENV || 'production',
    message: error.message,
    exception: {
      values: [{ type: error.name || 'Error', value: error.message }],
    },
    extra: { ...context, stack: error.stack },
  });

  fetch(parsed.envelopeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=mytracklist-server/1.0`,
    },
    body: `${header}\n${itemHeader}\n${payload}`,
  }).catch(() => {});
}
