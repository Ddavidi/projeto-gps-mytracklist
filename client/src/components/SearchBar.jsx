import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Paper, 
  InputBase, 
  IconButton, 
  Box, 
  Grid, 
  Typography, 
  Avatar, 
  CircularProgress, 
  ClickAwayListener,
  Divider,
  List,
  ListItemButton,
  ListItemAvatar,
  ListItemText
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import AlbumIcon from '@mui/icons-material/Album';
import PersonIcon from '@mui/icons-material/Person';
import PeopleIcon from '@mui/icons-material/People';
import HistoryIcon from '@mui/icons-material/History';
import { searchMulti } from '../services/spotify';
import api from '../services/api';
import { formatCalendarDate } from '../utils/date';

const RECENT_SEARCHES_KEY = 'mtl_recent_searches';
const MAX_RECENT_SEARCHES = 6;

function loadRecentSearches() {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string' && s.trim()) : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term) {
  const clean = String(term || '').trim();
  if (clean.length < 2) return loadRecentSearches();
  const next = [clean, ...loadRecentSearches().filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT_SEARCHES);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignora
  }
  return next;
}

function SearchBar({ onSearch, onSelect, autoFocus = false, placeholder = "Pesquise por músicas, álbuns ou artistas..." }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ tracks: [], albums: [], artists: [] });
  const [spotifyDown, setSpotifyDown] = useState(false);
  const [recentSearches, setRecentSearches] = useState(loadRecentSearches);
  const [showRecent, setShowRecent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const searchTimeoutRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocus) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [autoFocus]);

  // Debounced live search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim() || query.trim().length < 2) {
      setResults({ tracks: [], albums: [], artists: [] });
      setOpen(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setOpen(true);

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const q = query.trim();
        let spotifyFailed = false;
        const [spotifyRes, usersRes] = await Promise.all([
          searchMulti(q).catch(() => {
            spotifyFailed = true;
            return { tracks: [], albums: [], artists: [] };
          }),
          api.get(`/users/search?q=${encodeURIComponent(q)}`).catch(() => ({ data: [] }))
        ]);
        
        setResults({
          tracks: spotifyRes.tracks || [],
          albums: spotifyRes.albums || [],
          artists: spotifyRes.artists || [],
          users: usersRes.data || []
        });
        setSpotifyDown(spotifyFailed);
      } catch (err) {
        console.error('Erro na busca ao vivo:', err);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [query]);

  const resetSearch = () => {
    setQuery('');
    setResults({ tracks: [], albums: [], artists: [], users: [] });
    setOpen(false);
    setShowRecent(false);
    if (onSelect) onSelect();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    const q = query.trim();
    setRecentSearches(saveRecentSearch(q));
    resetSearch();
    if (onSearch) {
      onSearch(q);
    } else {
      navigate(`/search?q=${encodeURIComponent(q)}`);
    }
  };

  const handleRemoveRecent = (term, e) => {
    e.stopPropagation();
    const next = recentSearches.filter((s) => s !== term);
    setRecentSearches(next);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignora
    }
  };

  const handleClearAllRecent = () => {
    setRecentSearches([]);
    setShowRecent(false);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignora
    }
  };

  const handleSelectTrack = (id) => {
    resetSearch();
    navigate(`/music/${id}`);
  };

  const handleSelectAlbum = (id) => {
    resetSearch();
    navigate(`/album/${id}`);
  };

  const handleSelectArtist = (id) => {
    resetSearch();
    navigate(`/artist/${id}`);
  };

  const handleSelectUser = (username) => {
    resetSearch();
    navigate(`/user/${username}`);
  };

  const handleClear = () => {
    setQuery('');
    setResults({ tracks: [], albums: [], artists: [], users: [] });
    setOpen(false);
  };

  const hasResults = 
    (results.tracks && results.tracks.length > 0) ||
    (results.albums && results.albums.length > 0) ||
    (results.artists && results.artists.length > 0) ||
    (results.users && results.users.length > 0);

  return (
    <ClickAwayListener onClickAway={() => { setOpen(false); setShowRecent(false); }}>
      <Box sx={{ position: 'relative', width: '100%', maxWidth: 850 }}>
        {/* Input Bar */}
        <Paper
          component="form"
          onSubmit={handleSubmit}
          elevation={3}
          sx={{
            p: '4px 12px',
            display: 'flex',
            alignItems: 'center',
            borderRadius: 3,
            backgroundColor: 'background.paper',
            border: '1px solid',
            borderColor: open ? 'primary.main' : 'divider',
            transition: 'all 0.2s ease-in-out',
            boxShadow: open ? '0 4px 20px rgba(0,0,0,0.15)' : 'none',
          }}
        >
          <SearchIcon sx={{ color: 'action.active', mr: 1 }} />
          <InputBase
            inputRef={inputRef}
            autoFocus={autoFocus}
            sx={{ ml: 1, flex: 1, fontSize: '1rem' }}
            placeholder={placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim().length < 2) setShowRecent(recentSearches.length > 0);
              else setShowRecent(false);
            }}
            onFocus={() => {
              if (query.trim().length >= 2 && hasResults) {
                setOpen(true);
                setShowRecent(false);
              } else if (query.trim().length < 2 && recentSearches.length > 0) {
                setShowRecent(true);
              }
            }}
          />
          {loading && <CircularProgress size={20} sx={{ mr: 1 }} />}
          {query && (
            <IconButton size="small" onClick={handleClear} sx={{ p: '4px', mr: 0.5 }}>
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
          <IconButton type="submit" color="primary" sx={{ p: '8px' }}>
            <SearchIcon />
          </IconButton>
        </Paper>

        {/* Buscas Recentes */}
        {showRecent && !open && recentSearches.length > 0 && (
          <Paper
            elevation={0}
            sx={{
              mt: 1,
              width: '100%',
              borderRadius: 3,
              p: 1.5,
              backgroundColor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: '0 12px 32px rgba(0,0,0,0.2)',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 1, mb: 0.5 }}>
              <Typography variant="caption" fontWeight={700} color="text.secondary">
                BUSCAS RECENTES
              </Typography>
              <Typography
                variant="caption"
                color="primary"
                sx={{ cursor: 'pointer', fontWeight: 600 }}
                onClick={handleClearAllRecent}
              >
                Limpar
              </Typography>
            </Box>
            <List disablePadding dense>
              {recentSearches.map((term) => (
                <ListItemButton
                  key={term}
                  onClick={() => {
                    setShowRecent(false);
                    setQuery(term);
                  }}
                  sx={{ borderRadius: 2 }}
                >
                  <HistoryIcon fontSize="small" sx={{ mr: 1.25, color: 'text.secondary' }} />
                  <ListItemText primary={term} primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }} />
                  <IconButton size="small" onClick={(e) => handleRemoveRecent(term, e)} aria-label={`Remover ${term}`}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </ListItemButton>
              ))}
            </List>
          </Paper>
        )}

        {/* Resultados da Pesquisa */}
        {open && (
          <Paper
            elevation={0}
            sx={{
              mt: 1,
              width: '100%',
              maxHeight: '70vh',
              overflowY: 'auto',
              borderRadius: 3,
              p: 2,
              backgroundColor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: '0 12px 32px rgba(0,0,0,0.2)',
            }}
          >
            {loading && !hasResults ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress />
              </Box>
            ) : !hasResults ? (
              <Typography color="text.secondary" align="center" sx={{ py: 3 }}>
                {spotifyDown
                  ? 'A busca de músicas está fora do ar agora (o Spotify não respondeu). Tente de novo em alguns minutos.'
                  : `Nenhum resultado encontrado para "${query}".`}
              </Typography>
            ) : (
              <Grid container spacing={2}>
                {/* Column 1: Músicas */}
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, px: 1 }}>
                    <MusicNoteIcon color="primary" sx={{ mr: 1, fontSize: 20 }} />
                    <Typography variant="subtitle2" fontWeight="bold" color="text.primary">
                      MÚSICAS
                    </Typography>
                  </Box>
                  <Divider sx={{ mb: 1 }} />
                  <List disablePadding>
                    {results.tracks?.slice(0, 5).map((track) => (
                      <ListItemButton
                        key={track.id}
                        onClick={() => handleSelectTrack(track.id)}
                        sx={{
                          borderRadius: 2,
                          mb: 0.5,
                          p: 0.8,
                          '&:hover': { backgroundColor: 'action.hover' },
                        }}
                      >
                        <ListItemAvatar sx={{ minWidth: 46 }}>
                          <Avatar
                            variant="square"
                            src={track.imageUrl}
                            alt={track.name}
                            sx={{ width: 38, height: 38, borderRadius: 1.5 }}
                          />
                        </ListItemAvatar>
                        <ListItemText
                          primary={track.name}
                          secondary={track.artist}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 600, noWrap: true }}
                          secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                        />
                      </ListItemButton>
                    ))}
                    {(!results.tracks || results.tracks.length === 0) && (
                      <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
                        Nenhuma música
                      </Typography>
                    )}
                  </List>
                </Grid>

                {/* Column 2: Álbuns */}
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, px: 1 }}>
                    <AlbumIcon color="secondary" sx={{ mr: 1, fontSize: 20 }} />
                    <Typography variant="subtitle2" fontWeight="bold" color="text.primary">
                      ÁLBUNS
                    </Typography>
                  </Box>
                  <Divider sx={{ mb: 1 }} />
                  <List disablePadding>
                    {results.albums?.slice(0, 5).map((album) => (
                      <ListItemButton
                        key={album.id}
                        onClick={() => handleSelectAlbum(album.id)}
                        sx={{
                          borderRadius: 2,
                          mb: 0.5,
                          p: 0.8,
                          '&:hover': { backgroundColor: 'action.hover' },
                        }}
                      >
                        <ListItemAvatar sx={{ minWidth: 46 }}>
                          <Avatar
                            variant="square"
                            src={album.imageUrl}
                            alt={album.name}
                            sx={{ width: 38, height: 38, borderRadius: 1.5 }}
                          />
                        </ListItemAvatar>
                        <ListItemText
                          primary={album.name}
                          secondary={`${album.artist} ${album.releaseDate ? `• ${formatCalendarDate(album.releaseDate)}` : ''}`}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 600, noWrap: true }}
                          secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                        />
                      </ListItemButton>
                    ))}
                    {(!results.albums || results.albums.length === 0) && (
                      <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
                        Nenhum álbum
                      </Typography>
                    )}
                  </List>
                </Grid>

                {/* Column 3: Artistas */}
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, px: 1 }}>
                    <PersonIcon color="success" sx={{ mr: 1, fontSize: 20 }} />
                    <Typography variant="subtitle2" fontWeight="bold" color="text.primary">
                      ARTISTAS
                    </Typography>
                  </Box>
                  <Divider sx={{ mb: 1 }} />
                  <List disablePadding>
                    {results.artists?.slice(0, 5).map((artist) => (
                      <ListItemButton
                        key={artist.id}
                        onClick={() => handleSelectArtist(artist.id)}
                        sx={{
                          borderRadius: 2,
                          mb: 0.5,
                          p: 0.8,
                          '&:hover': { backgroundColor: 'action.hover' },
                        }}
                      >
                        <ListItemAvatar sx={{ minWidth: 46 }}>
                          <Avatar
                            src={artist.imageUrl}
                            alt={artist.name}
                            sx={{ width: 38, height: 38 }}
                          />
                        </ListItemAvatar>
                        <ListItemText
                          primary={artist.name}
                          secondary={artist.genres || 'Artista'}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 600, noWrap: true }}
                          secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                        />
                      </ListItemButton>
                    ))}
                    {(!results.artists || results.artists.length === 0) && (
                      <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
                        Nenhum artista
                      </Typography>
                    )}
                  </List>
                </Grid>

                {/* Column 4: Usuários */}
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, px: 1 }}>
                    <PeopleIcon color="info" sx={{ mr: 1, fontSize: 20 }} />
                    <Typography variant="subtitle2" fontWeight="bold" color="text.primary">
                      USUÁRIOS
                    </Typography>
                  </Box>
                  <Divider sx={{ mb: 1 }} />
                  <List disablePadding>
                    {results.users?.slice(0, 5).map((u) => (
                      <ListItemButton
                        key={u.id}
                        onClick={() => handleSelectUser(u.username)}
                        sx={{
                          borderRadius: 2,
                          mb: 0.5,
                          p: 0.8,
                          '&:hover': { backgroundColor: 'action.hover' },
                        }}
                      >
                        <ListItemAvatar sx={{ minWidth: 46 }}>
                          <Avatar
                            src={u.avatar_url || u.user_avatar}
                            alt={u.username}
                            sx={{ width: 38, height: 38, bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700 }}
                          >
                            {u.username?.charAt(0).toUpperCase()}
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={`@${u.username}`}
                          secondary={u.name || ''}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 600, noWrap: true }}
                          secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                        />
                      </ListItemButton>
                    ))}
                    {(!results.users || results.users.length === 0) && (
                      <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
                        Nenhum usuário
                      </Typography>
                    )}
                  </List>
                </Grid>
              </Grid>
            )}

            {/* Bottom bar with view all link */}
            {hasResults && (
              <Box sx={{ mt: 2, pt: 1, borderTop: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
                <Typography 
                  variant="caption" 
                  color="primary" 
                  sx={{ cursor: 'pointer', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}
                  onClick={handleSubmit}
                >
                  Ver todos os resultados para "{query}" →
                </Typography>
              </Box>
            )}
          </Paper>
        )}
      </Box>
    </ClickAwayListener>
  );
}

export default SearchBar;
