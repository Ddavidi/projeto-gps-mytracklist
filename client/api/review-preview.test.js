// @vitest-environment node
import { vi } from 'vitest';
import handler, { buildMeta, escapeHtml, fetchPublicReview, renderPreviewHtml } from './review-preview.js';

const review = {
  id: 7,
  item_type: 'album',
  item_name: 'Sempiternal',
  item_image_url: 'https://i.scdn.co/image/capa',
  rating: 9,
  review_text: 'Um disco que marcou a minha adolescência.',
  has_spoiler: false,
  author: { name: 'Alice Oliveira', avatar_url: '' },
};

describe('prévia do link /r/:id', () => {
  it('título com nome, nota e item; descrição com o texto; imagem da capa', () => {
    expect(buildMeta(review)).toEqual({
      title: 'Alice Oliveira deu 9/10 para Sempiternal',
      description: 'Um disco que marcou a minha adolescência.',
      image: 'https://i.scdn.co/image/capa',
    });
  });

  it('spoiler não vaza na prévia', () => {
    expect(buildMeta({ ...review, has_spoiler: true }).description).toBe('Veja a avaliação do álbum no MyTrackList.');
  });

  it('review indisponível gera prévia genérica', () => {
    expect(buildMeta(null).title).toBe('MyTrackList');
  });

  it('escapa HTML vindo do usuário', () => {
    expect(escapeHtml('<script>"x"</script>')).toBe('&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
    const html = renderPreviewHtml({
      meta: buildMeta({ ...review, item_name: '<img src=x onerror=alert(1)>' }),
      pageUrl: 'https://site/review/7',
      shareUrl: 'https://site/r/7',
    });
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('og:title');
  });

  it('busca só ids numéricos e trata API fora do ar', async () => {
    const fetchImpl = vi.fn();
    expect(await fetchPublicReview('abc', { apiUrl: 'https://api', fetchImpl })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await fetchPublicReview('7', { apiUrl: 'https://api', fetchImpl: vi.fn().mockRejectedValue(new Error('down')) })).toBeNull();
    const ok = vi.fn().mockResolvedValue({ ok: true, json: async () => review });
    expect(await fetchPublicReview('7', { apiUrl: 'https://api/', fetchImpl: ok })).toEqual(review);
    expect(ok.mock.calls[0][0]).toBe('https://api/public/reviews/7');
  });

  it('o handler devolve HTML com Open Graph e redireciona para /review/:id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => review }));
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, send(b) { this.body = b; } };
    await handler({ query: { id: '7' }, headers: { host: 'meusite.app', 'x-forwarded-proto': 'https' } }, res);
    expect(res.code).toBe(200);
    expect(res.headers['Content-Type']).toMatch(/text\/html/);
    expect(res.body).toContain('<meta property="og:title" content="Alice Oliveira deu 9/10 para Sempiternal">');
    expect(res.body).toContain('<meta property="og:image" content="https://i.scdn.co/image/capa">');
    expect(res.body).toContain('url=https://meusite.app/review/7');
    vi.unstubAllGlobals();
  });
});
