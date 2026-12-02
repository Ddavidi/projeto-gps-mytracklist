import React, { useState, useEffect } from 'react';
import { Container, Typography, Box, Grid, Card, CardContent, CircularProgress, Alert, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Avatar, Button, Chip } from '@mui/material';
import PeopleIcon from '@mui/icons-material/People';
import RateReviewIcon from '@mui/icons-material/RateReview';
import { getAdminStats, getAdminReports, resolveAdminReport, getAdminFeedback, resolveAdminFeedback } from '../services/admin';
import { formatDate, formatDateTime } from '../utils/date';

function AdminPage() {
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [busyReportId, setBusyReportId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [data, reps, fbs] = await Promise.all([
          getAdminStats(),
          getAdminReports().catch(() => []),
          getAdminFeedback().catch(() => []),
        ]);
        setStats(data);
        setReports(reps || []);
        setFeedbacks(fbs || []);
      } catch {
        setError('Não foi possível carregar os dados do painel.');
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const handleResolveFeedback = async (id) => {
    try {
      await resolveAdminFeedback(id);
      setFeedbacks((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'resolved' } : f)));
    } catch {
      // ignora
    }
  };

  const handleReportAction = async (reportId, status, deleteContent = false) => {
    setBusyReportId(reportId);
    try {
      await resolveAdminReport(reportId, { status, deleteContent });
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
    } catch {
      // ignora
    } finally {
      setBusyReportId(null);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Container sx={{ mt: 4 }}>
        <Alert severity="error">{error}</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, pb: 8 }}>
      <Typography variant="h4" fontWeight="bold" sx={{ mb: 4 }}>
        Painel de Administração
      </Typography>

      <Grid container spacing={4} sx={{ mb: 6 }}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Card sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', borderRadius: 3 }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 3 }}>
              <Box>
                <Typography variant="h6" sx={{ opacity: 0.8 }}>Usuários Cadastrados</Typography>
                <Typography variant="h3" fontWeight="bold">{stats?.totalUsers || 0}</Typography>
              </Box>
              <PeopleIcon sx={{ fontSize: 60, opacity: 0.5 }} />
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Card sx={{ bgcolor: 'secondary.main', color: 'secondary.contrastText', borderRadius: 3 }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 3 }}>
              <Box>
                <Typography variant="h6" sx={{ opacity: 0.8 }}>Total de Avaliações</Typography>
                <Typography variant="h3" fontWeight="bold">{stats?.totalReviews || 0}</Typography>
              </Box>
              <RateReviewIcon sx={{ fontSize: 60, opacity: 0.5 }} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Typography variant="h5" fontWeight="bold" sx={{ mb: 2 }}>
        Fila de Moderação ({reports.filter((r) => r.status === 'pending').length} pendentes)
      </Typography>
      <TableContainer component={Paper} sx={{ mb: 6, borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Denunciante</TableCell>
              <TableCell>Alvo</TableCell>
              <TableCell>Motivo</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Ações</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {reports.map((rep) => (
              <TableRow key={rep.id}>
                <TableCell>@{rep.reporter_username}</TableCell>
                <TableCell>{rep.target_type} #{rep.target_id}</TableCell>
                <TableCell>{rep.reason}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={rep.status === 'pending' ? 'Pendente' : rep.status === 'resolved' ? 'Resolvida' : 'Descartada'}
                    color={rep.status === 'pending' ? 'warning' : rep.status === 'resolved' ? 'success' : 'default'}
                  />
                </TableCell>
                <TableCell align="right">
                  {rep.status === 'pending' && (
                    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                      {rep.target_type !== 'user' && (
                        <Button
                          size="small"
                          color="error"
                          variant="contained"
                          disabled={busyReportId === rep.id}
                          onClick={() => handleReportAction(rep.id, 'resolved', true)}
                          sx={{ textTransform: 'none' }}
                        >
                          Apagar conteúdo
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={busyReportId === rep.id}
                        onClick={() => handleReportAction(rep.id, 'dismissed', false)}
                        sx={{ textTransform: 'none' }}
                      >
                        Descartar
                      </Button>
                    </Box>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {reports.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center">Nenhuma denúncia registrada</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="h5" fontWeight="bold" sx={{ mb: 2 }}>
        Feedbacks e Bugs ({feedbacks.filter((f) => f.status === 'open').length} abertos)
      </Typography>
      <TableContainer component={Paper} sx={{ mb: 6, borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Usuário</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>Mensagem</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Ação</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {feedbacks.map((fb) => (
              <TableRow key={fb.id}>
                <TableCell>{fb.username ? `@${fb.username}` : 'Anônimo'}</TableCell>
                <TableCell>
                  <Chip size="small" label={fb.category === 'bug' ? 'Bug' : fb.category === 'suggestion' ? 'Sugestão' : 'Outro'} color={fb.category === 'bug' ? 'error' : 'info'} variant="outlined" />
                </TableCell>
                <TableCell>{fb.message}</TableCell>
                <TableCell>
                  <Chip size="small" label={fb.status === 'open' ? 'Aberto' : 'Resolvido'} color={fb.status === 'open' ? 'warning' : 'success'} />
                </TableCell>
                <TableCell align="right">
                  {fb.status === 'open' && (
                    <Button size="small" variant="outlined" onClick={() => handleResolveFeedback(fb.id)} sx={{ textTransform: 'none' }}>
                      Marcar resolvido
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {feedbacks.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center">Nenhum feedback enviado ainda</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="h5" fontWeight="bold" sx={{ mb: 2 }}>
        Usuários Recentes
      </Typography>
      <TableContainer component={Paper} sx={{ mb: 6, borderRadius: 2 }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Perfil</TableCell>
              <TableCell>Nome de Usuário</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Data de Cadastro</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {stats?.recentUsers?.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <Avatar src={user.avatar_url} alt={user.username} />
                </TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>{user.username}</TableCell>
                <TableCell>{user.email || '-'}</TableCell>
                <TableCell>{formatDate(user.created_at)}</TableCell>
              </TableRow>
            ))}
            {stats?.recentUsers?.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} align="center">Nenhum usuário recente</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="h5" fontWeight="bold" sx={{ mb: 2 }}>
        Avaliações Recentes
      </Typography>
      <TableContainer component={Paper} sx={{ borderRadius: 2 }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Usuário</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>ID do Item</TableCell>
              <TableCell>Nota</TableCell>
              <TableCell>Data</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {stats?.recentReviews?.map((review) => (
              <TableRow key={review.id}>
                <TableCell sx={{ fontWeight: 'bold' }}>{review.username}</TableCell>
                <TableCell>{review.item_type}</TableCell>
                <TableCell>{review.item_id}</TableCell>
                <TableCell>{review.rating}</TableCell>
                <TableCell>{formatDateTime(review.created_at)}</TableCell>
              </TableRow>
            ))}
            {stats?.recentReviews?.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center">Nenhuma avaliação recente</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Container>
  );
}

export default AdminPage;
