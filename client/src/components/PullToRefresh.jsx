import React, { useRef, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import { hapticMedium } from '../utils/haptics';

const THRESHOLD = 68;
const MAX_PULL = 110;

/**
 * Pull-to-refresh leve para telas mobile (touch).
 * Só ativa quando a página está no topo (scrollY <= 2) e o gesto é vertical para baixo.
 */
export default function PullToRefresh({ onRefresh, children }) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startY = useRef(0);
  const startX = useRef(0);
  const pulling = useRef(false);
  const crossedThreshold = useRef(false);

  const handleTouchStart = (e) => {
    if (refreshing || typeof onRefresh !== 'function') return;
    if (window.scrollY > 2) return;
    const touch = e.touches?.[0];
    if (!touch) return;
    startY.current = touch.clientY;
    startX.current = touch.clientX;
    pulling.current = true;
    crossedThreshold.current = false;
  };

  const handleTouchMove = (e) => {
    if (!pulling.current || refreshing) return;
    if (window.scrollY > 2) {
      pulling.current = false;
      setPullDistance(0);
      return;
    }
    const touch = e.touches?.[0];
    if (!touch) return;

    const dy = touch.clientY - startY.current;
    const dx = Math.abs(touch.clientX - startX.current);

    if (dy <= 0 || dx > dy) {
      if (pullDistance > 0) setPullDistance(0);
      return;
    }

    // Resistência elástica suave
    const damped = Math.min(MAX_PULL, Math.round(dy * 0.45));
    setPullDistance(damped);

    if (damped >= THRESHOLD && !crossedThreshold.current) {
      crossedThreshold.current = true;
      hapticMedium();
    } else if (damped < THRESHOLD) {
      crossedThreshold.current = false;
    }
  };

  const handleTouchEnd = async () => {
    if (!pulling.current) return;
    pulling.current = false;

    if (pullDistance >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullDistance(52);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  const progress = Math.min(1, pullDistance / THRESHOLD);

  return (
    <Box
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      sx={{ position: 'relative' }}
    >
      {(pullDistance > 6 || refreshing) && (
        <Box
          sx={{
            height: pullDistance,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            transition: pulling.current ? 'none' : 'height 0.22s ease',
          }}
        >
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: progress >= 1 || refreshing ? 'primary.main' : 'text.secondary',
            }}
          >
            {refreshing ? (
              <CircularProgress size={18} color="primary" />
            ) : (
              <ArrowDownwardRoundedIcon
                sx={{
                  fontSize: 18,
                  transform: `rotate(${progress >= 1 ? 180 : 0}deg)`,
                  transition: 'transform 0.18s ease',
                }}
              />
            )}
          </Box>
        </Box>
      )}
      {children}
    </Box>
  );
}
