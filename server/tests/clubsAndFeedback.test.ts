import { ClubController } from '../src/controllers/ClubController';
import { UserController } from '../src/controllers/UserController';
import { AdminController } from '../src/controllers/AdminController';
import { ReviewController } from '../src/controllers/ReviewController';
import { IDatabase } from '../src/interfaces/IDatabase';
import { createTestDatabase, resetDatabase } from './helpers/testDatabase';

describe('Clube do Álbum (3 modos) e Feedback', () => {
  let db: IDatabase;
  let clubs: ClubController;
  let users: UserController;
  let admin: AdminController;
  let reviews: ReviewController;
  let alice: number;
  let bob: number;
  let carol: number;

  beforeAll(async () => {
    db = await createTestDatabase();
    clubs = new ClubController(db);
    users = new UserController(db);
    admin = new AdminController(db);
    reviews = new ReviewController(db);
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

    // Progresso por faixas avaliadas (% do álbum da semana)
    await reviews.createReview(alice, 'track', 't1', 8);
    await reviews.createReview(alice, 'track', 't2', 9);
    await reviews.createReview(bob, 'track', 't1', 10);
    await reviews.createReview(bob, 'track', 't2', 9);
    await reviews.createReview(bob, 'track', 't3', 8);
    await reviews.createReview(bob, 'track', 't4', 9);

    // Discussão da semana
    const details = await clubs.getClubDetails(clubId, alice, async () => ['t1', 't2', 't3', 't4']);
    expect(details.currentRound.total_tracks).toBe(4);
    const aliceProg = details.currentRound.member_progress.find((p: any) => p.user_id === alice);
    const bobProg = details.currentRound.member_progress.find((p: any) => p.user_id === bob);
    expect(aliceProg.percent).toBe(50);
    expect(aliceProg.rated_tracks).toBe(2);
    expect(bobProg.percent).toBe(100);
    expect(bobProg.rated_tracks).toBe(4);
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

  it('Amigo Oculto da Música: clube dedicado, sorteio sem auto-tira, edição, anonimato, chute opcional e revelação', async () => {
    const created = await clubs.createClub(alice, 'Clube Secreto', '', 'secret_santa');
    const clubId = Number(created.clubId);
    await clubs.addMemberByUsername(clubId, alice, 'bob');
    await clubs.addMemberByUsername(clubId, alice, 'carol');

    // Clube no modo secret_santa não permite rodar semana normal
    expect((await clubs.advanceRound(clubId, alice)).success).toBe(false);

    // Inicia Amigo Oculto com etapa de chute ativada
    const started = await clubs.startSecretSanta(clubId, alice, {
      title: 'Amigo Oculto de Fim de Ano',
      durationDays: 7,
      allowGuesses: true,
    });
    expect(started.success).toBe(true);

    // Apenas o dono pode editar o Amigo Oculto
    expect((await clubs.updateSecretSanta(clubId, bob, { title: 'Hack' })).success).toBe(false);
    const edited = await clubs.updateSecretSanta(clubId, alice, {
      title: 'Amigo Oculto Editado',
      durationDays: 10,
      allowGuesses: true,
    });
    expect(edited.success).toBe(true);
    expect(edited.santa?.title).toBe('Amigo Oculto Editado');

    // Fase 1: ninguém tira a si mesmo
    const stateA1 = await clubs.getSecretSanta(clubId, alice);
    const stateB1 = await clubs.getSecretSanta(clubId, bob);
    const stateC1 = await clubs.getSecretSanta(clubId, carol);
    expect(stateA1.secretSanta?.status).toBe('picking');
    expect(stateA1.secretSanta?.myAssignment?.receiver_id).not.toBe(alice);
    expect(stateB1.secretSanta?.myAssignment?.receiver_id).not.toBe(bob);
    expect(stateC1.secretSanta?.myAssignment?.receiver_id).not.toBe(carol);

    // Não pode recomendar álbum que o amigo secreto já avaliou
    const aliceReceiverId = stateA1.secretSanta!.myAssignment!.receiver_id;
    await reviews.createReview(aliceReceiverId, 'album', 'already-heard', 8, 'Já ouvi');
    const blockedGift = await clubs.pickSecretSantaAlbum(clubId, alice, { albumId: 'already-heard', albumName: 'Já Ouvido' });
    expect(blockedGift.success).toBe(false);

    // Cada um escolhe 1 álbum presente (último a escolher dispara fase 'listening')
    await clubs.pickSecretSantaAlbum(clubId, alice, { albumId: 'gift-a', albumName: 'Presente A', giftNote: 'Dica A' });
    await clubs.pickSecretSantaAlbum(clubId, bob, { albumId: 'gift-b', albumName: 'Presente B', giftNote: 'Dica B' });
    const lastPick = await clubs.pickSecretSantaAlbum(clubId, carol, { albumId: 'gift-c', albumName: 'Presente C' });
    expect(lastPick.success).toBe(true);
    expect(lastPick.startedListening).toBe(true);

    // Fase 2: escuta anônima — Alice vê o álbum recebido, mas NÃO vê quem deu
    const stateA2 = await clubs.getSecretSanta(clubId, alice);
    expect(stateA2.secretSanta?.status).toBe('listening');
    expect(stateA2.secretSanta?.myGift?.album_id).toBeTruthy();
    expect((stateA2.secretSanta?.myGift as any)?.giver_id).toBeUndefined();
    expect(stateA2.secretSanta?.revealedPairs).toBeNull();

    // Chute antes de avaliar o álbum deve ser bloqueado
    const guessBeforeReview = await clubs.submitSecretSantaGuess(clubId, alice, bob);
    expect(guessBeforeReview.success).toBe(false);

    // Alice avalia o álbum recebido e agora pode chutar
    const receivedAlbumId = stateA2.secretSanta!.myGift!.album_id;
    await reviews.createReview(alice, 'album', receivedAlbumId, 9.5, 'Amei o presente!');
    const guessAfterReview = await clubs.submitSecretSantaGuess(clubId, alice, bob);
    expect(guessAfterReview.success).toBe(true);

    // Fase 3: revelação pelo dono
    const revealed = await clubs.revealSecretSanta(clubId, alice);
    expect(revealed.success).toBe(true);

    const stateA3 = await clubs.getSecretSanta(clubId, alice);
    expect(stateA3.secretSanta?.status).toBe('revealed');
    expect(stateA3.secretSanta?.revealedPairs?.length).toBe(3);
    expect(stateA3.secretSanta?.awards?.bestCurator).toBeTruthy();

    // Nova edição SEM etapa de chute (allowGuesses: false) deve rejeitar chutes
    await clubs.startSecretSanta(clubId, alice, { title: 'Sem Chutes', durationDays: 5, allowGuesses: false });
    await clubs.pickSecretSantaAlbum(clubId, alice, { albumId: 'g2-a', albumName: 'G2 A' });
    await clubs.pickSecretSantaAlbum(clubId, bob, { albumId: 'g2-b', albumName: 'G2 B' });
    await clubs.pickSecretSantaAlbum(clubId, carol, { albumId: 'g2-c', albumName: 'G2 C' });
    const noGuess = await clubs.submitSecretSantaGuess(clubId, alice, bob);
    expect(noGuess.success).toBe(false);
  });
});
