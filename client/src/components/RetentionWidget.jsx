import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Paper,
  TextField,
  Typography,
  alpha,
} from '@mui/material';
import LocalFireDepartmentRoundedIcon from '@mui/icons-material/LocalFireDepartmentRounded';
import FlagRoundedIcon from '@mui/icons-material/FlagRounded';
import { getProgress, setYearlyGoal } from '../services/retention';
import { streakMessage } from '../utils/retention';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Painel da página inicial: sequência de dias avaliando + meta do ano. */
export default function RetentionWidget() {
  const [progress, setProgress] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    getProgress().then(setProgress).catch(() => setProgress(null));
  }, []);

  if (!progress?.success) return null;
  const { streak, goal } = progress;
  const pct = goal.target ? Math.min(100, Math.round((goal.count / goal.target) * 100)) : 0;

  const saveGoal = async () => {
    setError('');
    const value = draft.trim() === '' ? null : Number(draft);
    try {
      const res = await setYearlyGoal(value);
      setProgress((p) => ({ ...p, goal: { ...p.goal, target: res.target } }));
      setEditing(false);
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível salvar a meta.');
    }
  };

  const card = {
    p: 2,
    borderRadius: 3,
    border: '1px solid',
    borderColor: 'divider',
    display: 'flex',
    gap: 1.5,
    alignItems: 'center',
    minWidth: 0,
  };

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mb: 4 }}>
      <Paper elevation={0} sx={card} aria-label="Sequência de dias avaliando">
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: 2,
            flex: 'none',
            display: 'grid',
            placeItems: 'center',
            bgcolor: alpha('#F97316', streak.current > 0 ? 0.18 : 0.08),
            color: streak.current > 0 ? '#F97316' : 'text.disabled',
          }}
        >
          <LocalFireDepartmentRoundedIcon />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" className="mtl-mono" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
            {plural(streak.current, 'dia', 'dias')} seguidos
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            {streakMessage(streak)} {streak.best > streak.current ? `Recorde: ${plural(streak.best, 'dia', 'dias')}.` : ''}
          </Typography>
        </Box>
      </Paper>

      <Paper elevation={0} sx={card} aria-label="Meta do ano">
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: 2,
            flex: 'none',
            display: 'grid',
            placeItems: 'center',
            bgcolor: (t) => alpha(t.palette.primary.main, 0.14),
            color: 'primary.main',
          }}
        >
          <FlagRoundedIcon />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {goal.target ? (
            <>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                <Typography variant="h6" className="mtl-mono" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                  {goal.count}/{goal.target}
                </Typography>
                <Button size="small" onClick={() => { setDraft(String(goal.target)); setEditing(true); }} sx={{ textTransform: 'none', minWidth: 0 }}>
                  Editar
                </Button>
              </Box>
              <LinearProgress variant="determinate" value={pct} sx={{ height: 6, borderRadius: 99, my: 0.5 }} aria-label={`Meta ${pct}%`} />
              <Typography variant="caption" color="text.secondary">
                {goal.count >= goal.target ? `Meta de ${goal.year} batida!` : `Meta de ${goal.year}: faltam ${goal.target - goal.count}.`}
              </Typography>
            </>
          ) : (
            <>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {plural(goal.count, 'avaliação', 'avaliações')} em {goal.year}
              </Typography>
              <Button size="small" onClick={() => { setDraft('50'); setEditing(true); }} sx={{ textTransform: 'none', p: 0, minWidth: 0 }}>
                Definir uma meta para o ano
              </Button>
            </>
          )}
        </Box>
      </Paper>

      <Dialog open={editing} onClose={() => setEditing(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Meta de {goal.year}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Quantas avaliações você quer fazer este ano? Deixe vazio para remover a meta.
          </Typography>
          <TextField
            id="yearly-goal"
            autoFocus
            fullWidth
            type="number"
            label="Avaliações no ano"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            inputProps={{ min: 1, max: 5000, inputMode: 'numeric' }}
            error={Boolean(error)}
            helperText={error || ' '}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(false)}>Cancelar</Button>
          <Button variant="contained" onClick={saveGoal}>Salvar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
