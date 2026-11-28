import { getWrappedSlides, getTopMonth } from './wrappedCards';

const base = {
  year: 2026,
  total: 12,
  albumsCount: 6,
  tracksCount: 5,
  artistsCount: 1,
  relistensCount: 2,
  avgRating: 7.8,
  topAlbums: [{ item_name: 'Sempiternal', rating: 10, item_image_url: 'x' }],
  topVibes: [{ vibe: 'Nostálgico', count: 4 }],
  monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: [0, 2, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0][i] })),
};

describe('retrospectiva — cartões', () => {
  it('sem registros no ano, não há cartões', () => {
    expect(getWrappedSlides(null)).toEqual([]);
    expect(getWrappedSlides({ ...base, total: 0 })).toEqual([]);
  });

  it('com tudo preenchido: resumo, média, favoritos, meses e vibes', () => {
    expect(getWrappedSlides(base).map((s) => s.id)).toEqual(['resumo', 'media', 'favoritos', 'meses', 'vibes']);
  });

  it('pula os cartões sem dados (sem álbuns favoritos nem vibes)', () => {
    const ids = getWrappedSlides({ ...base, topAlbums: [], topVibes: [] }).map((s) => s.id);
    expect(ids).toEqual(['resumo', 'media', 'meses']);
  });

  it('mês mais ativo: o de mais registros; empate fica com o primeiro', () => {
    expect(getTopMonth(base.monthly)).toMatchObject({ month: 3, count: 5, name: 'Março' });
    expect(getTopMonth([])).toBeNull();
  });
});
