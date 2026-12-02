import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfileStatus from './ProfileStatus';

describe('ProfileStatus', () => {
  it('exibe resumo geral, distribuição de notas, ritmo mensal e destaques', () => {
    const nowIso = new Date().toISOString();
    const reviews = [
      { id: 1, item_id: 'a1', item_type: 'album', item_name: 'In Rainbows', rating: 10, createdAt: nowIso },
      { id: 2, item_id: 't1', item_type: 'track', item_name: 'Nude', rating: 8, createdAt: nowIso },
    ];
    render(
      <MemoryRouter>
        <ProfileStatus reviews={reviews} />
      </MemoryRouter>
    );

    expect(screen.getByText('Resumo Geral')).toBeInTheDocument();
    expect(screen.getByText('9.0/10')).toBeInTheDocument();
    expect(screen.getByText('Distribuição de Notas (0–10)')).toBeInTheDocument();
    expect(screen.getByText('Ritmo dos Últimos 6 Meses')).toBeInTheDocument();
    expect(screen.getByText('In Rainbows')).toBeInTheDocument();
  });
});
