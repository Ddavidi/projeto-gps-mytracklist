import { Router, Request, Response } from 'express';
import { ReviewController } from '../controllers/ReviewController';

/**
 * Rotas públicas (sem login), usadas pelos links compartilhados.
 */
export function createPublicRouter(reviewController: ReviewController): Router {
  const router = Router();

  /**
   * GET /public/reviews/:id
   * Uma review pública, para a página /review/:id e a prévia do link (Open Graph).
   */
  router.get('/reviews/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(404).json({ error: 'Avaliação não encontrada.' });
      return;
    }
    const result = await reviewController.getPublicReview(id);
    if (result.success) {
      res.set('Cache-Control', 'public, max-age=60');
      res.json(result.review);
    } else {
      res.status((result as any).status || 500).json({ error: result.message });
    }
  });

  return router;
}
