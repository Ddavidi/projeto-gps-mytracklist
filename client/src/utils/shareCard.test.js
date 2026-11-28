import { vi } from 'vitest';
import { getShareLines, getShareCoverUrl, shareFileName, shareImage } from './shareCard';

describe('getShareLines — o que aparece em cada tipo', () => {
  const album = { name: 'Sempiternal', artists: [{ name: 'Bring Me The Horizon' }], images: [{ url: 'a.jpg' }] };
  const track = {
    name: 'Can You Feel My Heart',
    artists: [{ name: 'Bring Me The Horizon' }],
    album: { name: 'Sempiternal', images: [{ url: 't.jpg' }] },
  };
  const artist = { name: 'Bring Me The Horizon', images: [{ url: 'r.jpg' }], genres: ['metalcore'] };

  it('álbum: nome + artista, sem álbum', () => {
    expect(getShareLines('album', 'x', album)).toEqual({ title: 'Sempiternal', artist: 'Bring Me The Horizon', album: '' });
  });

  it('música: nome + artista + álbum', () => {
    expect(getShareLines('track', 'x', track)).toEqual({
      title: 'Can You Feel My Heart',
      artist: 'Bring Me The Horizon',
      album: 'Sempiternal',
    });
  });

  it('artista: só o nome', () => {
    expect(getShareLines('artist', 'x', artist)).toEqual({ title: 'Bring Me The Horizon', artist: '', album: '' });
  });

  it('vários artistas aparecem separados por vírgula', () => {
    const feat = { ...album, artists: [{ name: 'Kygo' }, { name: 'Khalid' }] };
    expect(getShareLines('album', 'x', feat).artist).toBe('Kygo, Khalid');
  });

  it('sem dados do Spotify, usa o nome salvo na review', () => {
    expect(getShareLines('album', 'Nome salvo', null)).toEqual({ title: 'Nome salvo', artist: '', album: '' });
  });

  it('nunca inclui o @usuário', () => {
    const lines = getShareLines('album', 'x', { ...album, owner: { display_name: '@alice' } });
    expect(JSON.stringify(lines)).not.toMatch(/@/);
  });
});

describe('capa e nome do arquivo', () => {
  it('capa: imagem do item, depois a do álbum da música, depois a salva', () => {
    expect(getShareCoverUrl('album', { images: [{ url: 'a.jpg' }] }, 'f.jpg')).toBe('a.jpg');
    expect(getShareCoverUrl('track', { album: { images: [{ url: 't.jpg' }] } }, 'f.jpg')).toBe('t.jpg');
    expect(getShareCoverUrl('track', null, 'f.jpg')).toBe('f.jpg');
  });

  it('nome do arquivo sem acentos nem símbolos', () => {
    expect(shareFileName('Ação & Reação (Ao Vivo)')).toBe('mytracklist-acao-reacao-ao-vivo.png');
    expect(shareFileName('')).toBe('mytracklist-avaliacao.png');
  });
});

describe('shareImage — compartilhar ou baixar', () => {
  const blob = new Blob(['png'], { type: 'image/png' });
  const opts = { fileName: 'card.png', title: 't', text: 'x' };
  const web = { capacitor: { Capacitor: { isNativePlatform: () => false } } };

  it('app nativo: salva no cache e abre a folha de compartilhar do sistema', async () => {
    const writeFile = vi.fn().mockResolvedValue({ uri: 'file:///cache/card.png' });
    const share = vi.fn().mockResolvedValue({});
    const res = await shareImage(blob, opts, {
      capacitor: { Capacitor: { isNativePlatform: () => true } },
      filesystem: { Filesystem: { writeFile }, Directory: { Cache: 'CACHE' } },
      share: { Share: { share } },
    });
    expect(res).toBe('shared');
    expect(writeFile).toHaveBeenCalledWith(expect.objectContaining({ path: 'card.png', directory: 'CACHE' }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: ['file:///cache/card.png'] }));
  });

  it('app nativo: cancelar não é erro', async () => {
    const res = await shareImage(blob, opts, {
      capacitor: { Capacitor: { isNativePlatform: () => true } },
      filesystem: { Filesystem: { writeFile: vi.fn().mockResolvedValue({ uri: 'u' }) }, Directory: { Cache: 'C' } },
      share: { Share: { share: vi.fn().mockRejectedValue(new Error('Share canceled')) } },
    });
    expect(res).toBe('cancelled');
  });

  it('celular (navegador): usa a Web Share API com o arquivo', async () => {
    const nav = { canShare: vi.fn(() => true), share: vi.fn().mockResolvedValue() };
    const download = vi.fn();
    expect(await shareImage(blob, opts, { ...web, navigator: nav, download })).toBe('shared');
    expect(nav.share.mock.calls[0][0].files[0].name).toBe('card.png');
    expect(download).not.toHaveBeenCalled();
  });

  it('cancelar a folha de compartilhar não baixa a imagem', async () => {
    const abort = Object.assign(new Error('x'), { name: 'AbortError' });
    const nav = { canShare: () => true, share: vi.fn().mockRejectedValue(abort) };
    const download = vi.fn();
    expect(await shareImage(blob, opts, { ...web, navigator: nav, download })).toBe('cancelled');
    expect(download).not.toHaveBeenCalled();
  });

  it('computador (sem compartilhar arquivo): baixa a imagem', async () => {
    const download = vi.fn();
    expect(await shareImage(blob, opts, { ...web, navigator: {}, download })).toBe('downloaded');
    expect(download).toHaveBeenCalledWith(blob, 'card.png');
  });
});
