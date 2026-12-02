import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getSocialFeed } from '../services/social';
import { getMultipleTrackDetails, getMultipleAlbumDetails, getMultipleArtistDetails } from '../services/spotify';
import { getCached, setCached } from '../utils/cache';
import {
  Typography,
  Box,
  CircularProgress,
  Alert,
  Chip,
  Button,
  ToggleButtonGroup,
  ToggleButton,
} from '@mui/material';
import ReviewCard from './ReviewCard';

const TYPE_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'album', label: 'Álbuns' },
  { value: 'track', label: 'Músicas' },
  { value: 'artist', label: 'Artistas' },
];

function FeedList() {
  const [scope, setScope] = useState('following'); // 'following' | 'community'
  const [itemType, setItemType] = useState('all'); // 'all' | 'album' | 'track' | 'artist'
  const [feed, setFeed] = useState([]);
  const [itemDetails, setItemDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [usingCache, setUsingCache] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const LIMIT = 20;

  const enrichFeedWithSpotifyData = useCallback(async (feedItems) => {
    const trackIds = [...new Set(feedItems.filter((f) => f.item_type === 'track').map((f) => f.item_id))];
    const albumIds = [...new Set(feedItems.filter((f) => f.item_type === 'album').map((f) => f.item_id))];
    const artistIds = [...new Set(feedItems.filter((f) => f.item_type === 'artist').map((f) => f.item_id))];

    const [tracks, albums, artists] = await Promise.all([
      getMultipleTrackDetails(trackIds).catch(() => ({})),
      getMultipleAlbumDetails(albumIds).catch(() => ({})),
      getMultipleArtistDetails(artistIds).catch(() => ({})),
    ]);

    return { ...tracks, ...albums, ...artists };
  }, []);

  useEffect(() => {
    let alive = true;
    const cacheKey = `feed:${scope}:${itemType}`;

    const fetchFeed = async () => {
      try {
        setLoading(true);
        setError('');
        setUsingCache(false);
        const data = await getSocialFeed(LIMIT, 0, scope, itemType);
        if (!alive) return;
        const items = data.feed || [];
        setFeed(items);
        setHasMore(Boolean(data.hasMore));
        setCached(cacheKey, items);
        if (items.length > 0) {
          const details = await enrichFeedWithSpotifyData(items);
          if (alive) setItemDetails(details);
        } else {
          setItemDetails({});
        }
      } catch (err) {
        if (!alive) return;
        const cached = getCached(cacheKey);
        if (Array.isArray(cached) && cached.length > 0) {
          setFeed(cached);
          setHasMore(false);
          setUsingCache(true);
        } else {
          setError('Falha ao carregar o feed. Tente novamente.');
        }
        console.error(err);
      } finally {
        if (alive) setLoading(false);
      }
    };
    fetchFeed();
    return () => {
      alive = false;
    };
  }, [scope, itemType, enrichFeedWithSpotifyData]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const data = await getSocialFeed(LIMIT, feed.length, scope, itemType);
      const newItems = data.feed || [];
      setFeed((prev) => [...prev, ...newItems]);
      setHasMore(Boolean(data.hasMore));
      if (newItems.length > 0) {
        const details = await enrichFeedWithSpotifyData(newItems);
        setItemDetails((prev) => ({ ...prev, ...details }));
      }
    } catch (err) {
      console.error('Erro ao carregar mais itens do feed:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column' }}>
      {/* Controles de escopo (Seguindo / Comunidade) e filtro por tipo */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 2.5 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={scope}
          onChange={(_e, val) => val && setScope(val)}
          color="primary"
        >
          <ToggleButton value="following" sx={{ textTransform: 'none', fontWeight: 700, px: 2 }}>
            Seguindo
          </ToggleButton>
          <ToggleButton value="community" sx={{ textTransform: 'none', fontWeight: 700, px: 2 }}>
            Comunidade
          </ToggleButton>
        </ToggleButtonGroup>

        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
          {TYPE_OPTIONS.map((opt) => (
            <Chip
              key={opt.value}
              label={opt.label}
              size="small"
              clickable
              onClick={() => setItemType(opt.value)}
              color={itemType === opt.value ? 'primary' : 'default'}
              variant={itemType === opt.value ? 'filled' : 'outlined'}
              sx={{ fontWeight: itemType === opt.value ? 700 : 500 }}
            />
          ))}
        </Box>
      </Box>

      {usingCache && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Exibindo o último feed salvo no aparelho.
        </Alert>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>
      ) : feed.length === 0 ? (
        <Box sx={{ textAlign: 'center', my: 4 }}>
          <Typography variant="h6" gutterBottom>
            {scope === 'following' ? 'Nenhuma avaliação por aqui ainda' : 'Nenhuma avaliação encontrada'}
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            {scope === 'following'
              ? 'Siga amigos para ver as avaliações deles aqui, ou explore a aba Comunidade.'
              : 'Ainda não há avaliações públicas para este filtro.'}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            {scope === 'following' && (
              <Button variant="contained" onClick={() => setScope('community')}>
                Ver Comunidade
              </Button>
            )}
            <Button component={Link} to="/search-users" variant="outlined">
              Encontrar pessoas
            </Button>
          </Box>
        </Box>
      ) : (
        <>
          {feed.map((item) => {
            const spotifyData = itemDetails[item.item_id];
            const reviewData = {
              ...item,
              user_username: item.author_username,
              user_avatar: item.author_avatar,
              item_name: item.item_name || spotifyData?.name,
              item_image_url: item.item_image_url || spotifyData?.imageUrl,
            };

            return <ReviewCard key={item.id} review={reviewData} />;
          })}

          {hasMore && (
            <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
              <Button
                variant="outlined"
                onClick={handleLoadMore}
                disabled={loadingMore}
                startIcon={loadingMore ? <CircularProgress size={16} /> : null}
              >
                {loadingMore ? 'Carregando...' : 'Carregar mais'}
              </Button>
            </Box>
          )}

          {!hasMore && feed.length > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', my: 4 }}>
              Você chegou ao fim do feed.
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}

export default FeedList;
