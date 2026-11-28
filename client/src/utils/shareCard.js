/**
 * Cartão de compartilhamento da nota (imagem PNG gerada em canvas).
 *
 * Regras de conteúdo:
 * - Sempre: foto de quem compartilha (nunca o @usuário), a nota, o logo e o nome MyTrackList.
 * - Álbum: nome do álbum + artista.
 * - Música: nome da música + artista e álbum.
 * - Artista: só o nome (foto redonda).
 *
 * Modelos: 'poster' (padrão, estilo Letterboxd) e 'cover' (capa cheia, capa desfocada no fundo).
 * Formatos: 'story' (1080×1920) e 'square' (1080×1080).
 */
import { getRatingMeta } from './ratingColor';

export const SHARE_TEMPLATES = ['poster', 'cover'];
export const SHARE_FORMATS = { story: { w: 1080, h: 1920 }, square: { w: 1080, h: 1080 } };

export const INK = '#0B0E11';
export const TEXT = '#F2F5F3';
export const TEXT_MUTED = 'rgba(242,245,243,0.72)';
export const GREEN = '#1ED760';
export const FONT_DISPLAY = '"Bricolage Grotesque", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

const artistNames = (d) => {
  const list = d?.artists || d?.album?.artists || [];
  return list.map((a) => a?.name).filter(Boolean).join(', ');
};

/**
 * Título e linha de apoio do cartão, conforme o tipo do item.
 * `details` é o objeto do Spotify (pode faltar: aí usa o que a review tem).
 */
export function getShareLines(itemType, itemName, details) {
  const title = details?.name || itemName || '';
  if (itemType === 'artist') return { title, artist: '', album: '' };
  const artist = artistNames(details);
  const album = itemType === 'track' ? details?.album?.name || '' : '';
  return { title, artist, album };
}

/** Capa do item a partir dos detalhes do Spotify (ou da imagem salva na review). */
export function getShareCoverUrl(itemType, details, fallbackUrl) {
  const images = details?.images?.length ? details.images : details?.album?.images || [];
  return images[0]?.url || fallbackUrl || '';
}

export function shareFileName(itemName) {
  const slug = String(itemName || 'avaliacao')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `mytracklist-${slug || 'avaliacao'}.png`;
}

// ---------------------------------------------------------------------------
// Imagens e fontes
// ---------------------------------------------------------------------------

export function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous'; // sem isso o canvas fica "sujo" e não exporta
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    await Promise.all([
      document.fonts.load(`800 80px ${FONT_DISPLAY}`),
      document.fonts.load(`700 40px ${FONT_BODY}`),
      document.fonts.load(`500 40px ${FONT_BODY}`),
      document.fonts.load(`700 40px ${FONT_MONO}`),
    ]);
  } catch {
    // segue com a fonte de reserva
  }
}

// ---------------------------------------------------------------------------
// Primitivas de desenho
// ---------------------------------------------------------------------------

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Desenha a imagem cobrindo a área (como object-fit: cover). */
export function drawCover(ctx, img, x, y, w, h) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

export function drawArtwork(ctx, img, x, y, size, round) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  if (round) {
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  } else {
    roundRectPath(ctx, x, y, size, size, size * 0.04);
  }
  ctx.fillStyle = '#1B2620';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();
  if (img) drawCover(ctx, img, x, y, size, size);
  ctx.restore();
}

