import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { vi } from 'vitest';
import AlbumTrackRater from './AlbumTrackRater';
import api from '../services/api';
import { saveReview } from '../services/reviews';

vi.mock('../services/api', () => ({ default: { post: vi.fn() } }));
vi.mock('../services/reviews', () => ({ saveReview: vi.fn() }));

const album = {
  name: 'Sempiternal',
  artist: 'BMTH',
  imageUrl: 'capa.jpg',
  tracks: [
    { id: 't1', name: 'Can You Feel My Heart', artist: 'BMTH' },
    { id: 't2', name: 'The House of Wolves', artist: 'BMTH' },
  ],
};

function tap(slider, score) {
  slider.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 30, height: 30, x: 0, y: 0 });
  const clientX = score * 10 - 5;
  fireEvent.pointerDown(slider, { clientX, pointerType: 'touch', pointerId: 1, button: 0 });
  fireEvent.pointerUp(slider, { clientX, pointerType: 'touch', pointerId: 1 });
}

describe('AlbumTrackRater — faixa por faixa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => vi.useRealTimers());

  it('nota salva e avança sozinho; no fim mostra a média', async () => {
    api.post.mockResolvedValue({ data: [] });
    saveReview.mockResolvedValue({ reviewId: 99 });
    const onSaved = vi.fn();
    render(<AlbumTrackRater open onClose={() => {}} album={album} onSaved={onSaved} />);

    expect(await screen.findByText('Can You Feel My Heart')).toBeInTheDocument();
    tap(screen.getByRole('slider'), 9);
    await waitFor(() => expect(saveReview).toHaveBeenCalledWith('track', 't1', 9, null, null, { itemName: 'Can You Feel My Heart', itemImageUrl: 'capa.jpg' }));
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByText('The House of Wolves')).toBeInTheDocument();

    tap(screen.getByRole('slider'), 7);
    await waitFor(() => expect(saveReview).toHaveBeenCalledTimes(2));
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByText('2 de 2 faixas avaliadas')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalledTimes(2);
  });

  it('faixa já avaliada: mostra a nota e atualiza a mesma review sem apagar o texto', async () => {
    api.post.mockResolvedValue({ data: [{ id: 5, item_id: 't1', rating: 6, review_text: 'Gosto muito' }] });
    saveReview.mockResolvedValue({});
    render(<AlbumTrackRater open onClose={() => {}} album={album} />);
    const slider = await screen.findByRole('slider');
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '6'));
    tap(slider, 8);
    await waitFor(() => expect(saveReview).toHaveBeenCalledWith('track', 't1', 8, 'Gosto muito', 5, expect.any(Object)));
  });

  it('pular não salva nada', async () => {
    api.post.mockResolvedValue({ data: [] });
    render(<AlbumTrackRater open onClose={() => {}} album={album} />);
    await screen.findByText('Can You Feel My Heart');
    fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
    expect(screen.getByText('The House of Wolves')).toBeInTheDocument();
    expect(saveReview).not.toHaveBeenCalled();
  });
});
