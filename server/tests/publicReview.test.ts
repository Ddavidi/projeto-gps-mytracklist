import express from 'express';
import request from 'supertest';
import { createPublicRouter } from '../src/routes/public.routes';
import { ReviewController } from '../src/controllers/ReviewController';
import { UserController } from '../src/controllers/UserController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

describe('GET /public/reviews/:id — link compartilhado', () => {
  let db: IDatabase;
  let reviews: ReviewController;
  let app: express.Express;
  let alice: number;

  beforeAll(async () => {
    db = await createTestDatabase();
    reviews = new ReviewController(db);
    app = express();
    app.use('/api/v1/public', createPublicRouter(reviews));
  });

  beforeEach(async () => {
    await resetDatabase(db);
    alice = Number((await new UserController(db).registerUser('alice', 'Senha123!', 'alice@example.com')).userId);
    await db.run('UPDATE users SET name = ?, avatar_url = ? WHERE id = ?', ['Alice Oliveira', 'https://img/alice.jpg', alice]);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  const create = async (visibility = 'public') =>
    Number(
      (await reviews.createReview(alice, 'album', 'alb1', 9, 'Disco incrível', 'Sempiternal', 'https://img/capa.jpg', undefined, { visibility }))
        .reviewId
    );

  it('review pública abre sem login, com nome e foto mas sem @usuário', async () => {
    const id = await create();
    const res = await request(app).get(`/api/v1/public/reviews/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      item_type: 'album',
      item_name: 'Sempiternal',
      rating: 9,
      review_text: 'Disco incrível',
      author: { name: 'Alice Oliveira', avatar_url: 'https://img/alice.jpg' },
    });
    expect(JSON.stringify(res.body)).not.toContain('alice@example.com');
    expect(JSON.stringify(res.body)).not.toMatch(/"username"|"alice"/);
  });

  it.each(['private', 'close_friends'])('review %s não aparece (404)', async (visibility) => {
    const id = await create(visibility);
    expect((await request(app).get(`/api/v1/public/reviews/${id}`)).status).toBe(404);
  });

  it('review de perfil privado não aparece (404)', async () => {
    const id = await create();
    await db.run('UPDATE users SET is_private = TRUE WHERE id = ?', [alice]);
    expect((await request(app).get(`/api/v1/public/reviews/${id}`)).status).toBe(404);
  });

  it('id inexistente ou inválido: 404', async () => {
    expect((await request(app).get('/api/v1/public/reviews/999999')).status).toBe(404);
    expect((await request(app).get('/api/v1/public/reviews/abc')).status).toBe(404);
  });
});
