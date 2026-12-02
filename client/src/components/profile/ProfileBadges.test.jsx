import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProfileBadges from './ProfileBadges';

describe('ProfileBadges', () => {
  it('não renderiza nada quando não há avaliações', () => {
    const { container } = render(<ProfileBadges reviews={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('calcula medalhas de Obra-Prima, Crítico Sincero e Eclético', () => {
    const reviews = [
      { item_type: 'album', rating: 10, review_text: 'Obra prima absoluta' },
      { item_type: 'track', rating: 1, review_text: 'Não curti' },
      { item_type: 'artist', rating: 8, review_text: 'Bom artista' },
    ];
    render(<ProfileBadges reviews={reviews} />);
    expect(screen.getByText(/Primeira Nota/)).toBeInTheDocument();
    expect(screen.getByText(/Obra-Prima/)).toBeInTheDocument();
    expect(screen.getByText(/Crítico Sincero/)).toBeInTheDocument();
    expect(screen.getByText(/Eclético/)).toBeInTheDocument();
  });
});
