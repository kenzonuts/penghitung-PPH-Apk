import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { LoadErrorState } from '../components/LoadErrorState';
import { MiniBars } from '../components/MiniBars';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest, pickFirstError } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { toast } from '../lib/toast';
import { formatCurrency, formatDate } from '../lib/utils';

interface DashboardData {
  totalRevenue: number;
  totalProfit: number;
  totalSales: number;
  cashBalance: number;
  dailyTrend: { date: string; revenue: number; profit: number }[];
  cashflowTrend: { date: string; income: number; expense: number }[];
  lowStockProducts: { id: string; name: string; quantity: number; min_stock: number; unit: string }[];
  recentSales: { id: string; invoice_number: string; total_amount: number; sold_at: string }[];
}

function StatCard({
  title,
  value,
  emoji,
  style,
}: {
  title: string;
  value: string;
  emoji: string;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.statCard, style]}>
      <Text style={styles.statEmoji}>{emoji}</Text>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

export function DashboardScreen() {
  const { isCompact, scrollPaddingBottom } = useScreenLayout();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const dataRef = useRef<DashboardData | null>(null);
  dataRef.current = data;
  const statCardLayout = isCompact ? styles.statCardFull : styles.statCardHalf;

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dateStr = thirtyDaysAgo.toISOString().split('T')[0];

    const [salesRes, cashflowInRes, cashflowOutRes, dailyRes, cashflowTrendRes, lowStockRes, recentRes] =
      await Promise.all([
        supabase.from('sales').select('total_amount, total_profit').gte('sold_at', dateStr),
        supabase.from('cashflows').select('amount').eq('type', 'IN').gte('flow_date', dateStr),
        supabase.from('cashflows').select('amount').eq('type', 'OUT').gte('flow_date', dateStr),
        supabase
          .from('v_daily_sales')
          .select('*')
          .gte('sale_date', dateStr)
          .order('sale_date', { ascending: true })
          .limit(30),
        supabase
          .from('v_cashflow_summary')
          .select('*')
          .gte('flow_date', dateStr)
          .order('flow_date', { ascending: true })
          .limit(30),
        supabase.from('v_low_stock_products').select('*').limit(10),
        supabase
          .from('sales')
          .select('id, invoice_number, total_amount, sold_at')
          .order('sold_at', { ascending: false })
          .limit(5),
      ]);

    const qErr = pickFirstError(
      salesRes,
      cashflowInRes,
      cashflowOutRes,
      dailyRes,
      cashflowTrendRes,
      lowStockRes,
      recentRes
    );
    if (qErr) {
      const msg = messageFromPostgrest(qErr);
      setLoadError(msg);
      if (dataRef.current) toast.error(msg);
      return;
    }
    setLoadError(null);

    const totalRevenue = (salesRes.data ?? []).reduce((s, r) => s + Number(r.total_amount), 0);
    const totalProfit = (salesRes.data ?? []).reduce((s, r) => s + Number(r.total_profit), 0);
    const totalIn = (cashflowInRes.data ?? []).reduce((s, r) => s + Number(r.amount), 0);
    const totalOut = (cashflowOutRes.data ?? []).reduce((s, r) => s + Number(r.amount), 0);

    setData({
      totalRevenue,
      totalProfit,
      totalSales: salesRes.data?.length ?? 0,
      cashBalance: totalIn - totalOut,
      dailyTrend: (dailyRes.data ?? []).map((d) => ({
        date: new Date(String(d.sale_date)).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
        revenue: Number(d.total_revenue ?? 0),
        profit: Number(d.total_profit ?? 0),
      })),
      cashflowTrend: (cashflowTrendRes.data ?? []).map((d) => ({
        date: new Date(String(d.flow_date)).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
        income: Number(d.total_in ?? 0),
        expense: Number(d.total_out ?? 0),
      })),
      lowStockProducts: (lowStockRes.data ?? []).map((p) => ({
        id: String(p.id),
        name: String(p.name),
        quantity: Number(p.quantity ?? 0),
        min_stock: Number(p.min_stock ?? 0),
        unit: String(p.unit ?? ''),
      })),
      recentSales: (recentRes.data ?? []).map((s) => ({
        id: s.id,
        invoice_number: s.invoice_number,
        total_amount: Number(s.total_amount),
        sold_at: s.sold_at,
      })),
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await load();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const retry = useCallback(() => {
    setLoadError(null);
    setLoading(true);
    void load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  if (loadError && !data) {
    return <LoadErrorState message={loadError} onRetry={retry} />;
  }

  if (loading && !data) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#d97706" />
      </View>
    );
  }

  if (!data) return null;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollPaddingBottom }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#d97706" />}
    >
      <Text style={styles.pageTitle}>Dashboard</Text>
      <Text style={styles.pageSubtitle}>Ringkasan 30 hari terakhir</Text>

      <View style={[styles.statGrid, isCompact && styles.statGridColumn]}>
        <StatCard style={statCardLayout} title="Total Pendapatan" value={formatCurrency(data.totalRevenue)} emoji="💰" />
        <StatCard style={statCardLayout} title="Total Laba" value={formatCurrency(data.totalProfit)} emoji="📈" />
        <StatCard style={statCardLayout} title="Total Transaksi" value={String(data.totalSales)} emoji="🛒" />
        <StatCard style={statCardLayout} title="Netto arus kas" value={formatCurrency(data.cashBalance)} emoji="👛" />
      </View>

      <MiniBars
        label="Tren Pendapatan"
        points={data.dailyTrend.map((d) => ({ date: d.date, value: d.revenue }))}
        color="#f59e0b"
      />
      <MiniBars
        label="Arus Kas (masuk)"
        points={data.cashflowTrend.map((d) => ({ date: d.date, value: d.income }))}
        color="#22c55e"
      />

      <View style={styles.listCard}>
        <Text style={styles.sectionTitle}>⚠️ Stok rendah</Text>
        {data.lowStockProducts.length === 0 ? (
          <Text style={styles.muted}>Semua stok aman</Text>
        ) : (
          data.lowStockProducts.map((p) => (
            <View key={p.id} style={styles.listRow}>
              <Text style={styles.listName}>{p.name}</Text>
              <Text style={styles.badgeWarn}>
                {p.quantity} {p.unit}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.listCard}>
        <Text style={styles.sectionTitle}>Penjualan terakhir</Text>
        {data.recentSales.length === 0 ? (
          <Text style={styles.muted}>Belum ada penjualan</Text>
        ) : (
          data.recentSales.map((s) => (
            <View key={s.id} style={styles.listRow}>
              <View>
                <Text style={styles.listName}>{s.invoice_number}</Text>
                <Text style={styles.mutedSmall}>{formatDate(s.sold_at)}</Text>
              </View>
              <Text style={styles.amount}>{formatCurrency(s.total_amount)}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  scrollContent: {
    padding: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f9fafb',
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  pageSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 16,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  statGridColumn: {
    flexDirection: 'column',
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  statCardHalf: {
    width: '47%',
    maxWidth: '48%',
    flexGrow: 1,
  },
  statCardFull: {
    width: '100%',
    alignSelf: 'stretch',
  },
  statEmoji: {
    fontSize: 20,
    marginBottom: 4,
  },
  statTitle: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  listCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f3f4f6',
  },
  listName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    marginRight: 8,
  },
  badgeWarn: {
    fontSize: 12,
    fontWeight: '600',
    color: '#b45309',
    backgroundColor: '#fffbeb',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  muted: {
    fontSize: 14,
    color: '#9ca3af',
  },
  mutedSmall: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 2,
  },
  amount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
});
