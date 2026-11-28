/**
 * Cartões de story (1080×1920) da retrospectiva anual, no estilo "Wrapped".
 * Reaproveita as primitivas de desenho do cartão de nota (shareCard.js).
 * Como no cartão de nota: foto de quem compartilha, nunca o @usuário.
 */
import { getRatingMeta } from './ratingColor';
import {
  INK,
  TEXT,
  TEXT_MUTED,
  GREEN,
  FONT_DISPLAY,
  FONT_BODY,
  FONT_MONO,
  ensureFonts,
  drawArtwork,
  drawAvatar,
  drawBrand,
  drawStars,
  wrapLines,
  glowText,
} from './shareCard';

export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MONTHS_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const W = 1080;
const H = 1920;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Quais cartões existem para essa retrospectiva (só os que têm dados).
 * Cada slide: { id, title } — o título vai no carrossel e no nome do arquivo.
 */
export function getWrappedSlides(wrapped) {
  if (!wrapped || !wrapped.total) return [];
  const slides = [
    { id: 'resumo', title: 'Resumo' },
    { id: 'media', title: 'Nota média' },
  ];
  if (wrapped.topAlbums?.length) slides.push({ id: 'favoritos', title: 'Favoritos' });
  if (wrapped.monthly?.some((m) => m.count > 0)) slides.push({ id: 'meses', title: 'Mês mais ativo' });
  if (wrapped.topVibes?.length) slides.push({ id: 'vibes', title: 'Vibes' });
  return slides;
}

/** Mês com mais avaliações (o primeiro, em caso de empate). */
export function getTopMonth(monthly = []) {
  let best = null;
  for (const m of monthly) if (m.count > 0 && (!best || m.count > best.count)) best = m;
  return best ? { ...best, name: MONTHS[best.month - 1] } : null;
}

/** Fundo com um brilho de cor diferente por cartão, para o carrossel ter ritmo. */
function background(ctx, hue) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, H * 0.8);
  g.addColorStop(0, hue);
  g.addColorStop(1, 'rgba(11,14,17,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function header(ctx, d, label) {
  drawAvatar(ctx, d.avatarImg, 150, 170, 62);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GREEN;
  ctx.font = `700 34px ${FONT_MONO}`;
  ctx.fillText(`RETROSPECTIVA ${d.wrapped.year}`, 240, 160);
  ctx.fillStyle = TEXT_MUTED;
  ctx.font = `500 34px ${FONT_BODY}`;
  ctx.fillText(label, 240, 208);
  ctx.restore();
}

function footer(ctx) {
  drawBrand(ctx, W / 2, H - 130, 60, 'center');
}

function bigText(ctx, text, x, y, size, color = TEXT, align = 'left') {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${size}px ${FONT_DISPLAY}`;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function slideResumo(ctx, d) {
  const w = d.wrapped;
  background(ctx, 'rgba(30,215,96,0.28)');
  header(ctx, d, 'Meu ano em música');
  bigText(ctx, 'Este ano eu avaliei', 110, 560, 64, TEXT_MUTED);
  bigText(ctx, String(w.total), 100, 860, 330, GREEN);
  bigText(ctx, w.total === 1 ? 'registro' : 'registros', 110, 960, 80);
  const rows = [
    [w.albumsCount, 'álbum', 'álbuns'],
    [w.tracksCount, 'música', 'músicas'],
    [w.artistsCount, 'artista', 'artistas'],
    [w.relistensCount, 'reaudição', 'reaudições'],
  ].filter(([n]) => n > 0);
  ctx.save();
  ctx.font = `700 54px ${FONT_BODY}`;
  ctx.fillStyle = TEXT;
  rows.forEach(([n, one, many], i) => {
    const y = 1180 + i * 110;
    ctx.fillStyle = GREEN;
    ctx.fillRect(110, y - 38, 14, 44);
    ctx.fillStyle = TEXT;
    ctx.fillText(plural(n, one, many), 160, y);
  });
  ctx.restore();
  footer(ctx);
}

function slideMedia(ctx, d) {
  const avg = Number(d.wrapped.avgRating) || 0;
  const { color } = getRatingMeta(avg);
  background(ctx, 'rgba(56,189,248,0.25)');
  header(ctx, d, 'Quanto eu fui exigente');
  bigText(ctx, 'Minha nota média', W / 2, 640, 72, TEXT_MUTED, 'center');
  ctx.save();
  glowText(ctx, avg);
  bigText(ctx, avg.toFixed(1).replace('.', ','), W / 2, 1060, 400, color, 'center');
  ctx.restore();
  ctx.save();
  ctx.fillStyle = TEXT_MUTED;
  ctx.font = `700 60px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('de 10', W / 2, 1210);
  ctx.restore();
  drawStars(ctx, Math.round(avg), W / 2, 1350, 96, color);
  const verdict = avg >= 8 ? 'Generoso com as notas.' : avg >= 6 ? 'Equilibrado nas notas.' : 'Exigente com as notas.';
  bigText(ctx, verdict, W / 2, 1530, 56, TEXT, 'center');
  footer(ctx);
}

