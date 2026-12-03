import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { ClubController, AlbumPickInput } from '../controllers/ClubController';
import { SpotifyService } from '../services/SpotifyService';
import { requireAuth } from '../middleware/auth';

const RANDOM_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const albumTracksCache = new Map<string, { trackIds: string[]; expiresAt: number }>();

function createAlbumTrackIdsLoader(spotifyService: SpotifyService) {
  return async (albumId: string): Promise<string[]> => {
    const key = String(albumId || '').trim();
    if (!key) return [];
    const cached = albumTracksCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.trackIds;
    }
    try {
      const details = await spotifyService.getAlbumDetails(key);
      const trackIds = (details?.tracks || []).map((t: any) => String(t.id)).filter(Boolean);
      albumTracksCache.set(key, { trackIds, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
      return trackIds;
    } catch {
      return [];
    }
  };
}

export function createRandomAlbumPicker(spotifyService: SpotifyService) {
  return async (excludedIds: Set<string>): Promise<AlbumPickInput | null> => {
    const currentYear = new Date().getFullYear();
    for (let attempt = 0; attempt < 4; attempt++) {
      const letter = RANDOM_LETTERS[crypto.randomInt(0, RANDOM_LETTERS.length)];
      const year = crypto.randomInt(1968, currentYear + 1);
      const query = attempt < 3 ? `${letter} year:${year}` : `${letter}`;
      const results = await spotifyService.searchMulti(query).catch(() => ({ albums: [] }));
      const candidates = (results.albums || []).filter((a: any) => a?.id && a?.name && !excludedIds.has(String(a.id)));
      if (candidates.length > 0) {
        const picked = candidates[crypto.randomInt(0, candidates.length)];
        if (picked) {
          return {
            albumId: picked.id,
            albumName: picked.name,
            albumArtist: picked.artist || '',
            albumImageUrl: picked.imageUrl || '',
          };
        }
      }
    }
    return null;
  };
}

export function createClubRouter(clubController: ClubController, spotifyService: SpotifyService): Router {
  const router = Router();
  const loadAlbumTrackIds = createAlbumTrackIdsLoader(spotifyService);
  router.use(requireAuth);

  /** GET /clubs — lista clubes do usuário autenticado */
  router.get('/', async (req: Request, res: Response) => {
    const result = await clubController.getMyClubs(req.user!.userId);
    if (result.success) res.json({ clubs: result.clubs });
    else res.status(500).json({ error: result.message });
  });

  /** POST /clubs — cria um novo clube do álbum */
  router.post('/', async (req: Request, res: Response) => {
    const { name, description, mode } = req.body;
    const result = await clubController.createClub(req.user!.userId, name, description, mode);
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: result.message });
  });

  /** POST /clubs/join — entra em um clube via código de convite */
  router.post('/join', async (req: Request, res: Response) => {
    const result = await clubController.joinByCode(req.user!.userId, req.body?.inviteCode);
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: (result as any).message });
  });

  /** GET /clubs/:id — detalhes completos do clube */
  router.get('/:id', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.getClubDetails(clubId, req.user!.userId, loadAlbumTrackIds);
    if (result.success) res.json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  /** PUT /clubs/:id — edita nome, descrição ou modo (apenas criador) */
  router.put('/:id', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.updateClub(clubId, req.user!.userId, req.body || {});
    if (result.success) res.json({ success: true });
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  /** PUT /clubs/:id/order — reordena a ordem do relógio (apenas criador) */
  router.put('/:id/order', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.reorderMembers(clubId, req.user!.userId, req.body?.orderedUserIds);
    if (result.success) res.json({ success: true });
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  /** POST /clubs/:id/members — convida amigo por @username */
  router.post('/:id/members', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.addMemberByUsername(clubId, req.user!.userId, req.body?.username);
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: (result as any).message });
  });

  /** DELETE /clubs/:id/members/:targetUserId — remove membro (apenas criador) */
  router.delete('/:id/members/:targetUserId', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    const targetUserId = Number(req.params.targetUserId);
    if (isNaN(clubId) || isNaN(targetUserId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.removeMember(clubId, req.user!.userId, targetUserId);
    if (result.success) res.json({ success: true });
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  /** DELETE /clubs/:id/leave — sai do clube */
  router.delete('/:id/leave', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.leaveClub(clubId, req.user!.userId);
    if (result.success) res.json({ success: true });
    else res.status(400).json({ error: result.message });
  });

  /** POST /clubs/:id/pick — escolhe ou troca o álbum da sua fila / escolha secreta */
  router.post('/:id/pick', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.submitPick(clubId, req.user!.userId, {
      albumId: req.body?.albumId,
      albumName: req.body?.albumName,
      albumArtist: req.body?.albumArtist,
      albumImageUrl: req.body?.albumImageUrl,
    });
    if (result.success) res.json({ success: true, message: 'Álbum salvo com sucesso!' });
    else res.status(400).json({ error: result.message });
  });

  /** POST /clubs/:id/advance — inicia ou avança para a próxima semana */
  router.post('/:id/advance', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });

    const result = await clubController.advanceRound(
      clubId,
      req.user!.userId,
      createRandomAlbumPicker(spotifyService)
    );
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: result.message });
  });

  /** GET /clubs/:id/rounds/:roundId/messages — mensagens da discussão da semana */
  router.get('/:id/rounds/:roundId/messages', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    const roundId = Number(req.params.roundId);
    if (isNaN(clubId) || isNaN(roundId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.getRoundMessages(clubId, roundId, req.user!.userId);
    if (result.success) res.json({ messages: result.messages });
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  /** POST /clubs/:id/rounds/:roundId/messages — publica mensagem na discussão da semana */
  router.post('/:id/rounds/:roundId/messages', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    const roundId = Number(req.params.roundId);
    if (isNaN(clubId) || isNaN(roundId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.addRoundMessage(clubId, roundId, req.user!.userId, req.body?.content);
    if (result.success) res.status(201).json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  // =====================
  // Amigo Oculto Musical
  // =====================

  router.get('/:id/secret-santa', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.getSecretSanta(clubId, req.user!.userId);
    if (result.success) res.json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  router.post('/:id/secret-santa', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.startSecretSanta(clubId, req.user!.userId, {
      title: req.body?.title,
      durationDays: req.body?.durationDays,
      allowGuesses: req.body?.allowGuesses,
    });
    if (result.success) res.status(201).json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  router.patch('/:id/secret-santa', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.updateSecretSanta(clubId, req.user!.userId, {
      title: req.body?.title,
      revealAt: req.body?.revealAt,
      durationDays: req.body?.durationDays,
      allowGuesses: req.body?.allowGuesses,
    });
    if (result.success) res.json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  router.post('/:id/secret-santa/pick', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.pickSecretSantaAlbum(clubId, req.user!.userId, {
      albumId: req.body?.albumId,
      albumName: req.body?.albumName,
      albumArtist: req.body?.albumArtist,
      albumImageUrl: req.body?.albumImageUrl,
      giftNote: req.body?.giftNote,
    });
    if (result.success) res.json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  router.post('/:id/secret-santa/guess', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const guessedUserId = Number(req.body?.guessedUserId);
    if (isNaN(guessedUserId)) return res.status(400).json({ error: 'Usuário inválido.' });
    const result = await clubController.submitSecretSantaGuess(clubId, req.user!.userId, guessedUserId);
    if (result.success) res.json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  router.post('/:id/secret-santa/reveal', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.revealSecretSanta(clubId, req.user!.userId);
    if (result.success) res.json(result);
    else res.status((result as any).status || 400).json({ error: (result as any).message });
  });

  return router;
}
