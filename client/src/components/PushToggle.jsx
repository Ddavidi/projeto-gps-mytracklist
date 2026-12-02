import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import { disablePush, enablePush, getPushState } from '../utils/push';

/** Liga/desliga as notificações push deste aparelho. Some onde push não é possível. */
export default function PushToggle() {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getPushState().then((s) => alive && setState(s)).catch(() => alive && setState('unavailable'));
    return () => {
      alive = false;
    };
  }, []);

  if (state === 'loading' || state === 'unsupported' || state === 'unavailable') return null;

  if (state === 'denied') {
    return (
      <Alert severity="info" sx={{ mb: 2 }}>
        As notificações estão bloqueadas neste aparelho. Para receber, libere nas configurações do app ou navegador.
      </Alert>
    );
  }

  const toggle = async () => {
    setBusy(true);
    try {
      setState(state === 'enabled' ? await disablePush() : await enablePush());
    } catch {
      setState(await getPushState().catch(() => 'disabled'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
      <NotificationsActiveOutlinedIcon color={state === 'enabled' ? 'primary' : 'disabled'} />
      <Typography variant="body2" sx={{ flex: 1 }}>
        {state === 'enabled' ? 'Você recebe estas notificações neste aparelho.' : 'Receba estas notificações mesmo com o app fechado.'}
      </Typography>
      <Button size="small" variant={state === 'enabled' ? 'text' : 'contained'} onClick={toggle} disabled={busy} sx={{ textTransform: 'none', flex: 'none' }}>
        {state === 'enabled' ? 'Desativar' : 'Ativar'}
      </Button>
    </Box>
  );
}
