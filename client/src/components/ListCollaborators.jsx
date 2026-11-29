import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Avatar,
  AvatarGroup,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import CloseIcon from '@mui/icons-material/Close';
import { searchUsers } from '../services/userService';
import { addListCollaborator, removeListCollaborator } from '../services/lists';

/**
 * Colaboradores de uma lista colaborativa: quem participa, convite (só a dona) e sair da lista.
 */
export default function ListCollaborators({ list, currentUserId, onChange }) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const collaborators = list.collaborators || [];
  const isOwner = Boolean(list.is_owner);
  const isCollaborator = collaborators.some((c) => Number(c.id) === Number(currentUserId));

  useEffect(() => {
    if (!inviteOpen) return undefined;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    let alive = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchUsers(q)
        .then((r) => alive && setResults(Array.isArray(r) ? r : r?.users || []))
        .catch(() => alive && setResults([]))
        .finally(() => alive && setSearching(false));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, inviteOpen]);

  const invite = async (user) => {
    setError('');
    try {
      await addListCollaborator(list.id, user.id);
      onChange?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível convidar.');
    }
  };

  const remove = async (userId) => {
    try {
      await removeListCollaborator(list.id, userId);
      onChange?.(Number(userId) === Number(currentUserId) ? 'left' : 'removed');
    } catch {
      /* mantém como está */
    }
  };

  if (!list.is_collaborative && !isOwner) return null;

  const already = new Set([Number(list.user_id), ...collaborators.map((c) => Number(c.id))]);

  return (
    <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
      {list.is_collaborative && (
        <>
          <Typography variant="body2" color="text.secondary" fontWeight={600}>
            {collaborators.length ? 'Montada com' : 'Lista colaborativa'}
          </Typography>
          {collaborators.length > 0 && (
            <AvatarGroup max={6} sx={{ '& .MuiAvatar-root': { width: 28, height: 28, fontSize: '0.8rem' } }}>
              {collaborators.map((c) => (
                <Avatar key={c.id} src={c.avatar_url} alt={c.name || c.username} component={Link} to={`/user/${c.username}`}>
                  {(c.name || c.username || '?').charAt(0).toUpperCase()}
                </Avatar>
              ))}
            </AvatarGroup>
          )}
        </>
      )}
      {isOwner && (
        <Button size="small" startIcon={<PersonAddAlt1OutlinedIcon />} onClick={() => setInviteOpen(true)} sx={{ textTransform: 'none' }}>
          {list.is_collaborative ? 'Convidar' : 'Montar com amigos'}
        </Button>
      )}
      {isCollaborator && (
        <Button size="small" color="inherit" onClick={() => remove(currentUserId)} sx={{ textTransform: 'none', color: 'text.secondary' }}>
          Sair da lista
        </Button>
      )}

      <Dialog open={inviteOpen} onClose={() => setInviteOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Convidar para a lista
          <IconButton size="small" onClick={() => setInviteOpen(false)} aria-label="Fechar">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Quem você convidar pode adicionar itens e votar nos favoritos do grupo.
          </Typography>
          {collaborators.length > 0 && (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
              {collaborators.map((c) => (
                <Chip
                  key={c.id}
                  avatar={<Avatar src={c.avatar_url} />}
                  label={c.name || c.username}
                  onDelete={() => remove(c.id)}
                />
              ))}
            </Box>
          )}
          <TextField
            id="invite-search"
            fullWidth
            autoFocus
            size="small"
            label="Buscar pessoas"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            error={Boolean(error)}
            helperText={error || ' '}
          />
          {searching ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 2 }}>
              <CircularProgress size={22} />
            </Box>
          ) : (
            <List dense disablePadding>
              {results
                .filter((u) => !already.has(Number(u.id)))
                .slice(0, 8)
                .map((u) => (
                  <ListItemButton key={u.id} onClick={() => invite(u)}>
                    <ListItemAvatar>
                      <Avatar src={u.avatar_url}>{(u.name || u.username || '?').charAt(0).toUpperCase()}</Avatar>
                    </ListItemAvatar>
                    <ListItemText primary={u.name || u.username} secondary={`@${u.username}`} />
                    <PersonAddAlt1OutlinedIcon fontSize="small" color="primary" />
                  </ListItemButton>
                ))}
            </List>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
