import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Paper,
  Typography,
  Button,
  Chip,
  Avatar,
  Alert,
  CircularProgress,
  TextField,
  IconButton,
  List,
  ListItemButton,
  ListItemAvatar,
  ListItemText,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Switch,
  MenuItem,
  Divider,
  Grid,
  alpha,
} from '@mui/material';
import CardGiftcardRoundedIcon from '@mui/icons-material/CardGiftcardRounded';
import SearchIcon from '@mui/icons-material/Search';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import AlbumIcon from '@mui/icons-material/Album';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import {
  getSecretSanta,
  startSecretSanta,
  updateSecretSanta,
  pickSecretSantaAlbum,
  submitSecretSantaGuess,
  revealSecretSanta,
} from '../services/clubs';
import { searchMulti } from '../services/spotify';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/date';
import { getRatingColor } from '../utils/ratingColor';
import { hapticSuccess } from '../utils/haptics';

export default function SecretSantaPanel({ clubId, members = [] }) {
  const { user } = useAuth();
  const currentUserId = user?.id || user?.userId;

  const [santa, setSanta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Modal de iniciar Amigo Oculto
  const [startOpen, setStartOpen] = useState(false);
  const [title, setTitle] = useState('Amigo Oculto Musical');
  const [durationDays, setDurationDays] = useState(7);
  const [allowGuesses, setAllowGuesses] = useState(true);
  const [starting, setStarting] = useState(false);

  // Modal de editar Amigo Oculto
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editRevealDate, setEditRevealDate] = useState('');
  const [editAllowGuesses, setEditAllowGuesses] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Escolha do álbum presente
  const [albumQuery, setAlbumQuery] = useState('');
  const [albumResults, setAlbumResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [giftNote, setGiftNote] = useState('');
  const [savingPick, setSavingPick] = useState(false);

  // Chute de quem recomendou
  const [guessUserId, setGuessUserId] = useState('');
  const [savingGuess, setSavingGuess] = useState(false);
  const [revealing, setRevealing] = useState(false);

  const loadSanta = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getSecretSanta(clubId);
      setSanta(res?.secretSanta || null);
      setGiftNote(res?.secretSanta?.myAssignment?.gift_note || '');
      setGuessUserId(
        res?.secretSanta?.myGift?.guessed_giver_id
          ? String(res.secretSanta.myGift.guessed_giver_id)
          : ''
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Falha ao carregar Amigo Oculto.');
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    loadSanta();
  }, [loadSanta]);

  const handleStart = async (e) => {
    e.preventDefault();
    setStarting(true);
    setError('');
    setInfo('');
    try {
      await startSecretSanta(clubId, { title, durationDays: Number(durationDays), allowGuesses });
      hapticSuccess();
      setStartOpen(false);
      setInfo('Sorteio do Amigo Oculto realizado! Veja quem você tirou e escolha o álbum presente.');
      await loadSanta();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível iniciar o Amigo Oculto.');
    } finally {
      setStarting(false);
    }
  };

  const handleSearchAlbum = async (e) => {
    e.preventDefault();
    if (!albumQuery.trim()) return;
    setSearching(true);
    try {
      const res = await searchMulti(albumQuery.trim());
      setAlbumResults((res.albums || []).slice(0, 6));
    } catch {
      setError('Falha ao buscar álbuns no Spotify.');
    } finally {
      setSearching(false);
    }
  };

  const handlePickGift = async (album) => {
    setSavingPick(true);
    setError('');
    setInfo('');
    try {
      const res = await pickSecretSantaAlbum(clubId, {
        albumId: album.id,
        albumName: album.name,
        albumArtist: album.artist || '',
        albumImageUrl: album.imageUrl || '',
        giftNote,
      });
      hapticSuccess();
      setAlbumQuery('');
      setAlbumResults([]);
      setInfo(
        res.startedListening
          ? 'Todos escolheram! Os álbuns secretos já foram liberados para ouvir e avaliar!'
          : `Presente "${album.name}" salvo! Aguardando o restante do grupo escolher.`
      );
      await loadSanta();
    } catch (err) {
      setError(err.response?.data?.error || 'Falha ao salvar escolha.');
    } finally {
      setSavingPick(false);
    }
  };

  const handleSaveNoteOnly = async (e) => {
    e?.preventDefault?.();
    const assignment = santa?.myAssignment;
    if (!assignment?.album_id) {
      setError('Escolha um álbum primeiro para salvar o recado junto com o presente.');
      return;
    }
    setSavingPick(true);
    setError('');
    setInfo('');
    try {
      await pickSecretSantaAlbum(clubId, {
        albumId: assignment.album_id,
        albumName: assignment.album_name,
        albumArtist: assignment.album_artist || '',
        albumImageUrl: assignment.album_image_url || '',
        giftNote,
      });
      hapticSuccess();
      setInfo(giftNote.trim() ? 'Recado anônimo salvo com sucesso!' : 'Recado removido.');
      await loadSanta();
    } catch (err) {
      setError(err.response?.data?.error || 'Falha ao salvar recado.');
    } finally {
      setSavingPick(false);
    }
  };

  const handleSaveGuess = async () => {
    if (!guessUserId) return;
    setSavingGuess(true);
    setError('');
    setInfo('');
    try {
      await submitSecretSantaGuess(clubId, Number(guessUserId));
      hapticSuccess();
      setInfo('Chute registrado! Você descobrirá se acertou na revelação final.');
      await loadSanta();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível registrar o chute.');
    } finally {
      setSavingGuess(false);
    }
  };

  const handleOpenEdit = () => {
    if (!santa) return;
    setEditTitle(santa.title || 'Amigo Oculto Musical');
    const d = new Date(santa.reveal_at || Date.now());
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    setEditRevealDate(`${yyyy}-${mm}-${dd}`);
    setEditAllowGuesses(Boolean(santa.allow_guesses));
    setEditOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    setError('');
    setInfo('');
    try {
      let revealAt;
      if (editRevealDate) {
        const parsed = new Date(`${editRevealDate}T23:59:59`);
        if (!isNaN(parsed.getTime())) revealAt = parsed.getTime();
      }
      await updateSecretSanta(clubId, {
        title: editTitle,
        revealAt,
        allowGuesses: editAllowGuesses,
      });
      hapticSuccess();
      setEditOpen(false);
      setInfo('Configurações do Amigo Oculto atualizadas!');
      await loadSanta();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível editar o Amigo Oculto.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReveal = async () => {
    if (!window.confirm('Deseja revelar agora quem recomendou cada álbum e todas as notas?')) return;
    setRevealing(true);
    setError('');
    try {
      await revealSecretSanta(clubId);
      hapticSuccess();
      await loadSanta();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível revelar agora.');
    } finally {
      setRevealing(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      {error && <Alert severity="error" sx={{ mb: 2.5 }}>{error}</Alert>}
      {info && <Alert severity="success" sx={{ mb: 2.5 }}>{info}</Alert>}

      {!santa ? (
        <Paper sx={{ p: { xs: 3, sm: 5 }, borderRadius: 4, textAlign: 'center' }}>
          <CardGiftcardRoundedIcon color="primary" sx={{ fontSize: 54, mb: 1.5 }} />
          <Typography variant="h5" fontWeight={800} gutterBottom>
            Amigo Oculto da Música
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '54ch', mx: 'auto', mb: 3 }}>
            Cada membro tira um amigo secreto e escolhe um álbum especial para ele ouvir. Depois de ouvir e avaliar, vocês podem tentar adivinhar quem deu qual álbum antes da grande revelação!
          </Typography>
          <Button
            variant="contained"
            size="large"
            startIcon={<CardGiftcardRoundedIcon />}
            onClick={() => setStartOpen(true)}
            disabled={members.length < 2}
            sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
          >
            {members.length < 2 ? 'Convide pelo menos 1 amigo para começar' : 'Sortear Amigo Oculto'}
          </Button>
        </Paper>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Cabeçalho da Edição */}
          <Paper sx={{ p: 3, borderRadius: 4 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.75 }}>
                  <Chip
                    size="small"
                    color={santa.status === 'revealed' ? 'success' : santa.status === 'listening' ? 'primary' : 'warning'}
                    label={
                      santa.status === 'picking'
                        ? 'Etapa 1: Escolhendo presentes'
                        : santa.status === 'listening'
                          ? 'Etapa 2: Ouvindo e avaliando'
                          : 'Revelado!'
                    }
                    sx={{ fontWeight: 800 }}
                  />
                  {santa.allow_guesses && <Chip size="small" variant="outlined" label="Com chutes de detetive" />}
                  {santa.status !== 'revealed' && (
                    <Chip size="small" variant="outlined" label={`Revelação: ${formatDate(new Date(santa.reveal_at))}`} />
                  )}
                </Box>
                <Typography variant="h5" fontWeight={800}>{santa.title}</Typography>
              </Box>

              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {santa.is_owner && santa.status !== 'revealed' && (
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<EditOutlinedIcon fontSize="small" />}
                    onClick={handleOpenEdit}
                    sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
                  >
                    Editar Amigo Oculto
                  </Button>
                )}
                {santa.status === 'listening' && (santa.is_owner || Date.now() >= santa.reveal_at) && (
                  <Button
                    variant="contained"
                    color="secondary"
                    startIcon={<VisibilityOutlinedIcon />}
                    onClick={handleReveal}
                    disabled={revealing}
                    sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
                  >
                    {revealing ? 'Revelando...' : 'Revelar Amigo Oculto'}
                  </Button>
                )}
                {santa.status === 'revealed' && (
                  <Button
                    variant="contained"
                    startIcon={<CardGiftcardRoundedIcon />}
                    onClick={() => setStartOpen(true)}
                    sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
                  >
                    Nova edição
                  </Button>
                )}
              </Box>
            </Box>
          </Paper>

          {/* ETAPA 1: ESCOLHENDO PRESENTES */}
          {santa.status === 'picking' && santa.myAssignment && (
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, md: 7 }}>
                <Paper sx={{ p: 3, borderRadius: 4 }}>
                  <Typography variant="overline" color="primary" fontWeight={800}>
                    SEU AMIGO SECRETO
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, my: 2 }}>
                    <Avatar
                      component={Link}
                      to={`/user/${santa.myAssignment.receiver_username}`}
                      src={santa.myAssignment.receiver_avatar}
                      sx={{ width: 58, height: 58, bgcolor: 'primary.main', fontWeight: 800 }}
                    >
                      {santa.myAssignment.receiver_username?.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box>
                      <Typography variant="h6" fontWeight={800}>
                        Você tirou @{santa.myAssignment.receiver_username}!
                      </Typography>
                      <Button component={Link} to={`/user/${santa.myAssignment.receiver_username}`} size="small" sx={{ p: 0, textTransform: 'none' }}>
                        Ver perfil e gostos musicais →
                      </Button>
                    </Box>
                  </Box>

                  {santa.myAssignment.album_id && (
                    <Paper
                      elevation={0}
                      sx={{
                        p: 1.75,
                        mb: 2,
                        borderRadius: 2.5,
                        border: '1px solid',
                        borderColor: 'primary.main',
                        bgcolor: (theme) => alpha(theme.palette.primary.main, 0.06),
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                      }}
                    >
                      <Avatar variant="rounded" src={santa.myAssignment.album_image_url} sx={{ width: 52, height: 52 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={700} noWrap>{santa.myAssignment.album_name}</Typography>
                        <Typography variant="caption" color="text.secondary" noWrap display="block">{santa.myAssignment.album_artist}</Typography>
                        {santa.myAssignment.gift_note && (
                          <Typography variant="caption" color="primary" display="block" sx={{ mt: 0.25 }}>
                            Recado salvo: “{santa.myAssignment.gift_note}”
                          </Typography>
                        )}
                      </Box>
                      <CheckCircleIcon color="primary" />
                    </Paper>
                  )}

                  <Box
                    component="form"
                    onSubmit={handleSaveNoteOnly}
                    sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mb: 2 }}
                  >
                    <TextField
                      fullWidth
                      size="small"
                      label="Recado ou dica anônima (opcional)"
                      placeholder="Ex.: Pensei em você na faixa 3!"
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      inputProps={{ maxLength: 240 }}
                      helperText={
                        santa.myAssignment.album_id
                          ? 'Clique em "Salvar recado" para atualizar o bilhete do seu presente.'
                          : 'Se escrever agora, o recado será salvo automaticamente quando você escolher o álbum abaixo.'
                      }
                    />
                    {santa.myAssignment.album_id && (
                      <Button
                        type="submit"
                        variant="contained"
                        size="small"
                        disabled={
                          savingPick ||
                          giftNote.trim() === (santa.myAssignment.gift_note || '').trim()
                        }
                        sx={{
                          mt: 0.25,
                          height: 38,
                          borderRadius: 2,
                          fontWeight: 700,
                          textTransform: 'none',
                          flexShrink: 0,
                        }}
                      >
                        {savingPick ? 'Salvando...' : 'Salvar recado'}
                      </Button>
                    )}
                  </Box>

                  <Box component="form" onSubmit={handleSearchAlbum} sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                      fullWidth
                      size="small"
                      placeholder={santa.myAssignment.album_id ? 'Trocar álbum escolhido...' : 'Buscar álbum presente no Spotify...'}
                      value={albumQuery}
                      onChange={(e) => setAlbumQuery(e.target.value)}
                    />
                    <IconButton type="submit" color="primary" disabled={searching}>
                      {searching ? <CircularProgress size={18} /> : <SearchIcon />}
                    </IconButton>
                  </Box>

                  {albumResults.length > 0 && (
                    <List dense sx={{ mt: 1, maxHeight: 260, overflowY: 'auto' }}>
                      {albumResults.map((alb) => {
                        const alreadyReviewed = (santa.myAssignment.receiver_reviewed_album_ids || []).includes(alb.id);
                        return (
                          <ListItemButton
                            key={alb.id}
                            disabled={savingPick || alreadyReviewed}
                            onClick={() => handlePickGift(alb)}
                            sx={{ borderRadius: 2, opacity: alreadyReviewed ? 0.6 : 1 }}
                          >
                            <ListItemAvatar>
                              <Avatar variant="rounded" src={alb.imageUrl} sx={{ width: 40, height: 40 }} />
                            </ListItemAvatar>
                            <ListItemText
                              primary={alb.name}
                              secondary={alb.artist}
                              primaryTypographyProps={{ variant: 'body2', fontWeight: 600, noWrap: true }}
                              secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                            />
                            {alreadyReviewed && (
                              <Chip
                                size="small"
                                label="Já avaliado"
                                color="warning"
                                variant="outlined"
                                sx={{ ml: 1, height: 22, fontSize: '0.7rem', fontWeight: 700, flexShrink: 0 }}
                              />
                            )}
                          </ListItemButton>
                        );
                      })}
                    </List>
                  )}
                </Paper>
              </Grid>

              <Grid size={{ xs: 12, md: 5 }}>
                <Paper sx={{ p: 3, borderRadius: 4 }}>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>
                    Progresso ({santa.participants.filter((p) => p.has_picked).length}/{santa.participants.length} escolheram)
                  </Typography>
                  <List dense disablePadding>
                    {santa.participants.map((p) => (
                      <ListItemButton key={p.user_id} component={Link} to={`/user/${p.username}`} sx={{ borderRadius: 2 }}>
                        <ListItemAvatar>
                          <Avatar src={p.avatar_url} sx={{ width: 32, height: 32 }}>{p.username?.charAt(0).toUpperCase()}</Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={`@${p.username}`}
                          secondary={p.has_picked ? 'Presente escolhido ✓' : 'Ainda escolhendo...'}
                        />
                      </ListItemButton>
                    ))}
                  </List>
                </Paper>
              </Grid>
            </Grid>
          )}

          {/* ETAPA 2: OUVINDO, AVALIANDO E CHUTANDO */}
          {santa.status === 'listening' && santa.myGift && (
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, md: 7 }}>
                <Paper sx={{ p: 3, borderRadius: 4 }}>
                  <Typography variant="overline" color="primary" fontWeight={800}>
                    SEU PRESENTE SECRETO
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 2.5, flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'center', sm: 'flex-start' }, my: 2 }}>
                    <Avatar variant="rounded" src={santa.myGift.album_image_url} sx={{ width: 136, height: 136, borderRadius: 3 }}>
                      <AlbumIcon sx={{ fontSize: 48 }} />
                    </Avatar>
                    <Box sx={{ flex: 1, textAlign: { xs: 'center', sm: 'left' } }}>
                      <Typography variant="h5" fontWeight={800}>{santa.myGift.album_name}</Typography>
                      <Typography variant="subtitle1" color="text.secondary" gutterBottom>{santa.myGift.album_artist}</Typography>
                      {santa.myGift.gift_note && (
                        <Paper elevation={0} sx={{ p: 1.5, my: 1.5, borderRadius: 2, bgcolor: (t) => alpha(t.palette.primary.main, 0.08) }}>
                          <Typography variant="caption" color="text.secondary" display="block">Recado anônimo:</Typography>
                          <Typography variant="body2" fontWeight={600}>“{santa.myGift.gift_note}”</Typography>
                        </Paper>
                      )}
                      <Button
                        component={Link}
                        to={`/album/${santa.myGift.album_id}`}
                        variant="contained"
                        sx={{ mt: 1, borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
                      >
                        {santa.myGift.my_review ? `Avaliado (${santa.myGift.my_review.rating}/10) — Ver álbum` : 'Ouvir e avaliar este álbum'}
                      </Button>
                    </Box>
                  </Box>

                  {santa.allow_guesses && (
                    <>
                      <Divider sx={{ my: 2.5 }} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                        <HelpOutlineRoundedIcon color="secondary" fontSize="small" />
                        <Typography variant="subtitle1" fontWeight={800}>
                          Quem recomendou este álbum para você?
                        </Typography>
                      </Box>
                      {!santa.myGift.my_review ? (
                        <Typography variant="body2" color="text.secondary">
                          Avalie o álbum acima primeiro para liberar o seu chute!
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center', mt: 1.5 }}>
                          <TextField
                            select
                            size="small"
                            label="Seu palpite"
                            value={guessUserId}
                            onChange={(e) => setGuessUserId(e.target.value)}
                            sx={{ minWidth: 220 }}
                          >
                            {santa.participants
                              .filter((p) => Number(p.user_id) !== Number(currentUserId))
                              .map((p) => (
                                <MenuItem key={p.user_id} value={String(p.user_id)}>
                                  @{p.username}
                                </MenuItem>
                              ))}
                          </TextField>
                          <Button
                            variant="contained"
                            color="secondary"
                            onClick={handleSaveGuess}
                            disabled={savingGuess || !guessUserId}
                            sx={{ borderRadius: 2, fontWeight: 700, textTransform: 'none' }}
                          >
                            {savingGuess ? 'Salvando...' : santa.myGift.guessed_username ? 'Atualizar chute' : 'Confirmar chute'}
                          </Button>
                        </Box>
                      )}
                    </>
                  )}
                </Paper>
              </Grid>

              <Grid size={{ xs: 12, md: 5 }}>
                <Paper sx={{ p: 3, borderRadius: 4 }}>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>
                    Status do grupo
                  </Typography>
                  <List dense disablePadding>
                    {santa.participants.map((p) => (
                      <ListItemButton key={p.user_id} component={Link} to={`/user/${p.username}`} sx={{ borderRadius: 2 }}>
                        <ListItemAvatar>
                          <Avatar src={p.avatar_url} sx={{ width: 32, height: 32 }}>{p.username?.charAt(0).toUpperCase()}</Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={`@${p.username}`}
                          secondary={
                            p.has_reviewed
                              ? santa.allow_guesses && p.has_guessed
                                ? 'Avaliou e chutou ✓'
                                : 'Já avaliou ✓'
                              : 'Ouvindo...'
                          }
                        />
                      </ListItemButton>
                    ))}
                  </List>
                </Paper>
              </Grid>
            </Grid>
          )}

          {/* ETAPA 3: REVELAÇÃO FINAL */}
          {santa.status === 'revealed' && santa.revealedPairs && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {santa.awards && (santa.awards.bestCurator || santa.awards.bestDetectives?.length > 0) && (
                <Grid container spacing={2}>
                  {santa.awards.bestCurator && (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Paper sx={{ p: 2.5, borderRadius: 3.5, border: '1px solid', borderColor: alpha('#F5C518', 0.45), bgcolor: alpha('#F5C518', 0.08) }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                          <EmojiEventsOutlinedIcon sx={{ color: '#F5C518' }} />
                          <Typography variant="subtitle2" fontWeight={800}>Melhor Curador</Typography>
                        </Box>
                        <Typography variant="body2">
                          <strong>@{santa.awards.bestCurator.giver_username}</strong> presenteou com <strong>{santa.awards.bestCurator.album_name}</strong> e ganhou <strong>{santa.awards.bestCurator.rating}/10</strong>!
                        </Typography>
                      </Paper>
                    </Grid>
                  )}
                  {santa.allow_guesses && santa.awards.bestDetectives?.length > 0 && (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Paper sx={{ p: 2.5, borderRadius: 3.5, border: '1px solid', borderColor: 'primary.main', bgcolor: (t) => alpha(t.palette.primary.main, 0.08) }}>
                        <Typography variant="subtitle2" fontWeight={800} gutterBottom>🕵️ Detetives que acertaram</Typography>
                        <Typography variant="body2">
                          {santa.awards.bestDetectives.map((u) => `@${u}`).join(', ')}
                        </Typography>
                      </Paper>
                    </Grid>
                  )}
                </Grid>
              )}

              <Paper sx={{ p: 3, borderRadius: 4 }}>
                <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
                  Quem presenteou quem
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
                  {santa.revealedPairs.map((pair) => {
                    const scoreColor = pair.rating !== null ? getRatingColor(pair.rating) : null;
                    return (
                      <Paper
                        key={`${pair.giver_id}-${pair.receiver_id}`}
                        elevation={0}
                        sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: (t) => alpha(t.palette.text.primary, 0.02) }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                          <Avatar
                            component={Link}
                            to={`/album/${pair.album_id}`}
                            variant="rounded"
                            src={pair.album_image_url}
                            sx={{ width: 52, height: 52 }}
                          />
                          <Box sx={{ flex: 1, minWidth: 180 }}>
                            <Typography variant="body2">
                              <strong>@{pair.giver_username}</strong> → <strong>@{pair.receiver_username}</strong>
                            </Typography>
                            <Typography component={Link} to={`/album/${pair.album_id}`} variant="subtitle2" fontWeight={800} sx={{ color: 'primary.main', textDecoration: 'none' }}>
                              {pair.album_name}
                            </Typography>
                            {pair.gift_note && (
                              <Typography variant="caption" color="text.secondary" display="block">
                                “{pair.gift_note}”
                              </Typography>
                            )}
                          </Box>
                          <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
                            {pair.rating !== null ? (
                              <Chip
                                size="small"
                                label={`${pair.rating}/10`}
                                className="mtl-mono"
                                sx={{ fontWeight: 800, color: scoreColor, bgcolor: alpha(scoreColor, 0.14) }}
                              />
                            ) : (
                              <Chip size="small" label="Sem nota" variant="outlined" />
                            )}
                            {santa.allow_guesses && pair.guessed_username && (
                              <Chip
                                size="small"
                                color={pair.guess_correct ? 'success' : 'default'}
                                label={pair.guess_correct ? 'Acertou o chute!' : `Chutou @${pair.guessed_username}`}
                              />
                            )}
                          </Box>
                        </Box>
                      </Paper>
                    );
                  })}
                </Box>
              </Paper>
            </Box>
          )}
        </Box>
      )}

      {/* Dialog: Configurar e Iniciar Amigo Oculto */}
      <Dialog open={startOpen} onClose={() => !starting && setStartOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleStart}>
          <DialogTitle sx={{ fontWeight: 800 }}>Iniciar Amigo Oculto</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              required
              label="Nome da edição"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              margin="normal"
            />
            <TextField
              fullWidth
              select
              label="Prazo até a revelação"
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              margin="normal"
            >
              <MenuItem value={3}>3 dias</MenuItem>
              <MenuItem value={5}>5 dias</MenuItem>
              <MenuItem value={7}>7 dias (1 semana)</MenuItem>
              <MenuItem value={14}>14 dias (2 semanas)</MenuItem>
            </TextField>
            <FormControlLabel
              control={<Switch checked={allowGuesses} onChange={(e) => setAllowGuesses(e.target.checked)} color="primary" />}
              label="Permitir chutar quem escolheu o álbum (após avaliar)"
              sx={{ mt: 1 }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setStartOpen(false)} disabled={starting}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={starting}>
              {starting ? 'Sorteando...' : 'Sortear agora'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Dialog: Editar Amigo Oculto */}
      <Dialog open={editOpen} onClose={() => !savingEdit && setEditOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveEdit}>
          <DialogTitle sx={{ fontWeight: 800 }}>Editar Amigo Oculto</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              required
              label="Nome da edição"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              margin="normal"
            />
            <TextField
              fullWidth
              type="date"
              label="Data da revelação"
              value={editRevealDate}
              onChange={(e) => setEditRevealDate(e.target.value)}
              margin="normal"
              InputLabelProps={{ shrink: true }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={editAllowGuesses}
                  onChange={(e) => setEditAllowGuesses(e.target.checked)}
                  color="primary"
                />
              }
              label="Permitir chutar quem escolheu o álbum (após avaliar)"
              sx={{ mt: 1 }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEditOpen(false)} disabled={savingEdit}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={savingEdit || !editTitle.trim()}>
              {savingEdit ? 'Salvando...' : 'Salvar alterações'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
