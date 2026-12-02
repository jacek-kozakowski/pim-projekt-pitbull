import { Screen } from '@/components/screen';
import { ThemedButton } from '@/components/themed-button';
import { ThemedText } from '@/components/themed-text';
import { supabase } from '@/lib/supabase';

export default function ProfileErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen centered style={{ gap: 16 }}>
      <ThemedText style={{ textAlign: 'center' }}>
        Nie udało się pobrać profilu. Sprawdź połączenie z internetem i spróbuj ponownie.
      </ThemedText>
      <ThemedButton title="Spróbuj ponownie" onPress={onRetry} style={{ alignSelf: 'stretch' }} />
      <ThemedButton variant="link" title="Wyloguj się" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
