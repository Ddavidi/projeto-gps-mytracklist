import React from 'react';
import { Link } from 'react-router-dom';
import { Box } from '@mui/material';

const MENTION_REGEX = /(@[a-zA-Z0-9_]{3,30})/g;

/**
 * Renderiza texto destacando menções `@usuario` como links clicáveis para o perfil.
 */
export default function RichTextMentions({ text }) {
  if (!text) return null;
  const parts = String(text).split(MENTION_REGEX);

  return parts.map((part, idx) => {
    if (/^@[a-zA-Z0-9_]{3,30}$/.test(part)) {
      const username = part.slice(1);
      return (
        <Box
          key={`${username}-${idx}`}
          component={Link}
          to={`/user/${username}`}
          sx={{
            color: 'primary.main',
            fontWeight: 700,
            textDecoration: 'none',
            '&:hover': { textDecoration: 'underline' },
          }}
        >
          {part}
        </Box>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
