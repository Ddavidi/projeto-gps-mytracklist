import { RetentionController, computeStreak, localDay } from '../src/controllers/RetentionController';
import { ReviewController } from '../src/controllers/ReviewController';
import { SocialController } from '../src/controllers/SocialController';
import { UserController } from '../src/controllers/UserController';
import { ListenLaterController } from '../src/controllers/ListenLaterController';
import {
  setPushSender,
  setNativePushSender,
  savePushSubscription,
  saveNativePushToken,
  removeNativePushToken,
  describeNotification,
} from '../src/services/NotificationService';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

const DAY = 24 * 60 * 60 * 1000;

describe('computeStreak — sequência de dias avaliando', () => {
  it('conta dias seguidos até hoje', () => {
    expect(computeStreak(['2026-11-26', '2026-11-27', '2026-11-28'], '2026-11-28')).toEqual({ current: 3, best: 3, activeToday: true });
  });
  it('se ainda não avaliou hoje, a sequência de ontem continua valendo', () => {
    expect(computeStreak(['2026-11-26', '2026-11-27'], '2026-11-28')).toEqual({ current: 2, best: 2, activeToday: false });
  });
  it('um dia sem avaliar zera a sequência atual, mas guarda o recorde', () => {
    expect(computeStreak(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-26'], '2026-11-28')).toEqual({ current: 0, best: 3, activeToday: false });
  });
  it('várias avaliações no mesmo dia contam como um', () => {
    expect(computeStreak(['2026-11-28', '2026-11-28', '2026-11-27'], '2026-11-28').current).toBe(2);
  });
  it('sem avaliações', () => {
    expect(computeStreak([], '2026-11-28')).toEqual({ current: 0, best: 0, activeToday: false });
  });
  it('dia local respeita o fuso (23h em Brasília ainda é o mesmo dia)', () => {
    const utc = Date.parse('2026-11-29T01:30:00Z'); // 22:30 de 28/11 em Brasília
    expect(localDay(utc, -180)).toBe('2026-11-28');
    expect(localDay(utc, 0)).toBe('2026-11-29');
  });
});

describe('retenção (banco)', () => {
  let db: IDatabase;
  let retention: RetentionController;
  let reviews: ReviewController;
  let social: SocialController;
  let ll: ListenLaterController;
  let alice: number;
  let bob: number;
  let carol: number;
  const pushes: { endpoint: string; payload: any }[] = [];

  beforeAll(async () => {
    db = await createTestDatabase();
    retention = new RetentionController(db);
    reviews = new ReviewController(db);
    social = new SocialController(db);
    ll = new ListenLaterController(db);
  });

  beforeEach(async () => {
    await resetDatabase(db);
    pushes.length = 0;
    setPushSender(async (sub, body) => {
      pushes.push({ endpoint: sub.endpoint, payload: JSON.parse(body) });
    });
    const users = new UserController(db);
    alice = Number((await users.registerUser('alice', 'Senha123!', 'alice@example.com')).userId);
    bob = Number((await users.registerUser('bob', 'Senha123!', 'bob@example.com')).userId);
    carol = Number((await users.registerUser('carol', 'Senha123!', 'carol@example.com')).userId);
    await db.run('UPDATE users SET name = ? WHERE id = ?', ['Alice Oliveira', alice]);
  });

  afterAll(async () => {
    setPushSender(null);
    setNativePushSender(null);
    await db.disconnect();
  });

  const types = async (userId: number) =>
    (await db.all('SELECT type FROM notifications WHERE user_id = ? ORDER BY id', [userId])).map((r: any) => r.type);

  describe('amigo avaliou algo do seu Ouvir Depois', () => {
    beforeEach(async () => {
      await ll.addItem(bob, { itemId: 'alb1', itemType: 'album', itemName: 'Sempiternal' });
      await ll.addItem(carol, { itemId: 'alb1', itemType: 'album', itemName: 'Sempiternal' });
      await social.followUser(bob, alice); // bob segue alice; carol não
    });

    it('avisa só quem segue a autora e tem o item salvo', async () => {
      await reviews.createReview(alice, 'album', 'alb1', 9, 'texto', 'Sempiternal');
      expect(await types(bob)).toEqual(['friend_reviewed_saved']);
      expect(await types(carol)).toEqual([]);
      const n = await db.get('SELECT data FROM notifications WHERE user_id = ?', [bob]);
      expect(JSON.parse(n.data)).toEqual({ item_type: 'album', item_id: 'alb1', item_name: 'Sempiternal', rating: 9 });
    });

    it('review privada não avisa ninguém', async () => {
      await reviews.createReview(alice, 'album', 'alb1', 9, '', 'Sempiternal', undefined, undefined, { visibility: 'private' });
      expect(await types(bob)).toEqual([]);
    });

    it('close friends só avisa quem está na lista', async () => {
      await reviews.createReview(alice, 'album', 'alb1', 9, '', 'Sempiternal', undefined, undefined, { visibility: 'close_friends' });
      expect(await types(bob)).toEqual([]);
      await db.run('DELETE FROM reviews');
      await social.addCloseFriend(alice, bob);
      await reviews.createReview(alice, 'album', 'alb1', 9, '', 'Sempiternal', undefined, undefined, { visibility: 'close_friends' });
      expect(await types(bob)).toEqual(['friend_reviewed_saved']);
    });
  });

  describe('lembrete do Ouvir Depois', () => {
    const age = (days: number) => db.run('UPDATE listen_later SET created_at = ?', [new Date(Date.now() - days * DAY).toISOString()]);

    it('itens com mais de 30 dias geram lembrete; no máximo 1 por semana', async () => {
      await ll.addItem(alice, { itemId: 'a', itemType: 'album', itemName: 'Blonde' });
      await ll.addItem(alice, { itemId: 'b', itemType: 'album', itemName: 'In Rainbows' });
      await age(40);
      expect(await retention.maybeRemindListenLater(alice)).toBe(true);
      expect(await retention.maybeRemindListenLater(alice)).toBe(false); // mesma semana
      expect(await retention.maybeRemindListenLater(alice, Date.now() + 8 * DAY)).toBe(true);
      const n = await db.get('SELECT data FROM notifications WHERE user_id = ? ORDER BY id LIMIT 1', [alice]);
      expect(JSON.parse(n.data).count).toBe(2);
    });

    it('itens recentes não geram lembrete', async () => {
      await ll.addItem(alice, { itemId: 'a', itemType: 'album', itemName: 'Blonde' });
      await age(5);
      expect(await retention.maybeRemindListenLater(alice)).toBe(false);
    });

    it('a varredura passa por todo mundo e aparece em getNotifications', async () => {
      await ll.addItem(alice, { itemId: 'a', itemType: 'album', itemName: 'Blonde' });
      await ll.addItem(bob, { itemId: 'b', itemType: 'album', itemName: 'In Rainbows' });
      await age(40);
      expect(await retention.runListenLaterSweep()).toBe(2);
      const { notifications } = await new UserController(db).getNotifications(alice);
      expect(notifications![0]).toMatchObject({ type: 'listen_later_reminder', data: { count: 1, item_name: 'Blonde' } });
    });
  });

  describe('sequência e meta do ano', () => {
    it('progresso: sequência pelos dias das reviews e contagem do ano', async () => {
      const now = Date.parse('2026-11-28T15:00:00Z');
      await reviews.createReview(alice, 'album', 'a1', 8);
      await reviews.createReview(alice, 'album', 'a2', 8);
      await reviews.createReview(alice, 'album', 'a3', 8);
      const ids = (await db.all('SELECT id FROM reviews ORDER BY id')).map((r: any) => r.id);
      const at = ['2026-11-26T15:00:00Z', '2026-11-27T15:00:00Z', '2026-11-28T12:00:00Z'];
      for (let i = 0; i < 3; i++) await db.run('UPDATE reviews SET "createdAt" = ? WHERE id = ?', [at[i], ids[i]]);

      await retention.setYearlyGoal(alice, 50);
      const p = await retention.getProgress(alice, -180, now);
      expect(p.streak).toEqual({ current: 3, best: 3, activeToday: true });
      expect(p.goal).toEqual({ year: 2026, target: 50, count: 3 });
    });

    it('meta: valida o valor e pode ser removida', async () => {
      expect((await retention.setYearlyGoal(alice, -3)).success).toBe(false);
      expect((await retention.setYearlyGoal(alice, 2.5)).success).toBe(false);
      expect(await retention.setYearlyGoal(alice, null)).toEqual({ success: true, target: null });
      expect((await retention.getProgress(alice)).goal.target).toBeNull();
    });
  });

  describe('push', () => {
    const sub = (n: number) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: 'k', auth: 'a' } });

    it('notificação vira push para os aparelhos da pessoa, com texto e link', async () => {
      await savePushSubscription(db, alice, sub(1));
      await savePushSubscription(db, alice, sub(2));
      await social.followUser(bob, alice);
      expect(pushes.map((p) => p.endpoint)).toEqual(['https://push.example/1', 'https://push.example/2']);
      expect(pushes[0].payload).toMatchObject({ title: 'Novo seguidor', body: 'bob começou a te seguir.', url: '/profile?tab=social' });
    });

    it('usa o nome (não o @usuário) quando a pessoa tem nome', async () => {
      await savePushSubscription(db, bob, sub(3));
      await social.followUser(alice, bob);
      expect(pushes[0].payload.body).toBe('Alice Oliveira começou a te seguir.');
    });

    it('inscrição expirada (410) é apagada', async () => {
      await savePushSubscription(db, alice, sub(1));
      setPushSender(async () => {
        throw Object.assign(new Error('gone'), { statusCode: 410 });
      });
      await social.followUser(bob, alice);
      expect((await db.get('SELECT COUNT(*)::int AS n FROM push_subscriptions')).n).toBe(0);
      expect(await types(alice)).toEqual(['follow']); // a notificação no app continua
    });

    it('rejeita inscrição inválida e reaproveita o mesmo aparelho', async () => {
      expect((await savePushSubscription(db, alice, { endpoint: 'http://inseguro' })).success).toBe(false);
      await savePushSubscription(db, alice, sub(1));
      await savePushSubscription(db, bob, sub(1)); // mesmo aparelho, outra conta
      const rows = await db.all('SELECT user_id FROM push_subscriptions');
      expect(rows).toEqual([{ user_id: bob }]);
    });

    it('textos dos tipos novos', () => {
      expect(describeNotification('friend_reviewed_saved', 'Bob', { item_name: 'Blonde', rating: 9, item_type: 'album', item_id: 'x' }))
        .toMatchObject({ body: 'Bob deu 9/10 para Blonde, que está no seu Ouvir Depois.', url: '/album/x' });
      expect(describeNotification('listen_later_reminder', '', { item_name: 'Blonde', count: 3 }).body).toMatch(/Blonde e mais 2/);
    });

    it('push nativo (FCM) envia para tokens Android e apaga token expirado', async () => {
      const nativeSent: { token: string; url: string; platform: string }[] = [];
      setNativePushSender(async (token, payload, platform) => {
        nativeSent.push({ token, url: payload.url, platform });
      });
      expect((await saveNativePushToken(db, alice, 'curto')).success).toBe(false);
      await saveNativePushToken(db, alice, 'fcm_token_valido_android_123456', 'android');
      await social.followUser(bob, alice);
      expect(nativeSent).toEqual([
        { token: 'fcm_token_valido_android_123456', url: '/profile?tab=social', platform: 'android' },
      ]);

      setNativePushSender(async () => {
        throw Object.assign(new Error('unregistered'), { isUnregistered: true });
      });
      await social.followUser(carol, alice);
      expect((await db.get('SELECT COUNT(*)::int AS n FROM native_push_tokens')).n).toBe(0);

      await saveNativePushToken(db, alice, 'fcm_token_remover_9876543210', 'android');
      await removeNativePushToken(db, alice, 'fcm_token_remover_9876543210');
      expect((await db.get('SELECT COUNT(*)::int AS n FROM native_push_tokens')).n).toBe(0);
      setNativePushSender(null);
    });
  });
});
