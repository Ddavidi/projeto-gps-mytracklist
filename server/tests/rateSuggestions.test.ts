import { buildRateSuggestions } from '../src/utils/rateSuggestions';

const t = (id: string, albumId: string, playedAt: string, extra: any = {}) => ({
  id, name: `Música ${id}`, artist: 'Artista', album: `Álbum ${albumId}`, albumId, imageUrl: `img-${albumId}`, playedAt, ...extra,
});

describe('sugestões do Spotify para avaliar', () => {
  it('mais recentes primeiro, sem repetir música nem álbum', () => {
    const recent = [
      t('t1', 'a1', '2026-11-28T10:00:00Z'),
      t('t2', 'a1', '2026-11-28T12:00:00Z'),
      t('t1', 'a1', '2026-11-28T13:00:00Z'), // tocou de novo
      t('t3', 'a2', '2026-11-28T09:00:00Z', { albumArtist: 'Vários' }),
    ];
    const { tracks, albums } = buildRateSuggestions(recent, []);
    expect(tracks.map((x) => x.id)).toEqual(['t1', 't2', 't3']);
    expect(albums.map((x) => x.id)).toEqual(['a1', 'a2']);
    expect(albums[1]).toMatchObject({ name: 'Álbum a2', artist: 'Vários', imageUrl: 'img-a2' });
  });

  it('esconde o que a pessoa já avaliou', () => {
    const recent = [t('t1', 'a1', '2026-11-28T10:00:00Z'), t('t2', 'a2', '2026-11-28T11:00:00Z')];
    const { tracks, albums } = buildRateSuggestions(recent, [
      { item_type: 'track', item_id: 't2' },
      { item_type: 'album', item_id: 'a1' },
    ]);
    expect(tracks.map((x) => x.id)).toEqual(['t1']);
    expect(albums.map((x) => x.id)).toEqual(['a2']);
  });

  it('respeita os limites e ignora faixa sem álbum', () => {
    const recent = Array.from({ length: 20 }, (_, i) => t(`t${i}`, i % 2 ? `a${i}` : (null as any), `2026-11-28T${String(i).padStart(2, '0')}:00:00Z`));
    const { tracks, albums } = buildRateSuggestions(recent, [], { tracks: 5, albums: 3 });
    expect(tracks).toHaveLength(5);
    expect(albums).toHaveLength(3);
    expect(albums.every((a) => a.id)).toBe(true);
  });
});
