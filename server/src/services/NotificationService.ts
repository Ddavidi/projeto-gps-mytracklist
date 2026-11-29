import webpush from 'web-push';
import { IDatabase } from '../interfaces/IDatabase';

/**
 * Notificações: grava no banco (aparecem no sino do app) e, se a pessoa ativou,
 * manda também um push para o navegador/celular (Web Push).
 *
 * Push precisa das variáveis VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT.
 * Sem elas o push fica desligado e as notificações continuam só dentro do app.
 */

export type NotificationType =
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'like'
  | 'comment'
  | 'friend_reviewed_saved'
  | 'listen_later_reminder'
  | 'list_invite';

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

let vapidReady: boolean | null = null;
let customSender: Sender | null = null;

/** Para os testes: substitui o envio real de push. */
export function setPushSender(sender: Sender | null) {
  customSender = sender;
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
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

const ITEM_PATH: Record<string, string> = { album: '/album/', track: '/track/', artist: '/artist/' };

/** Texto e link de cada tipo (usado no push; o app monta o próprio texto). */
export function describeNotification(type: string, actorName: string, data: any = {}, referenceId?: number | null): PushPayload {
  const who = actorName || 'Alguém';
  switch (type) {
    case 'like':
      return { title: 'Nova curtida', body: `${who} curtiu sua avaliação.`, url: referenceId ? `/review/${referenceId}` : '/profile' };
    case 'comment':
      return { title: 'Novo comentário', body: `${who} comentou na sua avaliação.`, url: referenceId ? `/review/${referenceId}` : '/profile' };
    case 'follow':
      return { title: 'Novo seguidor', body: `${who} começou a te seguir.`, url: '/profile?tab=social' };
    case 'follow_request':
      return { title: 'Pedido para seguir', body: `${who} quer te seguir.`, url: '/profile?tab=social' };
    case 'follow_accepted':
      return { title: 'Pedido aceito', body: `${who} aceitou seu pedido para seguir.`, url: '/profile' };
    case 'friend_reviewed_saved':
      return {
        title: `${who} avaliou algo que você salvou`,
        body: `${who} deu ${data.rating}/10 para ${data.item_name}, que está no seu Ouvir Depois.`,
        url: data.item_type && data.item_id ? `${ITEM_PATH[data.item_type] || '/album/'}${data.item_id}` : '/',
      };
    case 'list_invite':
      return {
        title: 'Convite para uma lista',
        body: `${who} te convidou para montar a lista "${data.list_title || ''}".`,
        url: referenceId ? `/lists/${referenceId}` : '/',
      };
    case 'listen_later_reminder':
      return {
        title: 'Seu Ouvir Depois está esperando',
        body:
          data.count > 1
            ? `${data.item_name} e mais ${data.count - 1} estão salvos há mais de um mês. Que tal ouvir hoje?`
            : `${data.item_name} está salvo há mais de um mês. Que tal ouvir hoje?`,
        url: '/profile?tab=listen-later',
      };
    default:
      return { title: 'MyTrackList', body: 'Você tem uma nova notificação.', url: '/' };
  }
}

export async function sendPushToUser(db: IDatabase, userId: number, payload: PushPayload): Promise<number> {
  if (!isPushEnabled()) return 0;
  const subs = await db.all('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [userId]);
  let sent = 0;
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
  if (!isPushEnabled()) return;
  const pushTask = (async () => {
    const actor = await db.get('SELECT name, username FROM users WHERE id = ?', [n.actorId]);
    const payload = describeNotification(n.type, actor?.name || actor?.username || '', n.data || {}, n.referenceId);
    await sendPushToUser(db, n.userId, { ...payload, tag: n.type });
  })().catch((err) => console.error('Falha no push:', err));
  if (customSender) await pushTask; // nos testes, espera para poder conferir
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
