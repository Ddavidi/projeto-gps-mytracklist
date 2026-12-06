import { Router, Request, Response } from 'express';
import { ReviewController } from '../controllers/ReviewController';
import { requireAuth } from '../middleware/auth';
import { verifyToken } from '../utils/jwt';

function getOptionalUserId(req: Request): number | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const payload = verifyToken(header.slice(7));
  return payload?.userId;
}

type ItemType = 'track' | 'album' | 'artist';
const VALID_ITEM_TYPES: ItemType[] = ['track', 'album', 'artist'];

export function createReviewRouter(reviewController: ReviewController): Router {
  const router = Router();

  // ==========================
  // ROTAS PÚBLICAS
  // ==========================

  /**
   * GET /reviews/top/:itemType
   * Obtém os itens mais bem avaliados (dashboard discovery)
   */
  router.get('/top/:itemType', async (req: Request, res: Response) => {
    const { itemType } = req.params as { itemType: string };

    if (!VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido. Use: track, album ou artist.' });
      return;
    }

    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;
    const result = await reviewController.getTopRatedItems(itemType as ItemType, limit);

    if (result.success) {
      res.json(result.items);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /reviews/charts?type=album&period=week|month|all&vibe=...&sort=rating|popular
   * Charts públicos da comunidade.
   */
  router.get('/charts', async (req: Request, res: Response) => {
    const itemType = (req.query.type as string) || 'album';
    if (!VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido.' });
      return;
    }
    const period = (['week', 'month', 'all'].includes(String(req.query.period)) ? req.query.period : 'all') as 'week' | 'month' | 'all';
    const vibe = req.query.vibe ? String(req.query.vibe) : undefined;
    const sort = req.query.sort === 'popular' ? 'popular' : 'rating';
    const limit = req.query.limit ? Math.min(parseInt(String(req.query.limit), 10) || 24, 50) : 24;

    const result = await reviewController.getCommunityCharts(itemType as ItemType, period, vibe, sort, limit);
    if (result.success) res.json(result.items);
    else res.status(500).json({ error: result.message });
  });

  /**
   * GET /reviews/diary/:userId
   * Diário musical de um usuário.
   */
  router.get('/diary/:userId', async (req: Request, res: Response) => {
    const userId = Number(req.params.userId);
    if (isNaN(userId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await reviewController.getUserDiary(userId, getOptionalUserId(req));
    if (result.success) res.json(result.entries);
    else res.status(500).json({ error: result.message });
  });

  /**
   * GET /reviews/wrapped/:userId?year=2026
   * Retrospectiva anual do usuário.
   */
  router.get('/wrapped/:userId', async (req: Request, res: Response) => {
    const userId = Number(req.params.userId);
    if (isNaN(userId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const year = Number(req.query.year) || new Date().getFullYear();
    const result = await reviewController.getUserWrapped(userId, year, getOptionalUserId(req));
    if (result.success) res.json(result.wrapped);
    else res.status(500).json({ error: result.message });
  });

  /**
   * GET /reviews/community/:itemType/:itemId
   * Avaliações públicas da comunidade para um item (respeita perfis privados e Close Friends).
   */
  router.get('/community/:itemType/:itemId', async (req: Request, res: Response) => {
    const { itemType, itemId } = req.params as { itemType: string; itemId: string };
    if (!VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido. Use: track, album ou artist.' });
      return;
    }
    const result = await reviewController.getCommunityReviewsForItem(
      itemType as ItemType,
      itemId,
      getOptionalUserId(req)
    );
    if (result.success) {
      res.json({ reviews: result.reviews });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  // Todas as rotas de reviews abaixo requerem autenticação
  router.use(requireAuth);



  /**
   * POST /reviews/batch
   * Obtém as avaliações do utilizador para um lote de itens.
   * Body: { items: { itemType: 'track'|'album'|'artist', itemId: string }[] }
   */
  router.post('/batch', async (req: Request, res: Response) => {
    const { items } = req.body;
    if (!items || !Array.isArray(items)) {
      res.status(400).json({ error: 'Formato inválido. Requer array de items.' });
      return;
    }
    const result = await reviewController.getReviewsForItems(req.user!.userId, items);
    if (result.success) {
      res.json(result.reviews);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /reviews/stats/:itemType/:itemId
   * Obtém as estatísticas de um item (média de notas e distribuição).
   */
  router.get('/stats/:itemType/:itemId', async (req: Request, res: Response) => {
    const { itemType, itemId } = req.params as { itemType: string; itemId: string };

    if (!VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido. Use: track, album ou artist.' });
      return;
    }

    const result = await reviewController.getItemStats(itemType as ItemType, itemId);

    if (result.success) {
      res.json(result.stats);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  // ==========================
  // COMENTÁRIOS
  // ==========================

  /**
   * GET /reviews/view/:id
   * Uma review (com curtidas e contagem de comentários) para quem está logado e pode vê-la.
   * É o destino das notificações de curtida, comentário e menção.
   */
  router.get('/view/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(404).json({ error: 'Avaliação não encontrada.' });
      return;
    }
    const result = await reviewController.getReviewForViewer(id, req.user!.userId);
    if (result.success) res.json(result.review);
    else res.status((result as any).status || 500).json({ error: result.message });
  });

  router.get('/:reviewId/comments', async (req: Request, res: Response) => {
    const result = await reviewController.getReviewComments(Number(req.params.reviewId), req.user!.userId);
    if (result.success) res.json(result.comments);
    else res.status((result as any).status || 500).json({ error: result.message });
  });

  router.post('/:reviewId/comments', async (req: Request, res: Response) => {
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: 'O comentário é obrigatório.' });

    const result = await reviewController.addComment(Number(req.params.reviewId), req.user!.userId, content);
    if (result.success) res.status(201).json({ success: true, message: 'Comentário adicionado.' });
    else res.status((result as any).status || 400).json({ error: result.message });
  });

  router.post('/comments/:commentId/like', async (req: Request, res: Response) => {
    const result = await reviewController.likeComment(req.user!.userId, Number(req.params.commentId));
    if (result.success) res.status(201).json({ success: true });
    else res.status((result as any).status || 400).json({ error: result.message });
  });

  router.delete('/comments/:commentId/like', async (req: Request, res: Response) => {
    const result = await reviewController.unlikeComment(req.user!.userId, Number(req.params.commentId));
    if (result.success) res.json({ success: true });
    else res.status(400).json({ error: result.message });
  });

  /**
   * GET /reviews/:itemType/:itemId
   * Obtém a avaliação do utilizador autenticado para um item (track, album ou artist).
   */
  router.get('/:itemType/:itemId', async (req: Request, res: Response) => {
    const { itemType, itemId } = req.params as { itemType: string; itemId: string };

    if (!VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido. Use: track, album ou artist.' });
      return;
    }

    const result = await reviewController.getReviewForItem(
      req.user!.userId,
      itemType as ItemType,
      itemId
    );

    if (result.success) {
      res.json(result.review);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * POST /reviews
   * Cria uma nova avaliação.
   * Body: { itemId, itemType, rating, reviewText? }
   */
  router.post('/', async (req: Request, res: Response) => {
    const {
      itemId,
      itemType,
      rating,
      reviewText,
      itemName,
      itemImageUrl,
      itemPreviewUrl,
      listenedAt,
      isRelisten,
      vibeTags,
      hasSpoiler,
      visibility,
    } = req.body;

    if (!itemId) {
      res.status(400).json({ error: 'ID do item é obrigatório.' });
      return;
    }
    if (rating === undefined || rating === null || rating === '' || isNaN(Number(rating))) {
      res.status(400).json({ error: 'É obrigatório selecionar uma nota de 0 a 10 para avaliar.' });
      return;
    }
    if (Number(rating) < 0 || Number(rating) > 10) {
      res.status(400).json({ error: 'A nota deve estar entre 0 e 10.' });
      return;
    }
    if (!itemType || !VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido. Use: track, album ou artist.' });
      return;
    }

    const result = await reviewController.createReview(
      req.user!.userId,
      itemType as ItemType,
      itemId,
      Number(rating),
      reviewText,
      itemName,
      itemImageUrl,
      itemPreviewUrl,
      { listenedAt, isRelisten, vibeTags, hasSpoiler, visibility }
    );

    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  /**
   * PUT /reviews/:reviewId
   * Atualiza uma avaliação existente.
   * Body: { rating, reviewText?, listenedAt?, isRelisten?, vibeTags?, hasSpoiler? }
   */
  router.put('/:reviewId', async (req: Request, res: Response) => {
    const { rating, reviewText, listenedAt, isRelisten, vibeTags, hasSpoiler, visibility } = req.body;
    if (rating !== undefined && (rating === null || rating === '' || isNaN(Number(rating)) || Number(rating) < 0 || Number(rating) > 10)) {
      res.status(400).json({ error: 'A avaliação deve ser uma nota válida de 0 a 10.' });
      return;
    }
    const result = await reviewController.updateReview(
      Number(req.params.reviewId!),
      req.user!.userId,
      Number(rating),
      reviewText,
      { listenedAt, isRelisten, vibeTags, hasSpoiler, visibility }
    );

    if (result.success) {
      res.json({ message: 'Avaliação atualizada com sucesso.' });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  /**
   * DELETE /reviews/:reviewId
   * Apaga uma avaliação.
   */
  router.delete('/:reviewId', async (req: Request, res: Response) => {
    const result = await reviewController.deleteReview(
      Number(req.params.reviewId!),
      req.user!.userId
    );

    if (result.success) {
      res.json({ message: 'Avaliação apagada com sucesso.' });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  return router;
}
