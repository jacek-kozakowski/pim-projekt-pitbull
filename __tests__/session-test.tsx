import { fireEvent, render, screen } from '@testing-library/react-native';

import RootLayout from '@/app/_layout';
import { supabase } from '@/lib/supabase';

const mockSingle = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: jest.fn(),
    },
    from: () => ({ select: () => ({ eq: () => ({ single: mockSingle }) }) }),
  },
}));
jest.mock('expo-router', () => ({
  DarkTheme: { colors: {} },
  DefaultTheme: { colors: {} },
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn() }));
jest.mock('@/lib/reminders', () => ({ refreshReminders: jest.fn() }));
jest.mock('@/components/animated-icon', () => ({ AnimatedSplashOverlay: () => null }));
jest.mock('@/components/login-screen', () => {
  const { Text } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <Text>EKRAN LOGOWANIA</Text> };
});
jest.mock('@/components/nick-screen', () => {
  const { Text } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <Text>EKRAN NICKU</Text> };
});
jest.mock('@/components/app-tabs', () => {
  const { Text } = jest.requireActual('react-native');
  const { useAuth } = jest.requireActual('@/lib/auth');
  return {
    __esModule: true,
    default: function MockTabs() {
      const { profile, refreshProfile } = useAuth();
      return <Text onPress={refreshProfile}>GRA: {profile.nick}</Text>;
    },
  };
});

const getSession = supabase.auth.getSession as unknown as jest.Mock;

const PROFILE = { nick: 'Kowalski', balance: 100, nick_confirmed: true };
const NETWORK_ERROR = { data: null, error: { message: 'Network request failed' } };

beforeEach(() => {
  jest.clearAllMocks();
  getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
});

describe('Sesja i profil', () => {
  it('niezalogowanemu pokazuje ekran logowania', async () => {
    getSession.mockResolvedValue({ data: { session: null } });

    await render(<RootLayout />);

    expect(await screen.findByText('EKRAN LOGOWANIA')).toBeTruthy();
  });

  it('zalogowanego bez potwierdzonego nicku prosi o nick', async () => {
    mockSingle.mockResolvedValue({ data: { ...PROFILE, nick_confirmed: false }, error: null });

    await render(<RootLayout />);

    expect(await screen.findByText('EKRAN NICKU')).toBeTruthy();
  });

  it('gdy nie uda się pobrać profilu, pokazuje komunikat i pozwala spróbować ponownie', async () => {
    mockSingle.mockResolvedValue(NETWORK_ERROR);
    await render(<RootLayout />);
    expect(await screen.findByText(/Nie udało się pobrać profilu/)).toBeTruthy();

    mockSingle.mockResolvedValue({ data: PROFILE, error: null });
    await fireEvent.press(screen.getByText('Spróbuj ponownie'));

    expect(await screen.findByText('GRA: Kowalski')).toBeTruthy();
  });

  it('gdy odświeżenie profilu się nie uda, gracz zostaje w grze', async () => {
    mockSingle.mockResolvedValue({ data: PROFILE, error: null });
    await render(<RootLayout />);
    const game = await screen.findByText('GRA: Kowalski');

    mockSingle.mockResolvedValue(NETWORK_ERROR);
    await fireEvent.press(game);

    expect(mockSingle).toHaveBeenCalledTimes(2);
    expect(screen.getByText('GRA: Kowalski')).toBeTruthy();
  });
});
