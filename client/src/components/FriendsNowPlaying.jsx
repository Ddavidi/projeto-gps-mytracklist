import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Paper, Typography, Avatar, Chip, alpha } from '@mui/material';
import HeadphonesRoundedIcon from '@mui/icons-material/HeadphonesRounded';
import { getFriendsNowPlaying } from '../services/spotify';

export default function FriendsNowPlaying() {
  const [friends, setFriends] = useState([]);

  useEffect(() => {
    let alive = true;
    getFriendsNowPlaying()
      .then((res) => {
        if (alive) setFriends(res?.friends || []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (friends.length === 0) return null;

  return (
    <Box sx={{ mb: 4 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <HeadphonesRoundedIcon color="primary" fontSize="small" />
        <Typography variant="h6" fontWeight={800}>
          Amigos ouvindo agora
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'flex',
          gap: 1.5,
          overflowX: 'auto',
          pb: 1,
          '&::-webkit-scrollbar': { height: 6 },
        }}
      >
        {friends.map((item) => {
          const track = item.track || {};
          const target = track.id ? `/music/${track.id}` : `/user/${item.username}`;
          return (
            <Paper
              key={item.userId}
              component={Link}
              to={target}
              elevation={0}
              sx={{
                minWidth: 235,
                maxWidth: 270,
                p: 1.4,
                borderRadius: 3,
                border: '1px solid',
                borderColor: item.isPlaying ? alpha('#1DB954', 0.45) : 'divider',
                bgcolor: 'background.paper',
                textDecoration: 'none',
                color: 'inherit',
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                flexShrink: 0,
                transition: 'border-color 0.2s ease, transform 0.2s ease',
                '&:hover': { borderColor: 'primary.main', transform: 'translateY(-2px)' },
              }}
            >
              <Box sx={{ position: 'relative', flexShrink: 0 }}>
                <Avatar
                  variant="rounded"
                  src={track.imageUrl}
                  alt={track.name}
                  sx={{ width: 46, height: 46, borderRadius: 2 }}
                />
                <Avatar
                  src={item.avatar_url}
                  alt={item.username}
                  sx={{
                    width: 20,
                    height: 20,
                    fontSize: '0.65rem',
                    position: 'absolute',
                    bottom: -4,
                    right: -4,
                    border: '2px solid',
                    borderColor: 'background.paper',
                    bgcolor: 'primary.main',
                  }}
                >
                  {item.username?.charAt(0).toUpperCase()}
                </Avatar>
              </Box>

              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25 }}>
                  <Typography variant="caption" fontWeight={700} noWrap sx={{ color: 'text.secondary' }}>
                    @{item.username}
                  </Typography>
                  {item.isPlaying && (
                    <Chip
                      label="Ao vivo"
                      size="small"
                      sx={{
                        height: 16,
                        fontSize: '0.6rem',
                        fontWeight: 800,
                        bgcolor: alpha('#1DB954', 0.16),
                        color: '#1DB954',
                        '& .MuiChip-label': { px: 0.6 },
                      }}
                    />
                  )}
                </Box>
                <Typography variant="body2" fontWeight={700} noWrap>
                  {track.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap display="block">
                  {track.artist}
                </Typography>
              </Box>
            </Paper>
          );
        })}
      </Box>
    </Box>
  );
}
