import React from 'react';
import { Avatar, AvatarGroup, Box, Paper, Typography, alpha } from '@mui/material';
import { getRatingMeta } from '../utils/ratingColor';
import { summarizeFriendsRatings } from '../utils/friends';

/** "Seus amigos deram 8,4" — no topo das reviews de um item. */
export default function FriendsScoreBanner({ reviews, onShowFriends }) {
  const summary = summarizeFriendsRatings(reviews);
  if (!summary) return null;
  const { color, isHighlight, glow } = getRatingMeta(summary.average);
  return (
    <Paper
      elevation={0}
      onClick={onShowFriends}
      role={onShowFriends ? 'button' : undefined}
      tabIndex={onShowFriends ? 0 : undefined}
      onKeyDown={(e) => onShowFriends && (e.key === 'Enter' || e.key === ' ') && onShowFriends()}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        p: 2,
        mb: 2.5,
        borderRadius: 3,
        border: '1px solid',
        borderColor: alpha(color, 0.35),
        bgcolor: alpha(color, 0.08),
        cursor: onShowFriends ? 'pointer' : 'default',
      }}
    >
      <Typography
        className="mtl-mono"
        sx={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1, color, ...(isHighlight && { textShadow: `0 0 14px ${glow(0.6)}` }) }}
      >
        {summary.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle2" fontWeight={700}>Nota dos seus amigos</Typography>
        <Typography variant="caption" color="text.secondary">
          Média de {summary.count} {summary.count === 1 ? 'amigo' : 'amigos'} que você segue
        </Typography>
      </Box>
      <AvatarGroup max={4} sx={{ '& .MuiAvatar-root': { width: 30, height: 30, fontSize: '0.8rem' } }}>
        {summary.faces.map((f) => (
          <Avatar key={f.id} src={f.avatar} alt={f.name}>{(f.name || '?').charAt(0).toUpperCase()}</Avatar>
        ))}
      </AvatarGroup>
    </Paper>
  );
}
