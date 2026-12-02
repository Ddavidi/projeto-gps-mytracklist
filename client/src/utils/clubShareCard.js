import { Capacitor } from '@capacitor/core';
import { getRatingColor } from './ratingColor';

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Gera e compartilha um cartão Story (1080x1920) com o Resumo da Semana do Clube do Álbum.
 */
export async function shareClubWeekCard({ clubName, weekNumber, albumName, albumArtist, albumImageUrl, averageRating, memberReviews = [] }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
  grad.addColorStop(0, '#0B0E11');
  grad.addColorStop(1, '#151B24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.fillStyle = '#1ED760';
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(`CLUBE DO ÁLBUM • SEMANA #${weekNumber}`, 72, 112);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 56px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(clubName || 'Clube').slice(0, 28), 72, 188);

  // Capa central
  const cover = await loadImage(albumImageUrl);
  if (cover) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(240, 240, 600, 600, 36);
    ctx.clip();
    ctx.drawImage(cover, 240, 240, 600, 600);
    ctx.restore();
  }

  // Título e artista
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 48px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(albumName || '').slice(0, 32), 540, 916);

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(albumArtist || '').slice(0, 38), 540, 968);

  // Média do clube
  if (averageRating !== null && averageRating !== undefined) {
    const avgColor = getRatingColor(averageRating);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(270, 1010, 540, 110, 28);
    ctx.fill();

    ctx.fillStyle = avgColor;
    ctx.font = '800 54px monospace';
    ctx.fillText(`★ ${Number(averageRating).toFixed(1)}/10`, 540, 1082);
  }

  // Ranking dos membros
  ctx.textAlign = 'left';
  let y = 1175;
  const topReviews = memberReviews.slice(0, 5);
  for (const rev of topReviews) {
    const scoreColor = getRatingColor(rev.rating);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(72, y, 936, 104, 22);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(`@${rev.username}`, 112, y + 64);

    ctx.textAlign = 'right';
    ctx.fillStyle = scoreColor;
    ctx.font = '800 38px monospace';
    ctx.fillText(`${rev.rating}/10`, 968, y + 64);
    ctx.textAlign = 'left';

    y += 120;
  }

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('MyTrackList • projeto-gps-mytracklist.vercel.app', 72, 1850);

  const dataUrl = canvas.toDataURL('image/png');
  const fileName = `mytracklist-clube-semana-${weekNumber}.png`;

  if (Capacitor.isNativePlatform()) {
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ]);
      const base64 = dataUrl.split(',')[1];
      const written = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });
      await Share.share({ title: `${clubName} — Semana #${weekNumber}`, url: written.uri });
      return;
    } catch {
      // fallback download
    }
  }

  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
