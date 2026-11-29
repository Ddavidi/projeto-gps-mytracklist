import api from './api';

/** Sequência de dias avaliando e meta do ano, no fuso do aparelho. */
export const getProgress = async () => {
  const tz = -new Date().getTimezoneOffset(); // Brasília: -180
  const { data } = await api.get(`/users/me/progress?tz=${tz}`);
  return data;
};

export const setYearlyGoal = async (target) => {
  const { data } = await api.put('/users/me/goal', { target });
  return data;
};
