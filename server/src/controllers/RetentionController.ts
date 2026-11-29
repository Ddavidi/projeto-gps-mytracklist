import { IDatabase } from '../interfaces/IDatabase';
import { createNotification } from '../services/NotificationService';

const DAY_MS = 24 * 60 * 60 * 1000;
export const REMINDER_AFTER_DAYS = 30; // item parado no Ouvir Depois há mais de 30 dias
export const REMINDER_EVERY_DAYS = 7; // no máximo um lembrete por semana

/** "AAAA-MM-DD" de um instante, no fuso da pessoa (offset em minutos, ex.: -180 = Brasília). */
export function localDay(ts: number, tzOffsetMinutes: number): string {
  return new Date(ts + tzOffsetMinutes * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Sequência de dias seguidos com pelo menos uma avaliação.
 * A sequência atual continua valendo se a última avaliação foi hoje OU ontem
 * (hoje ainda dá tempo de manter).
 */
export function computeStreak(days: string[], today: string) {
  const set = new Set(days);
  const sorted = [...set].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && Date.parse(d) - Date.parse(prev) === DAY_MS ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const yesterday = new Date(Date.parse(today) - DAY_MS).toISOString().slice(0, 10);
  let current = 0;
  let cursor = set.has(today) ? today : set.has(yesterday) ? yesterday : null;
  while (cursor && set.has(cursor)) {
    current++;
    cursor = new Date(Date.parse(cursor) - DAY_MS).toISOString().slice(0, 10);
  }
  return { current, best, activeToday: set.has(today) };
}

export class RetentionController {
  constructor(private db: IDatabase) {}

  /**
   * Quando alguém avalia um item, avisa os seguidores que têm esse item no Ouvir Depois
   * — mas só quem pode ver a review (pública, ou close friends para quem está na lista).
   */
  async notifyFollowersWhoSaved(review: {
    id: number;
    userId: number;
    itemType: string;
    itemId: string;
    itemName?: string;
    rating: number;
    visibility: string;
  }) {
    if (review.visibility === 'private') return 0;
    const rows = await this.db.all(
      `SELECT DISTINCT f."followerId" AS user_id
       FROM follows f
       JOIN listen_later ll ON ll.user_id = f."followerId" AND ll.item_type = ? AND ll.item_id = ?
       WHERE f."followingId" = ?
         AND (? = 'public' OR EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id = ? AND cf.friend_id = f."followerId"))`,
      [review.itemType, review.itemId, review.userId, review.visibility, review.userId]
    );
    for (const row of rows) {
      await createNotification(this.db, {
        userId: Number(row.user_id),
        actorId: review.userId,
        type: 'friend_reviewed_saved',
        referenceId: review.id,
        data: { item_type: review.itemType, item_id: review.itemId, item_name: review.itemName || '', rating: review.rating },
      });
    }
    return rows.length;
  }

  /**
   * Lembrete do Ouvir Depois: se a pessoa tem itens salvos há mais de 30 dias e não recebeu
   * lembrete nos últimos 7 dias, cria um. Devolve true se criou.
   */
  async maybeRemindListenLater(userId: number, now = Date.now()): Promise<boolean> {
    const user = await this.db.get('SELECT last_listen_later_reminder_at FROM users WHERE id = ?', [userId]);
    if (!user) return false;
    const last = Number(user.last_listen_later_reminder_at || 0);
    if (last && now - last < REMINDER_EVERY_DAYS * DAY_MS) return false;

    const cutoff = new Date(now - REMINDER_AFTER_DAYS * DAY_MS).toISOString();
    const stale = await this.db.all(
      `SELECT item_name FROM listen_later WHERE user_id = ? AND created_at < ? ORDER BY created_at ASC`,
      [userId, cutoff]
    );
    if (stale.length === 0) return false;

    await this.db.run('UPDATE users SET last_listen_later_reminder_at = ? WHERE id = ?', [now, userId]);
    await createNotification(this.db, {
      userId,
      actorId: userId,
      type: 'listen_later_reminder',
      data: { count: stale.length, item_name: stale[0].item_name || 'Um item' },
    });
    return true;
  }

  /** Passa por todo mundo que tem itens antigos no Ouvir Depois (rodado de tempos em tempos). */
  async runListenLaterSweep(now = Date.now()) {
    const cutoff = new Date(now - REMINDER_AFTER_DAYS * DAY_MS).toISOString();
    const users = await this.db.all('SELECT DISTINCT user_id FROM listen_later WHERE created_at < ?', [cutoff]);
    let created = 0;
    for (const u of users) {
      if (await this.maybeRemindListenLater(Number(u.user_id), now)) created++;
    }
    return created;
  }

  /** Sequência de dias avaliando + meta do ano. tzOffsetMinutes: fuso da pessoa (Brasília = -180). */
  async getProgress(userId: number, tzOffsetMinutes = -180, now = Date.now()) {
    const tz = Number.isFinite(tzOffsetMinutes) ? Math.max(-840, Math.min(840, tzOffsetMinutes)) : -180;
    const since = new Date(now - 400 * DAY_MS).toISOString();
    const rows = await this.db.all('SELECT "createdAt" AS created_at FROM reviews WHERE "userId" = ? AND "createdAt" >= ?', [userId, since]);
    const days = rows.map((r: any) => localDay(new Date(r.created_at).getTime(), tz));
    const today = localDay(now, tz);
    const streak = computeStreak(days, today);

    const year = Number(today.slice(0, 4));
    const yearStart = new Date(Date.UTC(year, 0, 1) - tz * 60 * 1000).toISOString();
    const count = await this.db.get('SELECT COUNT(*) AS n FROM reviews WHERE "userId" = ? AND "createdAt" >= ?', [userId, yearStart]);
    const user = await this.db.get('SELECT yearly_goal FROM users WHERE id = ?', [userId]);
    const target = user?.yearly_goal ? Number(user.yearly_goal) : null;

    return {
      success: true as const,
      streak,
      goal: { year, target, count: Number(count?.n || 0) },
    };
  }

  async setYearlyGoal(userId: number, target: unknown) {
    if (target === null || target === '' || target === 0) {
      await this.db.run('UPDATE users SET yearly_goal = NULL WHERE id = ?', [userId]);
      return { success: true as const, target: null };
    }
    const n = Number(target);
    if (!Number.isInteger(n) || n < 1 || n > 5000) {
      return { success: false as const, message: 'A meta deve ser um número inteiro entre 1 e 5000.' };
    }
    await this.db.run('UPDATE users SET yearly_goal = ? WHERE id = ?', [n, userId]);
    return { success: true as const, target: n };
  }
}
