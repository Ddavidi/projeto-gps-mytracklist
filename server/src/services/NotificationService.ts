import crypto from 'crypto';
import webpush from 'web-push';
import { IDatabase } from '../interfaces/IDatabase';

/**
 * Notificações: grava no banco (aparecem no sino do app) e, se a pessoa ativou,
 * manda também um push para:
 * - Navegador / PWA (Web Push via VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY)
 * - App nativo Android / iOS (Firebase Cloud Messaging HTTP v1 via FIREBASE_SERVICE_ACCOUNT_JSON)
 *
 * Sem as chaves configuradas, o push fica desligado e as notificações continuam só dentro do app.
 */

export type NotificationType =
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'like'
  | 'comment'
  | 'friend_reviewed_saved'
  | 'listen_later_reminder'
  | 'list_invite'
  | 'mention'
  | 'club_invite'
  | 'club_new_week'
  | 'club_pick_reminder'
  | 'secret_santa_update';

export interface NewNotification {
  userId: number;
  actorId: number;
  type: NotificationType;
  referenceId?: number | null;
  data?: Record<string, unknown> | null;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

type Sender = (subscription: webpush.PushSubscription, payload: string) => Promise<unknown>;
type NativeSender = (token: string, payload: PushPayload, platform: string) => Promise<unknown>;

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let vapidReady: boolean | null = null;
let customSender: Sender | null = null;
let customNativeSender: NativeSender | null = null;
let cachedServiceAccount: FirebaseServiceAccount | null | undefined = undefined;
let cachedFcmAccessToken: { token: string; expiresAt: number } | null = null;

/** Para os testes: substitui o envio real de Web Push. */
export function setPushSender(sender: Sender | null) {
  customSender = sender;
}

/** Para os testes: substitui o envio real de FCM (push nativo Android/iOS). */
export function setNativePushSender(sender: NativeSender | null) {
  customNativeSender = sender;
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

function getFirebaseServiceAccount(): FirebaseServiceAccount | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    cachedServiceAccount = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.project_id && parsed?.client_email && parsed?.private_key) {
      cachedServiceAccount = {
        project_id: String(parsed.project_id),
        client_email: String(parsed.client_email),
        private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
      };
      return cachedServiceAccount;
    }
  } catch (err) {
    console.error('FIREBASE_SERVICE_ACCOUNT_JSON inválido, FCM desligado:', err);
  }
  cachedServiceAccount = null;
  return null;
}

export function isNativePushEnabled(): boolean {
  if (customNativeSender) return true;
  return Boolean(getFirebaseServiceAccount());
}

export function isPushEnabled(): boolean {
  if (customSender) return true;
  if (vapidReady !== null) return vapidReady;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    vapidReady = false;
    return false;
  }
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:contato@mytracklist.app', pub, priv);
    vapidReady = true;
  } catch (err) {
    console.error('VAPID inválido, push desligado:', err);
    vapidReady = false;
  }
  return vapidReady;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getFcmAccessToken(sa: FirebaseServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedFcmAccessToken && cachedFcmAccessToken.expiresAt > now + 120) {
    return cachedFcmAccessToken.token;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${unsignedJwt}.${signature}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`FCM OAuth error (${res.status}): ${errText}`);
  }

  const data: any = await res.json();
  cachedFcmAccessToken = {
    token: data.access_token,
    expiresAt: now + Number(data.expires_in || 3600),
  };
  return cachedFcmAccessToken.token;
}

async function sendFcmNotification(token: string, payload: PushPayload): Promise<void> {
  const sa = getFirebaseServiceAccount();
  if (!sa) return;

  const accessToken = await getFcmAccessToken(sa);
  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: {
            url: payload.url || '/',
            tag: payload.tag || 'mytracklist',
          },
          android: {
            priority: 'high',
            notification: {
              tag: payload.tag || 'mytracklist',
            },
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    const err: any = new Error(`FCM send error (${res.status}): ${errBody}`);
    err.statusCode = res.status;
    err.isUnregistered = res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/i.test(errBody);
    throw err;
  }
}

const ITEM_PATH: Record<string, string> = { album: '/album/', track: '/track/', artist: '/artist/' };

/** Texto e link de cada tipo (usado no push; o app monta o próprio texto). */
/**
 * Para onde cada notificação leva — fonte única usada pelo sino do app, pelo Web Push e pelo push nativo.
 * Comentário e menção abrem a review já com os comentários abertos e o comentário em destaque;
 * menção em discussão de clube abre o clube na mensagem.
 */
