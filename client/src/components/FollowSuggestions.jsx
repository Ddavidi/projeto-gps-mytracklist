import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Box, Button, Paper, Typography } from '@mui/material';
import { followUser, getFollowSuggestions } from '../services/social';

/** Quem seguir: gosto parecido primeiro (com a % de compatibilidade), depois perfis populares. */
export default function FollowSuggestions({ limit = 6, title = 'Quem seguir' }) {
  const [items, setItems] = useState(null);
  const [status, setStatus] = useState({}); // id -> 'following' | 'requested'

  useEffect(() => {
    let alive = true;
    getFollowSuggestions(limit)
      .then((s) => alive && setItems(s))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [limit]);

  if (!items || items.length === 0) return null;

  const follow = async (id) => {
    try {
      const res = await followUser(id);
      setStatus((s) => ({ ...s, [id]: res?.status === 'requested' ? 'requested' : 'following' }));
    } catch {
      /* deixa o botão como estava */
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 3 }}>
      <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>{title}</Typography>
      <Box sx={{ display: 'grid', gap: 1.5 }}>
        {items.map((u) => (
          <Box key={u.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Avatar component={Link} to={`/user/${u.username}`} src={u.avatar_url} sx={{ width: 40, height: 40 }}>
              {(u.name || u.username || '?').charAt(0).toUpperCase()}
            </Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                component={Link}
                to={`/user/${u.username}`}
                variant="body2"
                fontWeight={700}
                noWrap
                sx={{ display: 'block', color: 'text.primary', textDecoration: 'none' }}
              >
                {u.name || u.username}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {u.reason === 'taste'
                  ? `${u.score}% compatível · ${u.common_count} em comum`
                  : 'Popular no MyTrackList'}
              </Typography>
            </Box>
            <Button
              size="small"
              variant={status[u.id] ? 'text' : 'outlined'}
              disabled={Boolean(status[u.id])}
              onClick={() => follow(u.id)}
              sx={{ textTransform: 'none', flex: 'none' }}
            >
              {status[u.id] === 'requested' ? 'Pedido enviado' : status[u.id] ? 'Seguindo' : 'Seguir'}
            </Button>
          </Box>
        ))}
      </Box>
    </Paper>
  );
}
