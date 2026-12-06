import { notificationUrl } from '../src/services/NotificationService';
import { ReviewController } from '../src/controllers/ReviewController';
import { UserController } from '../src/controllers/UserController';
import { SocialController } from '../src/controllers/SocialController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

describe('notificationUrl — para onde cada notificação leva', () => {
  it('comentário abre a review com o comentário em destaque', () => {
    expect(notificationUrl('comment', { comment_id: 55 }, 7)).toBe('/review/7?comment=55');
    expect(notificationUrl('comment', null, 7)).toBe('/review/7'); // notificações antigas, sem o id do comentário
  });
  it('curtida abre a review', () => {
    expect(notificationUrl('like', null, 7)).toBe('/review/7');
  });
  it('menção: em comentário, na review ou na discussão do clube', () => {
    expect(notificationUrl('mention', { kind: 'comment', review_id: 7, comment_id: 9 }, 7)).toBe('/review/7?comment=9');
    expect(notificationUrl('mention', { kind: 'review', review_id: 7 }, 7)).toBe('/review/7');
    expect(notificationUrl('mention', { kind: 'club', club_id: 3, message_id: 40 }, 3)).toBe('/clubs/3?message=40');
  });
  it('seguir abre o perfil de quem seguiu', () => {
    expect(notificationUrl('follow', null, null, 'bob')).toBe('/user/bob');
    expect(notificationUrl('follow_request', null, null, 'bob')).toBe('/profile?tab=social');
  });
  it('demais tipos', () => {
    expect(notificationUrl('list_invite', null, 4)).toBe('/lists/4');
    expect(notificationUrl('club_new_week', null, 3)).toBe('/clubs/3');
    expect(notificationUrl('friend_reviewed_saved', { item_type: 'track', item_id: 'x' }, 1)).toBe('/track/x');
    expect(notificationUrl('listen_later_reminder', {}, null)).toBe('/profile?tab=listen-later');
  });
});

describe('notificações levam ao conteúdo (banco)', () => {
  let db: IDatabase;
  let reviews: ReviewController;
  let users: UserController;
  let alice: number;
  let bob: number;
  let carol: number;

  beforeAll(async () => {
    db = await createTestDatabase();
    reviews = new ReviewController(db);
    users = new UserController(db);
  });

  beforeEach(async () => {
    await resetDatabase(db);
    alice = Number((await users.registerUser('alice', 'Senha123!', 'alice@example.com')).userId);
    bob = Number((await users.registerUser('bob', 'Senha123!', 'bob@example.com')).userId);
    carol = Number((await users.registerUser('carol', 'Senha123!', 'carol@example.com')).userId);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  it('comentário e menção chegam com o link do comentário exato', async () => {
    const reviewId = Number((await reviews.createReview(alice, 'album', 'a1', 9, 'Disco')).reviewId);
    const { commentId } = await reviews.addComment(reviewId, bob, 'Concordo, @carol precisa ouvir');
    const forAlice = (await users.getNotifications(alice)).notifications!;
    const forCarol = (await users.getNotifications(carol)).notifications!;
    expect(forAlice[0]).toMatchObject({ type: 'comment', url: `/review/${reviewId}?comment=${commentId}` });
    expect(forCarol[0]).toMatchObject({ type: 'mention', url: `/review/${reviewId}?comment=${commentId}` });
  });

  it('seguir: o sino leva ao perfil de quem seguiu', async () => {
    await new SocialController(db).followUser(bob, alice);
    expect((await users.getNotifications(alice)).notifications![0].url).toBe('/user/bob');
  });

  describe('GET review para quem está logado (destino das notificações)', () => {
    it('autora e quem pode ver recebem a review no formato do cartão', async () => {
      const id = Number((await reviews.createReview(alice, 'album', 'a1', 8, 'Bom', 'Blonde')).reviewId);
      await reviews.addComment(id, bob, 'oi');
      const res = await reviews.getReviewForViewer(id, bob);
      expect(res).toMatchObject({
        success: true,
        review: { id, item_name: 'Blonde', rating: 8, author_username: 'alice', comments_count: 1, is_liked: false },
      });
    });

    it('review privada: só a autora abre; os outros recebem 403', async () => {
      const id = Number((await reviews.createReview(alice, 'album', 'a1', 8, '', undefined, undefined, undefined, { visibility: 'private' })).reviewId);
      expect((await reviews.getReviewForViewer(id, alice)).success).toBe(true);
      expect(await reviews.getReviewForViewer(id, bob)).toMatchObject({ success: false, status: 403 });
    });

    it('close friends: quem está na lista abre (a página pública não abriria)', async () => {
      const id = Number((await reviews.createReview(alice, 'album', 'a1', 8, '', undefined, undefined, undefined, { visibility: 'close_friends' })).reviewId);
      await new SocialController(db).addCloseFriend(alice, bob);
      expect((await reviews.getReviewForViewer(id, bob)).success).toBe(true);
      expect((await reviews.getPublicReview(id)).success).toBe(false);
    });

    it('review inexistente: 404', async () => {
      expect(await reviews.getReviewForViewer(999999, alice)).toMatchObject({ success: false, status: 404 });
    });
  });
});