export function notificationUrl(type: string, data: any = {}, referenceId?: number | null, actorUsername?: string): string {
  const d = data || {};
  const reviewUrl = (reviewId: any, commentId?: any) =>
    reviewId ? `/review/${reviewId}${commentId ? `?comment=${commentId}` : ''}` : '/profile';
  switch (type) {
    case 'like':
      return reviewUrl(referenceId);
    case 'comment':
      return reviewUrl(referenceId, d.comment_id);
    case 'mention':
      if (d.kind === 'club') return `/clubs/${d.club_id || referenceId}${d.message_id ? `?message=${d.message_id}` : ''}`;
      if (d.kind === 'comment') return reviewUrl(d.review_id || referenceId, d.comment_id);
      return reviewUrl(d.review_id || referenceId);
    case 'follow':
    case 'follow_accepted':
      return actorUsername ? `/user/${actorUsername}` : '/profile?tab=social';
    case 'follow_request':
      return '/profile?tab=social';
    case 'friend_reviewed_saved':
      return d.item_type && d.item_id ? `${ITEM_PATH[d.item_type] || '/album/'}${d.item_id}` : '/';
    case 'list_invite':
      return referenceId ? `/lists/${referenceId}` : '/';
    case 'club_invite':
    case 'club_new_week':
    case 'club_pick_reminder':
      return referenceId ? `/clubs/${referenceId}` : '/clubs';
    case 'secret_santa_update':
      return referenceId ? `/clubs/${referenceId}?tab=secret-santa` : '/clubs';
    case 'listen_later_reminder':
      return '/profile?tab=listen-later';
    default:
      return '/';
  }
}

/** Título e texto do push de cada tipo. */
function describeText(type: string, actorName: string, data: any = {}): { title: string; body: string } {
  const who = actorName || 'Alguém';
  switch (type) {
    case 'like':
      return { title: 'Nova curtida', body: `${who} curtiu sua avaliação.` };
    case 'comment':
      return { title: 'Novo comentário', body: `${who} comentou na sua avaliação.` };
    case 'follow':
      return { title: 'Novo seguidor', body: `${who} começou a te seguir.` };
    case 'follow_request':
      return { title: 'Pedido para seguir', body: `${who} quer te seguir.` };
    case 'follow_accepted':
      return { title: 'Pedido aceito', body: `${who} aceitou seu pedido para seguir.` };
    case 'friend_reviewed_saved':
      return {
        title: `${who} avaliou algo que você salvou`,
        body: `${who} deu ${data.rating}/10 para ${data.item_name}, que está no seu Ouvir Depois.`,
      };
    case 'list_invite':
      return { title: 'Convite para uma lista', body: `${who} te convidou para montar a lista "${data.list_title || ''}".` };
    case 'mention':
      return {
        title: 'Você foi mencionado',
        body:
          data.kind === 'club'
            ? `${who} mencionou você na discussão do clube.`
            : data.kind === 'review'
              ? `${who} mencionou você numa avaliação.`
              : `${who} mencionou você em um comentário.`,
      };
    case 'club_invite':
      return { title: 'Convite para Clube do Álbum', body: `${who} te adicionou ao clube "${data.club_name || ''}".` };
    case 'club_new_week':
      return {
        title: `Novo Álbum da Semana #${data.week_number || ''}`,
        body: `O clube "${data.club_name || ''}" sorteou "${data.album_name || ''}" para esta semana!`,
      };
    case 'club_pick_reminder':
      return {
        title: 'Escolha seu álbum no Clube!',
        body: `Faltam menos de 24h para a virada da semana em "${data.club_name || ''}". Escolha seu álbum para não ser pulado!`,
      };
    case 'secret_santa_update':
      return {
        title: String(data.title || 'Amigo Oculto Musical'),
        body: String(data.body || `Novidade no Amigo Oculto do clube "${data.club_name || ''}"!`),
      };
    case 'listen_later_reminder':
      return {
        title: 'Seu Ouvir Depois está esperando',
        body:
          data.count > 1
            ? `${data.item_name} e mais ${data.count - 1} estão salvos há mais de um mês. Que tal ouvir hoje?`
            : `${data.item_name} está salvo há mais de um mês. Que tal ouvir hoje?`,
      };
    default:
      return { title: 'MyTrackList', body: 'Você tem uma nova notificação.' };
  }
}

export function describeNotification(
  type: string,
  actorName: string,
  data: any = {},
  referenceId?: number | null,
  actorUsername?: string
): PushPayload {
  return { ...describeText(type, actorName, data || {}), url: notificationUrl(type, data, referenceId, actorUsername) };
}

export async function sendPushToUser(db: IDatabase, userId: number, payload: PushPayload): Promise<number> {
  let sent = 0;

  // 1. Web Push (navegador / PWA)
  if (isPushEnabled()) {
    const subs = await db.all('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [userId]);
    const body = JSON.stringify(payload);
    for (const sub of subs) {
      const subscription = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      try {
        await (customSender ? customSender(subscription, body) : webpush.sendNotification(subscription, body, { TTL: 60 * 60 * 24 }));
        sent++;
      } catch (err: any) {
        // 404/410: inscrição expirada (app desinstalado, permissão revogada) — apaga.
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await db.run('DELETE FROM push_subscriptions WHERE id = ?', [sub.id]);
        } else {
          console.error('Falha ao enviar push:', err?.statusCode || err?.message || err);
        }
      }
    }
  }

  // 2. Native Push (FCM Android / iOS)
  if (isNativePushEnabled()) {
    const tokens = await db.all('SELECT id, token, platform FROM native_push_tokens WHERE user_id = ?', [userId]);
    for (const row of tokens) {
      try {
        await (customNativeSender
          ? customNativeSender(row.token, payload, row.platform || 'android')
          : sendFcmNotification(row.token, payload));
        sent++;
      } catch (err: any) {
        if (err?.isUnregistered || err?.statusCode === 404 || err?.statusCode === 410) {
          await db.run('DELETE FROM native_push_tokens WHERE id = ?', [row.id]);
        } else {
          console.error('Falha ao enviar push nativo (FCM):', err?.statusCode || err?.message || err);
        }
      }
    }
  }

  return sent;
}

