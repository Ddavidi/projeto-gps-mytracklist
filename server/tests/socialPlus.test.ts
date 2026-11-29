import { SocialController } from '../src/controllers/SocialController';
import { ReviewController } from '../src/controllers/ReviewController';
import { ListController } from '../src/controllers/ListController';
import { UserController } from '../src/controllers/UserController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

let db: IDatabase;
let social: SocialController;
let reviews: ReviewController;
let lists: ListController;
const ids: Record<string, number> = {};

beforeAll(async () => {
  db = await createTestDatabase();
  social = new SocialController(db);
  reviews = new ReviewController(db);
  lists = new ListController(db);
});

beforeEach(async () => {
  await resetDatabase(db);
  const users = new UserController(db);
  for (const name of ['alice', 'bob', 'carol', 'dave', 'erin']) {
    ids[name] = Number((await users.registerUser(name, 'Senha123!', `${name}@example.com`)).userId);
  }
});

afterAll(async () => {
  await db.disconnect();
});

const rate = (who: string, item: string, rating: number, visibility = 'public') =>
  reviews.createReview(ids[who], 'album', item, rating, undefined, undefined, undefined, undefined, { visibility });

describe('sugestões de quem seguir', () => {
  it('prioriza quem dá notas parecidas nos mesmos itens', async () => {
    await rate('alice', 'a', 9); await rate('alice', 'b', 3); await rate('alice', 'c', 7);
    await rate('bob', 'a', 9); await rate('bob', 'b', 4); await rate('bob', 'c', 7); // quase igual
    await rate('carol', 'a', 2); await rate('carol', 'b', 10); // oposto (score baixo, fica de fora do gosto)
    const { suggestions } = await social.getFollowSuggestions(ids.alice, 3);
    expect(suggestions![0]).toMatchObject({ username: 'bob', reason: 'taste', common_count: 3 });
    expect(suggestions![0].score).toBeGreaterThanOrEqual(90);
    expect(suggestions!.find((s: any) => s.username === 'carol')?.reason).not.toBe('taste');
  });

  it('não sugere quem já sigo, quem pedi para seguir nem eu mesma', async () => {
    await rate('alice', 'a', 9); await rate('alice', 'b', 3);
    for (const who of ['bob', 'carol']) { await rate(who, 'a', 9); await rate(who, 'b', 3); }
    await social.followUser(ids.alice, ids.bob);
    await db.run('UPDATE users SET is_private = TRUE WHERE id = ?', [ids.carol]);
    await social.followUser(ids.alice, ids.carol); // pedido pendente
    const names = (await social.getFollowSuggestions(ids.alice, 10)).suggestions!.map((s: any) => s.username);
    expect(names).not.toContain('alice');
    expect(names).not.toContain('bob');
    expect(names).not.toContain('carol');
  });

  it('notas privadas não entram no cálculo', async () => {
    await rate('alice', 'a', 9); await rate('alice', 'b', 3);
    await rate('dave', 'a', 9, 'private'); await rate('dave', 'b', 3, 'private');
    const dave = (await social.getFollowSuggestions(ids.alice, 10)).suggestions!.find((s: any) => s.username === 'dave');
    expect(dave?.reason).toBe('popular');
    expect(dave?.common_count).toBe(0);
  });

  it('sem itens em comum, sugere os mais seguidos', async () => {
    await social.followUser(ids.bob, ids.erin);
    await social.followUser(ids.carol, ids.erin);
    const { suggestions } = await social.getFollowSuggestions(ids.alice, 2);
    expect(suggestions![0]).toMatchObject({ username: 'erin', reason: 'popular' });
    expect(suggestions).toHaveLength(2);
  });
});

