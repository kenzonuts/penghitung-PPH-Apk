import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest, pickFirstError } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { formatCurrency, formatDate } from '../lib/utils';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { MiniBars } from '../components/MiniBars';

interface CashflowRow {
  id: string;
  type: 'IN' | 'OUT';
  category: string;
  description: string;
  amount: number;
  flow_date: string;
}

function StatLine({ title, value }: { title: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={styles.statVal}>{value}</Text>
    </View>
  );
}

export function CashflowScreen() {
  const { scrollPaddingBottom } = useScreenLayout();
  const [cashflows, setCashflows] = useState<CashflowRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [totalIn, setTotalIn] = useState(0);
  const [totalOut, setTotalOut] = useState(0);
  const [chartData, setChartData] = useState<{ date: string; income: number; expense: number }[]>([]);

  const fetchData = useCallback(async () => {
    setLoadError(null);
    setIsLoading(true);
    const supabase = getSupabase();

    const [cfRes, summaryRes] = await Promise.all([
      supabase.from('cashflows').select('*').order('flow_date', { ascending: false }).limit(50),
      supabase.from('v_cashflow_summary').select('*').order('flow_date', { ascending: true }).limit(30),
    ]);

    const qErr = pickFirstError(cfRes, summaryRes);
    if (qErr) {
      setLoadError(messageFromPostgrest(qErr));
      setIsLoading(false);
      return;
    }

    const flows = (cfRes.data ?? []).map((c) => ({
      id: c.id,
      type: c.type as 'IN' | 'OUT',
      category: c.category,
      description: c.description,
      amount: Number(c.amount),
      flow_date: c.flow_date,
    })) as CashflowRow[];
    setCashflows(flows);
    setTotalIn(flows.filter((f) => f.type === 'IN').reduce((s, f) => s + f.amount, 0));
    setTotalOut(flows.filter((f) => f.type === 'OUT').reduce((s, f) => s + f.amount, 0));
    setChartData(
      (summaryRes.data ?? []).map((d) => ({
        date: new Date(String(d.flow_date)).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
        income: Number(d.total_in ?? 0),
        expense: Number(d.total_out ?? 0),
      }))
    );
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const columns: Column<CashflowRow>[] = [
    { key: 'flow_date', header: 'Tanggal', render: (c) => <Text>{formatDate(c.flow_date)}</Text> },
    {
      key: 'type',
      header: 'Tipe',
      render: (c) => (
        <Badge variant={c.type === 'IN' ? 'success' : 'danger'}>{c.type === 'IN' ? '↑ Masuk' : '↓ Keluar'}</Badge>
      ),
    },
    { key: 'category', header: 'Kategori', render: (c) => <Text style={{ textTransform: 'capitalize' }}>{c.category}</Text> },
    { key: 'description', header: 'Deskripsi', render: (c) => <Text>{c.description}</Text> },
    {
      key: 'amount',
      header: 'Jumlah',
      render: (c) => (
        <Text style={{ color: c.type === 'IN' ? '#047857' : '#b91c1c', fontWeight: '600' }}>
          {c.type === 'IN' ? '+' : '-'}
          {formatCurrency(c.amount)}
        </Text>
      ),
    },
  ];

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void fetchData()} />;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <Text style={styles.h1}>Arus Kas</Text>
      <Text style={styles.sub}>Monitoring pemasukan & pengeluaran</Text>

      <View style={styles.statsRow}>
        <StatLine title="Total Pemasukan" value={formatCurrency(totalIn)} />
        <StatLine title="Total Pengeluaran" value={formatCurrency(totalOut)} />
        <StatLine title="Saldo" value={formatCurrency(totalIn - totalOut)} />
      </View>

      <Card style={{ padding: 16, marginBottom: 12 }}>
        <Text style={styles.cardTitle}>Tren Arus Kas</Text>
        <MiniBars
          label="Pemasukan"
          points={chartData.map((d) => ({ date: d.date, value: d.income }))}
          color="#22c55e"
        />
        <MiniBars
          label="Pengeluaran"
          points={chartData.map((d) => ({ date: d.date, value: d.expense }))}
          color="#ef4444"
        />
      </Card>

      <Card style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          data={cashflows}
          isLoading={isLoading}
          emptyMessage="Belum ada data arus kas"
          keyExtractor={(c) => c.id}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16 },
  h1: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 14, color: '#6b7280', marginBottom: 16 },
  statsRow: { gap: 10, marginBottom: 16 },
  stat: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  statTitle: { fontSize: 12, color: '#6b7280', marginBottom: 4 },
  statVal: { fontSize: 18, fontWeight: '700', color: '#111827' },
  cardTitle: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#111827' },
});
