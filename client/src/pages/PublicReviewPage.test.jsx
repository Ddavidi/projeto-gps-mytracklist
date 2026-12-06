import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { vi } from 'vitest';
import PublicReviewPage from './PublicReviewPage';
import { PlayerProvider } from '../context/PlayerContext';
import { getReviewForViewer, getReviewComments, getPublicReview } from '../services/reviews';

const auth = { isAuthenticated: true, user: { id: 9, username: 'alice' } };
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../services/reviews', () => ({
  getPublicReview: vi.fn(),
  getReviewForViewer: vi.fn(),
  getReviewComments: vi.fn(),
  addReviewComment: vi.fn(),
}));
vi.mock('../services/api', () => ({ default: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), delete: vi.fn() } }));

const review = {
  id: 7,
  item_id: 'a1',
  item_type: 'album',
  item_name: 'Sempiternal',
  item_image_url: '',
  rating: 9,
  review_text: 'Disco forte',
  author_id: 9,
  author_username: 'alice',
  author_name: 'Alice',
  likes_count: 0,
  comments_count: 2,
  is_liked: false,
  vibe_tags: [],
  createdAt: '2026-12-01T10:00:00Z',
};

const renderAt = (url) =>
  render(
    <PlayerProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/review/:id" element={<PublicReviewPage />} />
        </Routes>
      </MemoryRouter>
    </PlayerProvider>
  );

describe('Abrir a review de uma notificação', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.isAuthenticated = true;
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('com ?comment=ID abre os comentários e rola até o comentário', async () => {
    getReviewForViewer.mockResolvedValue(review);
    getReviewComments.mockResolvedValue([
      { id: 3, content: 'Primeiro', user_username: 'bob', created_at: '2026-12-01T11:00:00Z' },
      { id: 4, content: 'Esse aqui', user_username: 'carol', created_at: '2026-12-01T12:00:00Z' },
    ]);
    renderAt('/review/7?comment=4');
    expect(await screen.findByText('Esse aqui')).toBeInTheDocument();
    expect(getReviewForViewer).toHaveBeenCalledWith('7');
    expect(getReviewComments).toHaveBeenCalledWith(7);
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    const target = document.getElementById('comment-4');
    expect(Element.prototype.scrollIntoView.mock.instances[0]).toBe(target);
  });

  it('sem ?comment, mostra o cartão sem abrir os comentários', async () => {
    getReviewForViewer.mockResolvedValue(review);
    renderAt('/review/7');
    expect(await screen.findByText('Sempiternal')).toBeInTheDocument();
    expect(getReviewComments).not.toHaveBeenCalled();
  });

  it('sem acesso (403): explica que a avaliação não está disponível', async () => {
    getReviewForViewer.mockRejectedValue({ response: { status: 403 } });
    renderAt('/review/7?comment=4');
    expect(await screen.findByText('Você não tem acesso a esta avaliação.')).toBeInTheDocument();
  });

  it('sem login continua usando a página pública', async () => {
    auth.isAuthenticated = false;
    getPublicReview.mockResolvedValue({ ...review, author: { name: 'Alice' } });
    renderAt('/review/7');
    await waitFor(() => expect(getPublicReview).toHaveBeenCalledWith('7'));
    expect(getReviewForViewer).not.toHaveBeenCalled();
  });
});
