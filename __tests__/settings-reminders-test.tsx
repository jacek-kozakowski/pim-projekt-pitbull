import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Alert } from 'react-native';

import Settings from '@/app/settings';
import { haptic } from '@/lib/haptics';
import { disableReminders, enableReminders, isRemindersEnabled } from '@/lib/reminders';
import { isOn, loadSettings, setSetting } from '@/lib/settings';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
}));

const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

function permission(status: 'granted' | 'denied') {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'undetermined' });
  (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue({ status });
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await AsyncStorage.clear();
  await loadSettings();
});

describe('Ustawienia', () => {
  it('na nowym telefonie dźwięk i wibracje są włączone', () => {
    expect(isOn('sound')).toBe(true);
    expect(isOn('haptics')).toBe(true);
  });

  it('zapisuje zmianę w pamięci telefonu i odczytuje ją przy starcie', async () => {
    await setSetting('sound', false);
    expect(await AsyncStorage.getItem('sound')).toBe('off');

    await AsyncStorage.setItem('haptics', 'off');
    await loadSettings();
    expect(isOn('sound')).toBe(false);
    expect(isOn('haptics')).toBe(false);
  });

  it('przy włączonych wibracjach telefon wibruje', () => {
    haptic.impact();
    haptic.select();
    haptic.success();

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('przy wyłączonych wibracjach telefon nie wibruje', async () => {
    await setSetting('haptics', false);

    haptic.impact();
    haptic.select();
    haptic.success();

    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});

describe('Przypomnienia', () => {
  it('bez zgody użytkownika nie planuje powiadomień', async () => {
    permission('denied');

    expect(await enableReminders()).toBe(false);

    expect(schedule).not.toHaveBeenCalled();
    expect(await isRemindersEnabled()).toBe(false);
  });

  it('po zgodzie planuje 4 różne powiadomienia: o 8, 12, 16 i 20', async () => {
    permission('granted');

    expect(await enableReminders()).toBe(true);

    const planned = schedule.mock.calls.map(([notification]) => notification);
    expect(planned.map((n) => n.trigger.hour)).toEqual([8, 12, 16, 20]);
    expect(new Set(planned.map((n) => n.content.body)).size).toBe(4);
    expect(await isRemindersEnabled()).toBe(true);
  });

  it('po wyłączeniu kasuje zaplanowane powiadomienia', async () => {
    permission('granted');
    await enableReminders();
    (Notifications.cancelAllScheduledNotificationsAsync as jest.Mock).mockClear();

    await disableReminders();

    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(await isRemindersEnabled()).toBe(false);
  });

  it('na ekranie ustawień po odmowie pokazuje komunikat i nie włącza przełącznika', async () => {
    permission('denied');
    await render(<Settings />);
    const reminders = () => screen.getAllByRole('switch')[3];

    await fireEvent(reminders(), 'valueChange', true);

    expect(Alert.alert).toHaveBeenCalledWith('Brak zgody', expect.any(String));
    expect(reminders().props.value).toBe(false);
  });
});
