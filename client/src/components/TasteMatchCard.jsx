import React, { useEffect, useState } from 'react';
import { Box, Typography, Paper, LinearProgress, Chip, Grid, Avatar, alpha } from '@mui/material';
import { Link } from 'react-router-dom';
import FavoriteIcon from '@mui/icons-material/Favorite';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import { getCompatibility } from '../services/social';
import { getRatingColor } from '../utils/ratingColor';

function getMatchTag(score) {
  if (score === null || score === undefined) return null;
  if (score >= 90) return 'Almas Gêmeas Musicais';
  if (score >= 75) return 'Sintonia Alta';
  if (score >= 55) return 'Bom Equilíbrio';
  return 'Gostos Opostos';
}

export default function TasteMatchCard({ targetUserId, targetUsername }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!targetUserId) return;
    getCompatibility(targetUserId)
      .then(setData)
      .catch(() => {});
  }, [targetUserId]);

  if (!data || (data.score === null && data.commonCount === 0 && (!data.sharedGenres || data.sharedGenres.length === 0))) {
    return null;
  }

  const matchTag = getMatchTag(data.score);

  return (
    <Paper
      sx={{
        p: { xs: 2.5, sm: 3 },
        mb: 3,
        borderRadius: 3.5,
        bgcolor: (theme) => alpha(theme.palette.primary.main, 0.06),
        borderColor: (theme) => alpha(theme.palette.primary.main, 0.22),
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" fontWeight={700}>
              Afinidade Musical com @{targetUsername}
            </Typography>
            {matchTag && (
              <Chip size="small" label={matchTag} color="primary" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }} />
            )}
          </Box>
          <Typography variant="caption" color="text.secondary">
            {data.commonCount > 0
              ? `${data.commonCount} ${data.commonCount === 1 ? 'item avaliado' : 'itens avaliados'} em comum`
              : 'Baseado nos gêneros musicais favoritos de vocês'}
          </Typography>
        </Box>
        {data.score !== null && (
          <Typography variant="h4" className="mtl-mono" color="primary" fontWeight={800}>
            {data.score}%
          </Typography>
        )}
      </Box>

      {data.score !== null && (
        <LinearProgress
          variant="determinate"
          value={data.score}
          sx={{
            height: 7,
            borderRadius: 99,
            mb: 2,
            bgcolor: (theme) => alpha(theme.palette.text.primary, 0.1),
            '& .MuiLinearProgress-bar': { borderRadius: 99 },
          }}
        />
      )}

      {data.sharedGenres?.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: data.lovedByBoth?.length || data.disagreements?.length ? 2.5 : 0 }}>
          {data.sharedGenres.map((genre) => (
            <Chip key={genre} size="small" label={genre} color="primary" variant="outlined" />
          ))}
        </Box>
      )}

      {(data.lovedByBoth?.length > 0 || data.disagreements?.length > 0) && (
        <Grid container spacing={2.5}>
          {data.lovedByBoth?.length > 0 && (
            <Grid size={{ xs: 12, md: 6 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}>
                <FavoriteIcon color="primary" sx={{ fontSize: 16 }} />
                <Typography variant="caption" fontWeight={700}>Maiores concordâncias</Typography>
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {data.lovedByBoth.map((item) => {
                  const myC = getRatingColor(item.my_rating);
                  const theirC = getRatingColor(item.their_rating);
                  return (
                    <Box
                      key={`${item.item_type}-${item.item_id}`}
                      component={Link}
                      to={`/${item.item_type}/${item.item_id}`}
                      sx={{ display: 'flex', alignItems: 'center', gap: 1.25, textDecoration: 'none', color: 'inherit', '&:hover': { color: 'primary.main' } }}
                    >
                      <Avatar variant="rounded" src={item.item_image_url} sx={{ width: 36, height: 36 }} />
                      <Typography variant="body2" fontWeight={600} noWrap sx={{ flex: 1 }}>
                        {item.item_name}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                        <Chip size="small" label={item.my_rating} className="mtl-mono" sx={{ height: 20, fontWeight: 800, color: myC, bgcolor: alpha(myC, 0.14) }} />
                        <Chip size="small" label={item.their_rating} className="mtl-mono" sx={{ height: 20, fontWeight: 800, color: theirC, bgcolor: alpha(theirC, 0.14) }} />
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Grid>
          )}

          {data.disagreements?.length > 0 && (
            <Grid size={{ xs: 12, md: 6 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}>
                <CompareArrowsIcon color="warning" sx={{ fontSize: 16 }} />
                <Typography variant="caption" fontWeight={700}>Maiores tretas musicais</Typography>
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {data.disagreements.map((item) => {
                  const myC = getRatingColor(item.my_rating);
                  const theirC = getRatingColor(item.their_rating);
                  const diff = Math.abs(Number(item.my_rating) - Number(item.their_rating));
                  return (
                    <Box
                      key={`${item.item_type}-${item.item_id}`}
                      component={Link}
                      to={`/${item.item_type}/${item.item_id}`}
                      sx={{ display: 'flex', alignItems: 'center', gap: 1.25, textDecoration: 'none', color: 'inherit', '&:hover': { color: 'primary.main' } }}
                    >
                      <Avatar variant="rounded" src={item.item_image_url} sx={{ width: 36, height: 36 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={600} noWrap>
                          {item.item_name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }}>
                          Diferença de {diff} {diff === 1 ? 'ponto' : 'pontos'}
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                        <Chip size="small" label={`Você ${item.my_rating}`} className="mtl-mono" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 800, color: myC, bgcolor: alpha(myC, 0.14) }} />
                        <Chip size="small" label={`${item.their_rating}`} className="mtl-mono" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 800, color: theirC, bgcolor: alpha(theirC, 0.14) }} />
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Grid>
          )}
        </Grid>
      )}
    </Paper>
  );
}
