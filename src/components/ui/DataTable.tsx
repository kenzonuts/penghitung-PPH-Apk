import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Card } from './Card';

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
};

type Props<T> = {
  columns: Column<T>[];
  data: T[];
  isLoading?: boolean;
  emptyMessage?: string;
  keyExtractor: (row: T, index: number) => string;
  page?: number;
  totalPages?: number;
  onPageChange?: (p: number) => void;
};

function TablePager({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <View style={styles.pager}>
      <Text style={styles.pagerText}>
        Hal {page} / {totalPages}
      </Text>
      <View style={styles.pagerBtns}>
        <Text
          style={[styles.pagerLink, page <= 1 && styles.pagerDisabled]}
          onPress={() => page > 1 && onPageChange(page - 1)}
        >
          ←
        </Text>
        <Text
          style={[styles.pagerLink, page >= totalPages && styles.pagerDisabled]}
          onPress={() => page < totalPages && onPageChange(page + 1)}
        >
          →
        </Text>
      </View>
    </View>
  );
}

export function DataTable<T>({
  columns,
  data,
  isLoading,
  emptyMessage = 'Tidak ada data',
  keyExtractor,
  page,
  totalPages,
  onPageChange,
}: Props<T>) {
  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#d97706" />
      </View>
    );
  }

  if (data.length === 0) {
    return (
      <View>
        <Text style={styles.empty}>{emptyMessage}</Text>
        {page != null && totalPages != null && onPageChange ? (
          <TablePager page={page} totalPages={totalPages} onPageChange={onPageChange} />
        ) : null}
      </View>
    );
  }

  return (
    <View>
      {data.map((item, index) => (
        <Card key={keyExtractor(item, index)} style={styles.card}>
          {columns.map((col) => (
            <View key={col.key} style={styles.line}>
              <Text style={styles.lineLabel}>{col.header}</Text>
              <View style={styles.lineVal}>
                {col.render ? (
                  <>{col.render(item)}</>
                ) : (
                  <Text style={styles.lineText}>{String((item as Record<string, unknown>)[col.key] ?? '')}</Text>
                )}
              </View>
            </View>
          ))}
        </Card>
      ))}
      {page != null && totalPages != null && onPageChange ? (
        <TablePager page={page} totalPages={totalPages} onPageChange={onPageChange} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { padding: 32, alignItems: 'center' },
  empty: { textAlign: 'center', color: '#9ca3af', padding: 24 },
  card: { marginBottom: 10, padding: 12 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    paddingVertical: 4,
    gap: 8,
  },
  lineLabel: {
    maxWidth: '42%',
    minWidth: 88,
    flexShrink: 1,
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
  },
  lineVal: { flex: 1, minWidth: 0 },
  lineText: { fontSize: 14, color: '#111827' },
  pager: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
  },
  pagerText: { fontSize: 13, color: '#6b7280' },
  pagerBtns: { flexDirection: 'row', gap: 16 },
  pagerLink: { fontSize: 18, color: '#d97706', fontWeight: '600' },
  pagerDisabled: { color: '#d1d5db' },
});
