import { Router, Request, Response } from 'express';
import { SocialController } from '../controllers/SocialController';
import { requireAuth } from '../middleware/auth';
import { verifyToken } from '../utils/jwt';

function getOptionalUserId(req: Request): number | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return verifyToken(header.slice(7))?.userId;
}

type ItemType = 'track' | 'album' | 'artist';
const VALID_ITEM_TYPES: ItemType[] = ['track', 'album', 'artist'];

export function createSocialRouter(socialController: SocialController): Router {
  const router = Router();

  // =====================
  // Follow / Unfollow
  // =====================

  /**
   * POST /social/follow/:targetUserId
   * Segue um utilizador. Requer autenticação.
   */
  router.post('/follow/:targetUserId', requireAuth, async (req: Request, res: Response) => {
    const followingId = Number(req.params.targetUserId);
    const result = await socialController.followUser(req.user!.userId, followingId);

    if (result.success) {
      const status = (result as any).status || 'following';
      res.status(201).json({
        message: status === 'requested' ? 'Solicitação enviada com sucesso.' : 'A seguir utilizador com sucesso.',
        status,
      });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  /**
   * DELETE /social/follow/:targetUserId
   * Deixa de seguir um utilizador. Requer autenticação.
   */
  router.delete('/follow/:targetUserId', requireAuth, async (req: Request, res: Response) => {
    const followingId = Number(req.params.targetUserId);
    const result = await socialController.unfollowUser(req.user!.userId, followingId);

    if (result.success) {
      res.json({ message: 'Deixou de seguir o utilizador.' });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  /**
   * GET /social/followers/:userId
   * Lista seguidores de um utilizador. Público.
   */
  router.get('/followers/:userId', async (req: Request, res: Response) => {
    const result = await socialController.getFollowers(Number(req.params.userId));
    if (result.success) {
      res.json({ followers: result.followers, count: result.count });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /social/following/:userId
   * Lista quem um utilizador segue. Público.
   */
  router.get('/following/:userId', async (req: Request, res: Response) => {
    const result = await socialController.getFollowing(Number(req.params.userId));
    if (result.success) {
      res.json({ following: result.following, count: result.count });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /social/is-following/:targetUserId
   * Verifica se o utilizador autenticado segue outro. Requer autenticação.
   */
  router.get('/is-following/:targetUserId', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.isFollowing(
      req.user!.userId,
      Number(req.params.targetUserId)
    );
    if (result.success) {
      res.json({ isFollowing: result.isFollowing, isRequested: Boolean((result as any).isRequested) });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  // =====================
  // Follow Requests (Contas Privadas)
  // =====================

  router.get('/follow-requests', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.getFollowRequests(req.user!.userId);
    if (result.success) {
      res.json({ requests: result.requests });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  router.post('/follow-requests/:requesterId/accept', requireAuth, async (req: Request, res: Response) => {
    const requesterId = Number(req.params.requesterId);
    if (isNaN(requesterId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.acceptFollowRequest(req.user!.userId, requesterId);
    if (result.success) {
      res.json({ success: true, message: 'Solicitação aceita.' });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  router.delete('/follow-requests/:requesterId', requireAuth, async (req: Request, res: Response) => {
    const requesterId = Number(req.params.requesterId);
    if (isNaN(requesterId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.rejectFollowRequest(req.user!.userId, requesterId);
    if (result.success) {
      res.json({ success: true, message: 'Solicitação recusada.' });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  // =====================
  // Review Likes
  // =====================

  /**
   * POST /social/reviews/:reviewId/like
   * Curte uma avaliação. Requer autenticação.
   */
  router.post('/reviews/:reviewId/like', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.likeReview(
      req.user!.userId,
      Number(req.params.reviewId)
    );
    if (result.success) {
      res.status(201).json({ message: 'Avaliação curtida.' });
    } else {
      res.status((result as any).status || 400).json({ error: result.message });
    }
  });

  /**
   * DELETE /social/reviews/:reviewId/like
   * Remove curtida de uma avaliação. Requer autenticação.
   */
  router.delete('/reviews/:reviewId/like', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.unlikeReview(
      req.user!.userId,
      Number(req.params.reviewId)
    );
    if (result.success) {
      res.json({ message: 'Curtida removida.' });
    } else {
      res.status(400).json({ error: result.message });
    }
  });

  /**
   * GET /social/reviews/:reviewId/likes
   * Retorna quem curtiu uma avaliação. Público.
   */
  router.get('/reviews/:reviewId/likes', async (req: Request, res: Response) => {
    const result = await socialController.getReviewLikesWithUsers(Number(req.params.reviewId), getOptionalUserId(req));
    if (result.success) {
      res.json({ likes: result.likes, count: result.count });
    } else {
      res.status((result as any).status || 500).json({ error: result.message });
    }
  });

  /**
   * GET /social/suggestions
   * Quem seguir: gosto parecido primeiro, depois perfis populares.
   */
  router.get('/suggestions', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.getFollowSuggestions(req.user!.userId, Number(req.query.limit) || 8);
    if (result.success) res.json(result.suggestions);
    else res.status(500).json({ error: result.message });
  });

  // =====================
  // Feed
  // =====================

  /**
   * GET /social/feed?limit=20&offset=0
   * Retorna o feed social do utilizador autenticado. Requer autenticação.
   */
  router.get('/feed', requireAuth, async (req: Request, res: Response) => {
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const scope = req.query.scope === 'community' ? 'community' : 'following';
    const rawType = String(req.query.type || 'all');
    const itemType = VALID_ITEM_TYPES.includes(rawType as ItemType) ? (rawType as ItemType) : 'all';
    const result = await socialController.getFeed(req.user!.userId, limit, offset, scope, itemType);
    if (result.success) {
      res.json({ feed: result.feed, hasMore: result.hasMore });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  router.get('/recommendations', requireAuth, async (req: Request, res: Response) => {
    const limit = Math.min(Number(req.query.limit) || 8, 20);
    const result = await socialController.getRecommendations(req.user!.userId, limit);
    if (result.success) res.json({ recommendations: result.recommendations, source: result.source });
    else res.status(500).json({ error: result.message });
  });

  // =====================
  // Friends Reviews (AniList-style)
  // =====================

  /**
   * GET /social/friends-reviews/:itemType/:itemId
   * Retorna avaliações de amigos (seguidos) para um item específico.
   * Requer autenticação.
   */
  router.get('/friends-reviews/:itemType/:itemId', requireAuth, async (req: Request, res: Response) => {
    const { itemType, itemId } = req.params as { itemType: string; itemId: string };

    if (!VALID_ITEM_TYPES.includes(itemType as ItemType)) {
      res.status(400).json({ error: 'Tipo de item inválido. Use: track, album ou artist.' });
      return;
    }

    const result = await socialController.getFriendsReviews(
      req.user!.userId,
      itemType as ItemType,
      itemId
    );

    if (result.success) {
      res.json({ friendsReviews: result.friendsReviews });
    } else {
      res.status(500).json({ error: result.message });
    }
  });

  /**
   * GET /social/compatibility/:targetUserId
   * Calcula a afinidade musical (Taste Match %) entre o usuário logado e outro perfil.
   */
  router.get('/compatibility/:targetUserId', requireAuth, async (req: Request, res: Response) => {
    const targetUserId = Number(req.params.targetUserId);
    if (isNaN(targetUserId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.getCompatibility(req.user!.userId, targetUserId);
    if (result.success) res.json(result.compatibility);
    else res.status(500).json({ error: result.message });
  });

  // =====================
  // Close Friends (Melhores Amigos)
  // =====================

  router.get('/close-friends', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.getCloseFriends(req.user!.userId);
    if (result.success) res.json({ closeFriends: result.closeFriends });
    else res.status(500).json({ error: result.message });
  });

  router.post('/close-friends/:friendId', requireAuth, async (req: Request, res: Response) => {
    const friendId = Number(req.params.friendId);
    if (isNaN(friendId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.addCloseFriend(req.user!.userId, friendId);
    if (result.success) res.status(201).json({ success: true });
    else res.status(400).json({ error: result.message });
  });

  router.delete('/close-friends/:friendId', requireAuth, async (req: Request, res: Response) => {
    const friendId = Number(req.params.friendId);
    if (isNaN(friendId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.removeCloseFriend(req.user!.userId, friendId);
    if (result.success) res.json({ success: true });
    else res.status(400).json({ error: result.message });
  });

  // =====================
  // Bloqueio e Denúncias
  // =====================

  router.get('/blocked', requireAuth, async (req: Request, res: Response) => {
    const result = await socialController.getBlockedUsers(req.user!.userId);
    if (result.success) res.json({ blockedUsers: result.blockedUsers });
    else res.status(500).json({ error: result.message });
  });

  router.post('/block/:targetUserId', requireAuth, async (req: Request, res: Response) => {
    const targetId = Number(req.params.targetUserId);
    if (isNaN(targetId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.blockUser(req.user!.userId, targetId);
    if (result.success) res.status(201).json({ success: true, message: 'Usuário bloqueado.' });
    else res.status(400).json({ error: result.message });
  });

  router.delete('/block/:targetUserId', requireAuth, async (req: Request, res: Response) => {
    const targetId = Number(req.params.targetUserId);
    if (isNaN(targetId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const result = await socialController.unblockUser(req.user!.userId, targetId);
    if (result.success) res.json({ success: true, message: 'Usuário desbloqueado.' });
    else res.status(400).json({ error: result.message });
  });

  router.post('/report', requireAuth, async (req: Request, res: Response) => {
    const { targetType, targetId, reason } = req.body;
    const idNum = Number(targetId);
    if (!targetType || isNaN(idNum)) {
      res.status(400).json({ error: 'Dados da denúncia inválidos.' });
      return;
    }
    const result = await socialController.reportContent(req.user!.userId, String(targetType), idNum, String(reason || ''));
    if (result.success) res.status(201).json({ success: true, message: 'Denúncia enviada para análise.' });
    else res.status(400).json({ error: result.message });
  });

  return router;
}
