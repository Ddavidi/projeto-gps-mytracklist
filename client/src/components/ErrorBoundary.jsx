import React from 'react';
import { Container, Paper, Typography, Button, Box } from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { captureClientException } from '../utils/sentry';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Erro capturado pelo ErrorBoundary:', error, info);
    captureClientException(error, { componentStack: info?.componentStack });
  }

  render() {
    if (this.state.hasError) {
      return (
        <Container maxWidth="sm" sx={{ py: 8 }}>
          <Paper sx={{ p: 4, borderRadius: 4, textAlign: 'center' }}>
            <Typography variant="h5" fontWeight={800} gutterBottom>
              Algo saiu do esperado
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Recarregue a página para continuar usando o MyTrackList.
            </Typography>
            <Box>
              <Button
                variant="contained"
                startIcon={<RefreshRoundedIcon />}
                onClick={() => window.location.reload()}
                sx={{ borderRadius: 2.5, fontWeight: 700 }}
              >
                Recarregar
              </Button>
            </Box>
          </Paper>
        </Container>
      );
    }
    return this.props.children;
  }
}
