import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Container,
  Box,
  Typography,
  Paper,
  Avatar,
  Button,
  IconButton,
  CircularProgress,
  Alert,
  Divider,
  TextField,
  InputAdornment,
  Grid,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Switch,
  alpha,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import IosShareIcon from '@mui/icons-material/IosShare';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { getListById, updateList, addItemToList, removeItemFromList, reorderListItems, toggleLikeList, exportPlaylistToSpotify, voteListItem } from '../services/lists';
import ListCollaborators from '../components/ListCollaborators';
import ThumbUpAltOutlinedIcon from '@mui/icons-material/ThumbUpAltOutlined';
import ThumbUpAltIcon from '@mui/icons-material/ThumbUpAlt';
import { searchMulti } from '../services/spotify';
import { shareTierListCard } from '../utils/tierListShare';
import { useAuth } from '../context/AuthContext';

export default function ListDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const uid = user?.id || user?.userId;

  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(null); // { externalUrl, tracksAdded }

  const handleExportToSpotify = async () => {
    if (!list || exporting) return;
    const trackIds = (list.items || []).filter((i) => i.item_type === 'track').map((i) => i.item_id);
    if (trackIds.length === 0) {
      setError('Adicione pelo menos uma música antes de exportar para o Spotify.');
      return;
    }
    setExporting(true);
    setError('');
    setExportSuccess(null);
    try {
      const res = await exportPlaylistToSpotify({
        name: list.title,
        description: list.description || 'Criada no MyTrackList',
        isPublic: list.is_public,
        trackIds,
      });
      setExportSuccess(res);
    } catch (err) {
      setError(err.response?.data?.error || 'Conecte sua conta Spotify em Configurações para exportar playlists.');
    } finally {
      setExporting(false);
    }
  };

  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editRanked, setEditRanked] = useState(true);
  const [editPublic, setEditPublic] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const openEditDialog = () => {
    if (!list) return;
    setEditTitle(list.title || '');
    setEditDescription(list.description || '');
    setEditRanked(Boolean(list.is_ranked));
    setEditPublic(Boolean(list.is_public));
    setEditOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim() || !list) return;
    setSavingEdit(true);
    try {
      await updateList(list.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        isRanked: editRanked,
        isPublic: editPublic,
      });
      setEditOpen(false);
      loadList();
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao atualizar lista.');
    } finally {
      setSavingEdit(false);
    }
  };

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getListById(id);
      setList(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível carregar esta lista.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleToggleLike = async () => {
    if (!isAuthenticated || !list) return;
    const res = await toggleLikeList(list.id);
    setList((prev) => ({
      ...prev,
      is_liked: res.liked,
      likes_count: prev.likes_count + (res.liked ? 1 : -1),
    }));
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await searchMulti(query.trim());
      const targetType = list?.list_type === 'playlist' ? 'track' : (list?.list_type || 'album');
      let filtered = [];
      if (targetType === 'album') {
        filtered = (res.albums || []).slice(0, 6).map((a) => ({ itemId: a.id, itemType: 'album', itemName: a.name, itemArtist: a.artist, itemImageUrl: a.imageUrl }));
      } else if (targetType === 'track') {
        filtered = (res.tracks || []).slice(0, 6).map((t) => ({ itemId: t.id, itemType: 'track', itemName: t.name, itemArtist: t.artist, itemImageUrl: t.imageUrl }));
      } else if (targetType === 'artist') {
        filtered = (res.artists || []).slice(0, 6).map((ar) => ({ itemId: ar.id, itemType: 'artist', itemName: ar.name, itemArtist: ar.genres?.slice(0, 2).join(', ') || 'Artista', itemImageUrl: ar.imageUrl }));
      }
      setSearchResults(filtered);
    } finally {
      setSearching(false);
    }
  };

  const handleAddItem = async (item) => {
    try {
      await addItemToList(list.id, item);
      setSearchResults([]);
      setQuery('');
      loadList();
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao adicionar item.');
    }
  };

  const [dragState, setDragState] = useState({ draggedIdx: null, overIdx: null });

  const handleDragStart = (e, idx) => {
    if (!canReorder) return;
    setDragState({ draggedIdx: idx, overIdx: idx });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (e, idx) => {
    e.preventDefault();
    if (!canReorder || dragState.draggedIdx === null) return;
    if (dragState.overIdx !== idx) {
      setDragState((prev) => ({ ...prev, overIdx: idx }));
    }
  };

  const handleDragEnd = async () => {
    const { draggedIdx, overIdx } = dragState;
    setDragState({ draggedIdx: null, overIdx: null });

    if (!canReorder || draggedIdx === null || overIdx === null || draggedIdx === overIdx || !list?.items) {
      return;
    }

    const newItems = [...list.items];
    const [moved] = newItems.splice(draggedIdx, 1);
    newItems.splice(overIdx, 0, moved);

    setList((prev) => ({ ...prev, items: newItems }));

    try {
      const payload = newItems.map((it, idx) => ({ id: it.id, position: idx + 1 }));
      await reorderListItems(list.id, payload);
    } catch {
      loadList();
    }
  };

  const handleVote = async (itemRowId) => {
    try {
      const res = await voteListItem(list.id, itemRowId);
      setList((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === itemRowId ? { ...it, voted_by_me: res.voted, votes_count: res.votes_count } : it)),
      }));
    } catch {
      loadList();
    }
  };

  const handleRemoveItem = async (itemRowId) => {
    await removeItemFromList(list.id, itemRowId);
    loadList();
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>;
  }

  if (error || !list) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{error || 'Lista não encontrada.'}</Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(-1)}>Voltar</Button>
      </Container>
    );
  }

  const isOwner = uid && list.user_id === uid;
  // Dona ou colaborador (lista colaborativa) editam os itens; título e privacidade só a dona.
  const canEdit = Boolean(list.can_edit ?? isOwner);
  // Colaborativa sem ranking: a ordem vem dos votos, então não dá para arrastar.
  const canReorder = canEdit && !(list.is_collaborative && !list.is_ranked);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }} className="mtl-reveal">
      <Button startIcon={<ArrowBackIcon />} color="inherit" onClick={() => navigate(-1)} sx={{ mb: 2, color: 'text.secondary' }}>
        Voltar
      </Button>

      <Paper sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 4, mb: 4 }}>
        {exportSuccess && (
          <Alert
            severity="success"
            sx={{ mb: 2.5, borderRadius: 2.5 }}
            action={
              <Button
                component="a"
                href={exportSuccess.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                size="small"
                color="inherit"
                endIcon={<OpenInNewIcon fontSize="small" />}
                sx={{ fontWeight: 700 }}
              >
                Abrir no Spotify
              </Button>
            }
          >
            Playlist exportada para o seu Spotify com {exportSuccess.tracksAdded} {exportSuccess.tracksAdded === 1 ? 'faixa' : 'faixas'}!
          </Alert>
        )}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
              <Chip
                size="small"
                label={
                  list.list_type === 'playlist'
                    ? 'Playlist MyTrackList'
                    : list.list_type === 'track'
                    ? 'Lista de Músicas'
                    : list.list_type === 'artist'
                    ? 'Lista de Artistas'
                    : 'Lista de Álbuns'
                }
                color="primary"
                variant="outlined"
                sx={{ fontWeight: 700 }}
              />
              {list.is_ranked && <Chip size="small" label="Ranqueada" variant="outlined" />}
              {!list.is_public && <Chip size="small" label="Privada" variant="outlined" />}
              {list.is_collaborative && <Chip size="small" label="Colaborativa" color="secondary" variant="outlined" />}
            </Box>
            <Typography variant="h3" sx={{ fontSize: { xs: '1.8rem', sm: '2.3rem' }, mb: 1 }}>
              {list.title}
            </Typography>
            {list.description && (
              <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
                {list.description}
              </Typography>
            )}
            <Box
              component={Link}
              to={`/user/${list.author_username}`}
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, textDecoration: 'none', color: 'text.secondary', '&:hover': { color: 'primary.main' } }}
            >
              <Avatar src={list.author_avatar} sx={{ width: 28, height: 28, fontSize: '0.8rem' }}>
                {list.author_username?.charAt(0).toUpperCase()}
              </Avatar>
              <Typography variant="body2" fontWeight={600}>@{list.author_username}</Typography>
            </Box>
            <ListCollaborators
              list={list}
              currentUserId={uid}
              onChange={(what) => (what === 'left' ? navigate('/profile?tab=lists') : loadList())}
            />
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {list.items?.length > 0 && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<IosShareIcon fontSize="small" />}
                onClick={() => shareTierListCard({ title: list.title, authorUsername: list.author_username, items: list.items })}
                sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
              >
                Compartilhar Card
              </Button>
            )}
            {isAuthenticated && (list.list_type === 'playlist' || list.list_type === 'track') && list.items?.length > 0 && (
              <Button
                variant="contained"
                size="small"
                color="primary"
                disabled={exporting}
                startIcon={exporting ? <CircularProgress size={14} color="inherit" /> : <IosShareIcon fontSize="small" />}
                onClick={handleExportToSpotify}
                sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
              >
                {exporting ? 'Exportando...' : 'Exportar para Spotify'}
              </Button>
            )}
            {isOwner && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<EditOutlinedIcon fontSize="small" />}
                onClick={openEditDialog}
                sx={{ borderRadius: 2 }}
              >
                Editar
              </Button>
            )}
            <Button
              variant={list.is_liked ? 'contained' : 'outlined'}
              color={list.is_liked ? 'error' : 'inherit'}
              startIcon={list.is_liked ? <FavoriteIcon fontSize="small" /> : <FavoriteBorderIcon fontSize="small" />}
              onClick={handleToggleLike}
              disabled={!isAuthenticated}
            >
              <Box component="span" className="mtl-mono">{list.likes_count}</Box>
            </Button>
          </Box>
        </Box>

        {/* Adicionar itens (dona ou colaboradores) */}
        {canEdit && (
          <Box sx={{ mt: 3.5, pt: 3, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2" fontWeight={700} gutterBottom>
              Adicionar {list.list_type === 'track' || list.list_type === 'playlist' ? 'música' : list.list_type === 'artist' ? 'artista' : 'álbum'} à {list.list_type === 'playlist' ? 'playlist' : 'lista'}
            </Typography>
            <Box component="form" onSubmit={handleSearch}>
              <TextField
                fullWidth
                size="small"
                placeholder="Pesquisar no Spotify para adicionar..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton type="submit" size="small" color="primary" disabled={searching}>
                        {searching ? <CircularProgress size={16} /> : <SearchIcon fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Box>

            {searchResults.length > 0 && (
              <Grid container spacing={1.25} sx={{ mt: 1.5 }}>
                {searchResults.map((res) => (
                  <Grid size={{ xs: 12, sm: 6 }} key={`${res.itemType}-${res.itemId}`}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        p: 1,
                        borderRadius: 2,
                        bgcolor: (theme) => alpha(theme.palette.text.primary, 0.03),
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Avatar variant="rounded" src={res.itemImageUrl} sx={{ width: 42, height: 42 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={700} noWrap>{res.itemName}</Typography>
                        <Typography variant="caption" color="text.secondary" noWrap display="block">
                          {res.itemType === 'album' ? 'Álbum' : 'Música'} · {res.itemArtist}
                        </Typography>
                      </Box>
                      <IconButton size="small" color="primary" onClick={() => handleAddItem(res)}>
                        <AddIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            )}
          </Box>
        )}
      </Paper>

      {/* Itens da Lista */}
      {list.items?.length === 0 ? (
        <Paper sx={{ p: 4, borderRadius: 3, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Esta lista ainda não tem nenhum item.
          </Typography>
        </Paper>
      ) : (
        <Paper sx={{ borderRadius: 3.5, overflow: 'hidden' }}>
          {list.items.map((item, idx) => {
            const isDragging = dragState.draggedIdx === idx;
            const isOver = dragState.overIdx === idx;

            return (
              <React.Fragment key={item.id}>
                {idx > 0 && <Divider />}
                <Box
                  draggable={canReorder}
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDragEnd={handleDragEnd}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    px: { xs: 2, sm: 3 },
                    py: 1.75,
                    bgcolor: isOver
                      ? (theme) => alpha(theme.palette.primary.main, 0.12)
                      : 'transparent',
                    borderLeft: isOver ? '3px solid' : '3px solid transparent',
                    borderLeftColor: isOver ? 'primary.main' : 'transparent',
                    opacity: isDragging ? 0.4 : 1,
                    transition: 'all 0.15s ease',
                    cursor: canReorder ? 'grab' : 'default',
                    '&:hover': { bgcolor: isOver ? (theme) => alpha(theme.palette.primary.main, 0.15) : 'action.hover' },
                  }}
                >
                  {list.is_ranked && (
                    <Typography
                      variant="h6"
                      className="mtl-mono"
                      fontWeight={800}
                      color={idx < 3 ? 'primary.main' : 'text.secondary'}
                      sx={{ minWidth: 32 }}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </Typography>
                  )}
                  <Avatar
                    component={Link}
                    to={`/${item.item_type}/${item.item_id}`}
                    variant="rounded"
                    src={item.item_image_url}
                    sx={{ width: 56, height: 56 }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      component={Link}
                      to={`/${item.item_type}/${item.item_id}`}
                      variant="subtitle1"
                      fontWeight={700}
                      noWrap
                      sx={{ color: 'text.primary', textDecoration: 'none', '&:hover': { color: 'primary.main' }, display: 'block' }}
                    >
                      {item.item_name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap display="block">
                      {item.item_artist || (item.item_type === 'album' ? 'Álbum' : 'Música')}
                      {list.is_collaborative && (item.added_by_name || item.added_by_username)
                        ? ` · por ${item.added_by_name || item.added_by_username}`
                        : ''}
                    </Typography>
                  </Box>

                  {list.is_collaborative && (
                    <Button
                      size="small"
                      variant={item.voted_by_me ? 'contained' : 'outlined'}
                      color={item.voted_by_me ? 'primary' : 'inherit'}
                      onClick={() => canEdit && handleVote(item.id)}
                      disabled={!canEdit}
                      startIcon={item.voted_by_me ? <ThumbUpAltIcon fontSize="small" /> : <ThumbUpAltOutlinedIcon fontSize="small" />}
                      aria-label={item.voted_by_me ? 'Tirar voto' : 'Votar'}
                      sx={{ minWidth: 0, px: 1.25, borderRadius: 2 }}
                    >
                      <Box component="span" className="mtl-mono">{item.votes_count || 0}</Box>
                    </Button>
                  )}

                  {canEdit && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      {canReorder && (
                        <Box
                          sx={{
                            color: 'text.secondary',
                            display: 'flex',
                            alignItems: 'center',
                            p: 0.5,
                            borderRadius: 1,
                            cursor: 'grab',
                            '&:hover': { color: 'text.primary' },
                          }}
                          title="Arraste para reordenar"
                        >
                          <DragIndicatorIcon fontSize="small" />
                        </Box>
                      )}
                      <IconButton size="small" color="error" onClick={() => handleRemoveItem(item.id)} aria-label="Remover item">
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  )}
                </Box>
              </React.Fragment>
            );
          })}
        </Paper>
      )}
      {/* Modal Editar Tier List */}
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3.5 } }}>
        <Box component="form" onSubmit={handleSaveEdit}>
          <DialogTitle sx={{ fontWeight: 800 }}>Editar Tier List</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '10px !important' }}>
            <TextField
              label="Título"
              required
              fullWidth
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
            <TextField
              label="Descrição (opcional)"
              multiline
              rows={2}
              fullWidth
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
            <FormControlLabel
              control={<Switch checked={editRanked} onChange={(e) => setEditRanked(e.target.checked)} color="primary" />}
              label="Lista ranqueada (1º, 2º, 3º...)"
            />
            <FormControlLabel
              control={<Switch checked={editPublic} onChange={(e) => setEditPublic(e.target.checked)} color="primary" />}
              label="Pública para a comunidade"
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEditOpen(false)} color="inherit">Cancelar</Button>
            <Button type="submit" variant="contained" disabled={savingEdit || !editTitle.trim()}>
              {savingEdit ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Container>
  );
}

