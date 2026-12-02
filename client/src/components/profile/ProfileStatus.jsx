import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Box, Typography, Grid, Paper, Avatar, Chip, alpha } from '@mui/material';
import AlbumIcon from '@mui/icons-material/Album';
import ProfileBadges from './ProfileBadges';
import { getRatingColor } from '../../utils/ratingColor';

const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const ITEM_PATH = { album: '/album', track: '/track', artist: '/artist' };

export default function ProfileStatus({ reviews = [], profileUser = null }) {
  const getStats = (type) => {
    const items = type === 'all' ? reviews : reviews.filter((r) => r.item_type === type);
    const count = items.length;
    const avg = count > 0 ? items.reduce((acc, r) => acc + Number(r.rating), 0) / count : 0;
    return { count, avg: avg.toFixed(1) };
  };

  const blocks = [
    { label: 'Músicas', ...getStats('track') },
    { label: 'Álbuns', ...getStats('album') },
    { label: 'Artistas', ...getStats('artist') },
  ];
  const allStats = getStats('all');

  // Distribuição de notas 0..10
  const distribution = useMemo(() => {
    const counts = Array.from({ length: 11 }, (_, score) => ({ score, count: 0 }));
    for (const r of reviews) {
      const s = Math.max(0, Math.min(10, Math.round(Number(r.rating) || 0)));
      counts[s].count++;
    }
    const max = Math.max(1, ...counts.map((c) => c.count));
    return { counts, max };
  }, [reviews]);

  // Evolução mensal (últimos 6 meses)
  const monthlyTrend = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({ key, label: MONTH_NAMES[d.getMonth()], count: 0, sum: 0 });
    }
    const map = new Map(months.map((m) => [m.key, m]));
    for (const r of reviews) {
      const raw = r.listened_at || r.createdAt;
      if (!raw) continue;
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (bucket) {
        bucket.count++;
        bucket.sum += Number(r.rating) || 0;
      }
    }
    const maxCount = Math.max(1, ...months.map((m) => m.count));
    return {
      months: months.map((m) => ({
        ...m,
        avg: m.count > 0 ? (m.sum / m.count).toFixed(1) : '—',
      })),
      maxCount,
    };
  }, [reviews]);

  // Top 5 mais bem avaliados
  const topRated = useMemo(() => {
    return [...reviews]
      .filter((r) => r.item_name)
      .sort((a, b) => Number(b.rating) - Number(a.rating) || new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);
  }, [reviews]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Paper sx={{ p: 3, borderRadius: 3, bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08), borderColor: (theme) => alpha(theme.palette.primary.main, 0.25) }}>
            <Typography variant="caption" color="primary" fontWeight={700} display="block" gutterBottom>
              Resumo Geral
            </Typography>
            <Typography variant="h3" className="mtl-mono" fontWeight={800}>
              {allStats.count}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              avaliações · média <Box component="span" className="mtl-mono" color="text.primary" fontWeight={700}>{allStats.avg}/10</Box>
            </Typography>
          </Paper>
        </Grid>

        {blocks.map((item) => (
          <Grid size={{ xs: 12, sm: 6, md: 3 }} key={item.label}>
            <Paper sx={{ p: 3, borderRadius: 3, bgcolor: (theme) => alpha(theme.palette.text.primary, 0.02) }}>
              <Typography variant="caption" color="text.secondary" fontWeight={700} display="block" gutterBottom>
                {item.label}
              </Typography>
              <Typography variant="h3" className="mtl-mono" fontWeight={800}>
                {item.count}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                média <Box component="span" className="mtl-mono" color="primary.main" fontWeight={700}>{item.avg}</Box>/10
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {reviews.length > 0 && (
        <Grid container spacing={2.5}>
          {/* Distribuição de Notas */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 3, borderRadius: 3, height: '100%' }}>
              <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 2 }}>
                Distribuição de Notas (0–10)
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.75, height: 140 }}>
                {distribution.counts.map((item) => {
                  const pct = item.count > 0 ? Math.max(10, Math.round((item.count / distribution.max) * 100)) : 4;
                  const c = getRatingColor(item.score);
                  return (
                    <Box key={item.score} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                      {item.count > 0 && (
                        <Typography variant="caption" className="mtl-mono" sx={{ fontSize: '0.65rem', color: 'text.secondary', mb: 0.4 }}>
                          {item.count}
                        </Typography>
                      )}
                      <Box
                        sx={{
                          width: '100%',
                          height: `${pct}%`,
                          borderRadius: '6px 6px 2px 2px',
                          bgcolor: item.count > 0 ? c : 'action.hover',
                          opacity: item.count > 0 ? 0.9 : 0.4,
                        }}
                      />
                      <Typography variant="caption" className="mtl-mono" fontWeight={700} sx={{ mt: 0.5, fontSize: '0.7rem' }}>
                        {item.score}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Paper>
          </Grid>

          {/* Evolução Mensal */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 3, borderRadius: 3, height: '100%' }}>
              <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 2 }}>
                Ritmo dos Últimos 6 Meses
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1.25, height: 140 }}>
                {monthlyTrend.months.map((m) => {
                  const pct = m.count > 0 ? Math.max(14, Math.round((m.count / monthlyTrend.maxCount) * 100)) : 5;
                  return (
                    <Box key={m.key} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                      <Typography variant="caption" className="mtl-mono" sx={{ fontSize: '0.68rem', color: 'text.secondary', mb: 0.4 }}>
                        {m.count > 0 ? `${m.count} (★${m.avg})` : '0'}
                      </Typography>
                      <Box
                        sx={{
                          width: '100%',
                          height: `${pct}%`,
                          borderRadius: '8px 8px 2px 2px',
                          bgcolor: m.count > 0 ? 'primary.main' : 'action.hover',
                          opacity: m.count > 0 ? 0.85 : 0.4,
                        }}
                      />
                      <Typography variant="caption" fontWeight={700} sx={{ mt: 0.5, fontSize: '0.72rem' }}>
                        {m.label}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* Top 5 Mais Bem Avaliados */}
      {topRated.length > 0 && (
        <Paper sx={{ p: 3, borderRadius: 3 }}>
          <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 2 }}>
            Destaques com Maior Nota
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {topRated.map((r, i) => {
              const c = getRatingColor(r.rating);
              const path = `${ITEM_PATH[r.item_type] || '/album'}/${r.item_id}`;
              return (
                <Box
                  key={r.id}
                  component={Link}
                  to={path}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    p: 1,
                    borderRadius: 2,
                    textDecoration: 'none',
                    color: 'inherit',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Typography variant="caption" className="mtl-mono" fontWeight={800} color="text.secondary" sx={{ width: 20 }}>
                    #{i + 1}
                  </Typography>
                  <Avatar variant="rounded" src={r.item_image_url} sx={{ width: 40, height: 40 }}>
                    <AlbumIcon fontSize="small" />
                  </Avatar>
                  <Typography variant="body2" fontWeight={700} noWrap sx={{ flex: 1 }}>
                    {r.item_name}
                  </Typography>
                  <Chip
                    size="small"
                    label={`${r.rating}/10`}
                    className="mtl-mono"
                    sx={{ fontWeight: 800, color: c, bgcolor: alpha(c, 0.14), border: '1px solid', borderColor: alpha(c, 0.35) }}
                  />
                </Box>
              );
            })}
          </Box>
        </Paper>
      )}

      <ProfileBadges reviews={reviews} favoriteGenres={profileUser?.favorite_genres || []} />
    </Box>
  );
}
