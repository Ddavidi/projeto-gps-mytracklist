import { vi } from 'vitest';
import { SpotifyService } from '../src/services/SpotifyService';

const json = (status: number, body: any) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

describe('Spotify: erros não viram "nenhum resultado"', () => {
  beforeEach(() => {
    process.env.SPOTIFY_CLIENT_ID = 'id';
    process.env.SPOTIFY_CLIENT_SECRET = 'secret';
  });
  afterEach(() => vi.unstubAllGlobals());

  it('busca recusada pelo Spotify lança erro com o status', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.includes('accounts.spotify.com')
        ? json(200, { access_token: 't', expires_in: 3600 })
        : json(403, { error: { status: 403, message: 'Active premium subscription required for the owner of the app.' } })
    ));
    await expect(new SpotifyService().searchMulti('sempiternal')).rejects.toMatchObject({ spotifyStatus: 403 });
  });

  it('diagnóstico mostra token ok e o erro da busca, sem expor chaves', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.includes('accounts.spotify.com')
        ? json(200, { access_token: 't', expires_in: 3600 })
        : json(403, 'Active premium subscription required for the owner of the app.')
    ));
    const d = await new SpotifyService().diagnose();
    expect(d).toMatchObject({ credentialsConfigured: true, token: 'ok', search: { status: 403, ok: false } });
    expect(d.search.error).toMatch(/premium/i);
    expect(JSON.stringify(d)).not.toContain('secret');
  });

  it('diagnóstico mostra quando nem o token sai (credenciais erradas)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, { error: 'invalid_client' })));
    const d = await new SpotifyService().diagnose();
    expect(d).toMatchObject({ token: 'falhou' });
    expect(d.tokenError).toMatch(/invalid_client/);
  });
});
