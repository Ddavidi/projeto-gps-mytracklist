import { UserController } from '../src/controllers/UserController';
import { SocialController } from '../src/controllers/SocialController';
import { ReviewController } from '../src/controllers/ReviewController';
import { AdminController } from '../src/controllers/AdminController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

describe('Moderação, menções, bloqueio e gestão de conta', () => {
  let db: IDatabase;
  let users: UserController;
  let social: SocialController;
  let reviews: ReviewController;
  let admin: AdminController;
  let alice: number;
  let bob: number;
  let carol: number;

  beforeAll(async () => {
    db = await createTestDatabase();
    users = new UserController(db);
    social = new SocialController(db);
    reviews = new ReviewController(db);
    admin = new AdminController(db);
  });

  beforeEach(async () => {
    await resetDatabase(db);
    alice = Number((await users.registerUser('alice', 'Senha12345!', 'alice@example.com')).userId);
    bob = Number((await users.registerUser('bob', 'Senha12345!', 'bob@example.com')).userId);
    carol = Number((await users.registerUser('carol', 'Senha12345!', 'carol@example.com')).userId);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  it('bloqueio remove seguimento, oculta perfil e filtra do feed da comunidade', async () => {
    await social.followUser(bob, alice);
    await reviews.createReview(alice, 'album', 'alb1', 9, 'Muito bom', 'Album 1');

    await social.blockUser(bob, alice);

    const profileRes = await users.getUserReviews(alice, bob);
    expect((profileRes as any).isBlocked).toBe(true);
    expect(profileRes.reviews).toEqual([]);

    const feedRes = await social.getFeed(bob, 20, 0, 'community', 'all');
    expect(feedRes.feed).toEqual([]);
  });

  it('menções @usuario em comentários geram notificação e curtir comentário funciona', async () => {
    const rev = await reviews.createReview(alice, 'album', 'alb2', 10, 'Perfeito', 'Album 2');
    const reviewId = Number(rev.reviewId);
    const added = await reviews.addComment(reviewId, bob, 'Ouve isso @carol muito bom!');
    const commentId = Number(added.commentId);

    const carolNotifs = await db.all('SELECT type FROM notifications WHERE user_id = ?', [carol]);
    expect(carolNotifs.map((n: any) => n.type)).toContain('mention');

    await reviews.likeComment(alice, commentId);
    const commentsRes = await reviews.getReviewComments(reviewId, alice);
    expect(commentsRes.comments?.[0]).toMatchObject({ likes_count: 1, is_liked: true });
  });

  it('denúncia aparece na moderação do admin e pode remover o conteúdo', async () => {
    const rev = await reviews.createReview(bob, 'track', 'trk1', 2, 'spam', 'Track Spam');
    const reviewId = Number(rev.reviewId);

    await social.reportContent(alice, 'review', reviewId, 'Spam repetitivo');
    const list = await admin.getReports();
    expect(list.reports?.length).toBe(1);

    await admin.resolveReport(Number(list.reports![0].id), 'resolved', true);
    const stillExists = await db.get('SELECT id FROM reviews WHERE id = ?', [reviewId]);
    expect(stillExists).toBeNull();
  });

  it('exportação, importação de avaliações e exclusão definitiva de conta', async () => {
    const imp = await users.importUserReviews(alice, [
      { item_id: 'a1', item_type: 'album', item_name: 'Blonde', rating: 10, review_text: 'Clássico' },
      { item_id: 'bad', item_type: 'invalid', rating: 99 },
    ]);
    expect(imp).toMatchObject({ success: true, imported: 1, skipped: 1 });

    const exp = await users.exportUserData(alice);
    expect(exp.success).toBe(true);
    expect(exp.exportData?.reviews.length).toBe(1);

    const del = await users.deleteAccount(alice);
    expect(del.success).toBe(true);
    expect(await users.getUserById(alice)).toBeNull();
  });
});
