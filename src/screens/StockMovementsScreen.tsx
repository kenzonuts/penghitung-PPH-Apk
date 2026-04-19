import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest, pickFirstError } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { formatDateTime, formatNumber } from '../lib/utils';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { SelectField } from '../components/ui/SelectField';

interface StockMovementRow {
  id: string;
  item_type: 'product' | 'ingredient';
  item_name: string;
  movement_type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  stock_before: number;
  stock_after: number;
  reference_type: string | null;
  created_at: string;
}

export function StockMovementsScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 20;

  const fetchMovements = useCallback(async () => {
    setLoadError(null);
    setIsLoading(true);
    const supabase = getSupabase();
    let query = supabase.from('stock_movements').select('*', { count: 'exact' });

    if (filter !== 'all') query = query.eq('item_type', filter);

    const { data, count, error: mainErr } = await query
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (mainErr) {
      setLoadError(messageFromPostgrest(mainErr));
      setIsLoading(false);
      return;
    }

    const productIds = (data ?? []).filter((m) => m.item_type === 'product').map((m) => m.item_id);
    const ingredientIds = (data ?? []).filter((m) => m.item_type === 'ingredient').map((m) => m.item_id);

    const emptyOk = { data: [] as { id: string; name: string }[], error: null };
    const [prodRes, ingRes] = await Promise.all([
      productIds.length > 0 ? supabase.from('products').select('id, name').in('id', productIds) : Promise.resolve(emptyOk),
      ingredientIds.length > 0 ? supabase.from('ingredients').select('id, name').in('id', ingredientIds) : Promise.resolve(emptyOk),
    ]);

    const nameErr = pickFirstError(prodRes, ingRes);
    if (nameErr) {
      setLoadError(messageFromPostgrest(nameErr));
      setIsLoading(false);
      return;
    }

    const nameMap: Record<string, string> = {};
    prodRes.data?.forEach((p) => {
      nameMap[p.id] = p.name;
    });
    ingRes.data?.forEach((i) => {
      nameMap[i.id] = i.name;
    });

    setMovements(
      (data ?? []).map((m) => ({
        ...m,
        item_name: nameMap[m.item_id] ?? m.item_id,
        quantity: Number(m.quantity),
        stock_before: Number(m.stock_before),
        stock_after: Number(m.stock_after),
      }))
    );
    setTotalPages(Math.ceil((count ?? 0) / pageSize));
    setIsLoading(false);
  }, [filter, page]);

  useEffect(() => {
    fetchMovements();
  }, [fetchMovements]);

  const columns: Column<StockMovementRow>[] = [
    { key: 't', header: 'Waktu', render: (m) => <Text>{formatDateTime(m.created_at)}</Text> },
    {
      key: 'it',
      header: 'Tipe',
      render: (m) => (
        <Badge variant={m.item_type === 'product' ? 'info' : 'default'}>
          {m.item_type === 'product' ? 'Produk' : 'Bahan'}
        </Badge>
      ),
    },
    { key: 'name', header: 'Nama Item', render: (m) => <Text>{m.item_name}</Text> },
    {
      key: 'mv',
      header: 'Pergerakan',
      render: (m) => (
        <Badge variant={m.movement_type === 'IN' ? 'success' : m.movement_type === 'OUT' ? 'danger' : 'warning'}>
          {m.movement_type}
        </Badge>
      ),
    },
    { key: 'q', header: 'Jumlah', render: (m) => <Text>{formatNumber(m.quantity)}</Text> },
    { key: 'sb', header: 'Stok Sebelum', render: (m) => <Text>{formatNumber(m.stock_before)}</Text> },
    { key: 'sa', header: 'Stok Sesudah', render: (m) => <Text>{formatNumber(m.stock_after)}</Text> },
    { key: 'ref', header: 'Referensi', render: (m) => <Text>{m.reference_type ?? '—'}</Text> },
  ];

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void fetchMovements()} />;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <View style={[styles.headRow, isCompact && styles.headColumn]}>
        <View style={styles.headText}>
          <Text style={styles.h1}>Riwayat Stok</Text>
          <Text style={styles.sub}>Pergerakan stok produk & bahan baku</Text>
        </View>
        <View style={isCompact ? styles.filterFull : styles.filterBox}>
          <SelectField
            options={[
              { value: 'all', label: 'Semua' },
              { value: 'product', label: 'Produk' },
              { value: 'ingredient', label: 'Bahan Baku' },
            ]}
            value={filter}
            onValueChange={(v) => {
              setFilter(v);
              setPage(1);
            }}
          />
        </View>
      </View>

      <Card style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          data={movements}
          isLoading={isLoading}
          emptyMessage="Belum ada pergerakan stok"
          keyExtractor={(m) => m.id}
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16 },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 16 },
  headColumn: { flexDirection: 'column' },
  headText: { flex: 1, minWidth: 0 },
  filterBox: { minWidth: 160 },
  filterFull: { alignSelf: 'stretch', width: '100%' },
  h1: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 14, color: '#6b7280' },
});
