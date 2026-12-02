import React, { useState, useEffect } from 'react';
import {
  Card,
  Avatar,
  Typography,
  IconButton,
  Box,
  Rating,
  Divider,
  Collapse,
  TextField,
  CircularProgress,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  alpha,
} from '@mui/material';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import SendIcon from '@mui/icons-material/Send';
import AlbumIcon from '@mui/icons-material/Album';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import RepeatIcon from '@mui/icons-material/Repeat';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { getReviewComments, addReviewComment, likeComment, unlikeComment } from '../services/reviews';
import { reportContent } from '../services/social';
import { useAuth } from '../context/AuthContext';
import RichTextMentions from './RichTextMentions';
import { formatDateShort, formatDateTime } from '../utils/date';
import PlayButton from './PlayButton';
import ShareCardModal from './ShareCardModal';
import { getPublicReviewUrl } from '../utils/publicLinks';
import { getRatingMeta } from '../utils/ratingColor';
import { hapticLight } from '../utils/haptics';

const TYPE_LABEL = {
  track: 'Música',
  album: 'Álbum',
  artist: 'Artista',
};

function ReviewCard({ review }) {
  const { user: currentUser } = useAuth();
  const [liked, setLiked] = useState(Boolean(review.is_liked));
  const [likesCount, setLikesCount] = useState(Number(review.likes_count) || 0);
  const [likeLoading, setLikeLoading] = useState(false);

  const [commentsCount, setCommentsCount] = useState(Number(review.comments_count) || 0);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSending, setReportSending] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [mentionSuggestions, setMentionSuggestions] = useState([]);

  useEffect(() => {
    setLiked(Boolean(review.is_liked));
    setLikesCount(Number(review.likes_count) || 0);
    setCommentsCount(Number(review.comments_count) || 0);
  }, [review.id, review.is_liked, review.likes_count, review.comments_count]);

  const authorUsername = review.user_username || review.author_username || review.user?.username || 'Usuário';
  const authorAvatar = review.user_avatar || review.author_avatar || review.user?.avatar_url;

  const handleLike = async () => {
    if (likeLoading) return;
    setLikeLoading(true);
    try {
      if (liked) {
        await api.delete(`/social/reviews/${review.id}/like`);
        setLiked(false);
        setLikesCount((prev) => Math.max(0, prev - 1));
      } else {
        hapticLight();
        await api.post(`/social/reviews/${review.id}/like`);
        setLiked(true);
        setLikesCount((prev) => prev + 1);
      }
    } catch (error) {
      console.error('Failed to toggle like', error);
    } finally {
      setLikeLoading(false);
    }
  };

  const getTargetLink = () => {
    if (review.item_type === 'album') return `/album/${review.item_id}`;
    if (review.item_type === 'artist') return `/artist/${review.item_id}`;
    return `/track/${review.item_id}`;
  };

  const toggleComments = async () => {
    if (!showComments) {
      setShowComments(true);
      setLoadingComments(true);
      try {
        const data = await getReviewComments(review.id);
        const list = data || [];
        setComments(list);
        setCommentsCount(list.length);
      } catch {
        console.error('Failed to load comments');
      } finally {
        setLoadingComments(false);
      }
    } else {
      setShowComments(false);
    }
  };

  const handleSendComment = async () => {
    if (!newComment.trim()) return;
    try {
      await addReviewComment(review.id, newComment);
      setNewComment('');
      setMentionSuggestions([]);
      const data = await getReviewComments(review.id);
      setComments(data || []);
      setCommentsCount((prev) => prev + 1);
    } catch {
      console.error('Failed to send comment');
    }
  };

  const handleToggleCommentLike = async (comment) => {
    const nextLiked = !comment.is_liked;
    if (nextLiked) hapticLight();
    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? { ...c, is_liked: nextLiked, likes_count: Math.max(0, Number(c.likes_count || 0) + (nextLiked ? 1 : -1)) }
          : c
      )
    );
    try {
      if (nextLiked) await likeComment(comment.id);
      else await unlikeComment(comment.id);
    } catch {
      // reverte se falhar
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? comment : c))
      );
    }
  };

  const handleCommentChange = async (value) => {
    setNewComment(value);
    const match = value.match(/@([a-zA-Z0-9_]{2,20})$/);
    if (!match) {
      setMentionSuggestions([]);
      return;
    }
    try {
      const res = await api.get(`/users/search?q=${encodeURIComponent(match[1])}`);
      setMentionSuggestions((res.data || []).slice(0, 4));
    } catch {
      setMentionSuggestions([]);
    }
  };

  const insertMention = (uname) => {
    setNewComment((prev) => prev.replace(/@([a-zA-Z0-9_]{2,20})$/, `@${uname} `));
    setMentionSuggestions([]);
  };

  const itemType = review.item_type || 'track';

  return (
    <Card
      sx={{
        mb: 2.5,
        overflow: 'hidden',
        transition: 'border-color 0.2s ease',
        '&:hover': {
          borderColor: (theme) => alpha(theme.palette.primary.main, 0.35),
        },
      }}
    >
      {/* Cabeçalho do Autor */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2.5, py: 1.75 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
          <Avatar
            component={Link}
            to={`/user/${authorUsername}`}
            src={authorAvatar}
            sx={{
              width: 36,
              height: 36,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              fontSize: '0.9rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            {authorUsername.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              component={Link}
              to={`/user/${authorUsername}`}
              variant="subtitle2"
              fontWeight={700}
              noWrap
              sx={{ color: 'text.primary', textDecoration: 'none', '&:hover': { color: 'primary.main' }, display: 'block' }}
            >
              {authorUsername}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatDateShort(review.createdAt)}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          {review.visibility === 'close_friends' && (
            <Chip
              size="small"
              label="⭐ Close Friends"
              sx={{
                fontSize: '0.7rem',
                height: 22,
                fontWeight: 700,
                bgcolor: alpha('#16a34a', 0.16),
                color: '#22c55e',
                border: '1px solid',
                borderColor: alpha('#22c55e', 0.4),
              }}
            />
          )}
          {review.visibility === 'private' && (
            <Chip
              size="small"
              label="🔒 Privada"
              color="warning"
              variant="outlined"
              sx={{ fontSize: '0.7rem', height: 22, fontWeight: 700 }}
            />
          )}
          <Chip
            size="small"
            label={TYPE_LABEL[itemType] || 'Música'}
            variant="outlined"
            sx={{ fontSize: '0.7rem', height: 22, borderColor: 'divider' }}
          />
        </Box>
      </Box>

      {/* Bloco da Mídia Avaliada */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          mx: 2.5,
          p: 1.5,
          borderRadius: 2.5,
          bgcolor: (theme) => alpha(theme.palette.text.primary, 0.03),
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box
          component={Link}
          to={getTargetLink()}
          sx={{
            width: 64,
            height: 64,
            borderRadius: itemType === 'artist' ? '50%' : 2,
            overflow: 'hidden',
            flexShrink: 0,
            bgcolor: 'action.hover',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {review.item_image_url ? (
            <Box
              component="img"
              src={review.item_image_url}
              alt={review.item_name}
              sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <AlbumIcon color="disabled" />
          )}
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            component={Link}
            to={getTargetLink()}
            variant="subtitle1"
            fontWeight={700}
            noWrap
            sx={{ color: 'text.primary', textDecoration: 'none', '&:hover': { color: 'primary.main' }, display: 'block' }}
          >
            {review.item_name || 'Item Desconhecido'}
          </Typography>

          {(() => {
            const { color: ratingColor, isGold, isHighlight, glow } = getRatingMeta(review.rating);
            return (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                <Rating
                  value={Number(review.rating) / 2}
                  precision={0.5}
                  readOnly
                  size="small"
                  sx={{
                    '& .MuiRating-iconFilled': {
                      color: ratingColor,
                      ...(isGold && { filter: `drop-shadow(0 0 5px ${glow(0.55)})` }),
                    },
                  }}
                />
                <Box
                  component="span"
                  className="mtl-mono"
                  sx={{
                    px: 0.9,
                    py: 0.2,
                    borderRadius: 1,
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    bgcolor: alpha(ratingColor, isHighlight ? 0.2 : 0.15),
                    color: ratingColor,
                    border: '1px solid',
                    borderColor: alpha(ratingColor, isHighlight ? 0.55 : 0.3),
                    ...(isHighlight && { boxShadow: `0 0 10px ${glow(0.3)}` }),
                  }}
                >
                  {review.rating}/10
                </Box>
              </Box>
            );
          })()}
        </Box>

        {itemType !== 'artist' && review.item_id && (
          <PlayButton
            track={{
              type: itemType === 'album' ? 'album' : 'track',
              id: review.item_id,
              name: review.item_name,
              imageUrl: review.item_image_url,
              previewUrl: review.item_preview_url,
            }}
            size="small"
            filled
          />
        )}
      </Box>

      {/* Texto da Review (com proteção de spoiler) */}
      {(review.review_text || review.is_relisten) && (
        <Box sx={{ px: 2.5, pt: 1.75, pb: 0.5 }}>
          {review.review_text && (
            review.has_spoiler && !spoilerRevealed ? (
              <Box
                onClick={() => setSpoilerRevealed(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setSpoilerRevealed(true)}
                sx={{
                  p: 1.75,
                  borderRadius: 2,
                  border: '1px dashed',
                  borderColor: 'warning.main',
                  bgcolor: (theme) => alpha(theme.palette.warning.main, 0.08),
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  cursor: 'pointer',
                  mb: review.is_relisten ? 1.25 : 0,
                }}
              >
                <VisibilityOffOutlinedIcon fontSize="small" color="warning" />
                <Typography variant="body2" color="warning.main" fontWeight={600}>
                  Esta review contém spoilers — clique para revelar
                </Typography>
              </Box>
            ) : (
              <Typography variant="body1" color="text.primary" sx={{ whiteSpace: 'pre-line', lineHeight: 1.65, mb: review.is_relisten ? 1.25 : 0 }}>
                <RichTextMentions text={review.review_text} />
              </Typography>
            )
          )}

          {review.is_relisten && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              <Chip
                size="small"
                icon={<RepeatIcon sx={{ fontSize: 14 }} />}
                label="Re-audição"
                variant="outlined"
                color="primary"
                sx={{ height: 22, fontSize: '0.7rem' }}
              />
            </Box>
          )}
        </Box>
      )}

      {/* Ações Sociais */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.25 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <IconButton
              aria-label="Curtir avaliação"
              onClick={handleLike}
              disabled={likeLoading}
              size="small"
              color={liked ? 'error' : 'default'}
            >
              {liked ? <FavoriteIcon fontSize="small" /> : <FavoriteBorderIcon fontSize="small" />}
            </IconButton>
            <Typography variant="caption" className="mtl-mono" color="text.secondary" fontWeight={700} sx={{ ml: 0.5 }}>
              {likesCount}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <IconButton aria-label="Comentários" onClick={toggleComments} size="small">
              <ChatBubbleOutlineIcon fontSize="small" />
            </IconButton>
            <Typography variant="caption" className="mtl-mono" color="text.secondary" fontWeight={700} sx={{ ml: 0.5 }}>
              {commentsCount}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <IconButton aria-label="Compartilhar card" onClick={() => setShareOpen(true)} size="small" sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main' } }}>
            <ShareOutlinedIcon fontSize="small" />
          </IconButton>
          {currentUser && currentUser.username !== authorUsername && (
            <IconButton
              aria-label="Denunciar avaliação"
              onClick={() => {
                setReportReason('');
                setReportDone(false);
                setReportOpen(true);
              }}
              size="small"
              sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
            >
              <FlagOutlinedIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
      </Box>

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        review={review}
        sharerAvatarUrl={authorAvatar}
        publicUrl={review.id && (review.visibility || 'public') === 'public' ? getPublicReviewUrl(review.id) : undefined}
      />

      {/* Comentários Expandíveis */}
      <Collapse in={showComments} timeout="auto" unmountOnExit>
        <Divider />
        <Box sx={{ px: 2.5, py: 2, bgcolor: (theme) => alpha(theme.palette.text.primary, 0.02) }}>
          {loadingComments ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', my: 2 }}>
              <CircularProgress size={22} />
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2 }}>
              {comments.length === 0 ? (
                <Typography variant="body2" color="text.secondary" align="center">
                  Seja o primeiro a comentar.
                </Typography>
              ) : (
                comments.map((comment) => (
                  <Box key={comment.id} sx={{ display: 'flex', gap: 1.5 }}>
                    <Avatar
                      src={comment.user_avatar}
                      sx={{ width: 30, height: 30, cursor: 'pointer', fontSize: '0.8rem' }}
                      component={Link}
                      to={`/user/${comment.user_username}`}
                    >
                      {comment.user_username?.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box
                      sx={{
                        flex: 1,
                        bgcolor: 'background.paper',
                        p: 1.5,
                        borderRadius: 2,
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5, gap: 1 }}>
                        <Typography
                          variant="caption"
                          fontWeight={700}
                          component={Link}
                          to={`/user/${comment.user_username}`}
                          sx={{ textDecoration: 'none', color: 'text.primary', '&:hover': { color: 'primary.main' } }}
                        >
                          {comment.user_username}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                          {formatDateTime(comment.created_at)}
                        </Typography>
                      </Box>
                      <Typography variant="body2">
                        <RichTextMentions text={comment.content} />
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                        <IconButton
                          size="small"
                          aria-label="Curtir comentário"
                          onClick={() => handleToggleCommentLike(comment)}
                          color={comment.is_liked ? 'error' : 'default'}
                          sx={{ p: 0.25 }}
                        >
                          {comment.is_liked ? <FavoriteIcon sx={{ fontSize: 14 }} /> : <FavoriteBorderIcon sx={{ fontSize: 14 }} />}
                        </IconButton>
                        {Number(comment.likes_count) > 0 && (
                          <Typography variant="caption" color="text.secondary" className="mtl-mono" sx={{ fontSize: '0.7rem' }}>
                            {comment.likes_count}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </Box>
                ))
              )}
            </Box>
          )}

          {mentionSuggestions.length > 0 && (
            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1 }}>
              {mentionSuggestions.map((u) => (
                <Chip
                  key={u.id}
                  size="small"
                  avatar={<Avatar src={u.avatar_url}>{u.username?.charAt(0).toUpperCase()}</Avatar>}
                  label={`@${u.username}`}
                  clickable
                  onClick={() => insertMention(u.username)}
                />
              ))}
            </Box>
          )}

          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Escreva um comentário... (use @usuario para mencionar)"
              value={newComment}
              onChange={(e) => handleCommentChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendComment();
                }
              }}
            />
            <IconButton color="primary" onClick={handleSendComment} disabled={!newComment.trim()} aria-label="Enviar comentário">
              <SendIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>
      </Collapse>

      <Dialog open={reportOpen} onClose={() => !reportSending && setReportOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Denunciar avaliação</DialogTitle>
        <DialogContent>
          {reportDone ? (
            <Typography variant="body2" color="primary.main" fontWeight={600}>
              Denúncia enviada para análise da moderação. Obrigado por ajudar a manter a comunidade segura!
            </Typography>
          ) : (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Conte brevemente o motivo da denúncia (spam, ofensa, spoiler sem aviso, etc.).
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={3}
                size="small"
                placeholder="Descreva o motivo..."
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
              />
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReportOpen(false)} disabled={reportSending}>
            {reportDone ? 'Fechar' : 'Cancelar'}
          </Button>
          {!reportDone && (
            <Button
              variant="contained"
              color="error"
              disabled={reportSending || reportReason.trim().length < 3}
              onClick={async () => {
                setReportSending(true);
                try {
                  await reportContent({ targetType: 'review', targetId: review.id, reason: reportReason.trim() });
                  setReportDone(true);
                } catch {
                  // ignora
                } finally {
                  setReportSending(false);
                }
              }}
            >
              {reportSending ? 'Enviando...' : 'Enviar denúncia'}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Card>
  );
}

export default ReviewCard;
