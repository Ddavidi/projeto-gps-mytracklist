import React from 'react';
import { Container, Paper, Typography, Box, Divider, Button } from '@mui/material';
import { Link } from 'react-router-dom';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';

export default function TermsPage() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 6 } }} className="mtl-reveal">
      <Paper sx={{ p: { xs: 3, sm: 5 }, borderRadius: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1 }}>
          <GavelOutlinedIcon color="primary" fontSize="large" />
          <Typography variant="h4" fontWeight={800}>
            Termos de Uso
          </Typography>
        </Box>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 3 }}>
          Última atualização: 02 de dezembro de 2026 • MyTrackList
        </Typography>

        <Divider sx={{ mb: 3 }} />

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, '& p': { lineHeight: 1.75 } }}>
          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>1. Uso da plataforma</Typography>
            <Typography variant="body2" color="text.secondary">
              O MyTrackList é uma rede social musical para avaliar álbuns, músicas e artistas, criar listas e compartilhar descobertas com amigos. Ao criar uma conta, você concorda em fornecer informações verdadeiras e manter suas credenciais seguras.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>2. Conteúdo e convivência</Typography>
            <Typography variant="body2" color="text.secondary">
              Você é responsável pelas avaliações, comentários e listas que publicar. Não é permitido publicar discurso de ódio, assédio, spam ou conteúdo ilegal. Conteúdos denunciados podem ser removidos pela moderação e contas reincidentes podem ser suspensas.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>3. Serviços de terceiros</Typography>
            <Typography variant="body2" color="text.secondary">
              Metadados musicais, capas e prévias de áudio são obtidos via API do Spotify. O MyTrackList não é afiliado nem endossado oficialmente pelo Spotify AB.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>4. Encerramento de conta</Typography>
            <Typography variant="body2" color="text.secondary">
              Você pode encerrar e excluir sua conta permanentemente a qualquer momento em <strong>Configurações → Segurança</strong>.
            </Typography>
          </Box>
        </Box>

        <Divider sx={{ my: 3.5 }} />
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <Button component={Link} to="/privacy" variant="outlined" size="small">
            Ver Política de Privacidade
          </Button>
          <Button component={Link} to="/" variant="text" size="small">
            Voltar ao início
          </Button>
        </Box>
      </Paper>
    </Container>
  );
}
