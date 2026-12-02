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

export const addClubMember = async (clubId, username) => {
  const res = await api.post(`/clubs/${clubId}/members`, { username });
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
