import { act, fireEvent, render, screen } from '@testing-library/react-native';

import QuizModal from '@/components/quiz-modal';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

const rpc = supabase.rpc as unknown as jest.Mock;

const QUESTION = { attempt_id: 7, question: 'Stolica Polski?', options: ['Kraków', 'Warszawa'] };

function server(answers: Record<string, { data: unknown; error: { message: string } | null }>) {
  rpc.mockImplementation(async (name: string) => answers[name]);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Quiz', () => {
  it('pokazuje pytanie i wszystkie odpowiedzi z serwera', async () => {
    server({ get_quiz_question: { data: QUESTION, error: null } });

    await render(<QuizModal onClose={jest.fn()} />);

    expect(screen.getByText('Stolica Polski?')).toBeTruthy();
    expect(screen.getByText('Kraków')).toBeTruthy();
    expect(screen.getByText('Warszawa')).toBeTruthy();
  });

  it('wysyła wybraną odpowiedź, a za dobrą pokazuje nagrodę', async () => {
    server({
      get_quiz_question: { data: QUESTION, error: null },
      answer_quiz: { data: { correct: true, reward: 50 }, error: null },
    });
    await render(<QuizModal onClose={jest.fn()} />);

    await fireEvent.press(screen.getByText('Warszawa'));

    expect(rpc).toHaveBeenCalledWith('answer_quiz', { p_attempt_id: 7, p_answer: 1 });
    expect(screen.getByText('Dobra odpowiedź! Dostajesz +50 ECTS.')).toBeTruthy();
    expect(screen.queryByText(/Spróbuj ponownie/)).toBeNull();
  });

  it('po złej odpowiedzi każe czekać 30 sekund', async () => {
    server({
      get_quiz_question: { data: QUESTION, error: null },
      answer_quiz: { data: { correct: false }, error: null },
    });
    await render(<QuizModal onClose={jest.fn()} />);

    await fireEvent.press(screen.getByText('Kraków'));
    expect(screen.getByText('Spróbuj ponownie (30 s)')).toBeTruthy();

    for (let s = 0; s < 30; s++) {
      await act(async () => jest.advanceTimersByTime(1000));
    }
    expect(screen.getByText('Spróbuj ponownie')).toBeTruthy();
  });

  it('odczytuje z błędu serwera, ile sekund zostało do kolejnego pytania', async () => {
    server({ get_quiz_question: { data: null, error: { message: 'quiz_cooldown:12' } } });

    await render(<QuizModal onClose={jest.fn()} />);

    expect(screen.getByText('Odczekaj chwilę przed kolejnym pytaniem.')).toBeTruthy();
    expect(screen.getByText('Spróbuj ponownie (12 s)')).toBeTruthy();
  });

  it('po błędzie połączenia pozwala pobrać pytanie jeszcze raz', async () => {
    server({ get_quiz_question: { data: null, error: { message: 'Network request failed' } } });
    await render(<QuizModal onClose={jest.fn()} />);
    expect(
      screen.getByText('Nie udało się połączyć z serwerem. Spróbuj ponownie później.'),
    ).toBeTruthy();

    server({ get_quiz_question: { data: QUESTION, error: null } });
    await fireEvent.press(screen.getByText('Spróbuj ponownie'));

    expect(screen.getByText('Stolica Polski?')).toBeTruthy();
  });
});
