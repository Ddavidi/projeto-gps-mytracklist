import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Container,
  Box,
  Typography,
  Button,
  Grid,
  Paper,
  Chip,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Avatar,
  alpha,
} from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import ShuffleRoundedIcon from '@mui/icons-material/ShuffleRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CardGiftcardRoundedIcon from '@mui/icons-material/CardGiftcardRounded';
import AlbumIcon from '@mui/icons-material/Album';
import { getMyClubs, createClub, joinClubByCode } from '../services/clubs';

const CLUB_MODES = [
  {
    id: 'rotation',
    title: 'Ordem de Relógio (Rodízio)',
    short: 'Rodízio',
    icon: ScheduleRoundedIcon,
    desc: 'Cada semana é a vez de um membro escolher na ordem. Quem não escolher antes da sua vez é pulado automaticamente para a semana não atrasar.',
  },
  {
    id: 'secret_draw',
    title: 'Sorteio Secreto',
    short: 'Sorteio Secreto',
    icon: LockOutlinedIcon,
    desc: 'Todos escolhem um álbum em segredo. Quando todos estiverem prontos, sorteamos uma pessoa aleatoriamente — sem repetir álbuns já sorteados.',
  },
  {
    id: 'random_album',
    title: 'Álbum Aleatório',
    short: 'Aleatório',
    icon: ShuffleRoundedIcon,
    desc: 'Toda semana o clube sorteia literalmente qualquer álbum aleatório do Spotify (inédito no grupo) para todos ouvirem e avaliarem juntos.',
  },
  {
    id: 'secret_santa',
    title: 'Amigo Oculto da Música',
    short: 'Amigo Oculto',
    icon: CardGiftcardRoundedIcon,
    desc: 'Cada pessoa tira um amigo secreto, presenteia um álbum que ele ainda não avaliou, ouve no escuro (com opção de chutar quem deu) e revela tudo no prazo!',
  },
];

const MODE_LABELS = Object.fromEntries(CLUB_MODES.map((m) => [m.id, m.short]));

