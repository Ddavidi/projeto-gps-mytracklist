import { summarizeFriendsRatings } from './friends';

describe('summarizeFriendsRatings', () => {
  it('média com uma casa, quantidade e rostos', () => {
    const r = summarizeFriendsRatings([
      { author_id: 1, author_name: 'Ana', rating: 9 },
      { author_id: 2, author_username: 'bob', rating: 8 },
      { author_id: 3, author_name: 'Cris', rating: 8 },
    ]);
    expect(r).toEqual({
      average: 8.3,
      count: 3,
      faces: [
        { id: 1, name: 'Ana', avatar: undefined },
        { id: 2, name: 'bob', avatar: undefined },
        { id: 3, name: 'Cris', avatar: undefined },
      ],
    });
  });
  it('nota 0 entra na média (não é "sem nota")', () => {
    expect(summarizeFriendsRatings([{ rating: 0 }, { rating: 10 }]).average).toBe(5);
  });
  it('sem amigos que avaliaram: null', () => {
    expect(summarizeFriendsRatings([])).toBeNull();
    expect(summarizeFriendsRatings([{ rating: null }])).toBeNull();
  });
});
