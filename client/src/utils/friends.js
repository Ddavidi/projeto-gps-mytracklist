/**
 * Resumo das notas dos amigos para um item: média (1 casa), quantos avaliaram e até 5 rostos.
 * Devolve null quando nenhum amigo avaliou.
 */
export function summarizeFriendsRatings(reviews = []) {
  const valid = reviews.filter((r) => r && r.rating !== null && r.rating !== undefined && !Number.isNaN(Number(r.rating)));
  if (valid.length === 0) return null;
  const avg = valid.reduce((acc, r) => acc + Number(r.rating), 0) / valid.length;
  return {
    average: Math.round(avg * 10) / 10,
    count: valid.length,
    faces: valid.slice(0, 5).map((r) => ({ id: r.author_id, name: r.author_name || r.author_username, avatar: r.author_avatar })),
  };
}
