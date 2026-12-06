import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import useScrollHighlight from '../hooks/useScrollHighlight';
import {
  Container,
  Box,
  Typography,
  Paper,
  Grid,
  Button,
  Chip,
  Avatar,
  CircularProgress,
  Alert,
  TextField,
  Divider,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  ListItemButton,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  LinearProgress,
  alpha,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CasinoRoundedIcon from '@mui/icons-material/CasinoRounded';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import StarIcon from '@mui/icons-material/Star';
import SearchIcon from '@mui/icons-material/Search';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import AlbumIcon from '@mui/icons-material/Album';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import SendIcon from '@mui/icons-material/Send';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import PersonRemoveOutlinedIcon from '@mui/icons-material/PersonRemoveOutlined';
import {
  getClubDetails,
  updateClub,
  reorderClubMembers,
  addClubMember,
  removeClubMember,
  leaveClub,
  submitClubPick,
  advanceClubRound,
  getRoundMessages,
  addRoundMessage,
} from '../services/clubs';
import { searchMulti } from '../services/spotify';
import { getRatingColor } from '../utils/ratingColor';
import { formatDate, formatDateTime } from '../utils/date';
import { hapticSuccess } from '../utils/haptics';
import { shareClubWeekCard } from '../utils/clubShareCard';
import RichTextMentions from '../components/RichTextMentions';
import MentionTextField from '../components/MentionTextField';
import SecretSantaPanel from '../components/SecretSantaPanel';

const MODE_INFO = {
  random_album: { label: 'Álbum Aleatório', hint: 'Toda semana o sistema sorteia um álbum inédito do Spotify para o grupo.' },
  rotation: { label: 'Ordem de Relógio', hint: 'Cada semana é a vez de um membro. Escolha seu álbum antes da sua vez para não ser pulado!' },
  secret_draw: { label: 'Sorteio Secreto', hint: 'Todos escolhem um álbum em segredo. Ninguém vê a escolha dos outros até o sorteio!' },
  secret_santa: { label: 'Amigo Oculto', hint: 'Cada pessoa tira um amigo secreto, presenteia um álbum inédito e tudo é revelado no final!' },
};

export default function ClubDetailsPage() {
  const { id } = useParams();
  // ?message=ID (vindo de uma menção): rola até a mensagem da discussão e destaca.
  const [searchParams] = useSearchParams();
  const highlightMessageId = searchParams.get('message');
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busyAdvance, setBusyAdvance] = useState(false);

  // Busca de álbum para escolha do membro
  const [albumQuery, setAlbumQuery] = useState('');
  const [albumResults, setAlbumResults] = useState([]);
  const [searchingAlbum, setSearchingAlbum] = useState(false);
  const [savingPick, setSavingPick] = useState(false);

  // Convite por @username
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviting, setInviting] = useState(false);

  // Discussão da semana
  const [messages, setMessages] = useState([]);
  const messageHighlightOn = useScrollHighlight(
    highlightMessageId ? `club-msg-${highlightMessageId}` : null,
    messages.length > 0
  );
  const [newMessage, setNewMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Edição do clube (dono)
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', description: '', mode: 'rotation' });
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getClubDetails(id);
      setData(res);
      if (res?.currentRound?.id) {
        getRoundMessages(id, res.currentRound.id).then(setMessages).catch(() => setMessages([]));
      } else {
        setMessages([]);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível carregar o clube.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleCopyCode = () => {
    if (!data?.club?.invite_code) return;
    const webOrigin = (import.meta.env.VITE_WEB_APP_URL || window.location.origin).replace(/\/+$/, '');
    const inviteUrl = `${webOrigin}/clubs/join/${data.club.invite_code}`;
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setInfo(`Link de convite copiado! Quem abrir entra direto no clube (código ${data.club.invite_code}).`);
  };

  const handleSearchAlbum = async (e) => {
    e.preventDefault();
    if (!albumQuery.trim()) return;
    setSearchingAlbum(true);
    setError('');
    try {
      const res = await searchMulti(albumQuery.trim());
      setAlbumResults((res.albums || []).slice(0, 6));
    } catch {
      setError('Falha ao pesquisar álbuns no Spotify.');
    } finally {
      setSearchingAlbum(false);
    }
  };

  const handleSelectPick = async (album) => {
    setSavingPick(true);
    setError('');
    setInfo('');
    try {
      await submitClubPick(id, {
        albumId: album.id,
        albumName: album.name,
        albumArtist: album.artist || '',
        albumImageUrl: album.imageUrl || '',
      });
      hapticSuccess();
      setAlbumQuery('');
      setAlbumResults([]);
      setInfo(
        data?.club?.mode === 'secret_draw'
          ? `"${album.name}" salvo em segredo! Os outros membros só verão que você já escolheu.`
          : `"${album.name}" salvo na sua fila para quando chegar sua vez!`
      );
      await loadDetails();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível salvar este álbum.');
    } finally {
      setSavingPick(false);
    }
  };

  const handleAdvanceRound = async () => {
    setBusyAdvance(true);
    setError('');
    setInfo('');
    try {
      const res = await advanceClubRound(id);
      hapticSuccess();
      const skippedMsg =
        res.skippedUsernames?.length > 0
          ? ` (pulou ${res.skippedUsernames.map((u) => `@${u}`).join(', ')} por não ter escolhido a tempo)`
          : '';
      setInfo(`Semana #${res.weekNumber} iniciada com "${res.album?.albumName}"!${skippedMsg}`);
      await loadDetails();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível iniciar a próxima semana.');
    } finally {
      setBusyAdvance(false);
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!inviteUsername.trim()) return;
    setInviting(true);
    setError('');
    setInfo('');
    try {
      await addClubMember(id, inviteUsername.replace(/^@/, '').trim());
      setInviteUsername('');
      setInfo('Amigo adicionado ao clube!');
      await loadDetails();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível adicionar este usuário.');
    } finally {
      setInviting(false);
    }
  };

  const handleLeave = async () => {
    if (!window.confirm('Deseja sair deste Clube do Álbum?')) return;
    try {
      await leaveClub(id);
      navigate('/clubs');
    } catch {
      setError('Falha ao sair do clube.');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !data?.currentRound?.id) return;
    setSendingMsg(true);
    try {
      await addRoundMessage(id, data.currentRound.id, newMessage.trim());
      setNewMessage('');
      const updated = await getRoundMessages(id, data.currentRound.id);
      setMessages(updated);
    } catch {
      setError('Falha ao enviar mensagem.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleMoveMember = async (index, direction) => {
    if (!data?.members) return;
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= data.members.length) return;
    const list = [...data.members];
    const [moved] = list.splice(index, 1);
    list.splice(nextIdx, 0, moved);
    try {
      await reorderClubMembers(id, list.map((m) => m.user_id));
      await loadDetails();
    } catch {
      setError('Falha ao reordenar fila do relógio.');
    }
  };

  const handleRemoveMember = async (member) => {
    if (!window.confirm(`Remover @${member.username} do clube?`)) return;
    try {
      await removeClubMember(id, member.user_id);
      await loadDetails();
    } catch (err) {
      setError(err.response?.data?.error || 'Falha ao remover membro.');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      await updateClub(id, editForm);
      setEditOpen(false);
      setInfo('Configurações do clube atualizadas!');
      await loadDetails();
    } catch (err) {
      setError(err.response?.data?.error || 'Falha ao atualizar clube.');
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!data?.club) {
    return (
      <Container maxWidth="md" sx={{ py: 5 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{error || 'Clube não encontrado.'}</Alert>
        <Button component={Link} to="/clubs" startIcon={<ArrowBackIcon />}>Voltar aos clubes</Button>
      </Container>
    );
  }

  const { club, members, myPick, currentRound, history } = data;
  const isSecretSanta = club.mode === 'secret_santa';
  const modeMeta = MODE_INFO[club.mode] || MODE_INFO.rotation;
  const readyCount = members.filter((m) => m.has_pick).length;

  const membersCard = (
    <Paper sx={{ p: 3, borderRadius: 4 }}>
      <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
        Membros ({members.length})
      </Typography>
      <List disablePadding>
        {members.map((m, idx) => (
          <ListItem
            key={m.user_id}
            disableGutters
            sx={{ py: 0.75 }}
            secondaryAction={
              club.is_owner ? (
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  {club.mode === 'rotation' && (
                    <>
                      <IconButton size="small" disabled={idx === 0} onClick={() => handleMoveMember(idx, -1)} aria-label="Subir na ordem">
                        <ArrowUpwardIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                      <IconButton size="small" disabled={idx === members.length - 1} onClick={() => handleMoveMember(idx, 1)} aria-label="Descer na ordem">
                        <ArrowDownwardIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </>
                  )}
                  {m.role !== 'owner' && (
                    <IconButton size="small" color="error" onClick={() => handleRemoveMember(m)} aria-label={`Remover ${m.username}`}>
                      <PersonRemoveOutlinedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  )}
                </Box>
              ) : null
            }
          >
            <ListItemAvatar>
              <Avatar component={Link} to={`/user/${m.username}`} src={m.avatar_url} sx={{ width: 36, height: 36 }}>
                {m.username?.charAt(0).toUpperCase()}
              </Avatar>
            </ListItemAvatar>
            <ListItemText
              primary={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                  <Typography component={Link} to={`/user/${m.username}`} variant="body2" fontWeight={700} sx={{ color: 'text.primary', textDecoration: 'none' }}>
                    {club.mode === 'rotation' ? `${idx + 1}. ` : ''}@{m.username}
                  </Typography>
                  {!isSecretSanta && m.is_next_turn && (
                    <Chip size="small" color="primary" label="Próxima vez" sx={{ height: 18, fontSize: '0.65rem', fontWeight: 800 }} />
                  )}
                </Box>
              }
              secondary={
                isSecretSanta || club.mode === 'random_album'
                  ? m.name || ''
                  : m.has_pick
                    ? 'Álbum escolhido ✓'
                    : 'Aguardando escolha'
              }
            />
          </ListItem>
        ))}
      </List>

      <Divider sx={{ my: 2 }} />
      <Box component="form" onSubmit={handleInviteMember} sx={{ display: 'flex', gap: 1 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Adicionar amigo (@usuario)"
          value={inviteUsername}
          onChange={(e) => setInviteUsername(e.target.value)}
        />
        <Button type="submit" variant="outlined" size="small" disabled={inviting || !inviteUsername.trim()} startIcon={<PersonAddAlt1OutlinedIcon />} sx={{ textTransform: 'none', flexShrink: 0 }}>
          Convidar
        </Button>
      </Box>
    </Paper>
  );

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2.5, md: 5 } }} className="mtl-reveal">
      <Button component={Link} to="/clubs" startIcon={<ArrowBackIcon />} sx={{ mb: 2, textTransform: 'none' }}>
        Todos os clubes
      </Button>

      {/* Cabeçalho do Clube */}
      <Paper sx={{ p: { xs: 2.5, sm: 3.5 }, borderRadius: 4, mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' }, flexDirection: { xs: 'column', md: 'row' }, gap: 2 }}>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.75 }}>
              <Chip size="small" color={isSecretSanta ? 'secondary' : 'primary'} label={modeMeta.label} sx={{ fontWeight: 700 }} />
              <Chip
                size="small"
                variant="outlined"
                label={`Código: ${club.invite_code}`}
                onClick={handleCopyCode}
                deleteIcon={<ContentCopyIcon fontSize="small" />}
                onDelete={handleCopyCode}
                className="mtl-mono"
              />
            </Box>
            <Typography variant="h4" fontWeight={800}>
              {club.name}
            </Typography>
            {club.description && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {club.description}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {modeMeta.hint}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {!isSecretSanta && (
              <Button
                variant="contained"
                startIcon={<CasinoRoundedIcon />}
                onClick={handleAdvanceRound}
                disabled={busyAdvance}
                sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
              >
                {busyAdvance
                  ? 'Sorteando...'
                  : currentRound
                    ? 'Iniciar próxima semana'
                    : 'Iniciar semana #1'}
              </Button>
            )}
            {club.is_owner && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<EditOutlinedIcon fontSize="small" />}
                onClick={() => {
                  setEditForm({ name: club.name, description: club.description || '', mode: club.mode });
                  setEditOpen(true);
                }}
                sx={{ borderRadius: 2.5, textTransform: 'none' }}
              >
                Editar
              </Button>
            )}
            <Button variant="outlined" color="error" size="small" onClick={handleLeave} sx={{ borderRadius: 2.5, textTransform: 'none' }}>
              Sair
            </Button>
          </Box>
        </Box>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2.5 }}>{error}</Alert>}
      {info && <Alert severity="success" sx={{ mb: 2.5 }}>{info}</Alert>}

      {isSecretSanta ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <SecretSantaPanel clubId={id} members={members} />
          {membersCard}
        </Box>
      ) : (
      <Grid container spacing={3}>
        {/* Coluna Principal: Álbum da Semana + Comparativo */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper sx={{ p: { xs: 2.5, sm: 3.5 }, borderRadius: 4, mb: 3 }}>
            {currentRound ? (
              <>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                  <Typography variant="overline" fontWeight={800} color="primary">
                    ÁLBUM DA SEMANA #{currentRound.week_number}
                  </Typography>
                  {currentRound.is_expired ? (
                    <Chip size="small" color="warning" label="Semana encerrada — pronta para sortear" />
                  ) : (
                    <Chip size="small" variant="outlined" label={`Até ${formatDate(new Date(currentRound.ends_at))}`} />
                  )}
                </Box>

                <Box sx={{ display: 'flex', gap: 2.5, flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'center', sm: 'flex-start' }, mb: 3 }}>
                  <Avatar
                    variant="rounded"
                    src={currentRound.album_image_url}
                    alt={currentRound.album_name}
                    sx={{ width: 140, height: 140, borderRadius: 3, boxShadow: 3 }}
                  >
                    <AlbumIcon sx={{ fontSize: 48 }} />
                  </Avatar>

                  <Box sx={{ flex: 1, textAlign: { xs: 'center', sm: 'left' } }}>
                    <Typography variant="h5" fontWeight={800} gutterBottom>
                      {currentRound.album_name}
                    </Typography>
                    <Typography variant="subtitle1" color="text.secondary" gutterBottom>
                      {currentRound.album_artist}
                    </Typography>

                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: { xs: 'center', sm: 'flex-start' }, my: 1.5 }}>
                      {currentRound.picked_by_username ? (
                        <Chip size="small" label={`Escolhido por @${currentRound.picked_by_username}`} variant="outlined" />
                      ) : (
                        <Chip size="small" label="Sorteio Aleatório" variant="outlined" />
                      )}
                      {currentRound.average_rating !== null && (
                        <Chip
                          size="small"
                          icon={<StarIcon sx={{ fontSize: 15, color: `${getRatingColor(currentRound.average_rating)} !important` }} />}
                          label={`Média do clube: ${currentRound.average_rating}/10`}
                          sx={{ fontWeight: 800, color: getRatingColor(currentRound.average_rating) }}
                        />
                      )}
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: { xs: 'center', sm: 'flex-start' }, mt: 1 }}>
                      <Button
                        component={Link}
                        to={`/album/${currentRound.album_id}`}
                        variant="contained"
                        sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
                      >
                        Ouvir e avaliar este álbum
                      </Button>
                      <Button
                        variant="outlined"
                        startIcon={<ShareOutlinedIcon fontSize="small" />}
                        onClick={() =>
                          shareClubWeekCard({
                            clubName: club.name,
                            weekNumber: currentRound.week_number,
                            albumName: currentRound.album_name,
                            albumArtist: currentRound.album_artist,
                            albumImageUrl: currentRound.album_image_url,
                            averageRating: currentRound.average_rating,
                            memberReviews: currentRound.member_reviews || [],
                          })
                        }
                        sx={{ borderRadius: 2.5, fontWeight: 700, textTransform: 'none' }}
                      >
                        Compartilhar Resumo
                      </Button>
                    </Box>
                  </Box>
                </Box>

                <Divider sx={{ my: 2.5 }} />

                {currentRound.member_progress?.length > 0 && (
                  <>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                      <Typography variant="subtitle1" fontWeight={800}>
                        Progresso no álbum
                      </Typography>
                      {currentRound.total_tracks > 0 && (
                        <Typography variant="caption" color="text.secondary" className="mtl-mono">
                          {currentRound.total_tracks} {currentRound.total_tracks === 1 ? 'faixa' : 'faixas'}
                        </Typography>
                      )}
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2.5 }}>
                      {currentRound.member_progress.map((mp) => (
                        <Box key={mp.user_id}>
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5, gap: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                              <Avatar
                                component={Link}
                                to={`/user/${mp.username}`}
                                src={mp.avatar_url}
                                sx={{ width: 24, height: 24, fontSize: '0.7rem' }}
                              >
                                {mp.username?.charAt(0).toUpperCase()}
                              </Avatar>
                              <Typography
                                component={Link}
                                to={`/user/${mp.username}`}
                                variant="body2"
                                fontWeight={700}
                                noWrap
                                sx={{ color: 'text.primary', textDecoration: 'none' }}
                              >
                                @{mp.username}
                              </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                              {mp.total_tracks > 0 && (
                                <Typography variant="caption" color="text.secondary" className="mtl-mono">
                                  {mp.rated_tracks}/{mp.total_tracks}
                                </Typography>
                              )}
                              <Chip
                                size="small"
                                label={`${mp.percent}%`}
                                color={mp.percent === 100 ? 'success' : mp.percent > 0 ? 'primary' : 'default'}
                                variant={mp.percent === 100 ? 'filled' : 'outlined'}
                                className="mtl-mono"
                                sx={{ height: 20, fontSize: '0.7rem', fontWeight: 800, minWidth: 46 }}
                              />
                            </Box>
                          </Box>
                          <LinearProgress
                            variant="determinate"
                            value={mp.percent}
                            color={mp.percent === 100 ? 'success' : 'primary'}
                            sx={{
                              height: 6,
                              borderRadius: 999,
                              bgcolor: (theme) => alpha(theme.palette.text.primary, 0.08),
                            }}
                          />
                        </Box>
                      ))}
                    </Box>
                    <Divider sx={{ my: 2.5 }} />
                  </>
                )}

                <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>
                  Notas do grupo ({currentRound.member_reviews?.length || 0}/{members.length})
                </Typography>
                {currentRound.member_reviews?.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    Ninguém do clube avaliou este álbum ainda. Seja o primeiro!
                  </Typography>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {currentRound.member_reviews.map((rev) => {
                      const c = getRatingColor(rev.rating);
                      return (
                        <Paper
                          key={rev.id}
                          elevation={0}
                          sx={{
                            p: 1.75,
                            borderRadius: 2.5,
                            border: '1px solid',
                            borderColor: 'divider',
                            bgcolor: (theme) => alpha(theme.palette.text.primary, 0.02),
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: rev.review_text ? 1 : 0 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                              <Avatar component={Link} to={`/user/${rev.username}`} src={rev.avatar_url} sx={{ width: 32, height: 32 }}>
                                {rev.username?.charAt(0).toUpperCase()}
                              </Avatar>
                              <Typography component={Link} to={`/user/${rev.username}`} variant="subtitle2" fontWeight={700} sx={{ color: 'text.primary', textDecoration: 'none' }}>
                                @{rev.username}
                              </Typography>
                            </Box>
                            <Chip
                              size="small"
                              label={`${rev.rating}/10`}
                              className="mtl-mono"
                              sx={{ fontWeight: 800, color: c, bgcolor: alpha(c, 0.14), border: '1px solid', borderColor: alpha(c, 0.4) }}
                            />
                          </Box>
                          {rev.review_text && (
                            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line' }}>
                              {rev.review_text}
                            </Typography>
                          )}
                        </Paper>
                      );
                    })}
                  </Box>
                )}

                <Divider sx={{ my: 3 }} />

                {/* Discussão da Semana */}
                <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>
                  Discussão da semana ({messages.length})
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, mb: 2, maxHeight: 280, overflowY: 'auto' }}>
                  {messages.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      Nenhuma mensagem ainda. Comente suas faixas favoritas do disco com o grupo!
                    </Typography>
                  ) : (
                    messages.map((msg) => (
                      <Box key={msg.id} id={`club-msg-${msg.id}`} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                        <Avatar src={msg.avatar_url} sx={{ width: 28, height: 28, fontSize: '0.75rem', mt: 0.25 }}>
                          {msg.username?.charAt(0).toUpperCase()}
                        </Avatar>
                        <Box
                          sx={{
                            flex: 1,
                            bgcolor: (theme) =>
                              messageHighlightOn && String(msg.id) === String(highlightMessageId)
                                ? alpha(theme.palette.primary.main, 0.16)
                                : alpha(theme.palette.text.primary, 0.04),
                            outline: messageHighlightOn && String(msg.id) === String(highlightMessageId) ? '1px solid' : 'none',
                            outlineColor: 'primary.main',
                            transition: 'background-color .6s ease',
                            px: 1.5,
                            py: 1,
                            borderRadius: 2.5,
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Typography component={Link} to={`/user/${msg.username}`} variant="caption" fontWeight={700} sx={{ color: 'text.primary', textDecoration: 'none' }}>
                              @{msg.username}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }}>
                              {formatDateTime(msg.created_at)}
                            </Typography>
                          </Box>
                          <Typography variant="body2" sx={{ mt: 0.25 }}>
                            <RichTextMentions text={msg.content} />
                          </Typography>
                        </Box>
                      </Box>
                    ))
                  )}
                </Box>
                <Box component="form" onSubmit={handleSendMessage} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <MentionTextField
                    fullWidth
                    size="small"
                    placeholder="Fale sobre o álbum da semana... (digite @ para mencionar)"
                    value={newMessage}
                    onChange={setNewMessage}
                  />
                  <IconButton type="submit" color="primary" disabled={sendingMsg || !newMessage.trim()}>
                    <SendIcon fontSize="small" />
                  </IconButton>
                </Box>
              </>
            ) : (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <AlbumIcon sx={{ fontSize: 52, color: 'text.disabled', mb: 1 }} />
                <Typography variant="h6" fontWeight={800} gutterBottom>
                  Pronto para a Semana #1!
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {club.mode === 'random_album'
                    ? 'Clique em "Iniciar semana #1" para sortear o primeiro álbum aleatório.'
                    : club.mode === 'secret_draw'
                      ? `Todos os membros precisam escolher seu álbum secreto (${readyCount}/${members.length} prontos) antes de sortear.`
                      : 'Escolha seu álbum ao lado e clique em "Iniciar semana #1"!'}
                </Typography>
              </Box>
            )}
          </Paper>

          {/* Histórico das Semanas Anteriores */}
          {history.length > 0 && (
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
                Semanas anteriores ({history.length})
              </Typography>
              <List disablePadding>
                {history.map((h) => (
                  <ListItemButton key={h.id} component={Link} to={`/album/${h.album_id}`} sx={{ borderRadius: 2 }}>
                    <ListItemAvatar>
                      <Avatar variant="rounded" src={h.album_image_url} />
                    </ListItemAvatar>
                    <ListItemText
                      primary={`Semana #${h.week_number} — ${h.album_name}`}
                      secondary={`${h.album_artist}${h.picked_by_username ? ` • por @${h.picked_by_username}` : ' • Aleatório'}`}
                    />
                  </ListItemButton>
                ))}
              </List>
            </Paper>
          )}
        </Grid>

        {/* Coluna Lateral: Sua Escolha + Membros & Ordem */}
        <Grid size={{ xs: 12, md: 5 }}>
          {club.mode !== 'random_album' && (
            <Paper sx={{ p: 3, borderRadius: 4, mb: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                {club.mode === 'secret_draw' ? <LockOutlinedIcon color="primary" fontSize="small" /> : <ScheduleRoundedIcon color="primary" fontSize="small" />}
                <Typography variant="h6" fontWeight={800}>
                  {club.mode === 'secret_draw' ? 'Sua escolha secreta' : 'Seu álbum na fila'}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
                {club.mode === 'secret_draw'
                  ? 'Somente você vê este álbum. Se ele for sorteado (ou já tiver saído antes), você precisará escolher um novo.'
                  : 'Deixe um álbum pronto antes de chegar a sua vez no relógio para não ser pulado!'}
              </Typography>

              {myPick && (
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.5,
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
                  <Avatar variant="rounded" src={myPick.album_image_url} sx={{ width: 48, height: 48 }} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" fontWeight={700} noWrap>{myPick.album_name}</Typography>
                    <Typography variant="caption" color="text.secondary" noWrap display="block">{myPick.album_artist}</Typography>
                  </Box>
                  <CheckCircleIcon color="primary" fontSize="small" />
                </Paper>
              )}

              <Box component="form" onSubmit={handleSearchAlbum} sx={{ display: 'flex', gap: 1 }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder={myPick ? 'Trocar álbum escolhido...' : 'Buscar álbum no Spotify...'}
                  value={albumQuery}
                  onChange={(e) => setAlbumQuery(e.target.value)}
                />
                <IconButton type="submit" color="primary" disabled={searchingAlbum}>
                  {searchingAlbum ? <CircularProgress size={18} /> : <SearchIcon />}
                </IconButton>
              </Box>

              {albumResults.length > 0 && (
                <List dense sx={{ mt: 1, maxHeight: 260, overflowY: 'auto' }}>
                  {albumResults.map((alb) => (
                    <ListItemButton key={alb.id} disabled={savingPick} onClick={() => handleSelectPick(alb)} sx={{ borderRadius: 2 }}>
                      <ListItemAvatar>
                        <Avatar variant="rounded" src={alb.imageUrl} sx={{ width: 38, height: 38 }} />
                      </ListItemAvatar>
                      <ListItemText
                        primary={alb.name}
                        secondary={alb.artist}
                        primaryTypographyProps={{ variant: 'body2', fontWeight: 600, noWrap: true }}
                        secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                      />
                    </ListItemButton>
                  ))}
                </List>
              )}
            </Paper>
          )}

          {/* Membros & Status */}
          {membersCard}
        </Grid>
      </Grid>
      )}

      {/* Dialog: Editar Clube (Dono) */}
      <Dialog open={editOpen} onClose={() => !savingEdit && setEditOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveEdit}>
          <DialogTitle sx={{ fontWeight: 800 }}>Editar Clube</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              required
              label="Nome do clube"
              value={editForm.name}
              onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              margin="normal"
            />
            <TextField
              fullWidth
              label="Descrição"
              multiline
              rows={2}
              value={editForm.description}
              onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              margin="normal"
            />
            <TextField
              fullWidth
              select
              label="Modo de escolha"
              value={editForm.mode}
              onChange={(e) => setEditForm((f) => ({ ...f, mode: e.target.value }))}
              margin="normal"
            >
              <MenuItem value="rotation">Ordem de Relógio (Rodízio)</MenuItem>
              <MenuItem value="secret_draw">Sorteio Secreto</MenuItem>
              <MenuItem value="random_album">Álbum Aleatório</MenuItem>
              <MenuItem value="secret_santa">Amigo Oculto da Música</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setEditOpen(false)} disabled={savingEdit}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={savingEdit || editForm.name.trim().length < 2}>
              {savingEdit ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Container>
  );
}
