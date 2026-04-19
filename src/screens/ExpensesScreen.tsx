import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { formatCurrency, formatDate, uuidForRpc } from '../lib/utils';
import { expenseSchema, type ExpenseFormData } from '../lib/validators';
import { toast } from '../lib/toast';
import { useAuthStore } from '../stores/auth-store';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { AppModal } from '../components/ui/AppModal';
import { Badge } from '../components/ui/Badge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { SelectField } from '../components/ui/SelectField';

const EXPENSE_CATEGORIES = [
  { value: 'operasional', label: 'Operasional' },
  { value: 'bahan_baku', label: 'Bahan Baku' },
  { value: 'gaji', label: 'Gaji' },
  { value: 'sewa', label: 'Sewa' },
  { value: 'utilitas', label: 'Utilitas (Listrik/Air)' },
  { value: 'transportasi', label: 'Transportasi' },
  { value: 'lainnya', label: 'Lainnya' },
];

interface ExpenseRow {
  id: string;
  category: string;
  description: string;
  amount: number;
  expense_date: string;
}

export function ExpensesScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuthStore();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema) as Resolver<ExpenseFormData>,
    defaultValues: {
      category: '',
      description: '',
      amount: 0,
      expense_date: new Date().toISOString().split('T')[0],
    },
  });

  const fetchExpenses = useCallback(async (silent?: boolean) => {
    setLoadError(null);
    if (!silent) setIsLoading(true);
    const supabase = getSupabase();
    const { data, error } = await supabase.from('expenses').select('*').order('expense_date', { ascending: false }).limit(50);

    if (error) {
      setLoadError(messageFromPostgrest(error));
      setIsLoading(false);
      return;
    }

    setExpenses((data ?? []).map((e) => ({ ...e, amount: Number(e.amount) })));
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  const onSubmit = async (formData: ExpenseFormData) => {
    setIsSubmitting(true);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('process_expense', {
        p_category: formData.category,
        p_description: formData.description,
        p_amount: Number(formData.amount),
        p_expense_date: formData.expense_date,
        p_created_by: uuidForRpc(user?.id),
      });
      if (error) throw error;

      const result = data as unknown as { success: boolean; error?: string };
      if (!result.success) throw new Error(result.error);

      toast.success('Pengeluaran berhasil dicatat');
      setModalOpen(false);
      reset({ expense_date: new Date().toISOString().split('T')[0], category: '', description: '', amount: 0 });
      fetchExpenses(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: Column<ExpenseRow>[] = [
    { key: 'd', header: 'Tanggal', render: (e) => <Text>{formatDate(e.expense_date)}</Text> },
    {
      key: 'cat',
      header: 'Kategori',
      render: (e) => (
        <Badge variant="info">{EXPENSE_CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category}</Badge>
      ),
    },
    { key: 'desc', header: 'Deskripsi', render: (e) => <Text>{e.description}</Text> },
    {
      key: 'amt',
      header: 'Jumlah',
      render: (e) => <Text style={{ color: '#dc2626', fontWeight: '600' }}>{formatCurrency(e.amount)}</Text>,
    },
  ];

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void fetchExpenses()} />;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <View style={[styles.headRow, isCompact && styles.headColumn]}>
        <View style={styles.headText}>
          <Text style={styles.h1}>Pengeluaran</Text>
          <Text style={styles.sub}>Catat pengeluaran operasional</Text>
        </View>
        <Button
          title="Tambah Pengeluaran"
          onPress={() => {
            reset({ expense_date: new Date().toISOString().split('T')[0], category: '', description: '', amount: 0 });
            setModalOpen(true);
          }}
          style={isCompact ? styles.headBtn : undefined}
        />
      </View>

      <Card style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          data={expenses}
          isLoading={isLoading}
          emptyMessage="Belum ada pengeluaran"
          keyExtractor={(e) => e.id}
        />
      </Card>

      <AppModal visible={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Pengeluaran">
        <Controller
          control={control}
          name="category"
          render={({ field: { value, onChange } }) => (
            <SelectField
              label="Kategori"
              placeholder="Pilih kategori…"
              options={EXPENSE_CATEGORIES}
              value={value}
              onValueChange={onChange}
              error={errors.category?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, value } }) => (
            <Input label="Deskripsi" value={value} onChangeText={onChange} error={errors.description?.message} />
          )}
        />
        <Controller
          control={control}
          name="amount"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Jumlah (Rp)"
              value={String(value)}
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="numeric"
              error={errors.amount?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="expense_date"
          render={({ field: { onChange, value } }) => (
            <Input label="Tanggal (YYYY-MM-DD)" value={value} onChangeText={onChange} error={errors.expense_date?.message} />
          )}
        />
        <View style={[styles.modalBtns, isCompact && styles.modalBtnsStack]}>
          <Button title="Batal" variant="outline" onPress={() => setModalOpen(false)} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
          <Button title="Simpan" onPress={handleSubmit(onSubmit)} loading={isSubmitting} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
        </View>
      </AppModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, gap: 12 },
  headColumn: { flexDirection: 'column', alignItems: 'stretch' },
  headText: { flex: 1, minWidth: 0 },
  headBtn: { alignSelf: 'stretch' },
  h1: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 14, color: '#6b7280' },
  modalBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalBtnsStack: { flexDirection: 'column' },
  modalBtnFull: { alignSelf: 'stretch' },
});
