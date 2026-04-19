import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function SetupScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.container, { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Konfigurasi Supabase</Text>
      <Text style={styles.body}>
        Buat file{' '}
        <Text style={styles.mono}>.env</Text> di folder{' '}
        <Text style={styles.mono}>Native</Text> dengan isi yang sama seperti proyek web (
        <Text style={styles.mono}>NEXT_PUBLIC_SUPABASE_URL</Text> →{' '}
        <Text style={styles.mono}>EXPO_PUBLIC_SUPABASE_URL</Text>, dan anon key →{' '}
        <Text style={styles.mono}>EXPO_PUBLIC_SUPABASE_ANON_KEY</Text>
        ), lalu jalankan ulang <Text style={styles.mono}>npx expo start</Text>.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#fff7ed' },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 16,
  },
  body: {
    fontSize: 15,
    lineHeight: 24,
    color: '#4b5563',
  },
  mono: {
    fontFamily: 'monospace',
    fontSize: 13,
    color: '#b45309',
  },
});