/** Foto de quem compartilha; sem foto, um ícone de pessoa (nunca o @usuário). */
export function drawAvatar(ctx, img, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    drawCover(ctx, img, cx - r, cy - r, r * 2, r * 2);
  } else {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, '#2E4A3B');
    g.addColorStop(1, '#14201A');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.2, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.78, r * 0.68, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function starPath(ctx, cx, cy, outer) {
  const inner = outer * 0.48;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 5 estrelas (meia estrela = 1 ponto), centradas em (cx, cy). */
export function drawStars(ctx, rating, cx, cy, size, color, emptyColor = 'rgba(242,245,243,0.3)') {
  const gap = size * 0.22;
  const total = 5 * size + 4 * gap;
  let x = cx - total / 2;
  const { isGold, isZero, glow } = getRatingMeta(rating);
  for (let i = 0; i < 5; i++) {
    const fill = Math.max(0, Math.min(1, rating / 2 - i));
    const scx = x + size / 2;
    ctx.save();
    if (isGold || isZero) {
      ctx.shadowColor = glow(0.75);
      ctx.shadowBlur = size * 0.5;
    }
    starPath(ctx, scx, cy, size / 2);
    ctx.lineWidth = size * 0.07;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = fill > 0 || isZero ? color : emptyColor;
    ctx.stroke();
    if (fill > 0) {
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(x, cy - size / 2, size * fill, size);
    }
    ctx.restore();
    x += size + gap;
  }
}

/** Logo (anéis concêntricos do app) + "MyTrackList". align: 'left' | 'center'. */
export function drawBrand(ctx, x, y, h, align = 'left') {
  ctx.save();
  ctx.font = `800 ${h * 0.78}px ${FONT_DISPLAY}`;
  const textW = ctx.measureText('MyTrackList').width;
  const gap = h * 0.32;
  const totalW = h + gap + textW;
  const left = align === 'center' ? x - totalW / 2 : x;
  const cx = left + h / 2;
  const s = h / 512;
  ctx.fillStyle = 'rgba(30,215,96,0.16)';
  ctx.beginPath(); ctx.arc(cx, y, 184 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 28 * s;
  ctx.beginPath(); ctx.arc(cx, y, 168 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 16 * s;
  ctx.beginPath(); ctx.arc(cx, y, 110 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = GREEN;
  ctx.beginPath(); ctx.arc(cx, y, 46 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = TEXT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('MyTrackList', left + h + gap, y + h * 0.03);
  ctx.restore();
}

export function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const test = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines) {
        current = '';
        break;
      }
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  const used = lines.join(' ').split(/\s+/).length;
  if (used < words.length) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

/** Linha de apoio: artista em negrito e, para música, " · álbum" em texto normal. */
function drawSubtitle(ctx, lines, x, y, size, maxWidth, align) {
  const { artist, album } = lines;
  if (!artist && !album) return 0;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  const boldFont = `700 ${size}px ${FONT_BODY}`;
  const normFont = `500 ${size}px ${FONT_BODY}`;
  const sep = album && artist ? ' · ' : '';
  // Reduz o que não couber com reticências, preservando o artista.
  let a = artist;
  let b = album;
  const width = () => {
    ctx.font = boldFont; const wa = ctx.measureText(a).width;
    ctx.font = normFont; const wb = ctx.measureText(sep + b).width;
    return wa + wb;
  };
  while (b && width() > maxWidth) b = b.length > 2 ? `${b.slice(0, -2)}…` : '';
  while (a && width() > maxWidth) a = a.length > 2 ? `${a.slice(0, -2)}…` : '';
  const total = width();
  let start = align === 'center' ? x - total / 2 : x;
  ctx.textAlign = 'left';
  ctx.font = boldFont;
  ctx.fillStyle = TEXT;
  ctx.fillText(a, start, y);
  start += ctx.measureText(a).width;
  ctx.font = normFont;
  ctx.fillStyle = TEXT_MUTED;
  ctx.fillText(sep + b, start, y);
  ctx.restore();
  return size * 1.4;
}

export function glowText(ctx, rating) {
  const { isGold, isZero, glow } = getRatingMeta(rating);
  if (isGold || isZero) {
    ctx.shadowColor = glow(0.8);
    ctx.shadowBlur = 40;
  }
}

// ---------------------------------------------------------------------------
// Modelos
// ---------------------------------------------------------------------------

function drawPoster(ctx, W, H, d) {
  const story = H > W;
  const { color } = getRatingMeta(d.rating);
  const bg = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.75);
  bg.addColorStop(0, '#1B2A22');
  bg.addColorStop(1, INK);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const art = story ? 780 : 470;
  const artX = (W - art) / 2;
  const titleSize = story ? 84 : 58;
  const starSize = story ? 78 : 54;
  const footY = story ? H - 150 : H - 70;
  ctx.font = `800 ${titleSize}px ${FONT_DISPLAY}`;
  const titleLines = wrapLines(ctx, d.lines.title, W - 160, story ? 2 : 1);
  const hasSub = Boolean(d.lines.artist || d.lines.album);

  // No story, centraliza o bloco (capa → nota) no espaço acima do rodapé.
  let artY = 120;
  if (story) {
    const blockH = art + 120 + (titleLines.length - 1) * titleSize * 1.08 + 66 + (hasSub ? 40 : 0) + starSize + 96;
    artY = Math.max(220, 90 + (footY - 150 - 90 - blockH) / 2);
  }
  drawArtwork(ctx, d.coverImg, artX, artY, art, d.itemType === 'artist');
  const avR = story ? 78 : 56;
  drawAvatar(ctx, d.avatarImg, W / 2, artY - avR * 0.2, avR);

  let y = artY + art + (story ? 120 : 84);
  ctx.fillStyle = TEXT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  titleLines.forEach((line, i) => ctx.fillText(line, W / 2, y + i * titleSize * 1.08));
  y += (titleLines.length - 1) * titleSize * 1.08 + (story ? 66 : 50);
  y += drawSubtitle(ctx, d.lines, W / 2, y, story ? 42 : 32, W - 180, 'center') ? (story ? 40 : 18) : 0;

  drawStars(ctx, d.rating, W / 2, y + starSize / 2 + 10, starSize, color);
  ctx.save();
  glowText(ctx, d.rating);
  ctx.fillStyle = color;
  ctx.font = `700 ${story ? 52 : 38}px ${FONT_MONO}`;
  ctx.fillText(`${d.rating}/10`, W / 2, y + starSize + (story ? 96 : 70));
  ctx.restore();

  // Rodapé: —— NO —— e a marca
  if (story) {
    ctx.save();
    ctx.font = `700 30px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(242,245,243,0.55)';
    ctx.textAlign = 'center';
    ctx.fillText('NO', W / 2, footY - 70);
    ctx.strokeStyle = 'rgba(242,245,243,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(200, footY - 80); ctx.lineTo(W / 2 - 60, footY - 80);
    ctx.moveTo(W / 2 + 60, footY - 80); ctx.lineTo(W - 200, footY - 80);
    ctx.stroke();
    ctx.restore();
  }
  drawBrand(ctx, W / 2, footY, story ? 64 : 48, 'center');
}

function drawFullCover(ctx, W, H, d) {
  const story = H > W;
  const { color } = getRatingMeta(d.rating);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);

  // Fundo: a própria capa bem desfocada. Reduzir e ampliar funciona como blur em
  // qualquer navegador (ctx.filter não existe no Safari).
  if (d.coverImg) {
    const tiny = document.createElement('canvas');
    tiny.width = 18;
    tiny.height = Math.round((18 * H) / W);
    const t = tiny.getContext('2d');
    drawCover(t, d.coverImg, 0, 0, tiny.width, tiny.height);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.9;
    ctx.drawImage(tiny, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(11,14,17,0.25)');
  shade.addColorStop(0.5, 'rgba(11,14,17,0.55)');
  shade.addColorStop(1, 'rgba(11,14,17,0.96)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  const pad = story ? 90 : 70;
  const topY = story ? 130 : 90;
  // No quadrado, capa (420px) centralizada na área abaixo da marca.
  const SQ_ART_Y = Math.round(topY + 60 + (H - topY - 60 - 420) / 2);
  drawBrand(ctx, pad, topY, story ? 56 : 44, 'left');
  drawAvatar(ctx, d.avatarImg, W - pad - (story ? 58 : 44), topY, story ? 58 : 44);

  if (story) {
    const art = W - pad * 2;
    drawArtwork(ctx, d.coverImg, pad, 260, art, d.itemType === 'artist');
  } else {
    drawArtwork(ctx, d.coverImg, pad, SQ_ART_Y, 420, d.itemType === 'artist');
  }

  // Bloco inferior alinhado à esquerda: título, apoio, nota grande, estrelas
  const titleSize = story ? 86 : 54;
  const bigSize = story ? 230 : 150;
  const starSize = story ? 64 : 44;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${titleSize}px ${FONT_DISPLAY}`;
  const textX = story ? pad : pad + 420 + 50;
  const textW = story ? W - pad * 2 : W - textX - pad;
  const titleLines = wrapLines(ctx, d.lines.title, textW, 2);
  const hasSub = Boolean(d.lines.artist || d.lines.album);
  const blockH = titleLines.length * titleSize * 1.06 + (hasSub ? (story ? 70 : 50) : 0) + bigSize * 0.9 + starSize + 40;
  let y = story ? H - 120 - blockH : SQ_ART_Y + (420 - blockH) / 2 + titleSize;
  if (!story) y = Math.max(y, SQ_ART_Y - 40 + titleSize);
  ctx.fillStyle = TEXT;
  titleLines.forEach((line, i) => ctx.fillText(line, textX, y + i * titleSize * 1.06));
  y += (titleLines.length - 1) * titleSize * 1.06;
  if (hasSub) {
    y += story ? 66 : 46;
    drawSubtitle(ctx, d.lines, textX, y, story ? 40 : 28, textW, 'left');
  }
  y += bigSize * 0.92 + (story ? 20 : 10);
  ctx.save();
  glowText(ctx, d.rating);
  ctx.fillStyle = color;
  ctx.font = `800 ${bigSize}px ${FONT_DISPLAY}`;
  ctx.fillText(String(d.rating), textX - bigSize * 0.03, y);
  const numW = ctx.measureText(String(d.rating)).width;
  ctx.restore();
  ctx.fillStyle = 'rgba(242,245,243,0.6)';
  ctx.font = `700 ${story ? 48 : 34}px ${FONT_MONO}`;
  ctx.fillText('/10', textX + numW + 16, y);
  const starsW = 5 * starSize + 4 * starSize * 0.22;
  drawStars(ctx, d.rating, textX + starsW / 2, y + starSize / 2 + 26, starSize, color);
}

/**
 * Desenha o cartão no canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {{template:'poster'|'cover', format:'story'|'square', itemType:string, lines:object,
 *          rating:number, coverImg:HTMLImageElement|null, avatarImg:HTMLImageElement|null}} d
 */
export async function renderShareCard(canvas, d) {
  const { w, h } = SHARE_FORMATS[d.format] || SHARE_FORMATS.story;
  canvas.width = w;
  canvas.height = h;
  await ensureFonts();
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (d.template === 'cover') drawFullCover(ctx, w, h, d);
  else drawPoster(ctx, w, h, d);
}

// ---------------------------------------------------------------------------
// Compartilhar / baixar
// ---------------------------------------------------------------------------

export function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Abre a folha de compartilhar do sistema com a imagem (Instagram, WhatsApp...).
 * - App Android/iOS (Capacitor): salva no cache e usa o plugin Share.
 * - Navegador do celular: Web Share API com arquivo.
 * - Onde não dá para compartilhar arquivo (ex.: computador): baixa a imagem.
 * Retorna 'shared' | 'downloaded' | 'cancelled'.
 */
export async function shareImage(blob, { fileName, title, text }, deps = {}) {
  const { Capacitor } = deps.capacitor || (await import('@capacitor/core'));
  if (Capacitor?.isNativePlatform?.()) {
    const { Filesystem, Directory } = deps.filesystem || (await import('@capacitor/filesystem'));
    const { Share } = deps.share || (await import('@capacitor/share'));
    const data = await blobToBase64(blob);
    const saved = await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache });
    try {
      await Share.share({ title, text, files: [saved.uri], dialogTitle: 'Compartilhar nota' });
      return 'shared';
    } catch (err) {
      if (/cancel/i.test(String(err?.message || err))) return 'cancelled';
      throw err;
    }
  }

  const nav = deps.navigator || (typeof navigator !== 'undefined' ? navigator : undefined);
  const file = new File([blob], fileName, { type: 'image/png' });
  if (nav?.share && nav?.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      // Alguns navegadores recusam mesmo dizendo que podem: cai para o download.
    }
  }
  (deps.download || downloadBlob)(blob, fileName);
  return 'downloaded';
}
