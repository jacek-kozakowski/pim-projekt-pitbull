import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import GameScreen from '@/app/index';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('@/lib/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/haptics', () => ({
  haptic: { impact: jest.fn(), select: jest.fn(), success: jest.fn() },
}));

const mockSounds = {
  playSpin: jest.fn(),
  stopSpin: jest.fn(),
  playWin: jest.fn(),
  playBigWin: jest.fn(),
};
jest.mock('@/hooks/use-game-sounds', () => ({ useGameSounds: () => mockSounds }));

const mockReels = new Map<number, () => void>();
jest.mock('@/components/reel', () => ({
  __esModule: true,
  ITEM_H: 80,
  default: ({ delay, onStop }: { delay: number; onStop: () => void }) => {
    mockReels.set(delay, onStop);
    return null;
  },
}));

const rpc = supabase.rpc as unknown as jest.Mock;
const refreshProfile = jest.fn();

async function renderGame(balance: number) {
  (useAuth as jest.Mock).mockReturnValue({
    profile: { nick: 'Tester', balance, nick_confirmed: true },
    refreshProfile,
  });
  await render(<GameScreen />);
}

async function press(title: string) {
  await fireEvent.press(screen.getByText(title));
}

async function pressWithoutWaiting(title: string) {
  await fireEvent(screen.getByText(title), 'click', {});
}

function delayAnswer() {
  let resolve: (value: unknown) => void;
  rpc.mockReturnValue(new Promise((r) => (resolve = r)));
  return (value: unknown) => act(async () => resolve(value));
}

async function stopAllReels() {
  for (const delay of [0, 300, 600]) {
    await act(async () => mockReels.get(delay)!());
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReels.clear();
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  refreshProfile.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Ekran gry', () => {
  it('pokazuje nick i saldo gracza', async () => {
    await renderGame(100);

    expect(screen.getByText('Cześć, Tester')).toBeTruthy();
    expect(screen.getByText('100 ECTS')).toBeTruthy();
  });

  it('nie pozwala zakręcić, gdy stawka jest wyższa niż saldo', async () => {
    await renderGame(3);

    await press('SPIN');

    expect(Alert.alert).toHaveBeenCalledWith('Brak środków', expect.any(String));
    expect(rpc).not.toHaveBeenCalled();
  });

  it('wysyła na serwer wybraną stawkę i odejmuje ją dopiero po odpowiedzi', async () => {
    const answer = delayAnswer();
    await renderGame(100);

    await press('10 ECTS');
    await pressWithoutWaiting('SPIN');
    expect(rpc).toHaveBeenCalledWith('spin', { p_bet: 10 });
    expect(screen.getByText('100 ECTS')).toBeTruthy();
    expect(mockSounds.playSpin).not.toHaveBeenCalled();

    await answer({ data: { win: 0, reels: [0, 1, 2] }, error: null });
    expect(screen.getByText('90 ECTS')).toBeTruthy();
    expect(mockSounds.playSpin).toHaveBeenCalledTimes(1);
    expect(screen.getByText('-10')).toBeTruthy();
  });

  it('po wygranej pokazuje kwotę i odtwarza zwykły dźwięk wygranej', async () => {
    rpc.mockResolvedValue({ data: { win: 20, reels: [1, 1, 2] }, error: null });
    await renderGame(100);

    await press('SPIN');
    await stopAllReels();

    expect(screen.getByText('Wygrana: +20 ECTS')).toBeTruthy();
    expect(mockSounds.playWin).toHaveBeenCalledTimes(1);
    expect(mockSounds.playBigWin).not.toHaveBeenCalled();
    expect(refreshProfile).toHaveBeenCalledTimes(1);
  });

  it('odtwarza dźwięk dużej wygranej od 10-krotności stawki', async () => {
    rpc.mockResolvedValue({ data: { win: 50, reels: [0, 0, 0] }, error: null });
    await renderGame(100);

    await press('SPIN');
    await stopAllReels();

    expect(mockSounds.playBigWin).toHaveBeenCalledTimes(1);
    expect(mockSounds.playWin).not.toHaveBeenCalled();
  });

  it('po przegranej pokazuje pustą rundę dopiero, gdy staną wszystkie bębny', async () => {
    rpc.mockResolvedValue({ data: { win: 0, reels: [0, 1, 2] }, error: null });
    await renderGame(100);

    await press('SPIN');
    await act(async () => mockReels.get(0)!());
    await act(async () => mockReels.get(300)!());
    expect(screen.queryByText('Pusta runda')).toBeNull();

    await act(async () => mockReels.get(600)!());
    expect(screen.getByText('Pusta runda')).toBeTruthy();
    expect(mockSounds.playWin).not.toHaveBeenCalled();
  });

  it('po błędzie sieci pokazuje komunikat i w ogóle nie odejmuje stawki', async () => {
    const answer = delayAnswer();
    await renderGame(100);

    await pressWithoutWaiting('SPIN');
    expect(screen.getByText('100 ECTS')).toBeTruthy();
    expect(screen.queryByText('-5')).toBeNull();

    await answer({ data: null, error: { message: 'TypeError: Network request failed' } });
    expect(screen.queryByText('-5')).toBeNull();
    expect(Alert.alert).toHaveBeenCalledWith('Błąd', 'Błąd sieci, spróbuj ponownie później.');
    expect(screen.getByText('100 ECTS')).toBeTruthy();
    expect(screen.getByText('SPIN')).toBeTruthy();
    expect(mockSounds.playSpin).not.toHaveBeenCalled();
  });

  it('przy zerowym saldzie zamiast SPIN daje przycisk otwierający quiz', async () => {
    rpc.mockResolvedValue({
      data: { attempt_id: 1, question: 'Ile to 2 + 2?', options: ['3', '4'] },
      error: null,
    });
    await renderGame(0);

    expect(screen.queryByText('SPIN')).toBeNull();
    await press('Przywróć punkty');

    expect(rpc).toHaveBeenCalledWith('get_quiz_question');
    expect(screen.getByText('Ile to 2 + 2?')).toBeTruthy();
  });
});
