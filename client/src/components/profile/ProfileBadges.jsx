import React, { useMemo } from 'react';
import { Box, Chip, Tooltip, Typography, alpha } from '@mui/material';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';

/**
 * Conquistas / Medalhas calculadas automaticamente a partir do histórico real do perfil.
 */
export default function ProfileBadges({ reviews = [], favoriteGenres = [] }) {
  const badges = useMemo(() => {
    const list = [];
    const total = reviews.length;
    if (total === 0) return list;

    list.push({ id: 'first', icon: '🎵', label: 'Primeira Nota', tip: 'Publicou sua primeira avaliação no MyTrackList', color: '#1ED760' });

    if (reviews.some((r) => Number(r.rating) === 10)) {
      list.push({ id: 'ten', icon: '👑', label: 'Obra-Prima', tip: 'Deu uma nota 10/10 inesquecível', color: '#F5C518' });
    }
    if (reviews.some((r) => Number(r.rating) <= 2)) {
      list.push({ id: 'critic', icon: '🌶️', label: 'Crítico Sincero', tip: 'Não teve medo de dar nota baixa (<= 2)', color: '#F43F5E' });
    }
    const written = reviews.filter((r) => String(r.review_text || '').trim().length >= 30).length;
    if (written >= 5) {
      list.push({ id: 'writer', icon: '✍️', label: 'Resenhista', tip: `${written} avaliações com resenha escrita`, color: '#38BDF8' });
    }
    if (total >= 25) {
      list.push({ id: 'marathon', icon: '💿', label: total >= 50 ? 'Colecionador 50+' : 'Maratonista 25+', tip: `${total} itens avaliados no perfil`, color: '#A855F7' });
    }
    const types = new Set(reviews.map((r) => r.item_type));
    if (types.size >= 3 || favoriteGenres.length >= 5) {
      list.push({ id: 'eclectic', icon: '🌈', label: 'Eclético', tip: 'Explora múltiplos formatos e gêneros musicais', color: '#14B8A6' });
    }
    if (reviews.filter((r) => r.is_relisten).length >= 2) {
      list.push({ id: 'relisten', icon: '🔁', label: 'Re-ouvinte', tip: 'Volta para revisitar discos marcantes', color: '#F97316' });
    }
    return list;
  }, [reviews, favoriteGenres]);

  if (badges.length === 0) return null;

  return (
    <Box sx={{ mb: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}>
        <EmojiEventsOutlinedIcon sx={{ fontSize: 18, color: 'secondary.main' }} />
        <Typography variant="subtitle2" fontWeight={800}>
          Conquistas ({badges.length})
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {badges.map((b) => (
          <Tooltip key={b.id} title={b.tip} arrow>
            <Chip
              size="small"
              label={`${b.icon} ${b.label}`}
              sx={{
                fontWeight: 700,
                bgcolor: alpha(b.color, 0.12),
                color: b.color,
                border: '1px solid',
                borderColor: alpha(b.color, 0.35),
              }}
            />
          </Tooltip>
        ))}
      </Box>
    </Box>
  );
}
