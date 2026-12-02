import { act, render, renderHook, screen } from '@testing-library/react-native';

import Profile from '@/app/profile';
import { Period, useLeaderboard } from '@/hooks/use-leaderboard';
import { useSpinHistory } from '@/hooks/use-spin-history';
import { supabase } from '@/lib/supabase';

const mockRange = jest.fn();
jest.mock('@/lib/supabase', () => {
  const query = { select: () => query, order: () => query, range: (...a: unknown[]) => mockRange(...a) };
  return { supabase: { rpc: jest.fn(), from: () => query } };
});
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ profile: { nick: 'Kowalski', balance: 100, nick_confirmed: true } }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

const rpc = supabase.rpc as unknown as jest.Mock;

const row = (nick: string) => ({ user_id: nick, nick, spins: 10, net: 50, win_pct: 30 });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Ranking', () => {
  it('pobiera graczy dla wybranego okresu', async () => {
    rpc.mockResolvedValue({ data: [row('Ania'), row('Bartek')], error: null });

    const { result } = await renderHook(() => useLeaderboard('week'));

    expect(rpc).toHaveBeenCalledWith('leaderboard', { p_period: 'week' });
    expect(result.current.rows.map((r) => r.nick)).toEqual(['Ania', 'Bartek']);
    expect(result.current.loading).toBe(false);
  });

  it('po błędzie serwera zwraca komunikat dla użytkownika', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });

    const { result } = await renderHook(() => useLeaderboard('day'));

    expect(result.current.error).toContain('Nie udało się pobrać rankingu');
    expect(result.current.rows).toEqual([]);
  });

  it('przy szybkiej zmianie zakładki pomija spóźnioną odpowiedź', async () => {
    const answer: Record<string, (value: unknown) => void> = {};
    rpc.mockImplementation(
      (_name: string, { p_period }: { p_period: string }) =>
        new Promise((resolve) => {
          answer[p_period] = resolve;
        }),
    );
    const { result, rerender } = await renderHook((period: Period) => useLeaderboard(period), {
      initialProps: 'day',
    });
    await rerender('all');

    await act(async () => answer.all({ data: [row('Ogolem')], error: null }));
    await act(async () => answer.day({ data: [row('Dzis')], error: null }));

    expect(result.current.rows.map((r) => r.nick)).toEqual(['Ogolem']);
  });
});

describe('Historia gier', () => {
  it('pobiera z serwera tylko wybraną stronę', async () => {
    mockRange.mockResolvedValue({ data: [], count: 30, error: null });

    const { result } = await renderHook(() => useSpinHistory(2, 8));

    expect(mockRange).toHaveBeenCalledWith(16, 23);
    expect(result.current.total).toBe(30);
  });

  it('przy braku gier zachęca do pierwszego obrotu', async () => {
    mockRange.mockResolvedValue({ data: [], count: 0, error: null });

    await render(<Profile />);

    expect(screen.getByText('Brak obrotów. Zagraj pierwszy!')).toBeTruthy();
    expect(screen.queryByText('Dalej')).toBeNull();
  });
});