function slideFavoritos(ctx, d) {
  background(ctx, 'rgba(245,197,24,0.22)');
  header(ctx, d, 'O que mais me marcou');
  bigText(ctx, 'Meus álbuns', 110, 470, 96);
  bigText(ctx, 'favoritos do ano', 110, 570, 96, GREEN);
  const items = d.wrapped.topAlbums.slice(0, 4);
  const size = 400;
  const gap = 60;
  const startX = (W - (size * 2 + gap)) / 2;
  items.forEach((it, i) => {
    const x = startX + (i % 2) * (size + gap);
    const y = 690 + Math.floor(i / 2) * (size + 190);
    drawArtwork(ctx, d.covers?.[i] || null, x, y, size, false);
    const { color } = getRatingMeta(Number(it.rating));
    // Selo da nota no canto da capa
    ctx.save();
    ctx.fillStyle = 'rgba(11,14,17,0.88)';
    ctx.beginPath();
    ctx.arc(x + size - 50, y + 50, 58, 0, Math.PI * 2);
    ctx.fill();
    glowText(ctx, Number(it.rating));
    ctx.fillStyle = color;
    ctx.font = `800 54px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(it.rating), x + size - 50, y + 54);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = TEXT;
    ctx.font = `700 38px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const [line] = wrapLines(ctx, it.item_name, size, 1);
    ctx.fillText(line || '', x, y + size + 58);
    ctx.restore();
  });
  footer(ctx);
}

function slideMeses(ctx, d) {
  const monthly = d.wrapped.monthly || [];
  const top = getTopMonth(monthly);
  background(ctx, 'rgba(232,121,249,0.22)');
  header(ctx, d, 'Quando eu mais ouvi');
  bigText(ctx, 'Meu mês mais ativo', 110, 500, 72, TEXT_MUTED);
  bigText(ctx, top ? top.name : '—', 100, 680, 170, GREEN);
  if (top) bigText(ctx, plural(top.count, 'registro', 'registros'), 110, 780, 60);
  const max = Math.max(...monthly.map((m) => m.count), 1);
  const chartTop = 940;
  const chartH = 600;
  const barW = 56;
  const gap = (W - 220 - barW * 12) / 11;
  monthly.forEach((m, i) => {
    const h = Math.max(12, (m.count / max) * chartH);
    const x = 110 + i * (barW + gap);
    const y = chartTop + chartH - h;
    ctx.fillStyle = top && m.month === top.month ? GREEN : 'rgba(242,245,243,0.22)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, barW, h, 14) : ctx.rect(x, y, barW, h);
    ctx.fill();
    ctx.fillStyle = TEXT_MUTED;
    ctx.font = `700 32px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(MONTHS_SHORT[i], x + barW / 2, chartTop + chartH + 60);
  });
  footer(ctx);
}

function slideVibes(ctx, d) {
  const vibes = (d.wrapped.topVibes || []).slice(0, 5);
  background(ctx, 'rgba(249,115,22,0.24)');
  header(ctx, d, 'O clima do meu ano');
  bigText(ctx, 'As vibes', 110, 500, 110);
  bigText(ctx, 'do meu ano', 110, 620, 110, GREEN);
  const max = Math.max(...vibes.map((v) => v.count), 1);
  vibes.forEach((v, i) => {
    const y = 800 + i * 170;
    ctx.save();
    ctx.fillStyle = TEXT_MUTED;
    ctx.font = `700 44px ${FONT_MONO}`;
    ctx.fillText(`${i + 1}`, 110, y + 62);
    const barMax = W - 220 - 80;
    const bw = Math.max(260, (v.count / max) * barMax);
    ctx.fillStyle = i === 0 ? GREEN : 'rgba(242,245,243,0.12)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(190, y, bw, 100, 50) : ctx.rect(190, y, bw, 100);
    ctx.fill();
    ctx.fillStyle = i === 0 ? '#06140A' : TEXT;
    ctx.font = `700 46px ${FONT_BODY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(v.vibe), 230, y + 52);
    ctx.restore();
  });
  footer(ctx);
}

const DRAW = { resumo: slideResumo, media: slideMedia, favoritos: slideFavoritos, meses: slideMeses, vibes: slideVibes };

/**
 * @param {HTMLCanvasElement} canvas
 * @param {string} slideId  um dos ids de getWrappedSlides
 * @param {{wrapped:object, avatarImg:HTMLImageElement|null, covers:(HTMLImageElement|null)[]}} d
 */
export async function renderWrappedSlide(canvas, slideId, d) {
  canvas.width = W;
  canvas.height = H;
  await ensureFonts();
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  (DRAW[slideId] || slideResumo)(ctx, d);
}
