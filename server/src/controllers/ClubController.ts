import crypto from 'crypto';
import { IDatabase } from '../interfaces/IDatabase';
import { createNotification, notifyMentions } from '../services/NotificationService';

export type ClubMode = 'random_album' | 'rotation' | 'secret_draw' | 'secret_santa';
const VALID_MODES: ClubMode[] = ['random_album', 'rotation', 'secret_draw', 'secret_santa'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface AlbumPickInput {
  albumId: string;
  albumName: string;
  albumArtist?: string;
  albumImageUrl?: string;
}

export class ClubController {
  constructor(private db: IDatabase) {}

  private generateInviteCode(): string {
    return crypto.randomBytes(4).toString('hex').toUpperCase();
  }

  async createClub(creatorId: number, name: string, description: string, mode: string) {
    const cleanName = String(name || '').trim();
    const cleanMode = VALID_MODES.includes(mode as ClubMode) ? (mode as ClubMode) : 'rotation';
    if (cleanName.length < 2) {
      return { success: false, message: 'Dê um nome com pelo menos 2 caracteres para o clube.' };
    }

    try {
      const inviteCode = this.generateInviteCode();
      const res = await this.db.run(
        'INSERT INTO album_clubs (name, description, mode, creator_id, invite_code, current_turn_index) VALUES (?, ?, ?, ?, ?, 0)',
        [cleanName.slice(0, 80), String(description || '').trim().slice(0, 300), cleanMode, creatorId, inviteCode]
      );
      const clubId = Number(res.lastInsertRowid);

      await this.db.run(
        'INSERT INTO album_club_members (club_id, user_id, turn_order, role) VALUES (?, ?, 0, ?)',
        [clubId, creatorId, 'owner']
      );

      return { success: true, clubId, inviteCode };
    } catch (error) {
      console.error('Erro ao criar clube do álbum:', error);
      return { success: false, message: 'Falha ao criar clube.' };
    }
  }

  async getMyClubs(userId: number) {
    try {
      const clubs = await this.db.all(
        `SELECT c.id, c.name, c.description, c.mode, c.invite_code, c.creator_id, c.created_at,
                (SELECT COUNT(*) FROM album_club_members m2 WHERE m2.club_id = c.id) as members_count,
                (SELECT r.album_name FROM album_club_rounds r WHERE r.club_id = c.id ORDER BY r.week_number DESC LIMIT 1) as current_album_name,
                (SELECT r.album_image_url FROM album_club_rounds r WHERE r.club_id = c.id ORDER BY r.week_number DESC LIMIT 1) as current_album_image,
                (SELECT r.week_number FROM album_club_rounds r WHERE r.club_id = c.id ORDER BY r.week_number DESC LIMIT 1) as current_week,
                (SELECT s.status FROM club_secret_santas s WHERE s.club_id = c.id ORDER BY s.id DESC LIMIT 1) as secret_santa_status,
                (SELECT s.title FROM club_secret_santas s WHERE s.club_id = c.id ORDER BY s.id DESC LIMIT 1) as secret_santa_title
         FROM album_clubs c
         JOIN album_club_members m ON m.club_id = c.id
         WHERE m.user_id = ?
         ORDER BY c.created_at DESC`,
        [userId]
      );
      return { success: true, clubs: clubs || [] };
    } catch (error) {
      console.error('Erro ao listar clubes:', error);
      return { success: false, message: 'Falha ao listar clubes.' };
    }
  }

  async joinByCode(userId: number, inviteCode: string) {
    const clean = String(inviteCode || '').trim().toUpperCase();
    if (!clean) return { success: false, message: 'Informe o código do clube.' };
    try {
      const club = await this.db.get('SELECT id, name FROM album_clubs WHERE UPPER(invite_code) = ?', [clean]);
      if (!club) return { success: false, message: 'Nenhum clube encontrado com este código.' };
      return this.addMemberInternal(club.id, userId);
    } catch (error) {
      console.error('Erro ao entrar no clube:', error);
      return { success: false, message: 'Falha ao entrar no clube.' };
    }
  }

  async addMemberByUsername(clubId: number, requesterId: number, username: string) {
    const membership = await this.db.get(
      'SELECT role FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, requesterId]
    );
    if (!membership) return { success: false, message: 'Você não faz parte deste clube.' };

    const target = await this.db.get('SELECT id, username FROM users WHERE LOWER(username) = LOWER(?)', [String(username || '').trim()]);
    if (!target) return { success: false, message: 'Usuário não encontrado.' };

    const result = await this.addMemberInternal(clubId, target.id);
    if (result.success && !result.alreadyMember) {
      const club = await this.db.get('SELECT name FROM album_clubs WHERE id = ?', [clubId]);
      await createNotification(this.db, {
        userId: target.id,
        actorId: requesterId,
        type: 'club_invite',
        referenceId: clubId,
        data: { club_name: club?.name || 'Clube do Álbum' },
      });
    }
    return result;
  }

  private async addMemberInternal(clubId: number, userId: number) {
    const existing = await this.db.get(
      'SELECT id FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, userId]
    );
    if (existing) return { success: true, clubId, alreadyMember: true };

    const maxRow = await this.db.get(
      'SELECT MAX(turn_order) as max_order FROM album_club_members WHERE club_id = ?',
      [clubId]
    );
    const nextOrder = maxRow?.max_order !== null && maxRow?.max_order !== undefined ? Number(maxRow.max_order) + 1 : 0;

    await this.db.run(
      'INSERT INTO album_club_members (club_id, user_id, turn_order, role) VALUES (?, ?, ?, ?)',
      [clubId, userId, nextOrder, 'member']
    );
    return { success: true, clubId, alreadyMember: false };
  }

  async leaveClub(clubId: number, userId: number) {
    try {
      await this.db.run('DELETE FROM album_club_picks WHERE club_id = ? AND user_id = ?', [clubId, userId]);
      await this.db.run('DELETE FROM album_club_members WHERE club_id = ? AND user_id = ?', [clubId, userId]);
      const remaining = await this.db.get('SELECT user_id FROM album_club_members WHERE club_id = ? ORDER BY turn_order ASC LIMIT 1', [clubId]);
      if (!remaining) {
        await this.db.run('DELETE FROM album_clubs WHERE id = ?', [clubId]);
      }
      return { success: true };
    } catch (error) {
      console.error('Erro ao sair do clube:', error);
      return { success: false, message: 'Falha ao sair do clube.' };
    }
  }

  async submitPick(clubId: number, userId: number, pick: AlbumPickInput) {
    const membership = await this.db.get(
      'SELECT id FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, userId]
    );
    if (!membership) return { success: false, message: 'Você não faz parte deste clube.' };

    const club = await this.db.get('SELECT mode FROM album_clubs WHERE id = ?', [clubId]);
    if (!club) return { success: false, message: 'Clube não encontrado.' };
    if (club.mode === 'random_album') {
      return { success: false, message: 'Neste modo o álbum é sorteado aleatoriamente, sem escolhas manuais.' };
    }
    if (club.mode === 'secret_santa') {
      return { success: false, message: 'Este clube está no modo Amigo Oculto. Escolha seu presente na área do Amigo Oculto.' };
    }

    const albumId = String(pick.albumId || '').trim();
    const albumName = String(pick.albumName || '').trim();
    if (!albumId || !albumName) {
      return { success: false, message: 'Selecione um álbum válido.' };
    }

    // Nunca permite repetir um álbum que já saiu anteriormente no clube
    const alreadyPlayed = await this.db.get(
      'SELECT week_number FROM album_club_rounds WHERE club_id = ? AND album_id = ?',
      [clubId, albumId]
    );
    if (alreadyPlayed) {
      return {
        success: false,
        message: `Este álbum já saiu na semana #${alreadyPlayed.week_number} deste clube. Escolha outro álbum inédito!`,
      };
    }

    const existing = await this.db.get(
      'SELECT id FROM album_club_picks WHERE club_id = ? AND user_id = ?',
      [clubId, userId]
    );
    if (existing) {
      await this.db.run(
        'UPDATE album_club_picks SET album_id = ?, album_name = ?, album_artist = ?, album_image_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [albumId, albumName, pick.albumArtist || '', pick.albumImageUrl || '', existing.id]
      );
    } else {
      await this.db.run(
        'INSERT INTO album_club_picks (club_id, user_id, album_id, album_name, album_artist, album_image_url) VALUES (?, ?, ?, ?, ?, ?)',
        [clubId, userId, albumId, albumName, pick.albumArtist || '', pick.albumImageUrl || '']
      );
    }

    return { success: true };
  }

  /**
   * Avança para a próxima semana de acordo com o modo do clube:
   * 1. random_album: sorteia um álbum aleatório inédito via callback `pickRandomAlbum`
   * 2. rotation: segue a ordem do relógio; se a pessoa da vez não escolheu antes, pula para a próxima pronta
   * 3. secret_draw: exige que todos tenham escolhido (em segredo), sorteia 1 aleatoriamente e limpa escolhas duplicadas
   */
  async advanceRound(
    clubId: number,
    requesterId: number,
    pickRandomAlbum?: (excludedAlbumIds: Set<string>) => Promise<AlbumPickInput | null>
  ) {
    const club = await this.db.get('SELECT * FROM album_clubs WHERE id = ?', [clubId]);
    if (!club) return { success: false, message: 'Clube não encontrado.' };
    if (club.mode === 'secret_santa') {
      return { success: false, message: 'Este clube é um Amigo Oculto Musical e não usa rodadas semanais.' };
    }

    const membership = await this.db.get(
      'SELECT role FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, requesterId]
    );
    if (!membership) return { success: false, message: 'Você não faz parte deste clube.' };

    const members = await this.db.all(
      `SELECT m.user_id, m.turn_order, m.role, u.username, u.name
       FROM album_club_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.club_id = ?
       ORDER BY m.turn_order ASC, m.id ASC`,
      [clubId]
    );
    if (!members || members.length === 0) {
      return { success: false, message: 'Clube sem membros.' };
    }

    const pastRounds = await this.db.all(
      'SELECT album_id, week_number FROM album_club_rounds WHERE club_id = ? ORDER BY week_number DESC',
      [clubId]
    );
    const usedAlbumIds = new Set<string>((pastRounds || []).map((r: any) => String(r.album_id)));
    const nextWeek = pastRounds && pastRounds.length > 0 ? Number(pastRounds[0].week_number) + 1 : 1;

    const picks = await this.db.all('SELECT * FROM album_club_picks WHERE club_id = ?', [clubId]);
    const pickByUser = new Map<number, any>();
    for (const p of picks || []) {
      if (!usedAlbumIds.has(String(p.album_id))) {
        pickByUser.set(Number(p.user_id), p);
      }
    }

    let chosenAlbum: AlbumPickInput | null = null;
    let pickedByUserId: number | null = null;
    let skippedUsernames: string[] = [];

    if (club.mode === 'random_album') {
      if (!pickRandomAlbum) {
        return { success: false, message: 'Serviço de sorteio aleatório indisponível.' };
      }
      chosenAlbum = await pickRandomAlbum(usedAlbumIds);
      if (!chosenAlbum) {
        return { success: false, message: 'Não foi possível sortear um álbum aleatório no Spotify agora. Tente novamente.' };
      }
    } else if (club.mode === 'rotation') {
      const startIdx = Number(club.current_turn_index || 0) % members.length;
      let selectedIdx = -1;

      for (let offset = 0; offset < members.length; offset++) {
        const idx = (startIdx + offset) % members.length;
        const member = members[idx];
        const memberPick = pickByUser.get(Number(member.user_id));
        if (memberPick) {
          selectedIdx = idx;
          chosenAlbum = {
            albumId: memberPick.album_id,
            albumName: memberPick.album_name,
            albumArtist: memberPick.album_artist,
            albumImageUrl: memberPick.album_image_url,
          };
          pickedByUserId = Number(member.user_id);
          break;
        } else {
          skippedUsernames.push(member.username);
        }
      }

      if (selectedIdx === -1 || !chosenAlbum) {
        return {
          success: false,
          message: 'Ninguém do clube escolheu um álbum ainda. Escolha um álbum antes de iniciar a semana!',
        };
      }

      const nextTurnIndex = (selectedIdx + 1) % members.length;
      await this.db.run('UPDATE album_clubs SET current_turn_index = ? WHERE id = ?', [nextTurnIndex, clubId]);
    } else if (club.mode === 'secret_draw') {
      const missing = members.filter((m: any) => !pickByUser.has(Number(m.user_id)));
      if (missing.length > 0) {
        const names = missing.map((m: any) => `@${m.username}`).join(', ');
        return {
          success: false,
          message: `Todos precisam escolher um álbum em segredo antes do sorteio. Faltam: ${names}.`,
        };
      }

      const winnerIdx = crypto.randomInt(0, members.length);
      const winner = members[winnerIdx];
      const winnerPick = pickByUser.get(Number(winner.user_id));
      chosenAlbum = {
        albumId: winnerPick.album_id,
        albumName: winnerPick.album_name,
        albumArtist: winnerPick.album_artist,
        albumImageUrl: winnerPick.album_image_url,
      };
      pickedByUserId = Number(winner.user_id);
    }

    if (!chosenAlbum) {
      return { success: false, message: 'Não foi possível iniciar a próxima semana.' };
    }

    const endsAt = Date.now() + WEEK_MS;
    await this.db.run(
      `INSERT INTO album_club_rounds (club_id, week_number, album_id, album_name, album_artist, album_image_url, picked_by_user_id, ends_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clubId,
        nextWeek,
        chosenAlbum.albumId,
        chosenAlbum.albumName,
        chosenAlbum.albumArtist || '',
        chosenAlbum.albumImageUrl || '',
        pickedByUserId,
        endsAt,
      ]
    );

    // Consome a escolha de quem foi sorteado e também limpa escolhas de outros membros caso tenham escolhido o mesmo álbum
    if (pickedByUserId) {
      await this.db.run('DELETE FROM album_club_picks WHERE club_id = ? AND user_id = ?', [clubId, pickedByUserId]);
    }
    await this.db.run('DELETE FROM album_club_picks WHERE club_id = ? AND album_id = ?', [clubId, chosenAlbum.albumId]);

    // Notifica todos os membros sobre o novo álbum da semana
    for (const member of members) {
      if (Number(member.user_id) === requesterId) continue;
      await createNotification(this.db, {
        userId: Number(member.user_id),
        actorId: requesterId,
        type: 'club_new_week',
        referenceId: clubId,
        data: { club_name: club.name, album_name: chosenAlbum.albumName, week_number: nextWeek },
      });
    }

    return {
      success: true,
      weekNumber: nextWeek,
      album: chosenAlbum,
      pickedByUserId,
      skippedUsernames,
    };
  }

  async getClubDetails(
    clubId: number,
    requesterId: number,
    getAlbumTrackIds?: (albumId: string) => Promise<string[]>
  ) {
    try {
      const club = await this.db.get('SELECT * FROM album_clubs WHERE id = ?', [clubId]);
      if (!club) return { success: false, status: 404, message: 'Clube não encontrado.' };

      const membership = await this.db.get(
        'SELECT role FROM album_club_members WHERE club_id = ? AND user_id = ?',
        [clubId, requesterId]
      );
      if (!membership) return { success: false, status: 403, message: 'Você não faz parte deste clube.' };

      const members = await this.db.all(
        `SELECT m.user_id, m.turn_order, m.role, u.username, u.name, u.avatar_url
         FROM album_club_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.club_id = ?
         ORDER BY m.turn_order ASC, m.id ASC`,
        [clubId]
      );

      const picks = await this.db.all('SELECT * FROM album_club_picks WHERE club_id = ?', [clubId]);
      const pickMap = new Map<number, any>();
      for (const p of picks || []) {
        pickMap.set(Number(p.user_id), p);
      }

      const rounds = await this.db.all(
        `SELECT r.*, u.username as picked_by_username, u.name as picked_by_name, u.avatar_url as picked_by_avatar
         FROM album_club_rounds r
         LEFT JOIN users u ON u.id = r.picked_by_user_id
         WHERE r.club_id = ?
         ORDER BY r.week_number DESC`,
        [clubId]
      );

      const currentRound = rounds && rounds.length > 0 ? rounds[0] : null;
      const history = rounds && rounds.length > 1 ? rounds.slice(1) : [];

      // Comparativo de avaliações dos membros para o álbum da semana atual + progresso por faixa (%)
      let memberReviews: any[] = [];
      let averageRating: number | null = null;
      let totalTracks = 0;
      let memberProgress: any[] = [];
      if (currentRound && club.mode !== 'secret_santa') {
        const memberIds = (members || []).map((m: any) => Number(m.user_id));
        if (memberIds.length > 0) {
          const placeholders = memberIds.map(() => '?').join(', ');
          const rows = await this.db.all(
            `SELECT r.id, r."userId" as user_id, r.rating, r.review_text, r."createdAt",
                    u.username, u.name, u.avatar_url
             FROM reviews r
             JOIN users u ON u.id = r."userId"
             WHERE r.item_id = ? AND r.item_type = 'album' AND r."userId" IN (${placeholders})
             ORDER BY r.rating DESC`,
            [currentRound.album_id, ...memberIds]
          );
          memberReviews = rows || [];
          if (memberReviews.length > 0) {
            const sum = memberReviews.reduce((acc, r) => acc + Number(r.rating), 0);
            averageRating = Math.round((sum / memberReviews.length) * 10) / 10;
          }

          const reviewByUser = new Map<number, any>();
          for (const r of memberReviews) {
            reviewByUser.set(Number(r.user_id), r);
          }

          const trackIds = getAlbumTrackIds
            ? await getAlbumTrackIds(String(currentRound.album_id)).catch(() => [])
            : [];
          const uniqueTrackIds = [...new Set((trackIds || []).map((t) => String(t)).filter(Boolean))];
          totalTracks = uniqueTrackIds.length;

          const ratedCountByUser = new Map<number, number>();
          if (totalTracks > 0) {
            const trackPlaceholders = uniqueTrackIds.map(() => '?').join(', ');
            const trackRows = await this.db.all(
              `SELECT "userId" as user_id, COUNT(DISTINCT item_id) as rated_count
               FROM reviews
               WHERE item_type = 'track' AND "userId" IN (${placeholders}) AND item_id IN (${trackPlaceholders})
               GROUP BY "userId"`,
              [...memberIds, ...uniqueTrackIds]
            );
            for (const tr of trackRows || []) {
              ratedCountByUser.set(Number(tr.user_id), Number(tr.rated_count) || 0);
            }
          }

          memberProgress = (members || [])
            .map((m: any) => {
              const uid = Number(m.user_id);
              const ratedTracks = Math.min(totalTracks, ratedCountByUser.get(uid) || 0);
              const albumRev = reviewByUser.get(uid) || null;
              const percent =
                totalTracks > 0
                  ? Math.min(100, Math.round((ratedTracks / totalTracks) * 100))
                  : albumRev
                    ? 100
                    : 0;
              return {
                user_id: uid,
                username: m.username,
                name: m.name,
                avatar_url: m.avatar_url,
                rated_tracks: ratedTracks,
                total_tracks: totalTracks,
                percent,
                has_album_review: Boolean(albumRev),
                album_rating: albumRev ? Number(albumRev.rating) : null,
              };
            })
            .sort((a: any, b: any) => {
              if (b.percent !== a.percent) return b.percent - a.percent;
              return (b.album_rating ?? -1) - (a.album_rating ?? -1);
            });
        }
      }

      const nextTurnIdx = members && members.length > 0 ? Number(club.current_turn_index || 0) % members.length : 0;
      const nextTurnMember = club.mode === 'rotation' && members?.[nextTurnIdx] ? members[nextTurnIdx] : null;

      // Privacidade: no modo secret_draw, NUNCA expõe o álbum escolhido por outros membros
      const myRawPick = pickMap.get(requesterId) || null;
      const myPick = myRawPick
        ? {
            album_id: myRawPick.album_id,
            album_name: myRawPick.album_name,
            album_artist: myRawPick.album_artist,
            album_image_url: myRawPick.album_image_url,
          }
        : null;

      const safeMembers = (members || []).map((m: any, idx: number) => ({
        user_id: Number(m.user_id),
        username: m.username,
        name: m.name,
        avatar_url: m.avatar_url,
        role: m.role,
        turn_order: Number(m.turn_order),
        is_next_turn: club.mode === 'rotation' && idx === nextTurnIdx,
        has_pick: pickMap.has(Number(m.user_id)),
      }));

      return {
        success: true,
        club: {
          id: club.id,
          name: club.name,
          description: club.description,
          mode: club.mode,
          invite_code: club.invite_code,
          creator_id: club.creator_id,
          is_owner: membership.role === 'owner' || Number(club.creator_id) === requesterId,
          next_turn_username: nextTurnMember?.username || null,
        },
        members: safeMembers,
        myPick,
        currentRound: currentRound
          ? {
              ...currentRound,
              ends_at: Number(currentRound.ends_at),
              is_expired: Date.now() > Number(currentRound.ends_at),
              average_rating: averageRating,
              member_reviews: memberReviews,
              total_tracks: totalTracks,
              member_progress: memberProgress,
            }
          : null,
        history,
      };
    } catch (error) {
      console.error('Erro ao carregar detalhes do clube:', error);
      return { success: false, status: 500, message: 'Falha ao carregar clube.' };
    }
  }

  // =====================
  // Gestão pelo Dono (v2)
  // =====================

  private async isOwner(clubId: number, userId: number): Promise<boolean> {
    const club = await this.db.get('SELECT creator_id FROM album_clubs WHERE id = ?', [clubId]);
    if (!club) return false;
    if (Number(club.creator_id) === userId) return true;
    const mem = await this.db.get(
      'SELECT role FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, userId]
    );
    return mem?.role === 'owner';
  }

  async updateClub(clubId: number, requesterId: number, fields: { name?: string; description?: string; mode?: string }) {
    if (!(await this.isOwner(clubId, requesterId))) {
      return { success: false, status: 403, message: 'Apenas o criador do clube pode editar estas configurações.' };
    }
    const updates: string[] = [];
    const params: any[] = [];
    if (fields.name !== undefined) {
      const clean = String(fields.name).trim();
      if (clean.length < 2) return { success: false, status: 400, message: 'O nome precisa ter pelo menos 2 caracteres.' };
      updates.push('name = ?');
      params.push(clean.slice(0, 80));
    }
    if (fields.description !== undefined) {
      updates.push('description = ?');
      params.push(String(fields.description).trim().slice(0, 300));
    }
    if (fields.mode !== undefined && VALID_MODES.includes(fields.mode as ClubMode)) {
      updates.push('mode = ?');
      params.push(fields.mode);
    }
    if (updates.length === 0) return { success: true };

    params.push(clubId);
    await this.db.run(`UPDATE album_clubs SET ${updates.join(', ')} WHERE id = ?`, params);
    return { success: true };
  }

  async reorderMembers(clubId: number, requesterId: number, orderedUserIds: number[]) {
    if (!(await this.isOwner(clubId, requesterId))) {
      return { success: false, status: 403, message: 'Apenas o criador pode reordenar a fila do relógio.' };
    }
    if (!Array.isArray(orderedUserIds) || orderedUserIds.length === 0) {
      return { success: false, status: 400, message: 'Lista de ordem inválida.' };
    }
    for (let i = 0; i < orderedUserIds.length; i++) {
      await this.db.run(
        'UPDATE album_club_members SET turn_order = ? WHERE club_id = ? AND user_id = ?',
        [i, clubId, Number(orderedUserIds[i])]
      );
    }
    return { success: true };
  }

  async removeMember(clubId: number, requesterId: number, targetUserId: number) {
    if (!(await this.isOwner(clubId, requesterId))) {
      return { success: false, status: 403, message: 'Apenas o criador pode remover membros.' };
    }
    if (requesterId === targetUserId) {
      return { success: false, status: 400, message: 'Use o botão Sair para deixar o clube.' };
    }
    await this.db.run('DELETE FROM album_club_picks WHERE club_id = ? AND user_id = ?', [clubId, targetUserId]);
    await this.db.run('DELETE FROM album_club_members WHERE club_id = ? AND user_id = ?', [clubId, targetUserId]);
    return { success: true };
  }

  // =====================
  // Discussão da Semana
  // =====================

  async getRoundMessages(clubId: number, roundId: number, requesterId: number) {
    const membership = await this.db.get(
      'SELECT id FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, requesterId]
    );
    if (!membership) return { success: false, status: 403, message: 'Você não faz parte deste clube.' };

    const messages = await this.db.all(
      `SELECT m.id, m.content, m.created_at, u.id as user_id, u.username, u.name, u.avatar_url
       FROM album_club_messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.club_id = ? AND m.round_id = ?
       ORDER BY m.created_at ASC
       LIMIT 100`,
      [clubId, roundId]
    );
    return { success: true, messages: messages || [] };
  }

  async addRoundMessage(clubId: number, roundId: number, userId: number, content: string) {
    const clean = String(content || '').trim();
    if (!clean) return { success: false, status: 400, message: 'A mensagem não pode ser vazia.' };

    const membership = await this.db.get(
      'SELECT id FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, userId]
    );
    if (!membership) return { success: false, status: 403, message: 'Você não faz parte deste clube.' };

    const round = await this.db.get('SELECT id FROM album_club_rounds WHERE id = ? AND club_id = ?', [roundId, clubId]);
    if (!round) return { success: false, status: 404, message: 'Semana não encontrada.' };

    const res = await this.db.run(
      'INSERT INTO album_club_messages (club_id, round_id, user_id, content) VALUES (?, ?, ?, ?)',
      [clubId, roundId, userId, clean.slice(0, 800)]
    );
    await notifyMentions(this.db, clean, userId, clubId, [], {
      kind: 'club',
      club_id: clubId,
      message_id: Number(res.lastInsertRowid),
    });
    return { success: true, messageId: res.lastInsertRowid };
  }

  // =====================
  // Rotina Automática Semanal (virada + lembrete 24h)
  // =====================

  async runWeeklyMaintenance(
    pickRandomAlbum?: (excludedAlbumIds: Set<string>) => Promise<AlbumPickInput | null>,
    nowMs: number = Date.now()
  ) {
    const clubs = await this.db.all('SELECT * FROM album_clubs');
    let advanced = 0;
    let reminders = 0;
    const DAY_MS = 24 * 60 * 60 * 1000;

    for (const club of clubs || []) {
      const latest = await this.db.get(
        'SELECT * FROM album_club_rounds WHERE club_id = ? ORDER BY week_number DESC LIMIT 1',
        [club.id]
      );
      if (!latest) continue;

      const endsAt = Number(latest.ends_at);

      // 1. Semana encerrada -> tenta avançar automaticamente
      if (endsAt <= nowMs) {
        const res = await this.advanceRound(club.id, Number(club.creator_id), pickRandomAlbum);
        if (res.success) {
          advanced++;
          continue;
        }
      }

      // 2. Faltam menos de 24h e ainda não mandou lembrete -> avisa quem ainda não escolheu
      if (club.mode !== 'random_album' && !latest.reminder_sent && endsAt - nowMs <= DAY_MS && endsAt > nowMs) {
        const members = await this.db.all(
          'SELECT user_id, turn_order FROM album_club_members WHERE club_id = ? ORDER BY turn_order ASC, id ASC',
          [club.id]
        );
        const picks = await this.db.all('SELECT user_id FROM album_club_picks WHERE club_id = ?', [club.id]);
        const pickedSet = new Set((picks || []).map((p: any) => Number(p.user_id)));

        const toRemind: number[] = [];
        if (club.mode === 'rotation' && members?.length) {
          const nextIdx = Number(club.current_turn_index || 0) % members.length;
          const nextUid = Number(members[nextIdx].user_id);
          if (!pickedSet.has(nextUid)) toRemind.push(nextUid);
        } else if (club.mode === 'secret_draw') {
          for (const m of members || []) {
            const uid = Number(m.user_id);
            if (!pickedSet.has(uid)) toRemind.push(uid);
          }
        }

        for (const uid of toRemind) {
          await createNotification(this.db, {
            userId: uid,
            actorId: Number(club.creator_id),
            type: 'club_pick_reminder',
            referenceId: club.id,
            data: { club_name: club.name },
          });
          reminders++;
        }

        await this.db
          .run('UPDATE album_club_rounds SET reminder_sent = ? WHERE id = ?', [true, latest.id])
          .catch(() => this.db.run('UPDATE album_club_rounds SET reminder_sent = 1 WHERE id = ?', [latest.id]));
      }
    }

    // Revela automaticamente qualquer Amigo Oculto cujo prazo já venceu
    const expiredSantas = await this.db.all(
      `SELECT id, club_id FROM club_secret_santas WHERE status = 'listening' AND reveal_at <= ?`,
      [nowMs]
    );
    for (const s of expiredSantas || []) {
      await this.revealSecretSantaInternal(Number(s.id), Number(s.club_id));
    }

    return { advanced, reminders };
  }

  // =====================
  // Amigo Oculto da Música (Secret Santa)
  // =====================

  /**
   * Inicia um novo Amigo Oculto no clube:
   * - Sorteia pares sem ponto fixo (ninguém tira a si mesmo)
   * - Permite configurar prazo (durationDays) e se haverá etapa de chutes (allowGuesses)
   */
  async startSecretSanta(
    clubId: number,
    requesterId: number,
    options: { title?: string; durationDays?: number; allowGuesses?: boolean } = {}
  ) {
    const club = await this.db.get('SELECT * FROM album_clubs WHERE id = ?', [clubId]);
    if (!club) return { success: false, status: 404, message: 'Clube não encontrado.' };

    const membership = await this.db.get(
      'SELECT role FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, requesterId]
    );
    if (!membership) return { success: false, status: 403, message: 'Você não faz parte deste clube.' };

    const active = await this.db.get(
      `SELECT id FROM club_secret_santas WHERE club_id = ? AND status != 'revealed'`,
      [clubId]
    );
    if (active) {
      return { success: false, status: 400, message: 'Já existe um Amigo Oculto em andamento neste clube.' };
    }

    const members = await this.db.all(
      'SELECT user_id FROM album_club_members WHERE club_id = ?',
      [clubId]
    );
    const userIds = (members || []).map((m: any) => Number(m.user_id));
    if (userIds.length < 2) {
      return { success: false, status: 400, message: 'É preciso ter pelo menos 2 membros no clube para sortear o Amigo Oculto.' };
    }

    // Embaralha (Fisher-Yates) e cria ciclo: i -> (i + 1) % n (garante que ninguém tira a si mesmo)
    const shuffled = [...userIds];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = shuffled[i]!;
      shuffled[i] = shuffled[j]!;
      shuffled[j] = tmp;
    }

    const days = Math.min(30, Math.max(1, Number(options.durationDays) || 7));
    const revealAt = Date.now() + days * 24 * 60 * 60 * 1000;
    const allowGuesses = options.allowGuesses !== false;
    const title = String(options.title || 'Amigo Oculto Musical').trim().slice(0, 80) || 'Amigo Oculto Musical';

    const santaRes = await this.db.run(
      'INSERT INTO club_secret_santas (club_id, title, status, allow_guesses, reveal_at, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      [clubId, title, 'picking', allowGuesses, revealAt, requesterId]
    );
    const santaId = Number(santaRes.lastInsertRowid);

    for (let i = 0; i < shuffled.length; i++) {
      const giverId = shuffled[i];
      const receiverId = shuffled[(i + 1) % shuffled.length];
      await this.db.run(
        'INSERT INTO club_secret_santa_pairs (santa_id, giver_id, receiver_id) VALUES (?, ?, ?)',
        [santaId, giverId, receiverId]
      );
    }

    for (const uid of userIds) {
      if (uid === requesterId) continue;
      await createNotification(this.db, {
        userId: uid,
        actorId: requesterId,
        type: 'secret_santa_update',
        referenceId: clubId,
        data: {
          club_name: club.name,
          title: `🎁 ${title}`,
          body: `O sorteio do Amigo Oculto em "${club.name}" foi feito! Abra para ver quem você tirou e escolher o álbum.`,
        },
      });
    }

    return { success: true, santaId };
  }

  /**
   * Permite ao criador do clube editar título, prazo de revelação e opção de palpites
   * de um Amigo Oculto em andamento (antes da revelação).
   */
  async updateSecretSanta(
    clubId: number,
    requesterId: number,
    updates: { title?: string; revealAt?: number; durationDays?: number; allowGuesses?: boolean }
  ) {
    if (!(await this.isOwner(clubId, requesterId))) {
      return { success: false, status: 403, message: 'Apenas o criador do clube pode editar o Amigo Oculto.' };
    }

    const santa = await this.db.get(
      `SELECT * FROM club_secret_santas WHERE club_id = ? ORDER BY id DESC LIMIT 1`,
      [clubId]
    );
    if (!santa) {
      return { success: false, status: 404, message: 'Nenhum Amigo Oculto encontrado neste clube.' };
    }
    if (santa.status === 'revealed') {
      return { success: false, status: 400, message: 'Não é possível editar um Amigo Oculto que já foi revelado.' };
    }

    const nextTitle =
      updates.title !== undefined
        ? String(updates.title).trim().slice(0, 80) || santa.title
        : santa.title;
    const nextAllowGuesses =
      updates.allowGuesses !== undefined ? Boolean(updates.allowGuesses) : Boolean(santa.allow_guesses);

    let nextRevealAt = Number(santa.reveal_at);
    if (updates.revealAt !== undefined && Number.isFinite(Number(updates.revealAt)) && Number(updates.revealAt) > 0) {
      nextRevealAt = Number(updates.revealAt);
    } else if (updates.durationDays !== undefined && Number.isFinite(Number(updates.durationDays))) {
      const days = Math.min(60, Math.max(1, Number(updates.durationDays)));
      nextRevealAt = Date.now() + days * 24 * 60 * 60 * 1000;
    }

    await this.db.run(
      'UPDATE club_secret_santas SET title = ?, allow_guesses = ?, reveal_at = ? WHERE id = ?',
      [nextTitle, nextAllowGuesses, nextRevealAt, santa.id]
    );

    return {
      success: true,
      santa: {
        id: santa.id,
        title: nextTitle,
        allow_guesses: nextAllowGuesses,
        reveal_at: nextRevealAt,
      },
    };
  }

  /**
   * O participante escolhe o álbum de presente para quem tirou (+ recado anônimo opcional).
   * Quando o último participante escolher, libera automaticamente a fase 'listening'!
   */
  async pickSecretSantaAlbum(
    clubId: number,
    userId: number,
    pick: AlbumPickInput & { giftNote?: string }
  ) {
    const santa = await this.db.get(
      `SELECT * FROM club_secret_santas WHERE club_id = ? ORDER BY id DESC LIMIT 1`,
      [clubId]
    );
    if (!santa || santa.status !== 'picking') {
      return { success: false, status: 400, message: 'Não há sorteio na fase de escolha neste clube.' };
    }

    const pair = await this.db.get(
      'SELECT * FROM club_secret_santa_pairs WHERE santa_id = ? AND giver_id = ?',
      [santa.id, userId]
    );
    if (!pair) return { success: false, status: 403, message: 'Você não participa desta edição do Amigo Oculto.' };

    const albumId = String(pick.albumId || '').trim();
    const albumName = String(pick.albumName || '').trim();
    if (!albumId || !albumName) {
      return { success: false, status: 400, message: 'Selecione um álbum válido.' };
    }

    // Não permite recomendar um álbum que o amigo secreto já avaliou
    const alreadyReviewed = await this.db.get(
      `SELECT id FROM reviews WHERE "userId" = ? AND item_type = 'album' AND item_id = ? LIMIT 1`,
      [Number(pair.receiver_id), albumId]
    );
    if (alreadyReviewed) {
      return {
        success: false,
        status: 400,
        message: 'Seu amigo secreto já avaliou este álbum! Escolha outro disco para surpreendê-lo.',
      };
    }

    await this.db.run(
      'UPDATE club_secret_santa_pairs SET album_id = ?, album_name = ?, album_artist = ?, album_image_url = ?, gift_note = ? WHERE id = ?',
      [albumId, albumName, pick.albumArtist || '', pick.albumImageUrl || '', String(pick.giftNote || '').trim().slice(0, 240), pair.id]
    );

    // Verifica se TODOS já escolheram -> se sim, avança automaticamente para 'listening'
    const pending = await this.db.get(
      `SELECT COUNT(*) as cnt FROM club_secret_santa_pairs WHERE santa_id = ? AND (album_id IS NULL OR album_id = '')`,
      [santa.id]
    );
    let startedListening = false;
    if (Number(pending?.cnt || 0) === 0) {
      await this.db.run(`UPDATE club_secret_santas SET status = 'listening' WHERE id = ?`, [santa.id]);
      startedListening = true;

      const club = await this.db.get('SELECT name FROM album_clubs WHERE id = ?', [clubId]);
      const allPairs = await this.db.all('SELECT receiver_id FROM club_secret_santa_pairs WHERE santa_id = ?', [santa.id]);
      for (const p of allPairs || []) {
        if (Number(p.receiver_id) === userId) continue;
        await createNotification(this.db, {
          userId: Number(p.receiver_id),
          actorId: userId,
          type: 'secret_santa_update',
          referenceId: clubId,
          data: {
            club_name: club?.name || '',
            title: '🎧 Seu álbum secreto chegou!',
            body: `Todos escolheram em "${club?.name || ''}"! Veja o álbum que você ganhou para ouvir e avaliar.`,
          },
        });
      }
    }

    return { success: true, startedListening };
  }

  /**
   * Na fase 'listening' (se allow_guesses = true), após avaliar o álbum recebido,
   * o participante pode chutar quem escolheu aquele álbum para ele.
   */
  async submitSecretSantaGuess(clubId: number, userId: number, guessedUserId: number) {
    const santa = await this.db.get(
      `SELECT * FROM club_secret_santas WHERE club_id = ? ORDER BY id DESC LIMIT 1`,
      [clubId]
    );
    if (!santa || santa.status !== 'listening') {
      return { success: false, status: 400, message: 'Os chutes só podem ser enviados durante a fase de audição.' };
    }
    if (!Boolean(santa.allow_guesses)) {
      return { success: false, status: 400, message: 'A etapa de chutes está desativada neste Amigo Oculto.' };
    }
    if (guessedUserId === userId) {
      return { success: false, status: 400, message: 'Você não pode chutar a si mesmo.' };
    }

    const myReceivedPair = await this.db.get(
      'SELECT * FROM club_secret_santa_pairs WHERE santa_id = ? AND receiver_id = ?',
      [santa.id, userId]
    );
    if (!myReceivedPair) {
      return { success: false, status: 403, message: 'Você não participa desta edição.' };
    }

    const hasReviewed = await this.db.get(
      `SELECT id FROM reviews WHERE "userId" = ? AND item_id = ? AND item_type = 'album'`,
      [userId, myReceivedPair.album_id]
    );
    if (!hasReviewed) {
      return { success: false, status: 400, message: 'Avalie o álbum que você recebeu antes de chutar quem recomendou!' };
    }

    const validCandidate = await this.db.get(
      'SELECT id FROM club_secret_santa_pairs WHERE santa_id = ? AND giver_id = ?',
      [santa.id, guessedUserId]
    );
    if (!validCandidate) {
      return { success: false, status: 400, message: 'Escolha um participante válido deste Amigo Oculto.' };
    }

    await this.db.run(
      'UPDATE club_secret_santa_pairs SET guessed_giver_id = ? WHERE id = ?',
      [guessedUserId, myReceivedPair.id]
    );
    return { success: true };
  }

  private async revealSecretSantaInternal(santaId: number, clubId: number, actorId?: number) {
    await this.db.run(`UPDATE club_secret_santas SET status = 'revealed' WHERE id = ?`, [santaId]);
    const club = await this.db.get('SELECT name, creator_id FROM album_clubs WHERE id = ?', [clubId]);
    const pairs = await this.db.all('SELECT receiver_id FROM club_secret_santa_pairs WHERE santa_id = ?', [santaId]);
    const sender = actorId || Number(club?.creator_id || 0);
    for (const p of pairs || []) {
      const uid = Number(p.receiver_id);
      if (uid === sender) continue;
      await createNotification(this.db, {
        userId: uid,
        actorId: sender || uid,
        type: 'secret_santa_update',
        referenceId: clubId,
        data: {
          club_name: club?.name || '',
          title: '🎉 Amigo Oculto Revelado!',
          body: `Chegou a hora! Veja quem recomendou seu álbum e as notas de todo mundo em "${club?.name || ''}".`,
        },
      });
    }
  }

  async revealSecretSanta(clubId: number, requesterId: number) {
    const santa = await this.db.get(
      `SELECT * FROM club_secret_santas WHERE club_id = ? ORDER BY id DESC LIMIT 1`,
      [clubId]
    );
    if (!santa) return { success: false, status: 404, message: 'Nenhum Amigo Oculto encontrado.' };
    if (santa.status === 'revealed') return { success: true, alreadyRevealed: true };

    const owner = await this.isOwner(clubId, requesterId);
    const expired = Date.now() >= Number(santa.reveal_at);
    if (!owner && !expired) {
      return { success: false, status: 403, message: 'Apenas o criador do clube pode revelar antes do prazo.' };
    }

    await this.revealSecretSantaInternal(Number(santa.id), clubId, requesterId);
    return { success: true };
  }

  async getSecretSanta(clubId: number, requesterId: number) {
    const membership = await this.db.get(
      'SELECT role FROM album_club_members WHERE club_id = ? AND user_id = ?',
      [clubId, requesterId]
    );
    if (!membership) return { success: false, status: 403, message: 'Você não faz parte deste clube.' };

    const santa = await this.db.get(
      `SELECT * FROM club_secret_santas WHERE club_id = ? ORDER BY id DESC LIMIT 1`,
      [clubId]
    );
    if (!santa) return { success: true, secretSanta: null };

    // Auto-revelação se o prazo já passou na fase listening
    if (santa.status === 'listening' && Date.now() >= Number(santa.reveal_at)) {
      await this.revealSecretSantaInternal(Number(santa.id), clubId);
      santa.status = 'revealed';
    }

    const pairs = await this.db.all(
      `SELECT p.*,
              ug.username as giver_username, ug.name as giver_name, ug.avatar_url as giver_avatar,
              ur.username as receiver_username, ur.name as receiver_name, ur.avatar_url as receiver_avatar,
              uguess.username as guessed_username
       FROM club_secret_santa_pairs p
       JOIN users ug ON ug.id = p.giver_id
       JOIN users ur ON ur.id = p.receiver_id
       LEFT JOIN users uguess ON uguess.id = p.guessed_giver_id
       WHERE p.santa_id = ?
       ORDER BY p.id ASC`,
      [santa.id]
    );

    const participantIds = (pairs || []).map((p: any) => Number(p.receiver_id));
    const reviewMap = new Map<string, any>();
    if (participantIds.length > 0 && santa.status !== 'picking') {
      const albumIds = [...new Set((pairs || []).map((p: any) => p.album_id).filter(Boolean))];
      if (albumIds.length > 0) {
        const uPlace = participantIds.map(() => '?').join(', ');
        const aPlace = albumIds.map(() => '?').join(', ');
        const revs = await this.db.all(
          `SELECT "userId" as user_id, item_id, rating, review_text
           FROM reviews
           WHERE item_type = 'album' AND "userId" IN (${uPlace}) AND item_id IN (${aPlace})`,
          [...participantIds, ...albumIds]
        );
        for (const r of revs || []) {
          reviewMap.set(`${r.user_id}:${r.item_id}`, r);
        }
      }
    }

    const myGivenPair = (pairs || []).find((p: any) => Number(p.giver_id) === requesterId) || null;
    const myReceivedPair = (pairs || []).find((p: any) => Number(p.receiver_id) === requesterId) || null;

    let receiverReviewedAlbumIds: string[] = [];
    if (santa.status === 'picking' && myGivenPair) {
      const reviewedRows = await this.db.all(
        `SELECT item_id FROM reviews WHERE "userId" = ? AND item_type = 'album'`,
        [Number(myGivenPair.receiver_id)]
      );
      receiverReviewedAlbumIds = (reviewedRows || []).map((r: any) => String(r.item_id));
    }

    const myAssignment = myGivenPair
      ? {
          receiver_id: Number(myGivenPair.receiver_id),
          receiver_username: myGivenPair.receiver_username,
          receiver_name: myGivenPair.receiver_name,
          receiver_avatar: myGivenPair.receiver_avatar,
          album_id: myGivenPair.album_id || null,
          album_name: myGivenPair.album_name || null,
          album_artist: myGivenPair.album_artist || null,
          album_image_url: myGivenPair.album_image_url || null,
          gift_note: myGivenPair.gift_note || '',
          receiver_reviewed_album_ids: receiverReviewedAlbumIds,
        }
      : null;

    // Durante 'listening', retorna o álbum recebido SEM expor quem deu!
    const myReceivedReview =
      myReceivedPair && myReceivedPair.album_id
        ? reviewMap.get(`${requesterId}:${myReceivedPair.album_id}`) || null
        : null;

    const myGift =
      santa.status !== 'picking' && myReceivedPair
        ? {
            album_id: myReceivedPair.album_id,
            album_name: myReceivedPair.album_name,
            album_artist: myReceivedPair.album_artist,
            album_image_url: myReceivedPair.album_image_url,
            gift_note: myReceivedPair.gift_note || '',
            my_review: myReceivedReview
              ? { rating: Number(myReceivedReview.rating), review_text: myReceivedReview.review_text || '' }
              : null,
            guessed_giver_id: myReceivedPair.guessed_giver_id ? Number(myReceivedPair.guessed_giver_id) : null,
            guessed_username: myReceivedPair.guessed_username || null,
          }
        : null;

    const participants = (pairs || []).map((p: any) => {
      const recvRev = p.album_id ? reviewMap.get(`${p.receiver_id}:${p.album_id}`) : null;
      return {
        user_id: Number(p.giver_id),
        username: p.giver_username,
        name: p.giver_name,
        avatar_url: p.giver_avatar,
        has_picked: Boolean(p.album_id),
        has_reviewed: Boolean(
          (pairs || []).find((x: any) => Number(x.receiver_id) === Number(p.giver_id) && x.album_id && reviewMap.has(`${x.receiver_id}:${x.album_id}`))
        ),
        has_guessed: Boolean(
          (pairs || []).find((x: any) => Number(x.receiver_id) === Number(p.giver_id) && x.guessed_giver_id)
        ),
        _hasRevSelf: Boolean(recvRev),
      };
    }).map(({ _hasRevSelf, ...rest }: any) => rest);

    // Revelação completa (SOMENTE quando status === 'revealed')
    let revealedPairs: any[] | null = null;
    let awards: any = null;
    if (santa.status === 'revealed') {
      revealedPairs = (pairs || []).map((p: any) => {
        const rev = p.album_id ? reviewMap.get(`${p.receiver_id}:${p.album_id}`) || null : null;
        const guessedCorrect =
          Boolean(santa.allow_guesses) &&
          Boolean(p.guessed_giver_id) &&
          Number(p.guessed_giver_id) === Number(p.giver_id);
        return {
          giver_id: Number(p.giver_id),
          giver_username: p.giver_username,
          giver_avatar: p.giver_avatar,
          receiver_id: Number(p.receiver_id),
          receiver_username: p.receiver_username,
          receiver_avatar: p.receiver_avatar,
          album_id: p.album_id,
          album_name: p.album_name,
          album_artist: p.album_artist,
          album_image_url: p.album_image_url,
          gift_note: p.gift_note || '',
          rating: rev ? Number(rev.rating) : null,
          review_text: rev?.review_text || '',
          guessed_username: p.guessed_username || null,
          guess_correct: guessedCorrect,
        };
      });

      const rated = revealedPairs.filter((p) => p.rating !== null);
      const bestCurator =
        rated.length > 0
          ? [...rated].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))[0]
          : null;
      const bestDetectives = revealedPairs
        .filter((p) => p.guess_correct)
        .map((p) => p.receiver_username);

      awards = { bestCurator, bestDetectives };
    }

    return {
      success: true,
      secretSanta: {
        id: santa.id,
        title: santa.title,
        status: santa.status,
        allow_guesses: Boolean(santa.allow_guesses),
        reveal_at: Number(santa.reveal_at),
        is_owner: await this.isOwner(clubId, requesterId),
        participants,
        myAssignment,
        myGift,
        revealedPairs,
        awards,
      },
    };
  }
}
