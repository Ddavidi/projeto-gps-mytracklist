import { IDatabase } from '../interfaces/IDatabase';
import { checkReviewAccess } from '../utils/reviewAccess';
import { createNotification } from '../services/NotificationService';

type ItemType = 'track' | 'album' | 'artist';

export class SocialController {
  constructor(private db: IDatabase) {}

  // =====================
  // Follow / Unfollow
  // =====================

  /**
   * Segue um utilizador (ou cria solicitação pendente se o perfil alvo for privado).
   */
  async followUser(followerId: number, followingId: number) {
    if (followerId === followingId) {
      return { success: false, message: 'Não pode seguir a si mesmo.' };
    }
    try {
      const targetUser = await this.db.get(
        'SELECT id, is_private FROM users WHERE id = ?',
        [followingId]
      );
      if (!targetUser) {
        return { success: false, message: 'Utilizador não encontrado.' };
      }

      const alreadyFollowing = await this.db.get(
        'SELECT id FROM follows WHERE "followerId" = ? AND "followingId" = ?',
        [followerId, followingId]
      );
      if (alreadyFollowing) {
        return { success: true, status: 'following' as const };
      }

      if (Boolean(targetUser.is_private)) {
        const existingReq = await this.db.get(
          'SELECT id FROM follow_requests WHERE requester_id = ? AND target_id = ?',
          [followerId, followingId]
        );
        if (!existingReq) {
          await this.db.run(
            'INSERT INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
            [followerId, followingId]
          );
          await createNotification(this.db, { userId: followingId, actorId: followerId, type: 'follow_request' });
        }
        return { success: true, status: 'requested' as const };
      }

      await this.db.run(
        'INSERT INTO follows ("followerId", "followingId", "createdAt") VALUES (?, ?, CURRENT_TIMESTAMP)',
        [followerId, followingId]
      );
      await createNotification(this.db, { userId: followingId, actorId: followerId, type: 'follow' });
      return { success: true, status: 'following' as const };
    } catch (error: any) {
      if (
        error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
        error.code === '23505' ||
        (error.message && error.message.includes('unique'))
      ) {
        return { success: true, status: 'following' as const };
      }
      console.error('Erro ao seguir utilizador:', error);
      return { success: false, message: 'Falha ao seguir utilizador.' };
    }
  }

  /**
   * Deixa de seguir um utilizador ou cancela solicitação pendente.
   */
  async unfollowUser(followerId: number, followingId: number) {
    try {
      const followRes = await this.db.run(
        'DELETE FROM follows WHERE "followerId" = ? AND "followingId" = ?',
        [followerId, followingId]
      );
      const reqRes = await this.db.run(
        'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
        [followerId, followingId]
      );
      if (followRes.changes === 0 && reqRes.changes === 0) {
        return { success: false, message: 'Não estava a seguir nem havia solicitação pendente.' };
      }
      return { success: true };
    } catch (error) {
      console.error('Erro ao deixar de seguir:', error);
      return { success: false, message: 'Falha ao deixar de seguir.' };
    }
  }

  /**
   * Retorna a lista de seguidores de um utilizador com contagem total.
   */
  async getFollowers(userId: number) {
    try {
      const followers = await this.db.all(
        `SELECT u.id, u.username, u.name, u.avatar_url as user_avatar, f."createdAt" as followed_at
         FROM follows f
         JOIN users u ON u.id = f."followerId"
         WHERE f."followingId" = ?
         ORDER BY f."createdAt" DESC`,
        [userId]
      );
      return { success: true, followers, count: followers.length };
    } catch (error) {
      console.error('Erro ao buscar seguidores:', error);
      return { success: false, message: 'Falha ao buscar seguidores.' };
    }
  }

  /**
   * Retorna a lista de utilizadores que um utilizador segue com contagem total.
   */
  async getFollowing(userId: number) {
    try {
      const following = await this.db.all(
        `SELECT u.id, u.username, u.name, u.avatar_url as user_avatar, f."createdAt" as followed_at
         FROM follows f
         JOIN users u ON u.id = f."followingId"
         WHERE f."followerId" = ?
         ORDER BY f."createdAt" DESC`,
        [userId]
      );
      return { success: true, following, count: following.length };
    } catch (error) {
      console.error('Erro ao buscar seguindo:', error);
      return { success: false, message: 'Falha ao buscar lista de seguindo.' };
    }
  }

