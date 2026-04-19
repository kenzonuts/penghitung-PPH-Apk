import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest, pickFirstError } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { formatCurrency, formatNumber } from '../lib/utils';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { MiniBars } from '../components/MiniBars';

interface ProductPerformance {
  product_id: string;
  product_name: string;
  category: string | null;
  total_sold: number;
  total_revenue: number;
  total_profit: number;
  current_stock: number;
}

interface AnalyticsData {
  totalRevenue: number;
  totalProfit: number;
  totalTransactions: number;
  avgOrderValue: number;
  bestSelling: string;
  mostProfitable: string;
  dailyTrend: { date: string; revenue: number; profit: number }[];
  productPerformance: ProductPerformance[];
  prediction7d: number;
}

function StatLine({ title, value, subtitle }: { title: string; value: string; subtitle?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={styles.statVal}>{value}</Text>
      {subtitle ? <Text style={styles.statSub}>{subtitle}</Text> : null}
    </View>
  );
}

export function AnalyticsScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async () => {
    setLoadError(null);
    setIsLoading(true);
    const supabase = getSupabase();

    const [dailyRes, productRes, salesRes] = await Promise.all([
      supabase.from('v_daily_sales').select('*').order('sale_date', { ascending: true }).limit(30),
      supabase.from('v_product_performance').select('*').order('total_revenue', { ascending: false }),
      supabase.from('sales').select('total_amount, total_profit'),
    ]);

    const qErr = pickFirstError(dailyRes, productRes, salesRes);
    if (qErr) {
      setLoadError(messageFromPostgrest(qErr));
      setIsLoading(false);
      return;
    }

    const products = (productRes.data ?? []).map((p) => ({
      product_id: String(p.product_id ?? ''),
      product_name: String(p.product_name ?? ''),
      category: p.category ? String(p.category) : null,
      total_sold: Number(p.total_sold ?? 0),
      total_revenue: Number(p.total_revenue ?? 0),
      total_profit: Number(p.total_profit ?? 0),
      current_stock: Number(p.current_stock ?? 0),
    })) as ProductPerformance[];

    const totalRevenue = (salesRes.data ?? []).reduce((s, r) => s + Number(r.total_amount ?? 0), 0);
    const totalProfit = (salesRes.data ?? []).reduce((s, r) => s + Number(r.total_profit ?? 0), 0);
    const totalTransactions = salesRes.data?.length ?? 0;

    const dailyData = (dailyRes.data ?? []).map((d) => ({
      date: new Date(String(d.sale_date)).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
      revenue: Number(d.total_revenue ?? 0),
      profit: Number(d.total_profit ?? 0),
    }));

    const last7 = dailyData.slice(-7);
    const avg7d = last7.length > 0 ? last7.reduce((s, d) => s + d.revenue, 0) / last7.length : 0;

    const bestSelling = products.reduce((best, p) => (p.total_sold > (best?.total_sold ?? 0) ? p : best), products[0]);
    const mostProfitable = products.reduce((best, p) => (p.total_profit > (best?.total_profit ?? 0) ? p : best), products[0]);

    setData({
      totalRevenue,
      totalProfit,
      totalTransactions,
      avgOrderValue: totalTransactions > 0 ? totalRevenue / totalTransactions : 0,
      bestSelling: bestSelling?.product_name ?? '—',
      mostProfitable: mostProfitable?.product_name ?? '—',
      dailyTrend: dailyData,
      productPerformance: products,
      prediction7d: avg7d * 7,
    });
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={fetchAnalytics} />;
  }

  if (isLoading || !data) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Memuat analitik…</Text>
      </View>
    );
  }

  const productColumns: Column<ProductPerformance>[] = [
    { key: 'n', header: 'Produk', render: (p) => <Text style={{ fontWeight: '600' }}>{p.product_name}</Text> },
    { key: 'c', header: 'Kategori', render: (p) => <Text>{p.category ?? '—'}</Text> },
    { key: 's', header: 'Terjual', render: (p) => <Text>{formatNumber(p.total_sold)}</Text> },
    { key: 'r', header: 'Pendapatan', render: (p) => <Text>{formatCurrency(p.total_revenue)}</Text> },
    {
      key: 'p',
      header: 'Laba',
      render: (p) => <Text style={{ color: '#047857', fontWeight: '600' }}>{formatCurrency(p.total_profit)}</Text>,
    },
    {
      key: 'st',
      header: 'Stok',
      render: (p) => (
        <Badge variant={p.current_stock <= 5 ? 'warning' : 'success'}>{String(p.current_stock)}</Badge>
      ),
    },
  ];

  const top10 = data.productPerformance.slice(0, 10);
  const maxRev = Math.max(...top10.map((p) => p.total_revenue), 1);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <Text style={styles.h1}>Analitik</Text>
      <Text style={styles.sub}>Analisis performa bisnis</Text>

      <StatLine title="Total Pendapatan" value={formatCurrency(data.totalRevenue)} />
      <StatLine title="Total Laba" value={formatCurrency(data.totalProfit)} />
      <StatLine title="Total Transaksi" value={formatNumber(data.totalTransactions)} />
      <StatLine
        title="Prediksi 7 Hari"
        value={formatCurrency(data.prediction7d)}
        subtitle="Berdasarkan rata-rata 7 hari terakhir"
      />

      <View style={[styles.row2, isCompact && styles.row2Stack]}>
        <Card style={[styles.award, isCompact && styles.awardFull]}>
          <Text style={styles.awardSub}>Produk Terlaris</Text>
          <Text style={styles.awardTitle}>{data.bestSelling}</Text>
        </Card>
        <Card style={[styles.award, isCompact && styles.awardFull]}>
          <Text style={styles.awardSub}>Produk Paling Untung</Text>
          <Text style={styles.awardTitle}>{data.mostProfitable}</Text>
        </Card>
      </View>

      <MiniBars
        label="Tren Pendapatan Harian (30 hari)"
        points={data.dailyTrend.map((d) => ({ date: d.date, value: d.revenue }))}
        color="#f59e0b"
      />

      <Card style={{ padding: 16, marginBottom: 12 }}>
        <Text style={styles.cardTitle}>Performa Produk (Top 10)</Text>
        {top10.map((p) => (
          <View key={p.product_id} style={styles.barLine}>
            <Text style={styles.barName} numberOfLines={1}>
              {p.product_name.length > 18 ? p.product_name.slice(0, 18) + '…' : p.product_name}
            </Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${(p.total_revenue / maxRev) * 100}%` }]} />
            </View>
            <Text style={styles.barAmt}>{formatCurrency(p.total_revenue)}</Text>
          </View>
        ))}
      </Card>

      <Card style={{ padding: 0 }}>
        <Text style={[styles.cardTitle, { padding: 16, paddingBottom: 0 }]}>Detail Performa Produk</Text>
        <DataTable
          columns={productColumns}
          data={data.productPerformance}
          isLoading={false}
          emptyMessage="Belum ada data"
          keyExtractor={(p) => p.product_id}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { color: '#6b7280' },
  h1: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 14, color: '#6b7280', marginBottom: 12 },
  stat: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  statTitle: { fontSize: 12, color: '#6b7280', marginBottom: 4 },
  statVal: { fontSize: 18, fontWeight: '700', color: '#111827' },
  statSub: { fontSize: 11, color: '#9ca3af', marginTop: 4 },
  row2: { flexDirection: 'row', gap: 10, marginVertical: 12 },
  row2Stack: { flexDirection: 'column' },
  award: { flex: 1, padding: 14 },
  awardFull: { flex: 0 },
  awardSub: { fontSize: 12, color: '#6b7280', marginBottom: 4 },
  awardTitle: { fontSize: 16, fontWeight: '700', color: '#111827' },
  cardTitle: { fontSize: 16, fontWeight: '600', marginBottom: 12, color: '#111827' },
  barLine: { marginBottom: 10 },
  barName: { fontSize: 12, color: '#374151', marginBottom: 4 },
  barTrack: { height: 8, backgroundColor: '#f3f4f6', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#f59e0b', borderRadius: 4 },
  barAmt: { fontSize: 11, color: '#6b7280', marginTop: 4, textAlign: 'right' },
});
