import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import LoginScreen from '@/components/login-screen';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signInWithOAuth: jest.fn(),
      setSession: jest.fn(),
    },
  },
}));
jest.mock('@/components/idle-reels', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-linking', () => ({ createURL: () => 'jednorekibandyta://' }));
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

const auth = supabase.auth as unknown as Record<string, jest.Mock>;

async function type(placeholder: string, text: string) {
  await fireEvent.changeText(screen.getByPlaceholderText(placeholder), text);
}

async function press(title: string) {
  await fireEvent.press(screen.getByText(title));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

describe('Ekran logowania', () => {
  it('przy pustych polach pokazuje komunikat i nie pyta serwera', async () => {
    await render(<LoginScreen />);

    await press('Zaloguj');

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Uzupełnij wszystkie pola');
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('wysyła na serwer wpisany e-mail i hasło', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await render(<LoginScreen />);

    await type('E-mail', 'student@example.com');
    await type('Hasło (min. 6 znaków)', 'tajne123');
    await press('Zaloguj');

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'student@example.com',
      password: 'tajne123',
    });
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('po złym haśle pokazuje błąd i pozwala spróbować jeszcze raz', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    await render(<LoginScreen />);

    await type('E-mail', 'student@example.com');
    await type('Hasło (min. 6 znaków)', 'zle-haslo');
    await press('Zaloguj');

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Invalid login credentials');
    expect(screen.getByText('Zaloguj')).toBeTruthy();
  });

  it('rejestruje z nickiem, prosi o sprawdzenie poczty i wraca do logowania', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await render(<LoginScreen />);

    await press('Utwórz konto');
    await type('Nick', 'Kowalski');
    await type('E-mail', 'student@example.com');
    await type('Hasło (min. 6 znaków)', 'tajne123');
    await press('Zarejestruj');

    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'student@example.com',
      password: 'tajne123',
      options: { data: { nick: 'Kowalski' } },
    });
    expect(Alert.alert).toHaveBeenCalledWith('Success', expect.stringContaining('skrzynkę'));
    expect(screen.getByText('Zaloguj')).toBeTruthy();
  });

  it('pokazuje komunikat, gdy logowanie przez Google się nie uda', async () => {
    auth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://example.com' }, error: null });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'jednorekibandyta://?error=access_denied&error_description=Odmowa+dostepu',
    });
    await render(<LoginScreen />);

    await press('Zaloguj przez Google');

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Odmowa dostepu');
    expect(auth.setSession).not.toHaveBeenCalled();
  });
});
