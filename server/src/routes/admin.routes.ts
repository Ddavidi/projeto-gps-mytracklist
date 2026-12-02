import { Router, Request, Response } from 'express';
import { AdminController } from '../controllers/AdminController';
import { requireAuth } from '../middleware/auth';
import { requireAdmin } from '../middleware/admin';

export function createAdminRouter(adminController: AdminController): Router {
  const router = Router();

  // Protege as rotas para apenas administradores autenticados
  router.use(requireAuth);
  router.use(requireAdmin);

  /**
   * GET /admin/stats
   * Retorna estatísticas globais da plataforma
   */
  router.get('/stats', async (req: Request, res: Response) => {
    const result = await adminController.getDashboardStats();

    if (result.success) {
      res.json(result.stats);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /** GET /admin/reports — fila de moderação de denúncias */
  router.get('/reports', async (_req: Request, res: Response) => {
    const result = await adminController.getReports();
    if (result.success) res.json({ reports: result.reports });
    else res.status(500).json({ error: result.message });
  });

  /** PUT /admin/reports/:id — resolve ou descarta denúncia (com opção de apagar conteúdo) */
  router.put('/reports/:id', async (req: Request, res: Response) => {
    const reportId = Number(req.params.id);
    if (isNaN(reportId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
    const deleteContent = Boolean(req.body?.deleteContent);
    const result = await adminController.resolveReport(reportId, status, deleteContent);
    if (result.success) res.json({ success: true });
    else res.status(400).json({ error: result.message });
  });

  router.get('/feedback', async (_req: Request, res: Response) => {
    const result = await adminController.getFeedback();
    if (result.success) res.json({ feedback: result.feedback });
    else res.status(500).json({ error: result.message });
  });

  router.put('/feedback/:id/resolve', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await adminController.resolveFeedback(id);
    if (result.success) res.json({ success: true });
    else res.status(400).json({ error: result.message });
  });

  return router;
}
