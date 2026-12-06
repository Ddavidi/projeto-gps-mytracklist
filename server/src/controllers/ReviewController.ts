import { IDatabase } from '../interfaces/IDatabase';
import { checkReviewAccess } from '../utils/reviewAccess';
import { createNotification, notifyMentions } from '../services/NotificationService';
import { RetentionController } from './RetentionController';

type ItemType = 'track' | 'album' | 'artist';

export class ReviewController {
  constructor(private db: IDatabase) {}

  private formatReviewRow(row: any) {
    if (!row) return row;
    let vibeTags: string[] = [];
    if (Array.isArray(row.vibe_tags)) {
      vibeTags = row.vibe_tags;
    } else if (typeof row.vibe_tags === 'string' && row.vibe_tags.trim()) {
      try {
        const parsed = JSON.parse(row.vibe_tags);
        vibeTags = Array.isArray(parsed) ? parsed : [];
      } catch {
        vibeTags = [];
      }
    }
    return {
      ...row,
      visibility: row.visibility || 'public',
      vibe_tags: vibeTags,
      is_relisten: Boolean(row.is_relisten),
      has_spoiler: Boolean(row.has_spoiler),
    };
  }

  /**
   * Obtém a avaliação de um utilizador para um item específico (música, álbum ou artista).
   */
  async getReviewForItem(userId: number, itemType: ItemType, itemId: string) {
    try {
      const review = await this.db.get(
        'SELECT * FROM reviews WHERE "userId" = ? AND item_id = ? AND item_type = ?',
        [userId, itemId, itemType]
      );
      return { success: true, review: review ? this.formatReviewRow(review) : null };
    } catch (error) {
      console.error('Falha ao obter avaliação:', error);
      return { success: false, message: 'Falha ao obter avaliação.' };
    }
  }

  /**
   * @deprecated Use getReviewForItem instead.
   * Mantido temporariamente para compatibilidade com rotas antigas.
   */
  async getReviewForTrack(userId: number, trackId: string) {
    return this.getReviewForItem(userId, 'track', trackId);
  }

  /**
   * Obtém as avaliações de um utilizador para um lote de itens específicos.
   */
  async getReviewsForItems(userId: number, items: { itemType: ItemType, itemId: string }[]) {
    if (!items || items.length === 0) return { success: true, reviews: [] };
    
    try {
      const conditions = items.map(() => '(item_type = ? AND item_id = ?)').join(' OR ');
      const params = items.flatMap(i => [i.itemType, i.itemId]);
      
      const reviews = await this.db.all(
        `SELECT * FROM reviews WHERE "userId" = ? AND (${conditions})`,
        [userId, ...params]
      );
      return { success: true, reviews: reviews || [] };
    } catch (error) {
      console.error('Falha ao obter avaliações em lote:', error);
      return { success: false, message: 'Falha ao obter avaliações em lote.' };
    }
  }

