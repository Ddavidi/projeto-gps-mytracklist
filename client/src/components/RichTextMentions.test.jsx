import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RichTextMentions from './RichTextMentions';

describe('RichTextMentions', () => {
  it('transforma @usuario em link clicável para o perfil', () => {
    render(
      <MemoryRouter>
        <RichTextMentions text="Escuta esse disco @joaoademi e @maria_silva!" />
      </MemoryRouter>
    );

    const link1 = screen.getByRole('link', { name: '@joaoademi' });
    const link2 = screen.getByRole('link', { name: '@maria_silva' });
    expect(link1.getAttribute('href')).toBe('/user/joaoademi');
    expect(link2.getAttribute('href')).toBe('/user/maria_silva');
  });

  it('mantém texto normal sem menções intacto', () => {
    render(
      <MemoryRouter>
        <RichTextMentions text="Álbum incrível do começo ao fim." />
      </MemoryRouter>
    );
    expect(screen.getByText('Álbum incrível do começo ao fim.')).toBeTruthy();
  });
});
