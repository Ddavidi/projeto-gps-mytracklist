import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Container, Paper, Box, Typography, CircularProgress, Alert, Button } from '@mui/material';
import { joinClubByCode } from '../services/clubs';

/**
 * Rota de convite com 1 clique: /clubs/join/:code
 * Entra automaticamente no clube e redireciona para a página do clube.
 */
export default function ClubJoinPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    if (!code) {
      setError('Código de convite inválido.');
      return;
    }

    joinClubByCode(code)
      .then((res) => {
        if (!alive) return;
        navigate(`/clubs/${res.clubId}`, { replace: true });
      })
      .catch((err) => {
        if (!alive) return;
        setError(err.response?.data?.error || 'Não foi possível entrar neste clube. Verifique se o link está correto.');
      });

    return () => {
      alive = false;
    };
  }, [code, navigate]);

  return (
    <Container maxWidth="xs" sx={{ py: 8 }}>
      <Paper sx={{ p: 4, borderRadius: 4, textAlign: 'center' }}>
        {error ? (
          <Box>
            <Alert severity="error" sx={{ mb: 3, textAlign: 'left' }}>{error}</Alert>
            <Button component={Link} to="/clubs" variant="contained" fullWidth>
              Ir para meus clubes
            </Button>
          </Box>
        ) : (
          <Box sx={{ py: 2 }}>
            <CircularProgress sx={{ mb: 2 }} />
            <Typography variant="subtitle1" fontWeight={700}>
              Entrando no Clube do Álbum...
            </Typography>
          </Box>
        )}
      </Paper>
    </Container>
  );
}