  /**
   * Cria uma nova avaliação para uma música, álbum ou artista.
   */
  async createReview(
    userId: number,
    itemType: ItemType,
    itemId: string,
    rating: number,
    reviewText?: string,
    itemName?: string,
    itemImageUrl?: string,
    itemPreviewUrl?: string,
    extras?: { listenedAt?: string; isRelisten?: boolean; vibeTags?: string[]; hasSpoiler?: boolean; visibility?: string }
  ) {
    if (!['track', 'album', 'artist'].includes(itemType)) {
      return { success: false, message: 'Tipo de item inválido. Use: track, album ou artist.' };
    }
    if (rating < 0 || rating > 10) {
      return { success: false, message: 'A avaliação deve estar entre 0 e 10.' };
    }
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const listenedAt = extras?.listenedAt || todayIso;
      const isRelisten = Boolean(extras?.isRelisten);
      const vibeTags = JSON.stringify(Array.isArray(extras?.vibeTags) ? extras!.vibeTags : []);
      const hasSpoiler = Boolean(extras?.hasSpoiler);
      const visibility = ['public', 'close_friends', 'private'].includes(String(extras?.visibility))
        ? String(extras!.visibility)
        : 'public';

      const result = await this.db.run(
        `INSERT INTO reviews
          ("userId", item_id, item_type, rating, review_text, item_name, item_image_url, item_preview_url, listened_at, is_relisten, vibe_tags, has_spoiler, visibility, "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          userId,
          itemId,
          itemType,
          rating,
          reviewText || null,
          itemName || null,
          itemImageUrl || null,
          itemPreviewUrl || null,
          listenedAt,
          isRelisten,
          vibeTags,
          hasSpoiler,
          visibility,
        ]
      );
      // Avisa os seguidores que tinham este item no Ouvir Depois (não bloqueia a criação).
      try {
        await new RetentionController(this.db).notifyFollowersWhoSaved({
          id: Number(result.lastInsertRowid),
          userId,
          itemType,
          itemId,
          itemName,
          rating,
          visibility,
        });
      } catch (err) {
        console.error('Falha ao avisar seguidores:', err);
      }
      if (reviewText && visibility !== 'private') {
        try {
          await notifyMentions(this.db, reviewText, userId, Number(result.lastInsertRowid), [], {
            kind: 'review',
            review_id: Number(result.lastInsertRowid),
          });
        } catch (err) {
          console.error('Falha ao notificar menções na review:', err);
        }
      }
      return { success: true, reviewId: result.lastInsertRowid };
    } catch (error: any) {
      if (
        error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
        error.code === '23505' ||
        (error.message && error.message.includes('unique'))
      ) {
        return { success: false, message: 'Já avaliou este item.' };
      }
      console.error('Falha ao criar avaliação:', error);
      return { success: false, message: 'Falha ao criar avaliação.' };
    }
  }

  /**
   * Atualiza uma avaliação existente (nota, texto, diário, vibes e spoiler).
   */
  async updateReview(
    reviewId: number,
    userId: number,
    rating: number,
    reviewText?: string,
    extras?: { listenedAt?: string; isRelisten?: boolean; vibeTags?: string[]; hasSpoiler?: boolean; visibility?: string }
  ) {
    if (rating < 0 || rating > 10) {
      return { success: false, message: 'A avaliação deve estar entre 0 e 10.' };
    }
    try {
      const updates: string[] = ['rating = ?', 'review_text = ?', '"updatedAt" = CURRENT_TIMESTAMP'];
      const params: any[] = [rating, reviewText !== undefined ? reviewText : null];

      if (extras?.listenedAt !== undefined) {
        updates.push('listened_at = ?');
        params.push(extras.listenedAt || null);
      }
      if (extras?.isRelisten !== undefined) {
        updates.push('is_relisten = ?');
        params.push(Boolean(extras.isRelisten));
      }
      if (extras?.vibeTags !== undefined) {
        updates.push('vibe_tags = ?');
        params.push(JSON.stringify(Array.isArray(extras.vibeTags) ? extras.vibeTags : []));
      }
      if (extras?.hasSpoiler !== undefined) {
        updates.push('has_spoiler = ?');
        params.push(Boolean(extras.hasSpoiler));
      }
      if (extras?.visibility !== undefined && ['public', 'close_friends', 'private'].includes(extras.visibility)) {
        updates.push('visibility = ?');
        params.push(extras.visibility);
      }

      params.push(reviewId, userId);

      const result = await this.db.run(
        `UPDATE reviews SET ${updates.join(', ')} WHERE id = ? AND "userId" = ?`,
        params
      );

      if (result.changes === 0) {
        return { success: false, message: 'Avaliação não encontrada ou não pertence ao utilizador.' };
      }
      return { success: true };
    } catch (error) {
      console.error('Falha ao atualizar avaliação:', error);
      return { success: false, message: 'Falha ao atualizar avaliação.' };
    }
  }

  /**
   * Apaga uma avaliação.
   */
  async deleteReview(reviewId: number, userId: number) {
    try {
      const result = await this.db.run(
        'DELETE FROM reviews WHERE id = ? AND "userId" = ?',
        [reviewId, userId]
      );

      if (result.changes === 0) {
        return { success: false, message: 'Avaliação não encontrada ou não pertence ao utilizador.' };
      }
      return { success: true };
    } catch (error) {
      console.error('Falha ao apagar avaliação:', error);
      return { success: false, message: 'Falha ao apagar avaliação.' };
    }
  }

  /**
   * Obtém estatísticas de um item (média de notas, total de avaliações e distribuição).
   */
  async getItemStats(itemType: ItemType, itemId: string) {
    try {
      const stats = await this.db.get(
        `SELECT AVG(rating) as "averageScore", COUNT(id) as "totalReviews"
         FROM reviews
         WHERE item_type = ? AND item_id = ? AND rating IS NOT NULL AND COALESCE(visibility, 'public') = 'public'`,
        [itemType, itemId]
      );
      
      const distributionRows = await this.db.all(
        `SELECT rating, COUNT(id) as count
         FROM reviews
         WHERE item_type = ? AND item_id = ? AND rating IS NOT NULL AND COALESCE(visibility, 'public') = 'public'
         GROUP BY rating`,
        [itemType, itemId]
      );
      
      const distribution: Record<number, number> = {
        0:0, 1:0, 2:0, 3:0, 4:0, 5:0, 6:0, 7:0, 8:0, 9:0, 10:0
      };
      
      for (const row of distributionRows || []) {
        const key = Math.round(Number(row.rating));
        distribution[key] = (distribution[key] || 0) + Number(row.count || 0);
      }

      const rawAvg = stats?.averageScore ?? stats?.averagescore ?? 0;
      const rawTotal = stats?.totalReviews ?? stats?.totalreviews ?? 0;

      return { 
        success: true, 
        stats: {
          averageScore: rawAvg ? parseFloat(Number(rawAvg).toFixed(1)) : 0,
          totalReviews: rawTotal ? Number(rawTotal) : 0,
          distribution
        }
      };
    } catch (error) {
      console.error('Falha ao obter estatísticas:', error);
      return { success: false, message: 'Falha ao obter estatísticas.' };
    }
  }

  /**
   * Lista todas as avaliações da comunidade para um item (álbum, música ou artista),
   * respeitando privacidade de conta (perfis privados só para seguidores) e visibilidade (public / close_friends).
   */
  async getCommunityReviewsForItem(itemType: ItemType, itemId: string, requesterId?: number) {
    try {
      const viewerId = requesterId || -1;
      const rows = await this.db.all(
        `SELECT
           r.id,
           r.rating,
           r.review_text,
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
           (SELECT COUNT(*) FROM review_comments rc WHERE rc.review_id = r.id) as comments_count,
           (SELECT 1 FROM follows f WHERE f."followerId" = ? AND f."followingId" = u.id) as is_friend
         FROM reviews r
         JOIN users u ON u.id = r."userId"
         WHERE r.item_type = ?
           AND r.item_id = ?
           AND (
             u.id = ?
             OR (
               (
                 COALESCE(u.is_private, FALSE) = FALSE
                 OR EXISTS (SELECT 1 FROM follows f2 WHERE f2."followerId" = ? AND f2."followingId" = u.id)
               )
               AND (
                 COALESCE(r.visibility, 'public') = 'public'
                 OR (
                   r.visibility = 'close_friends'
                   AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id = u.id AND cf.friend_id = ?)
                 )
               )
             )
           )
         ORDER BY r."createdAt" DESC
         LIMIT 50`,
        [viewerId, viewerId, itemType, itemId, viewerId, viewerId, viewerId]
      );

      const reviews = (rows || []).map((row: any) => ({
        ...row,
        has_spoiler: Boolean(row.has_spoiler),
        is_relisten: Boolean(row.is_relisten),
        is_liked: Boolean(row.is_liked),
        is_friend: Boolean(row.is_friend),
        likes_count: Number(row.likes_count || 0),
        comments_count: Number(row.comments_count || 0),
      }));

      return { success: true, reviews };
    } catch (error) {
      console.error('Falha ao buscar avaliações da comunidade:', error);
      return { success: false, message: 'Falha ao buscar avaliações da comunidade.' };
    }
  }

  // =====================
  // Comentários
  // =====================

  /**
   * Review para a página pública (link compartilhado, sem login).
   * Só devolve review pública de perfil público — a mesma regra de quem não está logado.
   * Não expõe o @usuário: só o nome e a foto de quem avaliou.
   */
  async getPublicReview(reviewId: number) {
    try {
      const access = await checkReviewAccess(this.db, reviewId, undefined);
      if (!access.ok) return { success: false, status: 404, message: 'Avaliação não encontrada ou não é pública.' };

      const row = await this.db.get(
        `SELECT r.id, r.item_id, r.item_type, r.item_name, r.item_image_url, r.rating, r.review_text,
                r.has_spoiler, r.listened_at, r."createdAt", u.name AS author_name, u.avatar_url AS author_avatar,
                (SELECT COUNT(*) FROM review_likes rl WHERE rl."reviewId" = r.id) AS likes_count
         FROM reviews r JOIN users u ON u.id = r."userId"
         WHERE r.id = ?`,
        [reviewId]
      );
      if (!row) return { success: false, status: 404, message: 'Avaliação não encontrada ou não é pública.' };

      return {
        success: true,
        review: {
          id: row.id,
          item_id: row.item_id,
          item_type: row.item_type,
          item_name: row.item_name,
          item_image_url: row.item_image_url,
          rating: Number(row.rating),
          review_text: row.review_text || '',
          has_spoiler: Boolean(row.has_spoiler),
          listened_at: row.listened_at,
          created_at: row.createdAt,
          likes_count: Number(row.likes_count || 0),
          author: { name: row.author_name || '', avatar_url: row.author_avatar || '' },
        },
      };
    } catch (error) {
      console.error('Falha ao buscar avaliação pública:', error);
      return { success: false, status: 500, message: 'Falha ao buscar avaliação.' };
    }
  }

  /**
   * Uma review para quem está logado, no mesmo formato do feed (usado ao abrir uma notificação).
   * Respeita a mesma regra de acesso: privada só a autora, close friends só a lista, perfil privado só seguidores.
   */
  async getReviewForViewer(reviewId: number, viewerId: number) {
    try {
      const access = await checkReviewAccess(this.db, reviewId, viewerId);
      if (!access.ok) return { success: false, status: access.status, message: access.message };
      const row = await this.db.get(
        `SELECT r.id, r.item_id, r.item_type, r.item_name, r.item_image_url, r.item_preview_url, r.rating,
                r.review_text, r.listened_at, r.is_relisten, r.vibe_tags, r.has_spoiler,
                COALESCE(r.visibility, 'public') AS visibility, r."createdAt", r."updatedAt",
                u.id AS author_id, u.username AS author_username, u.name AS author_name, u.avatar_url AS author_avatar,
                (SELECT COUNT(*) FROM review_likes rl WHERE rl."reviewId" = r.id) AS likes_count,
                (SELECT 1 FROM review_likes rl2 WHERE rl2."reviewId" = r.id AND rl2."userId" = ?) AS is_liked,
                (SELECT COUNT(*) FROM review_comments rc WHERE rc.review_id = r.id) AS comments_count
         FROM reviews r JOIN users u ON u.id = r."userId"
         WHERE r.id = ?`,
        [viewerId, reviewId]
      );
      if (!row) return { success: false, status: 404, message: 'Avaliação não encontrada.' };
      let vibeTags: string[] = [];
      try {
        vibeTags = Array.isArray(row.vibe_tags) ? row.vibe_tags : JSON.parse(row.vibe_tags || '[]');
      } catch {
        vibeTags = [];
      }
      return {
        success: true,
        review: {
          ...row,
          vibe_tags: vibeTags,
          is_relisten: Boolean(row.is_relisten),
          has_spoiler: Boolean(row.has_spoiler),
          is_liked: Boolean(row.is_liked),
          likes_count: Number(row.likes_count || 0),
          comments_count: Number(row.comments_count || 0),
        },
      };
    } catch (error) {
      console.error('Falha ao abrir avaliação:', error);
      return { success: false, status: 500, message: 'Falha ao abrir avaliação.' };
    }
  }

  async getReviewComments(reviewId: number, requesterId?: number) {
    try {
      const access = await checkReviewAccess(this.db, reviewId, requesterId);
      if (!access.ok) return { success: false, status: access.status, message: access.message };

      const viewerId = requesterId || -1;
      const comments = await this.db.all(
        `SELECT c.id, c.content, c.created_at, u.username as user_username, u.avatar_url as user_avatar, u.id as user_id,
                (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) as likes_count,
                (SELECT 1 FROM comment_likes cl2 WHERE cl2.comment_id = c.id AND cl2.user_id = ?) as is_liked
         FROM review_comments c 
         JOIN users u ON c.user_id = u.id 
         WHERE c.review_id = ?
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks ub
             WHERE (ub.blocker_id = ? AND ub.blocked_id = c.user_id)
                OR (ub.blocker_id = c.user_id AND ub.blocked_id = ?)
           )
         ORDER BY c.created_at ASC`,
        [viewerId, reviewId, viewerId, viewerId]
      );
      return {
        success: true,
        comments: (comments || []).map((c: any) => ({
          ...c,
          likes_count: Number(c.likes_count || 0),
          is_liked: Boolean(c.is_liked),
        })),
      };
    } catch (error) {
      console.error('Falha ao buscar comentários:', error);
      return { success: false, message: 'Falha ao buscar comentários.' };
    }
  }

  async likeComment(userId: number, commentId: number) {
    try {
      const comment = await this.db.get('SELECT id, review_id FROM review_comments WHERE id = ?', [commentId]);
      if (!comment) return { success: false, status: 404, message: 'Comentário não encontrado.' };

      const access = await checkReviewAccess(this.db, comment.review_id, userId);
      if (!access.ok) return { success: false, status: access.status, message: access.message };

      await this.db.run(
        'INSERT INTO comment_likes (user_id, comment_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
        [userId, commentId]
      ).catch((err: any) => {
        if (err.code !== 'SQLITE_CONSTRAINT_UNIQUE' && err.code !== '23505') throw err;
      });
      return { success: true };
    } catch (error) {
      console.error('Falha ao curtir comentário:', error);
      return { success: false, message: 'Falha ao curtir comentário.' };
    }
  }

  async unlikeComment(userId: number, commentId: number) {
    try {
      await this.db.run('DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?', [userId, commentId]);
      return { success: true };
    } catch (error) {
      console.error('Falha ao descurtir comentário:', error);
      return { success: false, message: 'Falha ao descurtir comentário.' };
    }
  }

  async addComment(reviewId: number, userId: number, content: string) {
    try {
      if (!content || content.trim() === '') {
        return { success: false, message: 'O comentário não pode ser vazio.' };
      }

      const access = await checkReviewAccess(this.db, reviewId, userId);
      if (!access.ok) return { success: false, status: access.status, message: access.message };

      const result = await this.db.run(
        'INSERT INTO review_comments (review_id, user_id, content, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)',
        [reviewId, userId, content.trim()]
      );

      // Notifica a autora da review (e manda push, se ela ativou)
      const commentId = Number(result.lastInsertRowid);
      if (access.authorId !== userId) {
        await createNotification(this.db, {
          userId: access.authorId,
          actorId: userId,
          type: 'comment',
          referenceId: reviewId,
          data: { comment_id: commentId },
        });
      }
      await notifyMentions(this.db, content, userId, reviewId, [access.authorId], {
        kind: 'comment',
        review_id: reviewId,
        comment_id: commentId,
      });

      return { success: true, commentId: result.lastInsertRowid };
    } catch (error) {
      console.error('Falha ao adicionar comentário:', error);
      return { success: false, message: 'Falha ao adicionar comentário.' };
    }
  }

  // =====================
  // Discovery
  // =====================

  async getTopRatedItems(itemType: ItemType, limit: number = 10) {
    try {
      const items = await this.db.all(
        `SELECT item_id, item_type, item_name, item_image_url, 
                AVG(rating) as avg_rating, COUNT(id) as review_count 
         FROM reviews 
         WHERE item_type = ? AND rating IS NOT NULL AND COALESCE(visibility, 'public') = 'public'
         GROUP BY item_id, item_type, item_name, item_image_url 
         HAVING COUNT(id) > 0 
         ORDER BY avg_rating DESC, review_count DESC 
         LIMIT ?`,
        [itemType, limit]
      );
      
      const formattedItems = items.map((item: any) => ({
        ...item,
        avg_rating: parseFloat(Number(item.avg_rating).toFixed(1)),
        review_count: Number(item.review_count)
      }));
      
      return { success: true, items: formattedItems };
    } catch (error) {
      console.error('Falha ao buscar top items:', error);
      return { success: false, message: 'Falha ao buscar top items.' };
    }
  }

  /**
   * Charts da comunidade por tipo, período (week | month | all), vibe opcional e ordenação (rating | popular).
   */
  async getCommunityCharts(
    itemType: ItemType = 'album',
    period: 'week' | 'month' | 'all' = 'all',
    vibe?: string,
    sort: 'rating' | 'popular' = 'rating',
    limit: number = 24
  ) {
    try {
      const rows = await this.db.all(
        `SELECT id, item_id, item_type, item_name, item_image_url, rating, vibe_tags, "createdAt"
         FROM reviews
         WHERE item_type = ? AND rating IS NOT NULL AND COALESCE(visibility, 'public') = 'public'`,
        [itemType]
      );

      const now = Date.now();
      const cutoff =
        period === 'week'
          ? now - 7 * 24 * 60 * 60 * 1000
          : period === 'month'
            ? now - 30 * 24 * 60 * 60 * 1000
            : 0;

      const grouped = new Map<string, { item_id: string; item_type: string; item_name: string; item_image_url: string; sum: number; count: number; vibes: Record<string, number> }>();

      for (const raw of rows || []) {
        const row = this.formatReviewRow(raw);
        if (cutoff > 0) {
          const ts = new Date(row.createdAt).getTime();
          if (Number.isNaN(ts) || ts < cutoff) continue;
        }
        if (vibe && !row.vibe_tags.includes(vibe)) continue;

        const key = row.item_id;
        const curr = grouped.get(key) || {
          item_id: row.item_id,
          item_type: row.item_type,
          item_name: row.item_name || '',
          item_image_url: row.item_image_url || '',
          sum: 0,
          count: 0,
          vibes: {} as Record<string, number>,
        };

        curr.sum += Number(row.rating);
        curr.count += 1;
        if (!curr.item_name && row.item_name) curr.item_name = row.item_name;
        if (!curr.item_image_url && row.item_image_url) curr.item_image_url = row.item_image_url;
        for (const v of row.vibe_tags as string[]) {
          curr.vibes[v] = (curr.vibes[v] || 0) + 1;
        }
        grouped.set(key, curr);
      }

      const items = Array.from(grouped.values()).map((g) => ({
        item_id: g.item_id,
        item_type: g.item_type,
        item_name: g.item_name,
        item_image_url: g.item_image_url,
        avg_rating: parseFloat((g.sum / g.count).toFixed(1)),
        review_count: g.count,
        top_vibes: Object.entries(g.vibes)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([v]) => v),
      }));

      items.sort((a, b) => {
        if (sort === 'popular') {
          if (b.review_count !== a.review_count) return b.review_count - a.review_count;
          return b.avg_rating - a.avg_rating;
        }
        if (b.avg_rating !== a.avg_rating) return b.avg_rating - a.avg_rating;
        return b.review_count - a.review_count;
      });

      return { success: true, items: items.slice(0, limit) };
    } catch (error) {
      console.error('Falha ao buscar charts da comunidade:', error);
      return { success: false, message: 'Falha ao buscar charts.' };
    }
  }

  /**
   * Diário musical de um usuário ordenado por data de audição.
   */
  async getUserDiary(userId: number, requesterId?: number) {
    const isOwner = requesterId === userId;
    const visibilityClause = isOwner
      ? ''
      : `AND (COALESCE(visibility, 'public') = 'public' OR (visibility = 'close_friends' AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id = ? AND cf.friend_id = ?)))`;
    const queryParams = isOwner ? [userId] : [userId, userId, requesterId || -1];

    try {
      const rows = await this.db.all(
        `SELECT id, item_id, item_type, item_name, item_image_url, rating, review_text,
                listened_at, is_relisten, vibe_tags, has_spoiler, COALESCE(visibility, 'public') as visibility, "createdAt"
         FROM reviews
         WHERE "userId" = ? ${visibilityClause}
         ORDER BY COALESCE(listened_at, SUBSTRING(CAST("createdAt" AS TEXT), 1, 10)) DESC, "createdAt" DESC`,
        queryParams
      );
      const entries = (rows || []).map((r: any) => {
        const formatted = this.formatReviewRow(r);
        const dateKey = formatted.listened_at || String(formatted.createdAt || '').slice(0, 10);
        return { ...formatted, diary_date: dateKey };
      });
      return { success: true, entries };
    } catch (error) {
      // Fallback compatível com SQLite (SUBSTR)
      try {
        const rows = await this.db.all(
          `SELECT id, item_id, item_type, item_name, item_image_url, rating, review_text,
                  listened_at, is_relisten, vibe_tags, has_spoiler, COALESCE(visibility, 'public') as visibility, "createdAt"
           FROM reviews
           WHERE "userId" = ? ${visibilityClause}
           ORDER BY "createdAt" DESC`,
          queryParams
        );
        const entries = (rows || []).map((r: any) => {
          const formatted = this.formatReviewRow(r);
          const dateKey = formatted.listened_at || String(formatted.createdAt || '').slice(0, 10);
          return { ...formatted, diary_date: dateKey };
        });
        entries.sort((a: any, b: any) => (b.diary_date || '').localeCompare(a.diary_date || ''));
        return { success: true, entries };
      } catch (innerErr) {
        console.error('Falha ao buscar diário musical:', innerErr);
        return { success: false, message: 'Falha ao buscar diário musical.' };
      }
    }
  }

  /**
   * Retrospectiva anual (MyTrackList Wrapped) de um usuário.
   */
  async getUserWrapped(userId: number, year: number, requesterId?: number) {
    try {
      const diaryRes = await this.getUserDiary(userId, requesterId);
      if (!diaryRes.success) {
        return { success: false as const, message: diaryRes.message || 'Falha ao gerar retrospectiva.' };
      }

      const all = diaryRes.entries || [];
      const yearPrefix = String(year);
      const yearEntries = all.filter((e: any) => String(e.diary_date || '').startsWith(yearPrefix));

      const total = yearEntries.length;
      const albums = yearEntries.filter((e: any) => e.item_type === 'album');
      const tracks = yearEntries.filter((e: any) => e.item_type === 'track');
      const artists = yearEntries.filter((e: any) => e.item_type === 'artist');
      const relistens = yearEntries.filter((e: any) => e.is_relisten).length;
      const avgRating = total > 0
        ? parseFloat((yearEntries.reduce((acc: number, e: any) => acc + Number(e.rating), 0) / total).toFixed(1))
        : 0;

      const monthly = Array.from({ length: 12 }, (_, idx) => ({
        month: idx + 1,
        count: 0,
      }));
      const vibeCounts: Record<string, number> = {};

      for (const entry of yearEntries) {
        const monthNum = parseInt(String(entry.diary_date || '').slice(5, 7), 10);
        if (monthNum >= 1 && monthNum <= 12) {
          monthly[monthNum - 1]!.count += 1;
        }
        for (const v of entry.vibe_tags || []) {
          vibeCounts[v] = (vibeCounts[v] || 0) + 1;
        }
      }

      const topAlbums = [...albums]
        .sort((a: any, b: any) => Number(b.rating) - Number(a.rating))
        .slice(0, 4);

      const topVibes = Object.entries(vibeCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([vibe, count]) => ({ vibe, count }));

      return {
        success: true as const,
        wrapped: {
          year,
          total,
          albumsCount: albums.length,
          tracksCount: tracks.length,
          artistsCount: artists.length,
          relistensCount: relistens,
          avgRating,
          topAlbums,
          topVibes,
          monthly,
        },
      };
    } catch (error) {
      console.error('Falha ao gerar Wrapped:', error);
      return { success: false as const, message: 'Falha ao gerar retrospectiva.' };
    }
  }
}
