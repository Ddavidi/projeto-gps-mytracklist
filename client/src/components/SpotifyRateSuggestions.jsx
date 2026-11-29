import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Chip, Paper, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import RatingInput from './RatingInput';
import { getRateSuggestions } from '../services/spotify';
import { saveReview } from '../services/reviews';

/**
 * "Você ouviu no Spotify — avalie": músicas e álbuns tocados recentemente que ainda não têm nota.
 * Dá a nota direto no cartão. Some se o Spotify não estiver conectado ou não houver nada.
 */
export default function SpotifyRateSuggestions() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('albums');
  const [saved, setSaved] = useState({}); // "tipo:id" -> nota
  const [error, setError] = useState({});

  useEffect(() => {
    let alive = true;
    getRateSuggestions()
      .then((d) => {
        if (!alive) return;
        setData(d);
        if (!d?.albums?.length && d?.tracks?.length) setTab('tracks');
      })
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, []);

  if (!data || (!data.albums?.length && !data.tracks?.length)) return null;
  const items = tab === 'albums' ? data.albums || [] : data.tracks || [];

  const rate = async (item, rating) => {
    const key = `${item.type}:${item.id}`;
    setError((e) => ({ ...e, [key]: '' }));
    try {
      await saveReview(item.type, item.id, rating, null, null, { itemName: item.name, itemImageUrl: item.imageUrl });
      setSaved((s) => ({ ...s, [key]: rating }));
    } catch (err) {
      setError((e) => ({ ...e, [key]: err.response?.data?.error || 'Não deu para salvar.' }));
    }
  };

  return (
    <Paper elevation={0} sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 2 }}>
        <Box>
          <Typography variant="h6" fontWeight={800}>Você ouviu no Spotify</Typography>
          <Typography variant="caption" color="text.secondary">Dê a nota aqui mesmo, sem abrir a página.</Typography>
        </Box>
        <ToggleButtonGroup size="small" exclusive value={tab} onChange={(e, v) => v && setTab(v)}>
          <ToggleButton value="albums" disabled={!data.albums?.length} sx={{ textTransform: 'none' }}>Álbuns</ToggleButton>
          <ToggleButton value="tracks" disabled={!data.tracks?.length} sx={{ textTransform: 'none' }}>Músicas</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, overflowX: 'auto', pb: 1, scrollSnapType: 'x mandatory' }}>
        {items.map((item) => {
          const key = `${item.type}:${item.id}`;
          const done = saved[key] !== undefined;
          return (
            <Box key={key} sx={{ flex: '0 0 168px', scrollSnapAlign: 'start', minWidth: 0 }}>
              <Box
                component={Link}
                to={`/${item.type === 'album' ? 'album' : 'track'}/${item.id}`}
                sx={{ display: 'block', aspectRatio: '1 / 1', borderRadius: 2, overflow: 'hidden', bgcolor: 'action.hover', mb: 1 }}
              >
                {item.imageUrl && <Box component="img" src={item.imageUrl} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
              </Box>
              <Typography variant="body2" fontWeight={700} noWrap>{item.name}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">{item.artist}</Typography>
              {done ? (
                <Chip
                  size="small"
                  color="primary"
                  icon={<CheckCircleRoundedIcon />}
                  label={`Nota ${saved[key]}/10 salva`}
                  sx={{ mt: 1, fontWeight: 700 }}
                />
              ) : (
                <Box sx={{ mt: -0.5, '& > div': { alignItems: 'flex-start' } }}>
                  <RatingInput value={null} onChange={(r) => rate(item, r)} size="medium" hideHint />
                </Box>
              )}
              {error[key] && <Typography variant="caption" color="error">{error[key]}</Typography>}
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
}
