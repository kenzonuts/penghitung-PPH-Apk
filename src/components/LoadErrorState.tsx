import { StyleSheet, Text, View } from 'react-native';
import { Button } from './ui/Button';

type Props = {
  message: string;
  onRetry: () => void;
};

export function LoadErrorState({ message, onRetry }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Gagal memuat data</Text>
      <Text style={styles.msg}>{message}</Text>
      <Button title="Coba lagi" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f9fafb',
    gap: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  msg: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 22,
  },
});
