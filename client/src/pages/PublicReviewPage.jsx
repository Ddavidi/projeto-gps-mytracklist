import React, { useEffect, useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Avatar, Box, Button, CircularProgress, Container, Paper, Typography, alpha } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import RatingInput from '../components/RatingInput';
import { getPublicReview, getReviewForViewer } from '../services/reviews';
import ReviewCard from '../components/ReviewCard';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useAuth } from '../context/AuthContext';

const TYPE_LABEL = { album: 'Álbum', track: 'Música', artist: 'Artista' };
const ITEM_PATH = { album: '/album/', track: '/track/', artist: '/artist/' };

/**
 * Página pública de uma review (aberta pelo link compartilhado). Funciona sem login e
 * convida quem não tem conta a entrar. Mostra o nome e a foto de quem avaliou, nunca o @usuário.
 */
function PublicReviewView() {
  const { id } = useParams();
  const { isAuthenticated } = useAuth() || {};
  const [state, setState] = useState({ loading: true, review: null, notFound: false });
  const [showSpoiler, setShowSpoiler] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, review: null, notFound: false });
    getPublicReview(id)
      .then((review) => !cancelled && setState({ loading: false, review, notFound: false }))
      .catch(() => !cancelled && setState({ loading: false, review: null, notFound: true }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 12 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (state.notFound) {
    return (
      <Container maxWidth="sm" sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h5" gutterBottom>Avaliação indisponível</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Ela pode ter sido apagada ou não é pública.
        </Typography>
        <Button variant="contained" component={RouterLink} to="/">Ir para o MyTrackList</Button>
      </Container>
    );
  }

  const r = state.review;
  const authorName = r.author?.name || 'Alguém no MyTrackList';
  const round = r.item_type === 'artist';

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 3, sm: 6 } }}>
      <Paper
        elevation={0}
        sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 4, border: '1px solid', borderColor: 'divider', textAlign: 'center' }}
      >
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, mb: 2.5 }}>
          <Avatar src={r.author?.avatar_url || undefined} alt="" sx={{ width: 40, height: 40 }} />
          <Typography variant="body2" color="text.secondary">
            <Box component="span" sx={{ color: 'text.primary', fontWeight: 700 }}>{authorName}</Box> avaliou
          </Typography>
        </Box>

        {r.item_image_url && (
          <Box
            component="img"
            src={r.item_image_url}
            alt={`Capa de ${r.item_name}`}
            sx={{
              width: '100%',
              maxWidth: 320,
              aspectRatio: '1 / 1',
              objectFit: 'cover',
              borderRadius: round ? '50%' : 3,
              boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
              display: 'block',
              mx: 'auto',
            }}
          />
        )}

        <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mt: 2.5 }}>
          {TYPE_LABEL[r.item_type] || 'Item'}
        </Typography>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 800, mb: 1.5, textWrap: 'balance' }}>
          {r.item_name}
        </Typography>

        <RatingInput value={r.rating} readOnly size="large" />

        {r.review_text && (
          <Box
            sx={{
              mt: 3,
              p: 2,
              borderRadius: 2.5,
              textAlign: 'left',
              bgcolor: (theme) => alpha(theme.palette.text.primary, 0.04),
              position: 'relative',
            }}
          >
            <Typography
              sx={{
                whiteSpace: 'pre-wrap',
                filter: r.has_spoiler && !showSpoiler ? 'blur(6px)' : 'none',
                userSelect: r.has_spoiler && !showSpoiler ? 'none' : 'auto',
              }}
            >
              {r.review_text}
            </Typography>
            {r.has_spoiler && !showSpoiler && (
              <Button
                size="small"
                variant="contained"
                startIcon={<VisibilityOutlinedIcon />}
                onClick={() => setShowSpoiler(true)}
                sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
              >
                Mostrar spoiler
              </Button>
            )}
          </Box>
        )}

        <Box sx={{ display: 'grid', gap: 1.25, mt: 4 }}>
          {isAuthenticated ? (
            <Button variant="contained" size="large" component={RouterLink} to={`${ITEM_PATH[r.item_type] || '/album/'}${r.item_id}`}>
              Ver {TYPE_LABEL[r.item_type]?.toLowerCase() || 'item'} e avaliar também
            </Button>
          ) : (
            <>
              <Button variant="contained" size="large" component={RouterLink} to="/login">
                Criar conta grátis e avaliar também
              </Button>
              <Typography variant="caption" color="text.secondary">
                No MyTrackList você dá nota para álbuns, músicas e artistas e vê o que seus amigos estão ouvindo.
              </Typography>
            </>
          )}
        </Box>
      </Paper>
    </Container>
  );
}

/**
 * Quem está logado vê o cartão completo da review (curtir, comentar), com os comentários já abertos
 * quando vem de uma notificação de comentário ou menção (?comment=ID), rolando até o comentário.
 */
function ReviewForViewer({ id }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const commentId = searchParams.get('comment');
  const [state, setState] = useState({ loading: true, review: null, error: '' });

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, review: null, error: '' });
    getReviewForViewer(id)
      .then((review) => !cancelled && setState({ loading: false, review, error: '' }))
      .catch((err) => {
        if (cancelled) return;
        const status = err?.response?.status;
        setState({
          loading: false,
          review: null,
          error: status === 403 ? 'Você não tem acesso a esta avaliação.' : 'Esta avaliação foi apagada ou não existe mais.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 12 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 2, sm: 4 } }}>
      <Button startIcon={<ArrowBackIcon />} color="inherit" onClick={() => navigate(-1)} sx={{ mb: 1.5, color: 'text.secondary' }}>
        Voltar
      </Button>
      {state.error ? (
        <Paper elevation={0} sx={{ p: 4, borderRadius: 3, border: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>Avaliação indisponível</Typography>
          <Typography color="text.secondary" sx={{ mb: 2.5 }}>{state.error}</Typography>
          <Button variant="contained" component={RouterLink} to="/">Ir para o início</Button>
        </Paper>
      ) : (
        <ReviewCard
          key={`${state.review.id}-${commentId || ''}`}
          review={state.review}
          defaultShowComments={Boolean(commentId)}
          highlightCommentId={commentId}
        />
      )}
    </Container>
  );
}

/** /review/:id — com login, o cartão completo; sem login, a página pública. */
export default function PublicReviewPage() {
  const { id } = useParams();
  const { isAuthenticated } = useAuth() || {};
  return isAuthenticated ? <ReviewForViewer id={id} /> : <PublicReviewView />;
}
