import api from './api';

export const getMyClubs = async () => {
  const res = await api.get('/clubs');
  return res.data.clubs || [];
};

export const createClub = async ({ name, description, mode }) => {
  const res = await api.post('/clubs', { name, description, mode });
  return res.data;
};

export const joinClubByCode = async (inviteCode) => {
  const res = await api.post('/clubs/join', { inviteCode });
  return res.data;
};

export const getClubDetails = async (clubId) => {
  const res = await api.get(`/clubs/${clubId}`);
  return res.data;
};

export const updateClub = async (clubId, payload) => {
  const res = await api.put(`/clubs/${clubId}`, payload);
  return res.data;
};

export const reorderClubMembers = async (clubId, orderedUserIds) => {
  const res = await api.put(`/clubs/${clubId}/order`, { orderedUserIds });
  return res.data;
};

export const addClubMember = async (clubId, username) => {
  const res = await api.post(`/clubs/${clubId}/members`, { username });
  return res.data;
};

export const removeClubMember = async (clubId, targetUserId) => {
  const res = await api.delete(`/clubs/${clubId}/members/${targetUserId}`);
  return res.data;
};

export const leaveClub = async (clubId) => {
  const res = await api.delete(`/clubs/${clubId}/leave`);
  return res.data;
};

export const submitClubPick = async (clubId, album) => {
  const res = await api.post(`/clubs/${clubId}/pick`, album);
  return res.data;
};

export const advanceClubRound = async (clubId) => {
  const res = await api.post(`/clubs/${clubId}/advance`);
  return res.data;
};

export const getRoundMessages = async (clubId, roundId) => {
  const res = await api.get(`/clubs/${clubId}/rounds/${roundId}/messages`);
  return res.data.messages || [];
};

export const addRoundMessage = async (clubId, roundId, content) => {
  const res = await api.post(`/clubs/${clubId}/rounds/${roundId}/messages`, { content });
  return res.data;
};

export const getSecretSanta = async (clubId) => {
  const res = await api.get(`/clubs/${clubId}/secret-santa`);
  return res.data;
};

export const startSecretSanta = async (clubId, { title, durationDays, allowGuesses }) => {
  const res = await api.post(`/clubs/${clubId}/secret-santa`, { title, durationDays, allowGuesses });
  return res.data;
};

export const updateSecretSanta = async (clubId, payload) => {
  const res = await api.patch(`/clubs/${clubId}/secret-santa`, payload);
  return res.data;
};

export const pickSecretSantaAlbum = async (clubId, payload) => {
  const res = await api.post(`/clubs/${clubId}/secret-santa/pick`, payload);
  return res.data;
};

export const submitSecretSantaGuess = async (clubId, guessedUserId) => {
  const res = await api.post(`/clubs/${clubId}/secret-santa/guess`, { guessedUserId });
  return res.data;
};

export const revealSecretSanta = async (clubId) => {
  const res = await api.post(`/clubs/${clubId}/secret-santa/reveal`);
  return res.data;
};
