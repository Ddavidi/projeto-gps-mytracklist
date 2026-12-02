import api from './api';

// =====================
// Follow / Unfollow
// =====================

/**
 * Segue um utilizador pelo ID.
 */
export const followUser = async (targetUserId) => {
  const response = await api.post(`/social/follow/${targetUserId}`);
  return response.data;
};

/**
 * Deixa de seguir um utilizador pelo ID.
 */
export const unfollowUser = async (targetUserId) => {
  const response = await api.delete(`/social/follow/${targetUserId}`);
  return response.data;
};

/**
 * Verifica se o utilizador autenticado segue outro ou tem solicitação pendente.
 */
export const checkFollowStatus = async (targetUserId) => {
  try {
    const response = await api.get(`/social/is-following/${targetUserId}`);
    return {
      isFollowing: Boolean(response.data?.isFollowing),
      isRequested: Boolean(response.data?.isRequested),
    };
  } catch {
    return { isFollowing: false, isRequested: false };
  }
};

export const checkIsFollowing = async (targetUserId) => {
  const status = await checkFollowStatus(targetUserId);
  return status.isFollowing;
};

/**
 * Solicitações pendentes para seguir (contas privadas).
 */
export const getFollowRequests = async () => {
  const response = await api.get('/social/follow-requests');
  return response.data.requests || [];
};

export const acceptFollowRequest = async (requesterId) => {
  const response = await api.post(`/social/follow-requests/${requesterId}/accept`);
  return response.data;
};

export const rejectFollowRequest = async (requesterId) => {
  const response = await api.delete(`/social/follow-requests/${requesterId}`);
  return response.data;
};

/**
 * Obtém seguidores de um utilizador.
 */
export const getFollowers = async (userId) => {
  const response = await api.get(`/social/followers/${userId}`);
  return response.data.followers || [];
};

/**
 * Obtém lista de quem um utilizador segue.
 */
export const getFollowing = async (userId) => {
  const response = await api.get(`/social/following/${userId}`);
  return response.data.following || [];
};

// =====================
// Review Likes
// =====================

/**
 * Curte uma avaliação.
 */
export const likeReview = async (reviewId) => {
  const response = await api.post(`/social/reviews/${reviewId}/like`);
  return response.data;
};

/**
 * Remove curtida de uma avaliação.
 */
export const unlikeReview = async (reviewId) => {
  const response = await api.delete(`/social/reviews/${reviewId}/like`);
  return response.data;
};

/**
 * Obtém quem curtiu uma avaliação.
 */
export const getReviewLikes = async (reviewId) => {
  const response = await api.get(`/social/reviews/${reviewId}/likes`);
  return response.data;
};

// =====================
// Feed
// =====================

/**
 * Obtém o feed social do utilizador autenticado.
 * @param {number} limit - Número de itens por página (máx. 50)
 * @param {number} offset - Posição de início
 */
export const getSocialFeed = async (limit = 20, offset = 0, scope = 'following', type = 'all') => {
  const response = await api.get('/social/feed', { params: { limit, offset, scope, type } });
  return response.data;
};

export const getRecommendations = async (limit = 8) => {
  const response = await api.get('/social/recommendations', { params: { limit } });
  return response.data;
};

export const blockUser = async (targetUserId) => {
  const response = await api.post(`/social/block/${targetUserId}`);
  return response.data;
};

export const unblockUser = async (targetUserId) => {
  const response = await api.delete(`/social/block/${targetUserId}`);
  return response.data;
};

export const getBlockedUsers = async () => {
  const response = await api.get('/social/blocked');
  return response.data.blockedUsers || [];
};

export const reportContent = async ({ targetType, targetId, reason }) => {
  const response = await api.post('/social/report', { targetType, targetId, reason });
  return response.data;
};

// =====================
// Friends Reviews (AniList-style)
// =====================

/**
 * Obtém avaliações de amigos para um item específico.
 * @param {string} itemType - 'track', 'album' ou 'artist'
 * @param {string} itemId - ID do item no Spotify
 */
export const getFriendsReviews = async (itemType, itemId) => {
  try {
    const response = await api.get(`/social/friends-reviews/${itemType}/${itemId}`);
    return response.data.friendsReviews || [];
  } catch {
    return [];
  }
};

export const getCompatibility = async (targetUserId) => {
  const response = await api.get(`/social/compatibility/${targetUserId}`);
  return response.data;
};

// =====================
// Close Friends (Melhores Amigos)
// =====================

export const getCloseFriends = async () => {
  const response = await api.get('/social/close-friends');
  return response.data.closeFriends || [];
};

export const addCloseFriend = async (friendId) => {
  const response = await api.post(`/social/close-friends/${friendId}`);
  return response.data;
};

export const removeCloseFriend = async (friendId) => {
  const response = await api.delete(`/social/close-friends/${friendId}`);
  return response.data;
};

/** Quem seguir: gosto parecido primeiro, depois perfis populares. */
export const getFollowSuggestions = async (limit = 8) => {
  const res = await api.get(`/social/suggestions?limit=${limit}`);
  return res.data || [];
};