/**
 * Cria a notificação e dispara o push sem travar quem chamou.
 * Nunca lança erro: notificação não pode quebrar curtir, seguir, comentar...
 */
export async function createNotification(db: IDatabase, n: NewNotification): Promise<void> {
  try {
    await db.run(
      'INSERT INTO notifications (user_id, actor_id, type, reference_id, data, created_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)',
      [n.userId, n.actorId, n.type, n.referenceId ?? null, n.data ? JSON.stringify(n.data) : null]
    );
  } catch (err) {
    console.error('Falha ao gravar notificação:', err);
    return;
  }
  if (!isPushEnabled() && !isNativePushEnabled()) return;
  const pushTask = (async () => {
    const actor = await db.get('SELECT name, username FROM users WHERE id = ?', [n.actorId]);
    const payload = describeNotification(n.type, actor?.name || actor?.username || '', n.data || {}, n.referenceId, actor?.username);
    await sendPushToUser(db, n.userId, { ...payload, tag: n.type });
  })().catch((err) => console.error('Falha no push:', err));
  if (customSender || customNativeSender) await pushTask; // nos testes, espera para poder conferir
}

export async function savePushSubscription(db: IDatabase, userId: number, sub: any) {
  const endpoint = String(sub?.endpoint || '');
  const p256dh = String(sub?.keys?.p256dh || '');
  const auth = String(sub?.keys?.auth || '');
  if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) {
    return { success: false, message: 'Inscrição de push inválida.' };
  }
  const existing = await db.get('SELECT id FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
  if (existing) {
    await db.run('UPDATE push_subscriptions SET user_id = ?, p256dh = ?, auth = ? WHERE id = ?', [userId, p256dh, auth, existing.id]);
  } else {
    await db.run('INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)', [userId, endpoint, p256dh, auth]);
  }
  return { success: true };
}

export async function removePushSubscription(db: IDatabase, userId: number, endpoint: string) {
  await db.run('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [userId, String(endpoint || '')]);
  return { success: true };
}

export async function saveNativePushToken(db: IDatabase, userId: number, token: string, platform = 'android') {
  const cleanToken = String(token || '').trim();
  const cleanPlatform = platform === 'ios' ? 'ios' : 'android';
  if (cleanToken.length < 16) {
    return { success: false, message: 'Token de push nativo inválido.' };
  }
  const existing = await db.get('SELECT id FROM native_push_tokens WHERE token = ?', [cleanToken]);
  if (existing) {
    await db.run('UPDATE native_push_tokens SET user_id = ?, platform = ? WHERE id = ?', [userId, cleanPlatform, existing.id]);
  } else {
    await db.run('INSERT INTO native_push_tokens (user_id, token, platform) VALUES (?, ?, ?)', [userId, cleanToken, cleanPlatform]);
  }
  return { success: true };
}

export async function removeNativePushToken(db: IDatabase, userId: number, token: string) {
  await db.run('DELETE FROM native_push_tokens WHERE user_id = ? AND token = ?', [userId, String(token || '').trim()]);
  return { success: true };
}

/**
 * Extrai menções `@username` de um texto e notifica os usuários citados (respeitando bloqueios).
 */
export async function notifyMentions(
  db: IDatabase,
  text: string,
  actorId: number,
  referenceId: number,
  excludeUserIds: number[] = [],
  context: Record<string, unknown> = {}
): Promise<void> {
  if (!text) return;
  const matches = [...text.matchAll(/(?:^|\s)@([a-zA-Z0-9_]{3,30})/g)]
    .map((m) => (m[1] || '').toLowerCase())
    .filter(Boolean);
  const uniqueNames = [...new Set(matches)].slice(0, 5);
  if (uniqueNames.length === 0) return;

  const excluded = new Set<number>([actorId, ...excludeUserIds]);
  for (const uname of uniqueNames) {
    try {
      const target = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [uname]);
      if (!target || excluded.has(target.id)) continue;
      const blocked = await db.get(
        'SELECT id FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)',
        [target.id, actorId, actorId, target.id]
      );
      if (blocked) continue;
      excluded.add(target.id);
      await createNotification(db, {
        userId: target.id,
        actorId,
        type: 'mention',
        referenceId,
        data: Object.keys(context).length ? context : null,
      });
    } catch {
      // nunca trava o fluxo principal
    }
  }
}
