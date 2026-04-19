import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'default';

const colors: Record<Variant, { bg: string; text: string }> = {
  success: { bg: '#ecfdf5', text: '#047857' },
  warning: { bg: '#fffbeb', text: '#b45309' },
  danger: { bg: '#fef2f2', text: '#b91c1c' },
  info: { bg: '#eff6ff', text: '#1d4ed8' },
  default: { bg: '#f3f4f6', text: '#4b5563' },
};

export function Badge({ children, variant = 'default' }: { children: ReactNode; variant?: Variant }) {
  const c = colors[variant];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.text, { color: c.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  text: { fontSize: 12, fontWeight: '600' },
});
