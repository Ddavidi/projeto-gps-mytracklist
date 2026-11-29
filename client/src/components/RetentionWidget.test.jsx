import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import RetentionWidget from './RetentionWidget';
import { getProgress, setYearlyGoal } from '../services/retention';
import { streakMessage } from '../utils/retention';

vi.mock('../services/retention', () => ({ getProgress: vi.fn(), setYearlyGoal: vi.fn() }));

const progress = (streak, goal) => ({ success: true, streak, goal: { year: 2026, ...goal } });

describe('streakMessage', () => {
  it('incentiva conforme a situação', () => {
    expect(streakMessage({ current: 0, best: 0, activeToday: false })).toMatch(/começar uma sequência/);
    expect(streakMessage({ current: 4, best: 6, activeToday: false })).toMatch(/não perder a sequência/);
    expect(streakMessage({ current: 6, best: 6, activeToday: true })).toMatch(/recorde/);
    expect(streakMessage({ current: 2, best: 6, activeToday: true })).toMatch(/Volte amanhã/);
  });
});

describe('RetentionWidget', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mostra a sequência e o progresso da meta', async () => {
    getProgress.mockResolvedValue(progress({ current: 5, best: 9, activeToday: true }, { target: 50, count: 37 }));
    render(<RetentionWidget />);
    expect(await screen.findByText('5 dias seguidos')).toBeInTheDocument();
    expect(screen.getByText(/Recorde: 9 dias/)).toBeInTheDocument();
    expect(screen.getByText('37/50')).toBeInTheDocument();
    expect(screen.getByText('Meta de 2026: faltam 13.')).toBeInTheDocument();
  });

  it('sem meta, convida a definir e salva', async () => {
    getProgress.mockResolvedValue(progress({ current: 1, best: 1, activeToday: true }, { target: null, count: 3 }));
    setYearlyGoal.mockResolvedValue({ success: true, target: 30 });
    render(<RetentionWidget />);
    fireEvent.click(await screen.findByRole('button', { name: 'Definir uma meta para o ano' }));
    fireEvent.change(screen.getByLabelText('Avaliações no ano'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(setYearlyGoal).toHaveBeenCalledWith(30));
    expect(await screen.findByText('3/30')).toBeInTheDocument();
  });

  it('meta batida', async () => {
    getProgress.mockResolvedValue(progress({ current: 0, best: 3, activeToday: false }, { target: 10, count: 12 }));
    render(<RetentionWidget />);
    expect(await screen.findByText('Meta de 2026 batida!')).toBeInTheDocument();
  });

  it('se a API falhar, não mostra nada', async () => {
    getProgress.mockRejectedValue(new Error('x'));
    const { container } = render(<RetentionWidget />);
    await waitFor(() => expect(getProgress).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
