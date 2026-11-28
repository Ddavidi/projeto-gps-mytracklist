import React, { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Button,
  IconButton,
  Typography,
  CircularProgress,
  Snackbar,
  Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';
import IosShareIcon from '@mui/icons-material/IosShare';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { getWrappedSlides, renderWrappedSlide } from '../../utils/wrappedCards';
import { loadImage, canvasToBlob, shareImage, downloadBlob } from '../../utils/shareCard';

/**
 * Retrospectiva do ano em cartões de story: passa de um para outro e compartilha o que quiser.
 */
export default function WrappedShareModal({ open, onClose, wrapped, avatarUrl }) {
  const canvasRef = useRef(null);
  const slides = getWrappedSlides(wrapped);
  const [index, setIndex] = useState(0);
  const [assets, setAssets] = useState(null);
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const slide = slides[Math.min(index, slides.length - 1)];

  useEffect(() => {
    if (!open || !wrapped) return undefined;
    let cancelled = false;
    setIndex(0);
    setAssets(null);
    Promise.all([
      loadImage(avatarUrl),
      Promise.all((wrapped.topAlbums || []).slice(0, 4).map((a) => loadImage(a.item_image_url))),
    ]).then(([avatarImg, covers]) => {
      if (!cancelled) setAssets({ avatarImg, covers });
    });
    return () => {
      cancelled = true;
    };
  }, [open, wrapped, avatarUrl]);

  useEffect(() => {
    if (!open || !assets || !slide || !canvasRef.current) return undefined;
    let cancelled = false;
    setRendering(true);
    renderWrappedSlide(canvasRef.current, slide.id, { wrapped, ...assets }).finally(() => {
      if (!cancelled) setRendering(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, assets, slide, wrapped]);

  const ready = Boolean(assets) && !rendering && Boolean(slide);
  const fileName = `mytracklist-retrospectiva-${wrapped?.year}-${index + 1}.png`;

  const run = async (action) => {
    setBusy(true);
    try {
      const blob = await canvasToBlob(canvasRef.current);
      if (!blob) throw new Error('sem imagem');
      if (action === 'download') {
        downloadBlob(blob, fileName);
        setToast({ severity: 'success', text: 'Imagem baixada.' });
      } else {
        const res = await shareImage(blob, {
          fileName,
          title: `Minha retrospectiva ${wrapped.year} no MyTrackList`,
          text: `Minha retrospectiva ${wrapped.year} no MyTrackList`,
        });
        if (res === 'downloaded') setToast({ severity: 'info', text: 'Imagem baixada. Agora é só postar nos stories.' });
      }
    } catch {
      setToast({ severity: 'error', text: 'Não foi possível gerar a imagem.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
          <Typography variant="h6" component="span">Retrospectiva {wrapped?.year}</Typography>
          <IconButton size="small" onClick={onClose} aria-label="Fechar">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%', justifyContent: 'center' }}>
            <IconButton aria-label="Cartão anterior" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
              <ChevronLeftIcon />
            </IconButton>
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                maxWidth: 220,
                aspectRatio: '9 / 16',
                borderRadius: 2.5,
                overflow: 'hidden',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: '#0B0E11',
              }}
            >
              <canvas
                ref={canvasRef}
                aria-label={slide ? `Cartão: ${slide.title}` : 'Cartão'}
                style={{ width: '100%', height: '100%', display: 'block', opacity: assets ? 1 : 0 }}
              />
              {!ready && (
                <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                  <CircularProgress size={28} />
                </Box>
              )}
            </Box>
            <IconButton
              aria-label="Próximo cartão"
              onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
              disabled={index >= slides.length - 1}
            >
              <ChevronRightIcon />
            </IconButton>
          </Box>
          <Box sx={{ display: 'flex', gap: 0.75 }} aria-hidden>
            {slides.map((s, i) => (
              <Box
                key={s.id}
                onClick={() => setIndex(i)}
                sx={{
                  width: i === index ? 22 : 8,
                  height: 8,
                  borderRadius: 99,
                  bgcolor: i === index ? 'primary.main' : 'action.disabled',
                  transition: 'width .2s',
                  cursor: 'pointer',
                }}
              />
            ))}
          </Box>
          <Typography variant="caption" color="text.secondary">
            {slide ? `${index + 1} de ${slides.length} · ${slide.title}` : ''}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => run('download')} disabled={!ready || busy}>
            Baixar
          </Button>
          <Button variant="contained" startIcon={<IosShareIcon />} onClick={() => run('share')} disabled={!ready || busy}>
            Compartilhar
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={Boolean(toast)} autoHideDuration={3500} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} variant="filled">{toast.text}</Alert> : undefined}
      </Snackbar>
    </>
  );
}
