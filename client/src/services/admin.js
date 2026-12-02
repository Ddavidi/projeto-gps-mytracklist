import api from './api';

export const getAdminStats = async () => {
  try {
    const response = await api.get('/admin/stats');
    return response.data;
  } catch (error) {
    console.error('Erro ao buscar estatísticas do painel admin:', error);
    throw error;
  }
};

export const getAdminReports = async () => {
  const response = await api.get('/admin/reports');
  return response.data.reports || [];
};

export const resolveAdminReport = async (reportId, { status = 'resolved', deleteContent = false } = {}) => {
  const response = await api.put(`/admin/reports/${reportId}`, { status, deleteContent });
  return response.data;
};
