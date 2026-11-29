import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import FollowSuggestions from './FollowSuggestions';
import FriendsScoreBanner from './FriendsScoreBanner';
import { followUser, getFollowSuggestions } from '../services/social';

vi.mock('../services/social', () => ({ followUser: vi.fn(), getFollowSuggestions: vi.fn() }));

const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('FollowSuggestions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mostra compatibilidade para gosto parecido e "popular" para o resto', async () => {
    getFollowSuggestions.mockResolvedValue([
      { id: 2, username: 'bob', name: 'Bob', score: 92, common_count: 5, reason: 'taste' },
      { id: 3, username: 'erin', name: '', score: null, common_count: 0, reason: 'popular' },
    ]);
    wrap(<FollowSuggestions />);
    expect(await screen.findByText('92% compatível · 5 em comum')).toBeInTheDocument();
    expect(screen.getByText('erin')).toBeInTheDocument();
    expect(screen.getByText('Popular no MyTrackList')).toBeInTheDocument();
  });

  it('seguir muda o botão; perfil privado vira "Pedido enviado"', async () => {
    getFollowSuggestions.mockResolvedValue([
      { id: 2, username: 'bob', name: 'Bob', score: 92, common_count: 5, reason: 'taste' },
      { id: 3, username: 'erin', name: 'Erin', score: 80, common_count: 2, reason: 'taste' },
    ]);
    followUser.mockImplementation(async (id) => ({ status: id === 3 ? 'requested' : 'following' }));
    wrap(<FollowSuggestions />);
    const [b1, b2] = await screen.findAllByRole('button', { name: 'Seguir' });
    fireEvent.click(b1);
    fireEvent.click(b2);
    expect(await screen.findByRole('button', { name: 'Seguindo' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Pedido enviado' })).toBeDisabled();
    expect(followUser).toHaveBeenCalledWith(2);
  });

  it('sem sugestões, não mostra nada', async () => {
    getFollowSuggestions.mockResolvedValue([]);
    const { container } = wrap(<FollowSuggestions />);
    await waitFor(() => expect(getFollowSuggestions).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

describe('FriendsScoreBanner', () => {
  it('mostra a média dos amigos e abre a aba de amigos ao tocar', () => {
    const onShow = vi.fn();
    render(<FriendsScoreBanner reviews={[{ author_id: 1, rating: 9 }, { author_id: 2, rating: 8 }]} onShowFriends={onShow} />);
    expect(screen.getByText('8,5')).toBeInTheDocument();
    expect(screen.getByText('Média de 2 amigos que você segue')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
    expect(onShow).toHaveBeenCalled();
  });

  it('nenhum amigo avaliou: não aparece', () => {
    const { container } = render(<FriendsScoreBanner reviews={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