describe('listas colaborativas', () => {
  const album = (id: string) => ({ itemId: id, itemType: 'album', itemName: `Álbum ${id}` });
  const newList = async (opts: { isPublic?: boolean } = {}) =>
    Number((await lists.createList(ids.alice, 'Melhor de 2013 (grupo)', '', false, opts.isPublic ?? true, 'album', true)).listId);

  it('a dona convida; o convidado é notificado, adiciona itens e vota', async () => {
    const id = await newList();
    expect((await lists.addItemToList(id, ids.bob, album('x'))).success).toBe(false); // ainda não colabora
    expect((await lists.addCollaborator(id, ids.alice, ids.bob)).success).toBe(true);
    const note = await db.get("SELECT type, reference_id, data FROM notifications WHERE user_id = ?", [ids.bob]);
    expect(note).toMatchObject({ type: 'list_invite', reference_id: id });

    const { itemRowId } = await lists.addItemToList(id, ids.bob, album('x'));
    const vote = await lists.toggleItemVote(id, Number(itemRowId), ids.bob);
    expect(vote).toEqual({ success: true, voted: true, votes_count: 1 });
    const { list } = await lists.getListById(id, ids.bob);
    expect(list).toMatchObject({ is_collaborative: true, can_edit: true, is_owner: false });
    expect(list!.collaborators.map((c: any) => c.username)).toEqual(['bob']);
    expect(list!.items[0]).toMatchObject({ item_id: 'x', added_by_username: 'bob', votes_count: 1, voted_by_me: true });
  });

  it('só a dona convida, edita título e apaga; quem não participa não vota', async () => {
    const id = await newList();
    await lists.addCollaborator(id, ids.alice, ids.bob);
    expect((await lists.addCollaborator(id, ids.bob, ids.carol)).status).toBe(403);
    expect((await lists.updateList(id, ids.bob, { title: 'X' })).success).toBe(false);
    expect((await lists.deleteList(id, ids.bob)).success).toBe(false);
    const { itemRowId } = await lists.addItemToList(id, ids.alice, album('x'));
    expect((await lists.toggleItemVote(id, Number(itemRowId), ids.carol)).status).toBe(403);
  });

  it('ordem por votos do grupo quando a lista não é ranqueada', async () => {
    const id = await newList();
    await lists.addCollaborator(id, ids.alice, ids.bob);
    const a = Number((await lists.addItemToList(id, ids.alice, album('a'))).itemRowId);
    const b = Number((await lists.addItemToList(id, ids.alice, album('b'))).itemRowId);
    await lists.toggleItemVote(id, b, ids.alice);
    await lists.toggleItemVote(id, b, ids.bob);
    await lists.toggleItemVote(id, a, ids.bob);
    await lists.toggleItemVote(id, a, ids.bob); // votar de novo tira o voto
    expect((await lists.getListById(id, ids.alice)).list!.items.map((i: any) => [i.item_id, i.votes_count])).toEqual([['b', 2], ['a', 0]]);
  });

  it('lista privada: colaborador vê; quem não participa recebe 403', async () => {
    const id = await newList({ isPublic: false });
    await lists.addCollaborator(id, ids.alice, ids.bob);
    expect((await lists.getListById(id, ids.bob)).success).toBe(true);
    expect((await lists.getListById(id, ids.carol)).status).toBe(403);
  });

  it('aparece em "minhas listas" de quem colabora, com o papel', async () => {
    const id = await newList();
    await lists.addCollaborator(id, ids.alice, ids.bob);
    const mine = (await lists.getUserLists(ids.bob, ids.bob)).lists;
    expect(mine.find((l: any) => l.id === id)).toMatchObject({ role: 'collaborator', is_collaborative: true });
    expect((await lists.getUserLists(ids.bob, ids.carol)).lists).toHaveLength(0); // visitante vê só as listas da própria Bob
  });

  it('colaborador pode sair; a dona pode remover', async () => {
    const id = await newList();
    await lists.addCollaborator(id, ids.alice, ids.bob);
    await lists.addCollaborator(id, ids.alice, ids.carol);
    expect((await lists.removeCollaborator(id, ids.bob, ids.bob)).success).toBe(true);
    expect((await lists.removeCollaborator(id, ids.bob, ids.carol)).status).toBe(403);
    expect((await lists.removeCollaborator(id, ids.alice, ids.carol)).success).toBe(true);
    expect((await lists.getListById(id, ids.alice)).list!.collaborators).toEqual([]);
  });
});
