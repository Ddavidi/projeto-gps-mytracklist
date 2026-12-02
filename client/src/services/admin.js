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

export const getAdminFeedback = async () => {
  const response = await api.get('/admin/feedback');
  return response.data.feedback || [];
};

export const resolveAdminFeedback = async (feedbackId) => {
  const response = await api.put(`/admin/feedback/${feedbackId}/resolve`);
  return response.data;
};
