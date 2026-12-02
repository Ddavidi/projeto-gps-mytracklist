import { IDatabase } from '../interfaces/IDatabase';

export class AdminController {
  constructor(private db: IDatabase) {}

  async getDashboardStats() {
    try {
      const totalUsersResult = await this.db.get('SELECT COUNT(id) as count FROM users');
      const totalReviewsResult = await this.db.get('SELECT COUNT(id) as count FROM reviews');

      const recentUsers = await this.db.all('SELECT id, username, email, created_at, avatar_url FROM users ORDER BY created_at DESC LIMIT 10');

      const recentReviews = await this.db.all(`
        SELECT r.id, r.item_id, r.item_type, r.rating, r."createdAt" as created_at, u.username
        FROM reviews r
        JOIN users u ON r."userId" = u.id
        ORDER BY r."createdAt" DESC LIMIT 10
      `);

      return {
        success: true,
        stats: {
          totalUsers: parseInt(totalUsersResult.count, 10) || 0,
          totalReviews: parseInt(totalReviewsResult.count, 10) || 0,
          recentUsers: recentUsers || [],
          recentReviews: recentReviews || [],
        },
      };
    } catch (error) {
      console.error('Erro ao buscar estatísticas do admin:', error);
      return { success: false, message: 'Falha ao buscar estatísticas.' };
    }
  }

  async getReports() {
    try {
      const reports = await this.db.all(`
        SELECT cr.id, cr.target_type, cr.target_id, cr.reason, cr.status, cr.created_at,
               u.username as reporter_username
        FROM content_reports cr
        JOIN users u ON u.id = cr.reporter_id
        ORDER BY CASE WHEN cr.status = 'pending' THEN 0 ELSE 1 END, cr.created_at DESC
        LIMIT 50
      `);
      return { success: true, reports: reports || [] };
    } catch (error) {
      console.error('Erro ao buscar denúncias:', error);
      return { success: false, message: 'Falha ao buscar denúncias.' };
    }
  }

  async resolveReport(reportId: number, status: 'resolved' | 'dismissed', deleteContent = false) {
    try {
      const report = await this.db.get('SELECT * FROM content_reports WHERE id = ?', [reportId]);
      if (!report) return { success: false, message: 'Denúncia não encontrada.' };

      if (deleteContent) {
        if (report.target_type === 'review') {
          await this.db.run('DELETE FROM reviews WHERE id = ?', [report.target_id]);
        } else if (report.target_type === 'comment') {
          await this.db.run('DELETE FROM review_comments WHERE id = ?', [report.target_id]);
        }
      }

      await this.db.run('UPDATE content_reports SET status = ? WHERE id = ?', [status, reportId]);
      return { success: true };
    } catch (error) {
      console.error('Erro ao resolver denúncia:', error);
      return { success: false, message: 'Falha ao atualizar denúncia.' };
    }
  }

  async getFeedback() {
    try {
      const items = await this.db.all(`
        SELECT f.id, f.category, f.message, f.app_info, f.status, f.created_at,
               u.username
        FROM user_feedback f
        LEFT JOIN users u ON u.id = f.user_id
        ORDER BY CASE WHEN f.status = 'open' THEN 0 ELSE 1 END, f.created_at DESC
        LIMIT 50
      `);
      return { success: true, feedback: items || [] };
    } catch (error) {
      console.error('Erro ao buscar feedbacks:', error);
      return { success: false, message: 'Falha ao buscar feedbacks.' };
    }
  }

  async resolveFeedback(feedbackId: number) {
    try {
      await this.db.run('UPDATE user_feedback SET status = ? WHERE id = ?', ['resolved', feedbackId]);
      return { success: true };
    } catch (error) {
      console.error('Erro ao resolver feedback:', error);
      return { success: false, message: 'Falha ao atualizar feedback.' };
    }
  }
}
