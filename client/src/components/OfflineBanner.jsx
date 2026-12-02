import React, { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import WifiOffRoundedIcon from '@mui/icons-material/WifiOffRounded';

/** Banner discreto exibido automaticamente quando o dispositivo perde conexão. */
export default function OfflineBanner() {
  const [offline, setOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <Box
      role="status"
      sx={{
        bgcolor: 'warning.main',
        color: '#111',
        px: 2,
        py: 0.75,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1,
        fontWeight: 700,
      }}
    >
      <WifiOffRoundedIcon sx={{ fontSize: 18 }} />
      <Typography variant="caption" fontWeight={700}>
        Sem conexão com a internet — exibindo dados salvos quando disponíveis.
      </Typography>
    </Box>
  );
}
