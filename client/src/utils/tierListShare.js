import { Capacitor } from '@capacitor/core';

/**
 * Gera e compartilha um cartão Story (1080x1920) de uma Lista / Tier List do MyTrackList.
 */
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

export async function shareTierListCard({ title, authorUsername, items = [] }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Fundo escuro elegante
  const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
  grad.addColorStop(0, '#0B0E11');
  grad.addColorStop(1, '#141B22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  // Marca no topo
  ctx.fillStyle = '#1ED760';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('MYTRACKLIST • TIER LIST', 72, 118);

  // Título da lista
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 62px system-ui, -apple-system, sans-serif';
  const cleanTitle = String(title || 'Minha Lista').slice(0, 32);
  ctx.fillText(cleanTitle, 72, 200);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(`por @${authorUsername || 'usuario'}`, 72, 255);

  const visible = items.slice(0, 8);
  const loaded = await Promise.all(visible.map((it) => loadImage(it.item_image_url)));

  let y = 330;
  for (let i = 0; i < visible.length; i++) {
    const it = visible[i];
    const img = loaded[i];

    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(72, y, 936, 156, 22);
    ctx.fill();

    // Posição
    ctx.fillStyle = i === 0 ? '#F5C518' : i === 1 ? '#E2E8F0' : i === 2 ? '#F59E0B' : '#1ED760';
    ctx.font = '800 44px monospace';
    ctx.fillText(`#${i + 1}`, 104, y + 92);

    // Capa
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(190, y + 18, 120, 120, 16);
      ctx.clip();
      ctx.drawImage(img, 190, y + 18, 120, 120);
      ctx.restore();
    }

    // Nome e artista
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 36px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(it.item_name || '').slice(0, 30), 336, y + 72);

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '500 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(it.item_artist || '').slice(0, 36), 336, y + 116);

    y += 176;
  }

  // Rodapé
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('projeto-gps-mytracklist.vercel.app', 72, 1850);

  const dataUrl = canvas.toDataURL('image/png');
  const fileName = `mytracklist-lista-${Date.now()}.png`;

  if (Capacitor.isNativePlatform()) {
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ]);
      const base64 = dataUrl.split(',')[1];
      const written = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });
      await Share.share({ title: cleanTitle, url: written.uri });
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
