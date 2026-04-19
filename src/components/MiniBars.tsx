import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

export function MiniBars({
  label,
  points,
  color,
}: {
  label: string;
  points: { date: string; value: number }[];
  color: string;
}) {
  const { width } = useWindowDimensions();
  const count = width < 360 ? 6 : 8;
  const slice = points.slice(-count);
  const max = Math.max(...slice.map((d) => d.value), 1);
  const narrow = width < 400;
  return (
    <View style={styles.chartCard}>
      <Text style={styles.sectionTitle}>{label}</Text>
      {narrow ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.barScroll}>
          <View style={styles.barRowInner}>
            {slice.map((d, i) => {
              const h = Math.max((d.value / max) * 72, 4);
              return (
                <View key={i} style={styles.barColNarrow}>
                  <View style={[styles.barFill, { height: h, backgroundColor: color }]} />
                  <Text style={styles.barLabel} numberOfLines={1}>
                    {d.date}
                  </Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.barRowInner}>
          {slice.map((d, i) => {
            const h = Math.max((d.value / max) * 72, 4);
            return (
              <View key={i} style={styles.barCol}>
                <View style={[styles.barFill, { height: h, backgroundColor: color }]} />
                <Text style={styles.barLabel} numberOfLines={1}>
                  {d.date}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chartCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  barScroll: {
    paddingRight: 8,
  },
  barRowInner: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
    minHeight: 88,
    flex: 1,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barColNarrow: {
    width: 38,
    alignItems: 'center',
  },
  barFill: {
    width: '80%',
    borderRadius: 4,
    marginBottom: 6,
  },
  barLabel: {
    fontSize: 9,
    color: '#9ca3af',
    textAlign: 'center',
  },
});
