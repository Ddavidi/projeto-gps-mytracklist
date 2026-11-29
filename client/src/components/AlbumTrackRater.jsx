import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import RatingInput from './RatingInput';
import api from '../services/api';
import { saveReview } from '../services/reviews';
import { getRatingMeta } from '../utils/ratingColor';

/**
 * Avaliar as faixas de um álbum em sequência: dá a nota e já vai para a próxima.
 * Faixas já avaliadas aparecem com a nota atual (e o texto da review é preservado ao mudar a nota).
 */
export default function AlbumTrackRater({ open, onClose, album, onSaved }) {
  const tracks = useMemo(() => album?.tracks || [], [album]);
  const [index, setIndex] = useState(0);
  const [existing, setExisting] = useState(null); // { [trackId]: review }
  const [ratings, setRatings] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const advanceTimer = useRef(null);

  useEffect(() => {
    if (!open || tracks.length === 0) return undefined;
    let alive = true;
    setIndex(0);
    setError('');
    setExisting(null);
    api
      .post('/reviews/batch', { items: tracks.map((t) => ({ itemType: 'track', itemId: t.id })) })
      .then((res) => {
        if (!alive) return;
        const map = {};
        (res.data || []).forEach((r) => {
          map[r.item_id] = r;
        });
        setExisting(map);
        setRatings(Object.fromEntries(Object.entries(map).map(([k, r]) => [k, Number(r.rating)])));
      })
      .catch(() => alive && setExisting({}));
    return () => {
      alive = false;
      clearTimeout(advanceTimer.current);
    };
  }, [open, tracks]);

  const done = index >= tracks.length;
  const track = tracks[Math.min(index, tracks.length - 1)];

  const rate = async (rating) => {
    if (!track) return;
    setSaving(true);
    setError('');
    const prev = existing?.[track.id];
    try {
      const res = await saveReview(
        'track',
        track.id,
        rating,
        prev ? prev.review_text ?? null : null,
        prev ? prev.id : null,
        { itemName: track.name, itemImageUrl: album.imageUrl }
      );
      setExisting((m) => ({ ...m, [track.id]: prev ? { ...prev, rating } : { id: res?.reviewId, rating, review_text: null } }));
      setRatings((r) => ({ ...r, [track.id]: rating }));
      onSaved?.();
      clearTimeout(advanceTimer.current);
      advanceTimer.current = setTimeout(() => setIndex((i) => i + 1), 450);
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível salvar a nota.');
    } finally {
      setSaving(false);
    }
  };

  const rated = tracks.filter((t) => typeof ratings[t.id] === 'number');
  const avg = rated.length ? rated.reduce((a, t) => a + ratings[t.id], 0) / rated.length : null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Typography variant="h6" component="span" noWrap>Faixa por faixa</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Fechar">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <LinearProgress variant="determinate" value={tracks.length ? (Math.min(index, tracks.length) / tracks.length) * 100 : 0} />
      <DialogContent sx={{ textAlign: 'center', minHeight: 300, display: 'grid', alignContent: 'center', gap: 1 }}>
        {!existing ? (
          <Box sx={{ display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
        ) : done ? (
          <>
            <Typography variant="overline" color="text.secondary">{album.name}</Typography>
            <Typography variant="h5" fontWeight={800}>
              {rated.length === 0 ? 'Nenhuma faixa avaliada' : `${rated.length} de ${tracks.length} faixas avaliadas`}
            </Typography>
            {avg !== null && (
              <Typography variant="body1" color="text.secondary">
                Média das faixas:{' '}
                <Box component="span" className="mtl-mono" sx={{ fontWeight: 800, color: getRatingMeta(avg).color }}>
                  {avg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                </Box>
              </Typography>
            )}
          </>
        ) : (
          <>
            <Typography variant="overline" color="text.secondary">
              Faixa {index + 1} de {tracks.length}
            </Typography>
            {album.imageUrl && (
              <Box component="img" src={album.imageUrl} alt="" sx={{ width: 120, height: 120, borderRadius: 2, mx: 'auto', objectFit: 'cover' }} />
            )}
            <Typography variant="h6" fontWeight={800} sx={{ textWrap: 'balance' }}>{track.name}</Typography>
            {track.artist && track.artist !== album.artist && (
              <Typography variant="body2" color="text.secondary">{track.artist}</Typography>
            )}
            <RatingInput key={track.id} value={ratings[track.id] ?? null} onChange={rate} readOnly={saving} />
            {error && <Typography variant="caption" color="error">{error}</Typography>}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between' }}>
        {done ? (
          <>
            <Button onClick={() => setIndex(0)}>Revisar</Button>
            <Button variant="contained" onClick={onClose}>Concluir</Button>
          </>
        ) : (
          <>
            <Button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0 || saving}>Anterior</Button>
            <Button onClick={() => setIndex((i) => i + 1)} disabled={saving || !existing}>
              {typeof ratings[track?.id] === 'number' ? 'Próxima' : 'Pular'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
