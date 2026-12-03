import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  TextField,
  Paper,
  List,
  ListItemButton,
  ListItemAvatar,
  ListItemText,
  Avatar,
  Typography,
  CircularProgress,
  ClickAwayListener,
} from '@mui/material';
import api from '../services/api';
import { getFollowing } from '../services/social';
import { useAuth } from '../context/AuthContext';

// Cache simples dos amigos seguidos para o popup abrir instantaneamente ao digitar "@"
const followingCache = new Map();

async function loadCachedFollowing(userId) {
  if (!userId) return [];
  const cached = followingCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached.list;
  try {
    const list = await getFollowing(userId);
    followingCache.set(userId, { list: list || [], expiresAt: Date.now() + 5 * 60 * 1000 });
    return list || [];
  } catch {
    return [];
  }
}

/**
 * Campo de texto com autocomplete de menções `@usuario` estilo Instagram / Twitter:
 * - Abre assim que digita `@` (mostrando quem você segue primeiro)
 * - Filtra em tempo real conforme digita e busca também na comunidade
 * - Suporta clique/toque e teclado (↑, ↓, Enter, Tab, Esc)
 */
export default function MentionTextField({
  value,
  onChange,
  onKeyDown,
  onSubmitEnter,
  ...textFieldProps
}) {
  const auth = useAuth();
  const user = auth?.user;
  const uid = user?.id || user?.userId;
  const inputRef = useRef(null);
  const searchTimerRef = useRef(null);

  const [mentionQuery, setMentionQuery] = useState(null); // string | null
  const [mentionStart, setMentionStart] = useState(-1);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const closeMenu = () => {
    setMentionQuery(null);
    setMentionStart(-1);
    setSuggestions([]);
    setActiveIndex(0);
  };

  useEffect(() => {
    if (mentionQuery === null) return;
    let alive = true;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    const run = async () => {
      const q = mentionQuery.toLowerCase();
      const friends = await loadCachedFollowing(uid);
      if (!alive) return;

      const matchedFriends = friends
        .filter((f) => {
          if (!q) return true;
          return (
            String(f.username || '').toLowerCase().includes(q) ||
            String(f.name || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6);

      setSuggestions(matchedFriends);
      setActiveIndex(0);

      if (q.length >= 1) {
        setLoading(true);
        searchTimerRef.current = setTimeout(async () => {
          try {
            const res = await api.get(`/users/search?q=${encodeURIComponent(q)}`);
            if (!alive) return;
            const seen = new Set(matchedFriends.map((u) => u.id));
            const merged = [...matchedFriends];
            for (const u of res.data || []) {
              if (!seen.has(u.id)) {
                seen.add(u.id);
                merged.push(u);
              }
            }
            setSuggestions(merged.slice(0, 6));
          } catch {
            // mantém amigos já filtrados
          } finally {
            if (alive) setLoading(false);
          }
        }, 160);
      } else {
        setLoading(false);
      }
    };

    run();
    return () => {
      alive = false;
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [mentionQuery, uid]);

  const handleInputChange = (e) => {
    const nextVal = e.target.value;
    const cursorPos = e.target.selectionStart ?? nextVal.length;
    onChange(nextVal);

    const beforeCursor = nextVal.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_]{0,25})$/);
    if (match) {
      const q = match[1];
      setMentionQuery(q);
      setMentionStart(cursorPos - q.length - 1);
    } else {
      closeMenu();
    }
  };

  const selectSuggestion = (username) => {
    if (mentionStart < 0) return;
    const current = String(value || '');
    const cursorPos = inputRef.current?.selectionStart ?? current.length;
    const before = current.slice(0, mentionStart);
    const after = current.slice(cursorPos);
    const inserted = `@${username} `;
    const nextVal = `${before}${inserted}${after}`;
    onChange(nextVal);
    closeMenu();

    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        const nextPos = before.length + inserted.length;
        el.focus();
        el.setSelectionRange?.(nextPos, nextPos);
      }
    });
  };

  const handleKeyDown = (e) => {
    if (mentionQuery !== null && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const picked = suggestions[activeIndex] || suggestions[0];
        if (picked) selectSuggestion(picked.username);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        return;
      }
    }

    if (onSubmitEnter && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmitEnter();
      return;
    }

    if (onKeyDown) onKeyDown(e);
  };

  const isOpen = mentionQuery !== null && (suggestions.length > 0 || loading);

  return (
    <ClickAwayListener onClickAway={closeMenu}>
      <Box sx={{ position: 'relative', width: '100%' }}>
        <TextField
          {...textFieldProps}
          inputRef={inputRef}
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
        />

        {isOpen && (
          <Paper
            elevation={8}
            sx={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 'calc(100% + 6px)',
              zIndex: 1400,
              borderRadius: 2.5,
              border: '1px solid',
              borderColor: 'divider',
              overflow: 'hidden',
              maxHeight: 260,
              overflowY: 'auto',
            }}
          >
            <Box sx={{ px: 1.5, py: 0.75, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="caption" fontWeight={700} color="text.secondary">
                Mencionar usuário
              </Typography>
              {loading && <CircularProgress size={12} />}
            </Box>
            <List dense disablePadding>
              {suggestions.map((u, idx) => (
                <ListItemButton
                  key={u.id}
                  selected={idx === activeIndex}
                  onMouseDown={(ev) => {
                    ev.preventDefault(); // evita perder foco antes de inserir
                    selectSuggestion(u.username);
                  }}
                >
                  <ListItemAvatar sx={{ minWidth: 38 }}>
                    <Avatar src={u.avatar_url || u.user_avatar || undefined} sx={{ width: 28, height: 28, fontSize: '0.75rem', bgcolor: 'primary.main' }}>
                      {u.username?.charAt(0).toUpperCase()}
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={`@${u.username}`}
                    secondary={u.name || ''}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 700, noWrap: true }}
                    secondaryTypographyProps={{ variant: 'caption', noWrap: true }}
                  />
                </ListItemButton>
              ))}
            </List>
          </Paper>
        )}
      </Box>
    </ClickAwayListener>
  );
}
