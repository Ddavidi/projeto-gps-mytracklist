import { Router, Request, Response } from 'express';
import { UserController } from '../controllers/UserController';
import { requireAuth } from '../middleware/auth';
import { RetentionController } from '../controllers/RetentionController';
import { ControllerFactory } from '../factories/ControllerFactory';

export function createUserRouter(userController: UserController): Router {
  const router = Router();

  // Todas as rotas de utilizadores requerem autenticação
  router.use(requireAuth);

  /**
   * GET /users/me/reviews
   * Obtém as avaliações do utilizador autenticado.
   */
  router.get('/me/reviews', async (req: Request, res: Response) => {
    const result = await userController.getUserReviews(req.user!.userId, req.user!.userId);

    if (result.success) {
      res.json(result.reviews);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /users/search?q=query
   * Pesquisa utilizadores pelo nome (parcial).
   */
  router.get('/search', async (req: Request, res: Response) => {
    const query = req.query.q as string;

    if (!query) {
      res.status(400).json({ error: 'Termo de pesquisa obrigatório.' });
      return;
    }

    const result = await userController.searchUsers(query);

    if (result.success) {
      res.json(result.users);
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /users/:username/reviews
   * Obtém as avaliações de um utilizador específico (perfil público).
   */
  router.get('/:username/reviews', async (req: Request, res: Response) => {
    const { username } = req.params as { username: string };

    const targetUser = await userController.getUserByUsername(username);
    if (!targetUser) {
      res.status(404).json({ error: 'Utilizador não encontrado.' });
      return;
    }

    const result = await userController.getUserReviews(targetUser.id, req.user!.userId);

    if (result.success) {
      res.json({
        user: { 
          id: targetUser.id, 
          username: targetUser.username,
          name: (targetUser as any).name,
          avatar_url: targetUser.avatar_url,
          cover_url: targetUser.cover_url,
          bio: (targetUser as any).bio,
          favorite_genres: (targetUser as any).favorite_genres || [],
          created_at: (targetUser as any).created_at,
          spotify_connected: Boolean((targetUser as any).spotify_connected),
          is_private: Boolean((targetUser as any).is_private),
          listen_later_is_public: (targetUser as any).listen_later_is_public !== false,
        },
        reviews: result.reviews,
        reviewsCount: (result as any).reviewsCount ?? (result.reviews?.length || 0),
        isPrivateLocked: Boolean((result as any).isPrivateLocked),
        isBlocked: Boolean((result as any).isBlocked),
      });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  router.get('/me/notifications', async (req: Request, res: Response) => {
    const result = await userController.getNotifications(req.user!.userId);
    if (result.success) res.json(result.notifications);
    else res.status(500).json({ error: result.message });
  });

  /**
   * GET /users/me/progress?tz=-180
   * Sequência de dias avaliando e meta do ano. tz = offset do fuso em minutos (Brasília = -180).
   */
  router.get('/me/progress', async (req: Request, res: Response) => {
    const tz = req.query.tz !== undefined ? Number(req.query.tz) : -180;
    const result = await new RetentionController(ControllerFactory.getDatabase()).getProgress(req.user!.userId, tz);
    res.json(result);
  });

  /** PUT /users/me/goal  { target: number | null } */
  router.put('/me/goal', async (req: Request, res: Response) => {
    const result = await new RetentionController(ControllerFactory.getDatabase()).setYearlyGoal(req.user!.userId, req.body?.target);
    if (result.success) res.json(result);
    else res.status(400).json({ error: result.message });
  });

  router.put('/me/notifications/read', async (req: Request, res: Response) => {
    const result = await userController.markNotificationsAsRead(req.user!.userId);
    if (result.success) res.json({ message: 'Lidas' });
    else res.status(500).json({ error: result.message });
  });

  router.put('/me/password', async (req: Request, res: Response) => {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) {
      res.status(400).json({ error: 'Senhas obrigatórias' });
      return;
    }
    const result = await userController.changePassword(req.user!.userId, oldPassword, newPassword);
    if (result.success) res.json({ message: 'Senha atualizada' });
    else res.status(400).json({ error: result.message });
  });

  /**
   * GET /users/me/export
   * Exporta todos os dados do utilizador em JSON (portabilidade / backup).
   */
  router.get('/me/export', async (req: Request, res: Response) => {
    const result = await userController.exportUserData(req.user!.userId);
    if (result.success) res.json(result.exportData);
    else res.status(500).json({ error: result.message });
  });

  /**
   * POST /users/me/import-reviews
   * Importa avaliações de um backup JSON do MyTrackList ou CSV convertido.
   */
  router.post('/me/import-reviews', async (req: Request, res: Response) => {
    const reviews = Array.isArray(req.body?.reviews) ? req.body.reviews : [];
    const result = await userController.importUserReviews(req.user!.userId, reviews);
    if (result.success) {
      res.json({
        message: `${result.imported} avaliação(ões) importada(s) com sucesso!`,
        imported: result.imported,
        skipped: result.skipped,
      });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  /**
   * DELETE /users/me
   * Exclui permanentemente a conta do utilizador autenticado.
   */
  router.delete('/me', async (req: Request, res: Response) => {
    const confirmation = String(req.body?.confirmation || '').trim().toUpperCase();
    if (confirmation !== 'EXCLUIR') {
      res.status(400).json({ error: 'Digite EXCLUIR para confirmar a exclusão permanente da conta.' });
      return;
    }
    const result = await userController.deleteAccount(req.user!.userId);
    if (result.success) res.json({ message: 'Conta excluída permanentemente.' });
    else res.status(400).json({ error: result.message });
  });

  /** POST /users/me/feedback — envia sugestão ou relato de bug para o painel Admin */
  router.post('/me/feedback', async (req: Request, res: Response) => {
    const { category, message, appInfo } = req.body;
    const result = await userController.submitFeedback(req.user!.userId, category, message, appInfo);
    if (result.success) res.status(201).json({ message: 'Feedback enviado! Obrigado por ajudar a melhorar o MyTrackList.' });
    else res.status(400).json({ error: result.message });
  });

  return router;
}
