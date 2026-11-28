/**
 * Função do Vercel para os links compartilhados /r/:id.
 *
 * WhatsApp, Instagram, iMessage etc. não executam JavaScript: para mostrar título, nota e capa
 * na prévia do link, a página precisa vir do servidor com as tags Open Graph. Esta função busca
 * a review pública na API, devolve um HTML com essas tags e manda a pessoa para /review/:id.
 */
const DEFAULT_API = 'https://mytracklist-api.onrender.com/api/v1';
const TYPE_LABEL = { album: 'álbum', track: 'música', artist: 'artista' };

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMeta(review) {
  if (!review) {
    return {
      title: 'MyTrackList',
      description: 'Dê nota para álbuns, músicas e artistas e veja o que seus amigos estão ouvindo.',
      image: '',
    };
  }
  const who = review.author?.name || 'Alguém';
  const what = TYPE_LABEL[review.item_type] || 'item';
  const text = String(review.review_text || '').replace(/\s+/g, ' ').trim();
  const description = review.has_spoiler || !text
    ? `Veja a avaliação do ${what} no MyTrackList.`
    : text.length > 160 ? `${text.slice(0, 157)}…` : text;
  return {
    title: `${who} deu ${review.rating}/10 para ${review.item_name}`,
    description,
    image: review.item_image_url || '',
  };
}

export function renderPreviewHtml({ meta, pageUrl, shareUrl }) {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const img = meta.image ? escapeHtml(meta.image) : '';
  const page = escapeHtml(pageUrl);
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t} · MyTrackList</title>
<meta name="description" content="${d}">
<meta property="og:site_name" content="MyTrackList">
<meta property="og:type" content="article">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${escapeHtml(shareUrl)}">
${img ? `<meta property="og:image" content="${img}">\n<meta property="og:image:width" content="640">\n<meta property="og:image:height" content="640">` : ''}
<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
${img ? `<meta name="twitter:image" content="${img}">` : ''}
<meta http-equiv="refresh" content="0; url=${page}">
<link rel="canonical" href="${page}">
<style>body{background:#0B0E11;color:#F2F5F3;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#1ED760}</style>
</head>
<body>
<p>Abrindo a avaliação… <a href="${page}">Continuar</a></p>
<script>location.replace(${JSON.stringify(pageUrl)});</script>
</body>
</html>`;
}

export async function fetchPublicReview(id, { apiUrl, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  if (!/^\d+$/.test(String(id || ''))) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${apiUrl.replace(/\/+$/, '')}/public/reviews/${id}`, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null; // API dormindo ou fora: a prévia sai genérica, mas o link continua funcionando
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const id = String(req.query?.id || '');
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const origin = `${proto}://${host}`;
  const review = await fetchPublicReview(id, { apiUrl: process.env.VITE_API_URL || DEFAULT_API });
  const html = renderPreviewHtml({
    meta: buildMeta(review),
    pageUrl: `${origin}/review/${encodeURIComponent(id)}`,
    shareUrl: `${origin}/r/${encodeURIComponent(id)}`,
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', review ? 'public, s-maxage=300, stale-while-revalidate=86400' : 'no-store');
  res.status(200).send(html);
}
