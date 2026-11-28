import { ReviewController } from '../src/controllers/ReviewController';
import { SocialController } from '../src/controllers/SocialController';
import { UserController } from '../src/controllers/UserController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

/**
 * Comentar, ler comentários, curtir e ver curtidas só é permitido para quem pode ver a review —
 * a mesma regra das reviews da comunidade: a autora sempre; os demais só se a review for pública
 * (ou close friends e a pessoa estiver na lista) e, se o perfil for privado, só seguidores.
 */
describe('Privacidade de comentários e curtidas em reviews', () => {
  let db: IDatabase;
  let reviews: ReviewController;
  let social: SocialController;
  let alice: number; // autora
  let bob: number; // outra pessoa

  beforeAll(async () => {
    db = await createTestDatabase();
    reviews = new ReviewController(db);
    social = new SocialController(db);
  });

  beforeEach(async () => {
    await resetDatabase(db);
    const users = new UserController(db);
    alice = Number((await users.registerUser('alice', 'Senha123!', 'alice@example.com')).userId);
    bob = Number((await users.registerUser('bob', 'Senha123!', 'bob@example.com')).userId);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  const createReview = async (visibility: string) =>
    Number(
      (await reviews.createReview(alice, 'album', `album-${visibility}`, 7, 'texto', undefined, undefined, undefined, { visibility }))
        .reviewId
    );

  /** Tenta as 4 interações como `viewer` e devolve o que aconteceu com cada uma. */
  async function interactions(reviewId: number, viewer: number) {
    return {
      comentar: (await reviews.addComment(reviewId, viewer, 'oi')).success,
      lerComentarios: (await reviews.getReviewComments(reviewId, viewer)).success,
      curtir: (await social.likeReview(viewer, reviewId)).success,
      verCurtidas: (await social.getReviewLikesWithUsers(reviewId, viewer)).success,
    };
  }
  const tudo = (v: boolean) => ({ comentar: v, lerComentarios: v, curtir: v, verCurtidas: v });

  it('review pública: qualquer pessoa interage', async () => {
    expect(await interactions(await createReview('public'), bob)).toEqual(tudo(true));
  });

  it('review privada: outra pessoa não interage, nem sabendo o id', async () => {
    const id = await createReview('private');
    expect(await interactions(id, bob)).toEqual(tudo(false));
    const counts = await db.get(
      `SELECT (SELECT COUNT(*) FROM review_comments)::int AS c, (SELECT COUNT(*) FROM review_likes)::int AS l`
    );
    expect(counts).toEqual({ c: 0, l: 0 });
  });

  it('review privada: a autora continua interagindo', async () => {
    expect(await interactions(await createReview('private'), alice)).toEqual(tudo(true));
  });

  it('close friends: só quem está na lista da autora', async () => {
    const id = await createReview('close_friends');
    expect((await reviews.addComment(id, bob, 'oi')).success).toBe(false);
    await social.addCloseFriend(alice, bob);
    expect(await interactions(id, bob)).toEqual(tudo(true));
  });

  it('perfil privado: só seguidores aceitos', async () => {
    await db.run('UPDATE users SET is_private = TRUE WHERE id = ?', [alice]);
    const id = await createReview('public');
    expect((await social.likeReview(bob, id)).success).toBe(false);
    await social.followUser(bob, alice);
    expect((await social.likeReview(bob, id)).success).toBe(false); // pedido ainda pendente
    await social.acceptFollowRequest(alice, bob);
    expect(await interactions(id, bob)).toEqual(tudo(true));
  });

  it('respostas trazem status 404 (não existe) e 403 (sem permissão)', async () => {
    const id = await createReview('private');
    expect(await reviews.addComment(999999, bob, 'oi')).toMatchObject({ success: false, status: 404 });
    expect(await reviews.addComment(id, bob, 'oi')).toMatchObject({ success: false, status: 403 });
    expect(await social.likeReview(bob, id)).toMatchObject({ success: false, status: 403 });
  });

  it('descurtir continua funcionando se a review virar privada depois', async () => {
    const id = await createReview('public');
    await social.likeReview(bob, id);
    await reviews.updateReview(id, alice, 7, 'texto', { visibility: 'private' });
    expect((await social.unlikeReview(bob, id)).success).toBe(true);
  });
});
