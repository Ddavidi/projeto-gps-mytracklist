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
  ToggleButtonGroup,
  ToggleButton,
  CircularProgress,
  Snackbar,
  Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';
import IosShareIcon from '@mui/icons-material/IosShare';
import LinkIcon from '@mui/icons-material/Link';
import { getAlbumDetails, getArtistDetails, getTrackDetails } from '../services/spotify';
import {
  getShareLines,
  getShareCoverUrl,
  loadImage,
  renderShareCard,
  canvasToBlob,
  shareImage,
  downloadBlob,
  shareFileName,
} from '../utils/shareCard';

const DETAIL_LOADERS = { album: getAlbumDetails, track: getTrackDetails, artist: getArtistDetails };

/**
 * Cartão de compartilhamento da nota.
 * Mostra a foto de quem compartilha (nunca o @usuário), a nota, o logo e o nome do app.
 *
 * Props:
 * - review: { item_type, item_id, item_name, item_image_url, rating }
 * - sharerAvatarUrl: foto de perfil de quem está compartilhando (pode faltar)
 * - publicUrl: link público da review (só para review pública); vai junto no texto e no "Copiar link"
 */
export default function ShareCardModal({ open, onClose, review, sharerAvatarUrl, publicUrl }) {
  const canvasRef = useRef(null);
  const [template, setTemplate] = useState('poster'); // poster | cover
  const [format, setFormat] = useState('story'); // story | square
  const [assets, setAssets] = useState(null); // { lines, coverImg, avatarImg }
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const itemType = review?.item_type || 'album';
  const rating = Number(review?.rating ?? 0);

  // 1) Ao abrir: busca artista/álbum no Spotify e carrega capa + foto.
  useEffect(() => {
    if (!open || !review) return undefined;
    let cancelled = false;
    setAssets(null);
    (async () => {
      let details = null;
      try {
        details = review.item_id ? await DETAIL_LOADERS[itemType]?.(review.item_id) : null;
      } catch {
        details = null; // sem Spotify: usa o que a review já tem
      }
      const [coverImg, avatarImg] = await Promise.all([
        loadImage(getShareCoverUrl(itemType, details, review.item_image_url)),
        loadImage(sharerAvatarUrl),
      ]);
      if (!cancelled) {
        setAssets({ lines: getShareLines(itemType, review.item_name, details), coverImg, avatarImg });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, review, itemType, sharerAvatarUrl]);

  // 2) Redesenha quando muda modelo, formato ou dados.
  useEffect(() => {
    if (!open || !assets || !canvasRef.current) return undefined;
    let cancelled = false;
    setRendering(true);
    renderShareCard(canvasRef.current, { template, format, itemType, rating, ...assets }).finally(() => {
      if (!cancelled) setRendering(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, assets, template, format, itemType, rating]);

  const ready = Boolean(assets) && !rendering;
  const fileName = shareFileName(review?.item_name);

  const getBlob = async () => {
    const blob = await canvasToBlob(canvasRef.current);
    if (!blob) throw new Error('Não foi possível gerar a imagem.');
    return blob;
  };

  const handleShare = async () => {
    setBusy(true);
    try {
      const result = await shareImage(await getBlob(), {
        fileName,
        title: `${review?.item_name} — ${rating}/10 no MyTrackList`,
        text: `Minha nota para ${review?.item_name}: ${rating}/10 no MyTrackList${publicUrl ? ` ${publicUrl}` : ''}`,
      });
      if (result === 'downloaded') setToast({ severity: 'info', text: 'Imagem baixada. Agora é só postar nos stories.' });
    } catch {
      setToast({ severity: 'error', text: 'Não foi possível compartilhar. Tente baixar a imagem.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setToast({ severity: 'success', text: 'Link copiado.' });
    } catch {
      setToast({ severity: 'info', text: publicUrl });
    }
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      downloadBlob(await getBlob(), fileName);
      setToast({ severity: 'success', text: 'Imagem baixada.' });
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
          <Typography variant="h6" component="span">Compartilhar nota</Typography>
          <IconButton size="small" onClick={onClose} aria-label="Fechar">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            fullWidth
            value={template}
            onChange={(e, val) => val && setTemplate(val)}
            color="primary"
            aria-label="Modelo do cartão"
          >
            <ToggleButton value="poster" sx={{ textTransform: 'none', fontWeight: 700 }}>Pôster</ToggleButton>
            <ToggleButton value="cover" sx={{ textTransform: 'none', fontWeight: 700 }}>Capa cheia</ToggleButton>
          </ToggleButtonGroup>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={format}
            onChange={(e, val) => val && setFormat(val)}
            aria-label="Formato da imagem"
          >
            <ToggleButton value="story" sx={{ textTransform: 'none' }}>Story 9:16</ToggleButton>
            <ToggleButton value="square" sx={{ textTransform: 'none' }}>Quadrado 1:1</ToggleButton>
          </ToggleButtonGroup>

          <Box
            sx={{
              position: 'relative',
              width: '100%',
              maxWidth: format === 'story' ? 230 : 300,
              aspectRatio: format === 'story' ? '9 / 16' : '1 / 1',
              borderRadius: 2.5,
              overflow: 'hidden',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: '#0B0E11',
            }}
          >
            <canvas
              ref={canvasRef}
              aria-label="Prévia do cartão"
              style={{ width: '100%', height: '100%', display: 'block', opacity: assets ? 1 : 0 }}
            />
            {!ready && (
              <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                <CircularProgress size={28} />
              </Box>
            )}
          </Box>
          <Typography variant="caption" color="text.secondary" textAlign="center">
            No celular, "Compartilhar" abre o Instagram, WhatsApp e outros apps.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
          {publicUrl && (
            <Button variant="text" startIcon={<LinkIcon />} onClick={handleCopyLink}>
              Copiar link
            </Button>
          )}
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleDownload} disabled={!ready || busy}>
            Baixar
          </Button>
          <Button variant="contained" startIcon={<IosShareIcon />} onClick={handleShare} disabled={!ready || busy}>
            Compartilhar
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3500}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {toast ? <Alert severity={toast.severity} variant="filled">{toast.text}</Alert> : undefined}
      </Snackbar>
    </>
  );
}
