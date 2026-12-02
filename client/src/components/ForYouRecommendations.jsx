import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Typography, Grid, Paper, Chip, alpha } from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import StarIcon from '@mui/icons-material/Star';
import AlbumIcon from '@mui/icons-material/Album';
import { getRecommendations } from '../services/social';
import { getRatingColor } from '../utils/ratingColor';

const ITEM_PATH = { album: '/album', track: '/track', artist: '/artist' };

export default function ForYouRecommendations() {
  const [items, setItems] = useState([]);
  const [source, setSource] = useState('friends');

  useEffect(() => {
    let alive = true;
    getRecommendations(6)
      .then((res) => {
        if (!alive) return;
        setItems(res?.recommendations || []);
        setSource(res?.source || 'friends');
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <Box sx={{ mb: 5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AutoAwesomeOutlinedIcon color="primary" fontSize="small" />
          <Typography variant="h5">Para você</Typography>
        </Box>
        <Typography variant="caption" color="text.secondary">
          {source === 'friends' ? 'Bem avaliados por quem você segue' : 'Destaques bem avaliados que você ainda não ouviu'}
        </Typography>
      </Box>

      <Grid container spacing={2}>
        {items.map((item) => {
          const score = Number(item.avg_rating);
          const color = getRatingColor(score);
          const path = `${ITEM_PATH[item.item_type] || '/album'}/${item.item_id}`;
          return (
            <Grid size={{ xs: 6, sm: 4, md: 2 }} key={`${item.item_type}:${item.item_id}`}>
              <Paper
                component={Link}
                to={path}
                elevation={0}
                sx={{
                  display: 'block',
                  textDecoration: 'none',
                  color: 'inherit',
                  p: 1.25,
                  borderRadius: 3,
                  border: '1px solid',
                  borderColor: 'divider',
                  height: '100%',
                  transition: 'border-color 0.2s ease, transform 0.2s ease',
                  '&:hover': { borderColor: 'primary.main', transform: 'translateY(-2px)' },
                }}
              >
                <Box
                  sx={{
                    position: 'relative',
                    width: '100%',
                    aspectRatio: '1 / 1',
                    borderRadius: 2,
                    overflow: 'hidden',
                    bgcolor: 'action.hover',
                    mb: 1,
                  }}
                >
                  {item.item_image_url ? (
                    <Box
                      component="img"
                      src={item.item_image_url}
                      alt={item.item_name}
                      loading="lazy"
                      sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <AlbumIcon color="disabled" />
                    </Box>
                  )}
                  <Chip
                    size="small"
                    icon={<StarIcon sx={{ fontSize: 13, color: `${color} !important` }} />}
                    label={score.toFixed(1)}
                    sx={{
                      position: 'absolute',
                      bottom: 6,
                      right: 6,
                      height: 22,
                      fontWeight: 800,
                      fontSize: '0.7rem',
                      bgcolor: alpha('#000', 0.78),
                      color,
                      backdropFilter: 'blur(4px)',
                    }}
                  />
                </Box>
                <Typography variant="caption" fontWeight={700} noWrap display="block">
                  {item.item_name}
                </Typography>
                {item.sample_username && (
                  <Typography variant="caption" color="text.secondary" noWrap display="block" sx={{ fontSize: '0.68rem' }}>
                    via @{item.sample_username}
                  </Typography>
                )}
              </Paper>
            </Grid>
          );
        })}
      </Grid>
    </Box>
  );
}
