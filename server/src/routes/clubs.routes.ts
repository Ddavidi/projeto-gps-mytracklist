import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { ClubController } from '../controllers/ClubController';
import { SpotifyService } from '../services/SpotifyService';
import { requireAuth } from '../middleware/auth';

const RANDOM_LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export function createClubRouter(clubController: ClubController, spotifyService: SpotifyService): Router {
  const router = Router();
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

  /** GET /clubs/:id — detalhes completos do clube (com segredo preservado no modo secret_draw) */
  router.get('/:id', async (req: Request, res: Response) => {
    const clubId = Number(req.params.id);
    if (isNaN(clubId)) return res.status(400).json({ error: 'ID inválido.' });
    const result = await clubController.getClubDetails(clubId, req.user!.userId);
    if (result.success) res.json(result);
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

    const pickRandomAlbum = async (excludedIds: Set<string>) => {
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

    const result = await clubController.advanceRound(clubId, req.user!.userId, pickRandomAlbum);
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: result.message });
  });

  return router;
}
