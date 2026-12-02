import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import LoginScreen from '@/components/login-screen';
import NickScreen from '@/components/nick-screen';
import ProfileErrorScreen from '@/components/profile-error-screen';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthProvider, useAuth } from '@/lib/auth';
import '@/lib/reminders';
import { loadThemePreference } from '@/lib/theme-preference';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { refreshReminders } from '@/lib/reminders';
import { loadSettings } from '@/lib/settings';

SplashScreen.preventAutoHideAsync();



function Gate() {
  const { session, profile, loading, hasProfileError, refreshProfile } = useAuth();


  if (loading) return null;
  if (!session) return <LoginScreen />;
  if (!profile) return hasProfileError ? <ProfileErrorScreen onRetry={() => refreshProfile()} /> : null;
  if (!profile.nick_confirmed) return <NickScreen onDone={() => refreshProfile()} />;
  return <AppTabs />;
}

export default function TabLayout() {
  const dark = useColorScheme() === 'dark';

  useEffect(() => {
    loadThemePreference();
    loadSettings();
    refreshReminders();
  }, []);

  const base = dark ? DarkTheme : DefaultTheme;
  const colors = Colors[dark ? 'dark' : 'light'];

  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.backgroundSelected,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <AuthProvider>
        <AnimatedSplashOverlay />
        <Gate />
      </AuthProvider>
    </ThemeProvider>
  );
}