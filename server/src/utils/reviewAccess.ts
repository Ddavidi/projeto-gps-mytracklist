import { IDatabase } from '../interfaces/IDatabase';

export type ReviewAccess =
  | { ok: true; authorId: number }
  | { ok: false; status: 404 | 403; message: string };

/**
 * Quem pode ver (e, portanto, comentar, curtir e ver interações de) uma review.
 * Mesma regra das reviews da comunidade (ReviewController.getCommunityReviewsForItem):
 * - a autora sempre;
 * - review privada: só a autora;
 * - perfil privado: só quem segue a autora (pedido aceito);
 * - close friends: só quem está na lista de close friends da autora.
 */
export async function checkReviewAccess(db: IDatabase, reviewId: number, viewerId?: number): Promise<ReviewAccess> {
  const review = await db.get(
    `SELECT r.id, r."userId" AS author_id, COALESCE(r.visibility, 'public') AS visibility,
            COALESCE(u.is_private, FALSE) AS author_private
     FROM reviews r
     JOIN users u ON u.id = r."userId"
     WHERE r.id = ?`,
    [reviewId]
  );
  if (!review) return { ok: false, status: 404, message: 'Avaliação não encontrada.' };

  const authorId = Number(review.author_id);
  if (viewerId !== undefined && Number(viewerId) === authorId) return { ok: true, authorId };

  const denied = { ok: false as const, status: 403 as const, message: 'Você não tem acesso a esta avaliação.' };
  if (review.visibility === 'private' || !viewerId) {
    return review.visibility === 'public' && !Boolean(review.author_private) ? { ok: true, authorId } : denied;
  }

  if (Boolean(review.author_private)) {
    const follows = await db.get('SELECT 1 FROM follows WHERE "followerId" = ? AND "followingId" = ?', [viewerId, authorId]);
    if (!follows) return denied;
  }

  if (review.visibility === 'close_friends') {
    const isCloseFriend = await db.get('SELECT 1 FROM close_friends WHERE user_id = ? AND friend_id = ?', [authorId, viewerId]);
    if (!isCloseFriend) return denied;
  }

  return { ok: true, authorId };
}