export default function ClubsPage() {
  const navigate = useNavigate();
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState('rotation');
  const [creating, setCreating] = useState(false);

  const [joinOpen, setJoinOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);

  const loadClubs = async () => {
    try {
      setLoading(true);
      setError('');
      const list = await getMyClubs();
      setClubs(list);
    } catch {
      setError('Falha ao carregar seus clubes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClubs();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const res = await createClub({ name, description, mode });
      setCreateOpen(false);
      setName('');
      setDescription('');
      navigate(`/clubs/${res.clubId}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível criar o clube.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setJoining(true);
    setError('');
    try {
      const res = await joinClubByCode(inviteCode);
      setJoinOpen(false);
      setInviteCode('');
      navigate(`/clubs/${res.clubId}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Código inválido.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }} className="mtl-reveal">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, flexDirection: { xs: 'column', sm: 'row' }, gap: 2, mb: 4 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 0.5 }}>
            <GroupsRoundedIcon color="primary" fontSize="large" />
            <Typography variant="h3" sx={{ fontSize: { xs: '1.8rem', md: '2.3rem' }, fontWeight: 800 }}>
              Clube do Álbum
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            Ouça um álbum por semana com seus amigos ou faça um Amigo Oculto Musical para trocar discos surpresa.
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          <Button variant="outlined" startIcon={<KeyRoundedIcon />} onClick={() => setJoinOpen(true)} sx={{ borderRadius: 2.5, textTransform: 'none', fontWeight: 700 }}>
            Entrar com código
          </Button>
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateOpen(true)} sx={{ borderRadius: 2.5, textTransform: 'none', fontWeight: 700 }}>
            Criar clube
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : clubs.length === 0 ? (
        <Paper sx={{ p: { xs: 3, sm: 5 }, borderRadius: 4, textAlign: 'center' }}>
          <GroupsRoundedIcon color="primary" sx={{ fontSize: 52, mb: 1.5, opacity: 0.8 }} />
          <Typography variant="h5" fontWeight={800} gutterBottom>
            Você ainda não participa de nenhum clube
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '48ch', mx: 'auto', mb: 3 }}>
            Crie um Clube do Álbum com seus amigos no modo Rodízio, Sorteio Secreto, Álbum Aleatório ou Amigo Oculto — ou entre usando o código de convite de alguém.
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateOpen(true)}>
              Criar meu primeiro clube
            </Button>
            <Button variant="outlined" startIcon={<KeyRoundedIcon />} onClick={() => setJoinOpen(true)}>
              Entrar com código
            </Button>
          </Box>
        </Paper>
      ) : (
        <Grid container spacing={2.5}>
          {clubs.map((club) => (
            <Grid size={{ xs: 12, sm: 6, md: 4 }} key={club.id}>
              <Paper
                component={Link}
                to={`/clubs/${club.id}`}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  p: 2.5,
                  borderRadius: 3.5,
                  textDecoration: 'none',
                  color: 'inherit',
                  border: '1px solid',
                  borderColor: 'divider',
                  transition: 'border-color 0.2s ease, transform 0.2s ease',
                  '&:hover': { borderColor: 'primary.main', transform: 'translateY(-2px)' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <Chip
                    size="small"
                    label={MODE_LABELS[club.mode] || club.mode}
                    color={club.mode === 'secret_santa' ? 'secondary' : 'primary'}
                    variant="outlined"
                    sx={{ fontWeight: 700 }}
                  />
                  <Typography variant="caption" color="text.secondary" className="mtl-mono">
                    {club.members_count} {Number(club.members_count) === 1 ? 'membro' : 'membros'}
                  </Typography>
                </Box>

                <Typography variant="h6" fontWeight={800} gutterBottom noWrap>
                  {club.name}
                </Typography>
                {club.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {club.description}
                  </Typography>
                )}

                <Box sx={{ mt: 'auto', pt: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  {club.mode === 'secret_santa' ? (
                    <>
                      <Avatar variant="rounded" sx={{ width: 42, height: 42, bgcolor: (t) => alpha(t.palette.secondary.main, 0.14), color: 'secondary.main' }}>
                        <CardGiftcardRoundedIcon fontSize="small" />
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {club.secret_santa_status === 'picking'
                            ? 'Escolhendo presentes'
                            : club.secret_santa_status === 'listening'
                              ? 'Ouvindo e avaliando'
                              : club.secret_santa_status === 'revealed'
                                ? 'Revelado!'
                                : 'Pronto para sortear'}
                        </Typography>
                        <Typography variant="body2" fontWeight={700} noWrap>
                          {club.secret_santa_title || 'Abrir Amigo Oculto'}
                        </Typography>
                      </Box>
                    </>
                  ) : (
                    <>
                      <Avatar variant="rounded" src={club.current_album_image} sx={{ width: 42, height: 42, bgcolor: 'action.hover' }}>
                        <AlbumIcon fontSize="small" />
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {club.current_week ? `Semana #${club.current_week}` : 'Nenhuma semana iniciada'}
                        </Typography>
                        <Typography variant="body2" fontWeight={700} noWrap>
                          {club.current_album_name || 'Clique para iniciar'}
                        </Typography>
                      </Box>
                    </>
                  )}
                </Box>
              </Paper>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Dialog: Criar Clube */}
      <Dialog open={createOpen} onClose={() => !creating && setCreateOpen(false)} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleCreate}>
          <DialogTitle sx={{ fontWeight: 800 }}>Criar Clube do Álbum</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              required
              label="Nome do clube"
              placeholder="Ex.: Clube do Vinil, Sextou no Álbum..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              margin="normal"
              autoFocus
            />
            <TextField
              fullWidth
              label="Descrição (opcional)"
              placeholder="Regras ou vibe do grupo..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              margin="normal"
              multiline
              rows={2}
            />

            <Typography variant="subtitle2" fontWeight={800} sx={{ mt: 2.5, mb: 1.25 }}>
              Qual tipo de clube você quer criar?
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {CLUB_MODES.map((m) => {
                const Icon = m.icon;
                const selected = mode === m.id;
                return (
                  <Paper
                    key={m.id}
                    elevation={0}
                    onClick={() => setMode(m.id)}
                    sx={{
                      p: 1.75,
                      borderRadius: 2.5,
                      cursor: 'pointer',
                      border: '2px solid',
                      borderColor: selected ? 'primary.main' : 'divider',
                      bgcolor: (theme) => (selected ? alpha(theme.palette.primary.main, 0.08) : 'transparent'),
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.4 }}>
                      <Icon fontSize="small" color={selected ? 'primary' : 'action'} />
                      <Typography variant="subtitle2" fontWeight={800}>
                        {m.title}
                      </Typography>
                    </Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.45 }}>
                      {m.desc}
                    </Typography>
                  </Paper>
                );
              })}
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setCreateOpen(false)} disabled={creating}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={creating || name.trim().length < 2}>
              {creating ? 'Criando...' : 'Criar clube'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Dialog: Entrar com Código */}
      <Dialog open={joinOpen} onClose={() => !joining && setJoinOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleJoin}>
          <DialogTitle sx={{ fontWeight: 800 }}>Entrar em um clube</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Cole o código de convite compartilhado pelo criador do clube.
            </Typography>
            <TextField
              fullWidth
              required
              autoFocus
              label="Código do clube"
              placeholder="Ex.: A1B2C3D4"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              inputProps={{ className: 'mtl-mono', style: { letterSpacing: '3px', fontWeight: 700 } }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setJoinOpen(false)} disabled={joining}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={joining || !inviteCode.trim()}>
              {joining ? 'Entrando...' : 'Entrar'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Container>
  );
}
