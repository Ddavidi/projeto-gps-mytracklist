import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import SpotifyRateSuggestions from './SpotifyRateSuggestions';
import { getRateSuggestions } from '../services/spotify';
import { saveReview } from '../services/reviews';

vi.mock('../services/spotify', () => ({ getRateSuggestions: vi.fn() }));
vi.mock('../services/reviews', () => ({ saveReview: vi.fn() }));

const wrap = () => render(<MemoryRouter><SpotifyRateSuggestions /></MemoryRouter>);

describe('SpotifyRateSuggestions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('dá a nota direto no cartão do álbum', async () => {
    getRateSuggestions.mockResolvedValue({
      albums: [{ type: 'album', id: 'a1', name: 'Blonde', artist: 'Frank Ocean', imageUrl: 'b.jpg' }],
      tracks: [{ type: 'track', id: 't1', name: 'Nights', artist: 'Frank Ocean', imageUrl: 'b.jpg' }],
    });
    saveReview.mockResolvedValue({ reviewId: 1 });
    wrap();
    expect(await screen.findByText('Blonde')).toBeInTheDocument();
    const slider = screen.getByRole('slider');
    slider.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 30, height: 30, x: 0, y: 0 });
    fireEvent.pointerDown(slider, { clientX: 95, pointerType: 'touch', pointerId: 1, button: 0 });
    fireEvent.pointerUp(slider, { clientX: 95, pointerType: 'touch', pointerId: 1 });
    await waitFor(() => expect(saveReview).toHaveBeenCalledWith('album', 'a1', 10, null, null, { itemName: 'Blonde', itemImageUrl: 'b.jpg' }));
    expect(await screen.findByText('Nota 10/10 salva')).toBeInTheDocument();
  });

  it('troca para músicas', async () => {
    getRateSuggestions.mockResolvedValue({
      albums: [{ type: 'album', id: 'a1', name: 'Blonde', artist: 'Frank Ocean' }],
      tracks: [{ type: 'track', id: 't1', name: 'Nights', artist: 'Frank Ocean' }],
    });
    wrap();
    fireEvent.click(await screen.findByRole('button', { name: 'Músicas' }));
    expect(screen.getByText('Nights')).toBeInTheDocument();
  });

  it('sem Spotify conectado (erro) ou sem nada novo: não aparece', async () => {
    getRateSuggestions.mockRejectedValue(new Error('403'));
    const { container } = wrap();
    await waitFor(() => expect(getRateSuggestions).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
