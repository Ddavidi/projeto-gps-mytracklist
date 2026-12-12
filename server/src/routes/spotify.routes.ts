import { Router, Request, Response } from 'express';
import { SpotifyService, SpotifyApiError } from '../services/SpotifyService';
import { UserController } from '../controllers/UserController';
import { requireAuth } from '../middleware/auth';
import { ControllerFactory } from '../factories/ControllerFactory';
import { buildRateSuggestions } from '../utils/rateSuggestions';

function sendSpotifyError(res: Response, err: any, fallback: string) {
  if (err instanceof SpotifyApiError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: err?.message || fallback });
}

export function createSpotifyRouter(spotifyService: SpotifyService, userController: UserController): Router {
  const router = Router();

  /**
   * GET /spotify/trending
   * Obtém os "Em Alta" (Trending). Não requer autenticação (para a Home deslogada).
   */
  router.get('/trending', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const trending = await spotifyService.getTrending(forceRefresh);
      res.json(trending);
    } catch (err) {
      console.error('Erro ao obter trending:', err);
      res.status(500).json({ error: 'Falha ao obter os lançamentos do Spotify.' });
    }
  });

  /**
   * GET /spotify/explore
   * Retorna rankings e novidades do Spotify (Novidades, Top Global, Top Brasil e Clássicos da História).
   */
  router.get('/explore', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const explore = await spotifyService.getExploreCharts(forceRefresh);
      res.json(explore);
    } catch (err) {
      console.error('Erro ao obter rankings do Spotify:', err);
      res.status(500).json({ error: 'Falha ao obter os rankings do Spotify.' });
    }
  });

  /**
   * GET /spotify/search?q=query
   * Pesquisa músicas, álbuns e artistas no Spotify.
   */
  router.get('/search', async (req: Request, res: Response) => {
    const query = req.query.q as string;

    if (!query) {
      res.status(400).json({ error: 'Parâmetro de busca (q) é obrigatório.' });
      return;
    }

    try {
      const results = await spotifyService.searchMulti(query);
      res.json(results);
    } catch (err: any) {
      console.error('Erro na busca Spotify:', err?.message || err);
      // 502: o problema está no Spotify (conta do app, credenciais, limite), não na busca da pessoa.
      res.status(502).json({
        error: 'O Spotify não respondeu à busca agora. Tente de novo em alguns minutos.',
        code: 'SPOTIFY_UNAVAILABLE',
      });
    }
  });

  /**
   * GET /spotify/health
   * Diagnóstico da integração com o Spotify (sem chaves): token, busca e catálogo.
   */
  router.get('/health', async (_req: Request, res: Response) => {
    const result = await spotifyService.diagnose();
    const healthy = result.token === 'ok' && result.search?.ok && result.catalog?.ok;
    res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'error', ...result });
  });

  // Todas as demais rotas do Spotify requerem autenticação
  router.use(requireAuth);

  /**
   * GET /spotify/albums/:id
   * Obtém detalhes de um álbum específico e a sua lista de músicas.
   */
  router.get('/albums/:id', async (req: Request, res: Response) => {
    try {
      const details = await spotifyService.getAlbumDetails(req.params.id!);
      res.json(details);
    } catch (err) {
      console.error('Erro ao obter detalhes do álbum:', err);
      res.status(500).json({ error: 'Falha ao obter detalhes do álbum.' });
    }
  });

  /**
   * GET /spotify/artists/:id
   * Obtém detalhes de um artista, top tracks e discografia.
   */
  router.get('/artists/:id', async (req: Request, res: Response) => {
    try {
      const details = await spotifyService.getArtistDetails(req.params.id!);
      res.json(details);
    } catch (err) {
      console.error('Erro ao obter detalhes do artista:', err);
      res.status(500).json({ error: 'Falha ao obter detalhes do artista.' });
    }
  });

  /**
   * GET /spotify/tracks/:id
   * Obtém detalhes de uma música específica.
   */
  router.get('/tracks/:id', async (req: Request, res: Response) => {
    try {
      const details = await spotifyService.getTrackDetails(req.params.id!);
      res.json(details);
    } catch (err) {
      console.error('Erro ao obter detalhes da música:', err);
      res.status(500).json({ error: 'Falha ao obter detalhes da música.' });
    }
  });

  /**
   * POST /spotify/tracks/batch
   * Obtém detalhes de múltiplas músicas de uma vez (resolve o problema N+1).
   * Body: { ids: ["id1", "id2", ...] }
   */
  router.post('/tracks/batch', async (req: Request, res: Response) => {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: 'Array de IDs é obrigatório.' });
      return;
    }

    if (ids.length > 50) {
      res.status(400).json({ error: 'Máximo de 50 IDs por requisição.' });
      return;
    }

    try {
      const tracks = await spotifyService.getMultipleTracks(ids);
      res.json(tracks);
    } catch (err) {
      console.error('Erro ao obter múltiplas músicas:', err);
      res.status(500).json({ error: 'Falha ao obter detalhes das músicas.' });
    }
  });

  /**
   * POST /spotify/albums/batch
   * Obtém detalhes de múltiplos álbuns de uma vez.
   * Body: { ids: ["id1", "id2", ...] }
   */
  router.post('/albums/batch', async (req: Request, res: Response) => {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: 'Array de IDs é obrigatório.' });
      return;
    }

    if (ids.length > 20) {
      res.status(400).json({ error: 'Máximo de 20 IDs por requisição.' });
      return;
    }

    try {
      const albums = await spotifyService.getMultipleAlbums(ids);
      res.json(albums);
    } catch (err) {
      console.error('Erro ao obter múltiplos álbuns:', err);
      res.status(500).json({ error: 'Falha ao obter detalhes dos álbuns.' });
    }
  });

  /**
   * POST /spotify/artists/batch
   * Obtém detalhes de múltiplos artistas de uma vez.
   * Body: { ids: ["id1", "id2", ...] }
   */
  router.post('/artists/batch', async (req: Request, res: Response) => {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: 'Array de IDs é obrigatório.' });
      return;
    }

    if (ids.length > 50) {
      res.status(400).json({ error: 'Máximo de 50 IDs por requisição.' });
      return;
    }

    try {
      const artists = await spotifyService.getMultipleArtists(ids);
      res.json(artists);
    } catch (err) {
      console.error('Erro ao obter múltiplos artistas:', err);
      res.status(500).json({ error: 'Falha ao obter detalhes dos artistas.' });
    }
  });

  // ==========================================
  // ROTAS ESPECÍFICAS DE USUÁRIO (OAUTH)
  // ==========================================

  router.get('/user/:userId/playlists', async (req: Request, res: Response) => {
    try {
      const playlists = await spotifyService.withUserToken(
        Number(req.params.userId),
        userController,
        (accessToken) => spotifyService.getUserPlaylists(accessToken)
      );
      res.json(playlists);
    } catch (err: any) {
      console.error('Erro ao obter playlists do usuário:', err.message);
      sendSpotifyError(res, err, 'Falha ao obter playlists.');
    }
  });

  router.get('/user/:userId/playlists/:playlistId/tracks', async (req: Request, res: Response) => {
    try {
      const tracks = await spotifyService.withUserToken(
        Number(req.params.userId),
        userController,
        (accessToken) => spotifyService.getPlaylistTracks(accessToken, req.params.playlistId as string)
      );
      res.json(tracks);
    } catch (err: any) {
      console.error('Erro ao obter faixas da playlist:', err.message);
      sendSpotifyError(res, err, 'Falha ao obter faixas da playlist.');
    }
  });

  const friendsNowPlayingCache = new Map<number, { data: any[]; expiresAt: number }>();

  /**
   * GET /spotify/friends-now-playing
   * Retorna amigos seguidos que estão ouvindo música agora (ou ouviram recentemente) no Spotify.
   */
  router.get('/friends-now-playing', async (req: Request, res: Response) => {
    const viewerId = req.user!.userId;
    const cached = friendsNowPlayingCache.get(viewerId);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ friends: cached.data });
      return;
    }

    try {
      const db = ControllerFactory.getDatabase();
      const followed = await db.all(
        `SELECT u.id, u.username, u.name, u.avatar_url
         FROM follows f
         JOIN users u ON u.id = f."followingId"
         WHERE f."followerId" = ?
           AND u.spotify_access_token IS NOT NULL
           AND u.spotify_access_token != ''
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks ub
             WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id)
                OR (ub.blocker_id = u.id AND ub.blocked_id = ?)
           )
         LIMIT 8`,
        [viewerId, viewerId, viewerId]
      );

      const results = await Promise.all(
        (followed || []).map(async (friend: any) => {
          try {
            const playback = await Promise.race([
              spotifyService.withUserToken(friend.id, userController, (token) =>
                spotifyService.getUserPlaybackStatus(token)
              ),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 2800)),
            ]);
            if (!playback || !playback.track) return null;
            return {
              userId: friend.id,
              username: friend.username,
              name: friend.name || friend.username,
              avatar_url: friend.avatar_url || null,
              status: playback.status,
              isPlaying: playback.status === 'playing',
              playedAt: playback.playedAt || null,
              track: playback.track,
            };
          } catch {
            return null;
          }
        })
      );

      const active = results
        .filter(Boolean)
        .sort((a: any, b: any) => Number(b.isPlaying) - Number(a.isPlaying));

      friendsNowPlayingCache.set(viewerId, { data: active, expiresAt: Date.now() + 60 * 1000 });
      res.json({ friends: active });
    } catch (err) {
      console.error('Erro ao buscar amigos ouvindo agora:', err);
      res.json({ friends: [] });
    }
  });

  router.get('/user/:userId/now-playing', async (req: Request, res: Response) => {
    try {
      const status = await spotifyService.withUserToken(
        Number(req.params.userId),
        userController,
        (accessToken) => spotifyService.getUserPlaybackStatus(accessToken)
      );
      res.json(status);
    } catch (err: any) {
      // Status de reprodução é opcional no perfil; devolve idle em caso de conta não vinculada/403
      res.json({ status: 'idle', playedAt: null, track: null });
    }
  });

  router.get('/user/:userId/recent', async (req: Request, res: Response) => {
    try {
      const recent = await spotifyService.withUserToken(
        Number(req.params.userId),
        userController,
        (accessToken) => spotifyService.getUserRecentlyPlayed(accessToken)
      );
      res.json(recent);
    } catch (err: any) {
      console.error('Erro ao obter músicas recentes do usuário:', err.message);
      sendSpotifyError(res, err, 'Falha ao obter músicas recentes.');
    }
  });

  router.get('/user/:userId/top/:type', async (req: Request, res: Response) => {
    const { type } = req.params;
    const timeRange = (req.query.time_range as string) || 'short_term';

    if (type !== 'tracks' && type !== 'artists') {
      res.status(400).json({ error: 'O tipo deve ser tracks ou artists.' });
      return;
    }

    try {
      const topItems = await spotifyService.withUserToken(
        Number(req.params.userId),
        userController,
        (accessToken) => spotifyService.getUserTopItems(accessToken, type, timeRange as 'short_term'|'medium_term'|'long_term')
      );
      res.json(topItems);
    } catch (err: any) {
      console.error(`Erro ao obter top ${type} do usuário:`, err.message);
      sendSpotifyError(res, err, `Falha ao obter top ${type}.`);
    }
  });

  // ==========================================
  // PLAYER CONTROL ROUTES (usa o token do user logado via JWT)
  // ==========================================

  /**
   * GET /spotify/me/rate-suggestions
   * Músicas e álbuns ouvidos recentemente no Spotify que a pessoa ainda não avaliou.
   */
  router.get('/me/rate-suggestions', async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId;
      const recent = await spotifyService.withUserToken(userId, userController, (accessToken) =>
        spotifyService.getUserRecentlyPlayed(accessToken)
      );
      const rated = await ControllerFactory.getDatabase().all(
        `SELECT item_type, item_id FROM reviews WHERE "userId" = ? AND item_type IN ('track', 'album')`,
        [userId]
      );
      res.json(buildRateSuggestions(recent, rated));
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao buscar o que você ouviu no Spotify.');
    }
  });

  /**
   * GET /spotify/me/playlists
   * Retorna as playlists do usuario logado (para o modal de add to playlist)
   */
  router.get('/me/playlists', async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId;
      const playlists = await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) => spotifyService.getUserPlaylists(accessToken)
      );
      res.json(playlists);
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao obter playlists.');
    }
  });

  /**
   * GET /spotify/me/saved-tracks/contains?id=trackId
   * Verifica se a musica esta salva na biblioteca
   */
  router.get('/me/saved-tracks/contains', async (req: Request, res: Response) => {
    const trackId = req.query.id as string;
    if (!trackId) { res.status(400).json({ error: 'id é obrigatório' }); return; }
    try {
      const userId = (req as any).user?.userId;
      const saved = await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) => spotifyService.checkSavedTrack(accessToken, trackId)
      );
      res.json({ saved });
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao verificar música salva.');
    }
  });

  /**
   * PUT /spotify/me/saved-tracks
   * Salva uma musica na biblioteca
   * Body: { trackId }
   */
  router.put('/me/saved-tracks', async (req: Request, res: Response) => {
    const { trackId } = req.body;
    if (!trackId) { res.status(400).json({ error: 'trackId é obrigatório' }); return; }
    try {
      const userId = (req as any).user?.userId;
      await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) => spotifyService.saveTrack(accessToken, trackId)
      );
      res.json({ success: true });
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao salvar música.');
    }
  });

  /**
   * DELETE /spotify/me/saved-tracks
   * Remove uma musica da biblioteca
   * Body: { trackId }
   */
  router.delete('/me/saved-tracks', async (req: Request, res: Response) => {
    const { trackId } = req.body;
    if (!trackId) { res.status(400).json({ error: 'trackId é obrigatório' }); return; }
    try {
      const userId = (req as any).user?.userId;
      await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) => spotifyService.unsaveTrack(accessToken, trackId)
      );
      res.json({ success: true });
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao remover música.');
    }
  });

  /**
   * POST /spotify/me/queue
   * Adiciona uma musica a fila do player ativo do usuario
   * Body: { trackId }
   */
  router.post('/me/queue', async (req: Request, res: Response) => {
    const { trackId } = req.body;
    if (!trackId) { res.status(400).json({ error: 'trackId é obrigatório' }); return; }
    try {
      const userId = (req as any).user?.userId;
      await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) => spotifyService.addToQueue(accessToken, `spotify:track:${trackId}`)
      );
      res.json({ success: true });
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao adicionar à fila.');
    }
  });

  /**
   * POST /spotify/playlists/:playlistId/tracks
   * Adiciona uma musica a uma playlist especifica do usuario
   * Body: { trackId }
   */
  router.post('/playlists/:playlistId/tracks', async (req: Request, res: Response) => {
    const { trackId } = req.body;
    const { playlistId } = req.params;
    if (!trackId) { res.status(400).json({ error: 'trackId é obrigatório' }); return; }
    try {
      const userId = (req as any).user?.userId;
      await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) => spotifyService.addTrackToPlaylist(accessToken, playlistId as string, `spotify:track:${trackId}`)
      );
      res.json({ success: true });
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao adicionar música à playlist.');
    }
  });

  /**
   * POST /spotify/me/playlists/export
   * Cria uma playlist na conta Spotify do usuário com as faixas enviadas.
   */
  router.post('/me/playlists/export', async (req: Request, res: Response) => {
    const { name, description, isPublic = true, trackIds = [] } = req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Nome da playlist é obrigatório.' });
      return;
    }
    try {
      const userId = (req as any).user?.userId;
      const result = await spotifyService.withUserToken(
        userId,
        userController,
        (accessToken) =>
          spotifyService.createSpotifyPlaylistWithTracks(
            accessToken,
            String(name),
            String(description || ''),
            Boolean(isPublic),
            Array.isArray(trackIds) ? trackIds : []
          )
      );
      res.status(201).json(result);
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao exportar playlist para o Spotify.');
    }
  });

  /**
   * GET /spotify/playlists/import/:playlistId
   * Carrega metadados e faixas de uma playlist do Spotify para importar no MyTrackList.
   */
  router.get('/playlists/import/:playlistId', async (req: Request, res: Response) => {
    const rawId = String(req.params.playlistId || '').trim();
    if (!rawId) {
      res.status(400).json({ error: 'ID da playlist é obrigatório.' });
      return;
    }
    try {
      const userId = (req as any).user?.userId;
      let data;
      try {
        data = await spotifyService.withUserToken(
          userId,
          userController,
          (accessToken) => spotifyService.getPlaylistForImport(rawId, accessToken)
        );
      } catch {
        data = await spotifyService.getPlaylistForImport(rawId);
      }
      res.json(data);
    } catch (err: any) {
      sendSpotifyError(res, err, 'Falha ao importar playlist do Spotify.');
    }
  });

  return router;
}