  /**
   * Verifica se um utilizador segue outro ou tem solicitação pendente.
   */
  async isFollowing(followerId: number, followingId: number) {
    try {
      const [followRow, requestRow] = await Promise.all([
        this.db.get(
          'SELECT id FROM follows WHERE "followerId" = ? AND "followingId" = ?',
          [followerId, followingId]
        ),
        this.db.get(
          'SELECT id FROM follow_requests WHERE requester_id = ? AND target_id = ?',
          [followerId, followingId]
        ),
      ]);
      return { success: true, isFollowing: !!followRow, isRequested: !!requestRow };
    } catch (error) {
      console.error('Erro ao verificar seguimento:', error);
      return { success: false, message: 'Falha ao verificar seguimento.' };
    }
  }

  /**
   * Lista solicitações pendentes recebidas pelo utilizador (perfil privado).
   */
  async getFollowRequests(userId: number) {
    try {
      const requests = await this.db.all(
        `SELECT fr.id, fr.requester_id, fr.created_at,
                u.username, u.name, u.avatar_url
         FROM follow_requests fr
         JOIN users u ON u.id = fr.requester_id
         WHERE fr.target_id = ?
         ORDER BY fr.created_at DESC`,
        [userId]
      );
      return { success: true, requests: requests || [] };
    } catch (error) {
      console.error('Erro ao buscar solicitações de seguimento:', error);
      return { success: false, message: 'Falha ao buscar solicitações.' };
    }
  }

  /**
   * Aceita uma solicitação: o solicitante vira seguidor do dono (unidirecional).
   */
  async acceptFollowRequest(targetUserId: number, requesterId: number) {
    try {
      const existing = await this.db.get(
        'SELECT id FROM follow_requests WHERE requester_id = ? AND target_id = ?',
        [requesterId, targetUserId]
      );
      if (!existing) {
        return { success: false, message: 'Solicitação não encontrada.' };
      }

      try {
        await this.db.run(
          'INSERT INTO follows ("followerId", "followingId", "createdAt") VALUES (?, ?, CURRENT_TIMESTAMP)',
          [requesterId, targetUserId]
        );
      } catch (err: any) {
        if (err.code !== 'SQLITE_CONSTRAINT_UNIQUE' && err.code !== '23505') {
          throw err;
        }
      }

      await this.db.run(
        'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
        [requesterId, targetUserId]
      );

      await createNotification(this.db, { userId: requesterId, actorId: targetUserId, type: 'follow_accepted' });

      return { success: true };
    } catch (error) {
      console.error('Erro ao aceitar solicitação:', error);
      return { success: false, message: 'Falha ao aceitar solicitação.' };
    }
  }

  /**
   * Recusa e remove uma solicitação pendente.
   */
  async rejectFollowRequest(targetUserId: number, requesterId: number) {
    try {
      await this.db.run(
        'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
        [requesterId, targetUserId]
      );
      return { success: true };
    } catch (error) {
      console.error('Erro ao recusar solicitação:', error);
      return { success: false, message: 'Falha ao recusar solicitação.' };
    }
  }

  // =====================
  // Review Likes
  // =====================

  /**
   * Curte uma avaliação.
   */
  async likeReview(userId: number, reviewId: number) {
    try {
      const access = await checkReviewAccess(this.db, reviewId, userId);
      if (!access.ok) return { success: false, status: access.status, message: access.message };

      await this.db.run(
        'INSERT INTO review_likes ("userId", "reviewId", "createdAt") VALUES (?, ?, CURRENT_TIMESTAMP)',
        [userId, reviewId]
      );
      if (access.authorId !== userId) {
        await createNotification(this.db, { userId: access.authorId, actorId: userId, type: 'like', referenceId: reviewId });
      }
      return { success: true };
    } catch (error: any) {
      if (
        error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
        error.code === '23505' ||
        (error.message && error.message.includes('unique'))
      ) {
        return { success: false, message: 'Já curtiu esta avaliação.' };
      }
      console.error('Erro ao curtir avaliação:', error);
      return { success: false, message: 'Falha ao curtir avaliação.' };
    }
  }

  /**
   * Remove curtida de uma avaliação.
   */
  async unlikeReview(userId: number, reviewId: number) {
    try {
      const result = await this.db.run(
        'DELETE FROM review_likes WHERE "userId" = ? AND "reviewId" = ?',
        [userId, reviewId]
      );
      if (result.changes === 0) {
        return { success: false, message: 'Curtida não encontrada.' };
      }
      return { success: true };
    } catch (error) {
      console.error('Erro ao descurtir avaliação:', error);
      return { success: false, message: 'Falha ao descurtir avaliação.' };
    }
  }

