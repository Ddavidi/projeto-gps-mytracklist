import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MentionTextField from './MentionTextField';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'diego' } }),
}));

vi.mock('../services/social', () => ({
  getFollowing: vi.fn().mockResolvedValue([
    { id: 2, username: 'mariana', name: 'Mariana Silva', avatar_url: '' },
    { id: 3, username: 'lucas', name: 'Lucas Costa', avatar_url: '' },
  ]),
}));

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({
      data: [{ id: 4, username: 'marcelo', name: 'Marcelo', avatar_url: '' }],
    }),
  },
}));

function Wrapper() {
  const [val, setVal] = useState('');
  return (
    <MentionTextField
      value={val}
      onChange={setVal}
      placeholder="Escreva uma review"
    />
  );
}

describe('MentionTextField', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('abre a lista de sugestões imediatamente ao digitar @ e insere @usuario ao clicar', async () => {
    render(<Wrapper />);
    const input = screen.getByPlaceholderText('Escreva uma review');

    fireEvent.change(input, { target: { value: 'Escutei com @', selectionStart: 13 } });

    await waitFor(() => {
      expect(screen.getByText('@mariana')).toBeInTheDocument();
      expect(screen.getByText('@lucas')).toBeInTheDocument();
    });

    fireEvent.mouseDown(screen.getByText('@mariana'));

    expect(input.value).toBe('Escutei com @mariana ');
  });
});
