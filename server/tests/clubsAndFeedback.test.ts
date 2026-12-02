import { ClubController } from '../src/controllers/ClubController';
import { UserController } from '../src/controllers/UserController';
import { AdminController } from '../src/controllers/AdminController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

describe('Clube do Álbum (3 modos) e Feedback', () => {
  let db: IDatabase;
  let clubs: ClubController;
  let users: UserController;
  let admin: AdminController;
  let alice: number;
  let bob: number;
  let carol: number;

  beforeAll(async () => {
    db = await createTestDatabase();
    clubs = new ClubController(db);
    users = new UserController(db);
    admin = new AdminController(db);
  });

  beforeEach(async () => {
    await resetDatabase(db);
    alice = Number((await users.registerUser('alice', 'Senha12345!', 'alice@example.com')).userId);
    bob = Number((await users.registerUser('bob', 'Senha12345!', 'bob@example.com')).userId);
    carol = Number((await users.registerUser('carol', 'Senha12345!', 'carol@example.com')).userId);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  it('modo 1 (random_album): sorteia álbum aleatório sem repetir', async () => {
    const created = await clubs.createClub(alice, 'Clube Aleatório', '', 'random_album');
    const clubId = Number(created.clubId);

    const r1 = await clubs.advanceRound(clubId, alice, async () => ({ albumId: 'rand1', albumName: 'Random 1' }));
    expect(r1.success).toBe(true);
    expect(r1.weekNumber).toBe(1);

    const r2 = await clubs.advanceRound(clubId, alice, async (excluded) => {
      expect(excluded.has('rand1')).toBe(true);
      return { albumId: 'rand2', albumName: 'Random 2' };
    });
    expect(r2.success).toBe(true);
    expect(r2.weekNumber).toBe(2);
  });

  it('modo 2 (rotation): segue ordem de relógio e pula quem não escolheu a tempo', async () => {
    const created = await clubs.createClub(alice, 'Relógio Musical', '', 'rotation');
    const clubId = Number(created.clubId);
    await clubs.addMemberByUsername(clubId, alice, 'bob');
    await clubs.addMemberByUsername(clubId, alice, 'carol');

    // Alice (1ª da vez) NÃO escolheu; Bob (2º) escolheu
    await clubs.submitPick(clubId, bob, { albumId: 'alb-bob', albumName: 'Disco do Bob' });

    const r1 = await clubs.advanceRound(clubId, alice);
    expect(r1.success).toBe(true);
    expect(r1.pickedByUserId).toBe(bob);
    expect(r1.skippedUsernames).toEqual(['alice']);
  });

  it('modo 3 (secret_draw): exige todos escolherem, mantém segredo e proíbe repetir álbum', async () => {
    const created = await clubs.createClub(alice, 'Sorteio Secreto', '', 'secret_draw');
    const clubId = Number(created.clubId);
    await clubs.addMemberByUsername(clubId, alice, 'bob');

    await clubs.submitPick(clubId, alice, { albumId: 'alb-a', albumName: 'Segredo Alice' });

    // Bob não pode ver o álbum escolhido por Alice
    const detailsForBob = await clubs.getClubDetails(clubId, bob);
    expect(detailsForBob.myPick).toBeNull();
    expect(detailsForBob.members?.find((m: any) => m.username === 'alice')?.has_pick).toBe(true);
    expect(JSON.stringify(detailsForBob)).not.toContain('Segredo Alice');

    // Não deixa sortear enquanto Bob não escolheu
    const blocked = await clubs.advanceRound(clubId, alice);
    expect(blocked.success).toBe(false);

    await clubs.submitPick(clubId, bob, { albumId: 'alb-b', albumName: 'Segredo Bob' });
    const drawn = await clubs.advanceRound(clubId, alice);
    expect(drawn.success).toBe(true);

    // Tentar escolher o álbum que acabou de sair deve ser bloqueado
    const repeat = await clubs.submitPick(clubId, alice, { albumId: drawn.album!.albumId, albumName: 'Repetido' });
    expect(repeat.success).toBe(false);
  });

  it('feedback do usuário cai no painel admin e pode ser resolvido', async () => {
    const sub = await users.submitFeedback(alice, 'suggestion', 'Adorei o clube do álbum!', 'Android');
    expect(sub.success).toBe(true);

    const list = await admin.getFeedback();
    expect(list.feedback?.length).toBe(1);
    await admin.resolveFeedback(Number(list.feedback![0].id));
    const after = await admin.getFeedback();
    expect(after.feedback?.[0].status).toBe('resolved');
  });

  it('Clube v2: discussão da semana, gestão pelo dono e virada automática/lembrete 24h', async () => {
    const created = await clubs.createClub(alice, 'Clube v2', '', 'rotation');
    const clubId = Number(created.clubId);
    await clubs.addMemberByUsername(clubId, alice, 'bob');
    await clubs.addMemberByUsername(clubId, alice, 'carol');

    // Dono edita, reordena e remove membro
    expect((await clubs.updateClub(clubId, bob, { name: 'Hack' })).success).toBe(false);
    expect((await clubs.updateClub(clubId, alice, { name: 'Clube Atualizado' })).success).toBe(true);
    expect((await clubs.reorderMembers(clubId, alice, [bob, alice, carol])).success).toBe(true);
    expect((await clubs.removeMember(clubId, alice, carol)).success).toBe(true);

    // Inicia semana #1 com escolha do Bob (agora 1º da fila)
    await clubs.submitPick(clubId, bob, { albumId: 'w1', albumName: 'Semana 1' });
    const r1 = await clubs.advanceRound(clubId, alice);
    expect(r1.success).toBe(true);

    // Discussão da semana
    const details = await clubs.getClubDetails(clubId, alice);
    const roundId = Number(details.currentRound.id);
    await clubs.addRoundMessage(clubId, roundId, alice, 'Que disco incrível @bob!');
    const msgs = await clubs.getRoundMessages(clubId, roundId, bob);
    expect(msgs.messages?.length).toBe(1);

    // Simula faltando 12h para encerrar e Alice (próxima da vez) sem escolha -> lembrete 24h
    const now = Date.now();
    await db.run('UPDATE album_club_rounds SET ends_at = ? WHERE id = ?', [now + 12 * 60 * 60 * 1000, roundId]);
    const rem = await clubs.runWeeklyMaintenance(undefined, now);
    expect(rem.reminders).toBe(1);

    // Alice escolhe e a semana expira -> manutenção avança automaticamente para semana #2
    await clubs.submitPick(clubId, alice, { albumId: 'w2', albumName: 'Semana 2' });
    await db.run('UPDATE album_club_rounds SET ends_at = ? WHERE id = ?', [now - 1000, roundId]);
    const adv = await clubs.runWeeklyMaintenance(undefined, now);
    expect(adv.advanced).toBe(1);
  });
});
