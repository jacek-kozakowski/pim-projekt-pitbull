import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import NickScreen from '@/components/nick-screen';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

const rpc = supabase.rpc as unknown as jest.Mock;

async function saveNick(nick: string) {
  await fireEvent.changeText(screen.getByPlaceholderText('Nick'), nick);
  await fireEvent.press(screen.getByText('Zapisz'));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => { });
});

describe('Ekran wyboru nicku', () => {
  it('odrzuca nick krótszy niż 3 znaki (spacje się nie liczą)', async () => {
    const onDone = jest.fn();
    await render(<NickScreen onDone={onDone} />);

    await saveNick(' ab ');

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Nick musi mieć co najmniej 3 znaki');
    expect(rpc).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('mówi, że nick jest zajęty i nie przepuszcza dalej', async () => {
    rpc.mockResolvedValue({ error: { message: 'nick_taken' } });
    const onDone = jest.fn();
    await render(<NickScreen onDone={onDone} />);

    await saveNick('Kowalski');

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Ten nick jest już zajęty');
    expect(onDone).not.toHaveBeenCalled();
  });

  it('zapisuje poprawny nick i przechodzi dalej', async () => {
    rpc.mockResolvedValue({ error: null });
    const onDone = jest.fn();
    await render(<NickScreen onDone={onDone} />);

    await saveNick('Kowalski');

    expect(rpc).toHaveBeenCalledWith('set_nick', { p_nick: 'Kowalski' });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