  /**
   * Retorna quem curtiu uma avaliação (id do user, username) + contagem total.
   */
  async getReviewLikesWithUsers(reviewId: number, requesterId?: number) {
    try {
      const access = await checkReviewAccess(this.db, reviewId, requesterId);
      if (!access.ok) return { success: false, status: access.status, message: access.message };

      const likes = await this.db.all(
        `SELECT u.id, u.username, rl."createdAt" as liked_at
         FROM review_likes rl
         JOIN users u ON u.id = rl."userId"
         WHERE rl."reviewId" = ?
         ORDER BY rl."createdAt" DESC`,
        [reviewId]
      );
      return { success: true, likes, count: likes.length };
    } catch (error) {
      console.error('Erro ao buscar curtidas:', error);
      return { success: false, message: 'Falha ao buscar curtidas.' };
    }
  }

  // =====================
  // Feed
  // =====================

  private parseJsonArray(raw: any): string[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * Retorna o feed social: avaliações recentes dos utilizadores seguidos.
   */
  async getFeed(userId: number, limit: number = 20, offset: number = 0) {
    try {
      const rows = await this.db.all(
        `SELECT
           r.id,
           r.item_id,
           r.item_type,
           r.item_name,
           r.item_image_url,
           r.item_preview_url,
           r.rating,
           r.review_text,
           r.listened_at,
           r.is_relisten,
           r.vibe_tags,
           r.has_spoiler,
           COALESCE(r.visibility, 'public') as visibility,
           r."createdAt",
           r."updatedAt",
           u.id as author_id,
           u.username as author_username,
           u.name as author_name,
           u.avatar_url as author_avatar,
           (SELECT COUNT(*) FROM review_likes rl WHERE rl."reviewId" = r.id) as likes_count,
           (SELECT 1 FROM review_likes rl2 WHERE rl2."reviewId" = r.id AND rl2."userId" = ?) as is_liked,
           (SELECT COUNT(*) FROM review_comments rc WHERE rc.review_id = r.id) as comments_count
         FROM reviews r
         JOIN users u ON u.id = r."userId"
         WHERE r."userId" IN (
           SELECT "followingId" FROM follows WHERE "followerId" = ?
         )
         AND (
           COALESCE(r.visibility, 'public') = 'public'
           OR (
             r.visibility = 'close_friends'
             AND EXISTS (
               SELECT 1 FROM close_friends cf WHERE cf.user_id = r."userId" AND cf.friend_id = ?
             )
           )
         )
         ORDER BY r."createdAt" DESC
         LIMIT ? OFFSET ?`,
        [userId, userId, userId, limit, offset]
      );
      const feed = (rows || []).map((row: any) => ({
        ...row,
        vibe_tags: this.parseJsonArray(row.vibe_tags),
        is_relisten: Boolean(row.is_relisten),
        has_spoiler: Boolean(row.has_spoiler),
      }));
      return { success: true, feed, hasMore: feed.length === limit };
    } catch (error) {
      console.error('Erro ao buscar feed:', error);
      return { success: false, message: 'Falha ao buscar feed.' };
    }
  }

  /**
   * Retorna as avaliações de amigos (utilizadores seguidos) para um item específico.
   */
  async getFriendsReviews(userId: number, itemType: ItemType, itemId: string) {
    try {
      const rows = await this.db.all(
        `SELECT
           r.id,
           r.rating,
           r.review_text,
           r.vibe_tags,
           r.has_spoiler,
           r.is_relisten,
           COALESCE(r.visibility, 'public') as visibility,
           r."createdAt",
           u.id as author_id,
           u.username as author_username,
           u.name as author_name,
           u.avatar_url as author_avatar,
           (SELECT COUNT(*) FROM review_likes rl WHERE rl."reviewId" = r.id) as likes_count,
           (SELECT 1 FROM review_likes rl2 WHERE rl2."reviewId" = r.id AND rl2."userId" = ?) as is_liked,
           (SELECT COUNT(*) FROM review_comments rc WHERE rc.review_id = r.id) as comments_count
         FROM reviews r
         JOIN users u ON u.id = r."userId"
         WHERE r."userId" IN (
           SELECT "followingId" FROM follows WHERE "followerId" = ?
         )
         AND r.item_id = ?
         AND r.item_type = ?
         AND (
           COALESCE(r.visibility, 'public') = 'public'
           OR (
             r.visibility = 'close_friends'
             AND EXISTS (
               SELECT 1 FROM close_friends cf WHERE cf.user_id = r."userId" AND cf.friend_id = ?
             )
           )
         )
         ORDER BY r."createdAt" DESC`,
        [userId, userId, itemId, itemType, userId]
      );
      const friendsReviews = (rows || []).map((row: any) => ({
        ...row,
        vibe_tags: this.parseJsonArray(row.vibe_tags),
        is_relisten: Boolean(row.is_relisten),
        has_spoiler: Boolean(row.has_spoiler),
      }));
      return { success: true, friendsReviews };
    } catch (error) {
      console.error('Erro ao buscar avaliações de amigos:', error);
      return { success: false, message: 'Falha ao buscar avaliações de amigos.' };
    }
  }

  /**
   * Calcula a compatibilidade musical (Taste Match %) entre dois usuários.
   */
  async getCompatibility(currentUserId: number, targetUserId: number) {
    try {
      const [meUser, targetUser, myReviews, targetReviews] = await Promise.all([
        this.db.get('SELECT id, username, favorite_genres FROM users WHERE id = ?', [currentUserId]),
        this.db.get('SELECT id, username, favorite_genres FROM users WHERE id = ?', [targetUserId]),
        this.db.all('SELECT item_id, item_type, item_name, item_image_url, rating FROM reviews WHERE "userId" = ?', [currentUserId]),
        this.db.all('SELECT item_id, item_type, item_name, item_image_url, rating FROM reviews WHERE "userId" = ?', [targetUserId]),
      ]);

      const myGenres = this.parseJsonArray(meUser?.favorite_genres);
      const targetGenres = this.parseJsonArray(targetUser?.favorite_genres);
      const sharedGenres = myGenres.filter((g) => targetGenres.includes(g));

      const targetMap = new Map<string, any>();
      for (const r of targetReviews || []) {
        targetMap.set(`${r.item_type}:${r.item_id}`, r);
      }

      const common: Array<{
        item_id: string;
        item_type: string;
        item_name: string;
        item_image_url: string;
        my_rating: number;
        their_rating: number;
        diff: number;
      }> = [];

      for (const mine of myReviews || []) {
        const theirs = targetMap.get(`${mine.item_type}:${mine.item_id}`);
        if (theirs) {
          const myScore = Number(mine.rating);
          const theirScore = Number(theirs.rating);
          common.push({
            item_id: mine.item_id,
            item_type: mine.item_type,
            item_name: mine.item_name || theirs.item_name || 'Item',
            item_image_url: mine.item_image_url || theirs.item_image_url || '',
            my_rating: myScore,
            their_rating: theirScore,
            diff: Math.abs(myScore - theirScore),
          });
        }
      }

      let ratingScore: number | null = null;
      if (common.length > 0) {
        const avgDiff = common.reduce((acc, c) => acc + c.diff, 0) / common.length;
        ratingScore = Math.max(0, Math.min(100, Math.round(100 - avgDiff * 11)));
      }

      let genreScore: number | null = null;
      const unionGenres = new Set([...myGenres, ...targetGenres]);
      if (unionGenres.size > 0 && myGenres.length > 0 && targetGenres.length > 0) {
        genreScore = Math.round((sharedGenres.length / Math.min(myGenres.length, targetGenres.length)) * 100);
      }

      let score: number | null = null;
      if (ratingScore !== null && genreScore !== null) {
        score = Math.round(ratingScore * 0.72 + genreScore * 0.28);
      } else if (ratingScore !== null) {
        score = ratingScore;
      } else if (genreScore !== null) {
        score = genreScore;
      }

      const lovedByBoth = common
        .filter((c) => c.my_rating >= 8 && c.their_rating >= 8)
        .sort((a, b) => (b.my_rating + b.their_rating) - (a.my_rating + a.their_rating))
        .slice(0, 4);

      const disagreements = common
        .filter((c) => c.diff >= 3)
        .sort((a, b) => b.diff - a.diff)
        .slice(0, 3);

      return {
        success: true,
        compatibility: {
          score,
          commonCount: common.length,
          sharedGenres,
          lovedByBoth,
          disagreements,
        },
      };
    } catch (error) {
      console.error('Erro ao calcular compatibilidade:', error);
      return { success: false, message: 'Falha ao calcular compatibilidade.' };
    }
  }

  /**
   * Sugestões de quem seguir: pessoas que avaliaram os mesmos itens com notas parecidas
   * (mesma fórmula da compatibilidade: 100 - diferença média × 11). Só usa reviews públicas
   * da outra pessoa, para não revelar notas privadas. Sem itens em comum suficientes,
   * completa com os perfis mais seguidos.
   */
  async getFollowSuggestions(userId: number, limit: number = 8) {
    try {
      const safeLimit = Math.max(1, Math.min(20, Number(limit) || 8));
      const exclude = `
        u.id <> ?
        AND u.id NOT IN (SELECT "followingId" FROM follows WHERE "followerId" = ?)
        AND u.id NOT IN (SELECT target_id FROM follow_requests WHERE requester_id = ?)`;
      const similar = await this.db.all(
        `SELECT u.id, u.username, u.name, u.avatar_url,
                COUNT(*) AS common_count,
                AVG(ABS(r1.rating - r2.rating)) AS avg_diff
         FROM reviews r1
         JOIN reviews r2 ON r2.item_id = r1.item_id AND r2.item_type = r1.item_type AND r2."userId" <> r1."userId"
         JOIN users u ON u.id = r2."userId"
         WHERE r1."userId" = ?
           AND COALESCE(r2.visibility, 'public') = 'public'
           AND ${exclude}
         GROUP BY u.id, u.username, u.name, u.avatar_url
         HAVING COUNT(*) >= 2
         ORDER BY AVG(ABS(r1.rating - r2.rating)) ASC, COUNT(*) DESC
         LIMIT ?`,
        [userId, userId, userId, userId, safeLimit * 3]
      );
      const scored = (similar || [])
        .map((r: any) => ({
          id: Number(r.id),
          username: r.username,
          name: r.name || '',
          avatar_url: r.avatar_url || '',
          common_count: Number(r.common_count),
          score: Math.max(0, Math.min(100, Math.round(100 - Number(r.avg_diff) * 11))),
          reason: 'taste' as const,
        }))
        .filter((r: any) => r.score >= 50)
        .sort((a: any, b: any) => b.score - a.score || b.common_count - a.common_count)
        .slice(0, safeLimit);

      if (scored.length < safeLimit) {
        const taken = scored.map((s: any) => s.id);
        const popular = await this.db.all(
          `SELECT u.id, u.username, u.name, u.avatar_url,
                  (SELECT COUNT(*) FROM follows f WHERE f."followingId" = u.id) AS followers
           FROM users u
           WHERE ${exclude}
           ORDER BY followers DESC, u.id DESC
           LIMIT ?`,
          [userId, userId, userId, safeLimit + taken.length]
        );
        for (const p of popular || []) {
          if (scored.length >= safeLimit) break;
          if (taken.includes(Number(p.id))) continue;
          scored.push({
            id: Number(p.id),
            username: p.username,
            name: p.name || '',
            avatar_url: p.avatar_url || '',
            common_count: 0,
            score: null as any,
            reason: 'popular' as any,
          });
        }
      }
      return { success: true, suggestions: scored };
    } catch (error) {
      console.error('Erro ao buscar sugestões:', error);
      return { success: false, message: 'Falha ao buscar sugestões.' };
    }
  }

  // =====================
  // Close Friends (Melhores Amigos)
  // =====================

  async getCloseFriends(userId: number) {
    try {
      const friends = await this.db.all(
        `SELECT u.id, u.username, u.name, u.avatar_url, cf.created_at as added_at
         FROM close_friends cf
         JOIN users u ON u.id = cf.friend_id
         WHERE cf.user_id = ?
         ORDER BY cf.created_at DESC`,
        [userId]
      );
      return { success: true, closeFriends: friends || [] };
    } catch (error) {
      console.error('Erro ao buscar Close Friends:', error);
      return { success: false, message: 'Falha ao buscar lista de Close Friends.' };
    }
  }

  async addCloseFriend(userId: number, friendId: number) {
    if (userId === friendId) {
      return { success: false, message: 'Você não pode adicionar a si mesmo ao Close Friends.' };
    }
    try {
      await this.db.run(
        'INSERT INTO close_friends (user_id, friend_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
        [userId, friendId]
      );
      return { success: true };
    } catch (error: any) {
      if (
        error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
        error.code === '23505' ||
        (error.message && error.message.includes('unique'))
      ) {
        return { success: true, alreadyAdded: true };
      }
      console.error('Erro ao adicionar Close Friend:', error);
      return { success: false, message: 'Falha ao adicionar amigo ao Close Friends.' };
    }
  }

  async removeCloseFriend(userId: number, friendId: number) {
    try {
      await this.db.run(
        'DELETE FROM close_friends WHERE user_id = ? AND friend_id = ?',
        [userId, friendId]
      );
      return { success: true };
    } catch (error) {
      console.error('Erro ao remover Close Friend:', error);
      return { success: false, message: 'Falha ao remover amigo do Close Friends.' };
    }
  }
}
