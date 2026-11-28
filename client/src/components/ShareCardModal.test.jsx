import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import ShareCardModal from './ShareCardModal';
import { getTrackDetails } from '../services/spotify';
import * as card from '../utils/shareCard';

vi.mock('../services/spotify', () => ({
  getTrackDetails: vi.fn(),
  getAlbumDetails: vi.fn(),
  getArtistDetails: vi.fn(),
}));
vi.mock('../utils/shareCard', async (orig) => {
  const real = await orig();
  return {
    ...real,
    loadImage: vi.fn().mockResolvedValue(null),
    renderShareCard: vi.fn().mockResolvedValue(),
    canvasToBlob: vi.fn().mockResolvedValue(new Blob(['png'])),
    shareImage: vi.fn().mockResolvedValue('shared'),
    downloadBlob: vi.fn(),
  };
});

const review = { item_type: 'track', item_id: 't1', item_name: 'Ponte Aérea', item_image_url: 'f.jpg', rating: 10 };

describe('ShareCardModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getTrackDetails.mockResolvedValue({
      name: 'Ponte Aérea',
      artists: [{ name: 'Os Satélites' }],
      album: { name: 'Rotas', images: [{ url: 'capa.jpg' }] },
    });
  });

  it('desenha o Pôster em story com artista e álbum da música e a foto de quem compartilha', async () => {
    render(<ShareCardModal open onClose={() => {}} review={review} sharerAvatarUrl="eu.jpg" />);
    await waitFor(() => expect(card.renderShareCard).toHaveBeenCalled());
    const args = card.renderShareCard.mock.calls.at(-1)[1];
    expect(args).toMatchObject({
      template: 'poster',
      format: 'story',
      itemType: 'track',
      rating: 10,
      lines: { title: 'Ponte Aérea', artist: 'Os Satélites', album: 'Rotas' },
    });
    expect(card.loadImage).toHaveBeenCalledWith('capa.jpg');
    expect(card.loadImage).toHaveBeenCalledWith('eu.jpg');
  });

  it('troca para Capa cheia e para quadrado', async () => {
    render(<ShareCardModal open onClose={() => {}} review={review} />);
    await waitFor(() => expect(card.renderShareCard).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Capa cheia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quadrado 1:1' }));
    await waitFor(() =>
      expect(card.renderShareCard.mock.calls.at(-1)[1]).toMatchObject({ template: 'cover', format: 'square' })
    );
  });

  it('Compartilhar envia a imagem com nome de arquivo do item', async () => {
    render(<ShareCardModal open onClose={() => {}} review={review} />);
    const btn = await screen.findByRole('button', { name: 'Compartilhar' });
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);
    await waitFor(() => expect(card.shareImage).toHaveBeenCalled());
    expect(card.shareImage.mock.calls[0][1].fileName).toBe('mytracklist-ponte-aerea.png');
  });

  it('se o Spotify falhar, ainda gera o cartão com o nome salvo', async () => {
    getTrackDetails.mockRejectedValue(new Error('offline'));
    render(<ShareCardModal open onClose={() => {}} review={review} />);
    await waitFor(() => expect(card.renderShareCard).toHaveBeenCalled());
    expect(card.renderShareCard.mock.calls.at(-1)[1].lines.title).toBe('Ponte Aérea');
    expect(card.loadImage).toHaveBeenCalledWith('f.jpg');
  });
});
