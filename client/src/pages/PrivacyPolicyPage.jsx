import React from 'react';
import { Container, Paper, Typography, Box, Divider, Button } from '@mui/material';
import { Link } from 'react-router-dom';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';

export default function PrivacyPolicyPage() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 6 } }} className="mtl-reveal">
      <Paper sx={{ p: { xs: 3, sm: 5 }, borderRadius: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1 }}>
          <ShieldOutlinedIcon color="primary" fontSize="large" />
          <Typography variant="h4" fontWeight={800}>
            Política de Privacidade
          </Typography>
        </Box>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 3 }}>
          Última atualização: 02 de dezembro de 2026 • MyTrackList
        </Typography>

        <Divider sx={{ mb: 3 }} />

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, '& p': { lineHeight: 1.75 } }}>
          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>1. Dados que coletamos</Typography>
            <Typography variant="body2" color="text.secondary">
              Coletamos apenas os dados necessários para o funcionamento da plataforma: nome de usuário, e-mail, nome de exibição, foto/capa de perfil, biografia, gêneros favoritos, avaliações musicais, listas, seguidores e preferências de privacidade. Quando você opta por conectar sua conta do Spotify, armazenamos os tokens de acesso necessários para ler suas playlists, histórico recente e estatísticas musicais.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>2. Como usamos seus dados</Typography>
            <Typography variant="body2" color="text.secondary">
              Seus dados são utilizados exclusivamente para exibir seu perfil e suas avaliações conforme a privacidade escolhida (público, Close Friends ou privado), calcular compatibilidade musical, enviar notificações ativadas por você e permitir a importação/exportação de playlists no Spotify. Nunca vendemos ou compartilhamos seus dados pessoais com anunciantes.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>3. Controle, portabilidade e exclusão</Typography>
            <Typography variant="body2" color="text.secondary">
              A qualquer momento você pode tornar sua conta privada, desvincular o Spotify, exportar uma cópia completa dos seus dados em JSON ou excluir permanentemente sua conta e todas as informações associadas diretamente em <strong>Configurações → Segurança</strong>.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>4. Segurança e integrações</Typography>
            <Typography variant="body2" color="text.secondary">
              Senhas são armazenadas exclusivamente com hash criptográfico (bcrypt) e comunicações utilizam HTTPS. Integrações com Google e Spotify seguem o padrão OAuth 2.0 e podem ser revogadas por você a qualquer momento.
            </Typography>
          </Box>

          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom>5. Contato</Typography>
            <Typography variant="body2" color="text.secondary">
              Em caso de dúvidas sobre privacidade ou solicitação de remoção de dados, entre em contato pelo e-mail <strong>contato@mytracklist.app</strong>.
            </Typography>
          </Box>
        </Box>

        <Divider sx={{ my: 3.5 }} />
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <Button component={Link} to="/terms" variant="outlined" size="small">
            Ver Termos de Uso
          </Button>
          <Button component={Link} to="/" variant="text" size="small">
            Voltar ao início
          </Button>
        </Box>
      </Paper>
    </Container>
  );
}
