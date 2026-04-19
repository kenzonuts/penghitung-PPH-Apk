import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { convertToBaseUnit, formatCurrency, normalizeUnit, UNIT_DEFINITIONS } from '../lib/utils';
import { ingredientSchema, type IngredientFormData } from '../lib/validators';
import { toast } from '../lib/toast';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { AppModal } from '../components/ui/AppModal';
import { Badge } from '../components/ui/Badge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { SelectField } from '../components/ui/SelectField';

interface IngredientRow {
  id: string;
  name: string;
  unit: string;
  price_per_unit: number;
  stock: number;
  min_stock: number;
  is_active: boolean;
}

const ALLOWED: IngredientFormData['unit'][] = ['mg', 'g', 'kg', 'ml', 'l', 'pcs', 'pack', 'dozen'];

function toFormUnit(unit: string): IngredientFormData['unit'] {
  const normalized = normalizeUnit(unit);
  return ALLOWED.includes(normalized as IngredientFormData['unit'])
    ? (normalized as IngredientFormData['unit'])
    : 'g';
}

export function IngredientsScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [ingredients, setIngredients] = useState<IngredientRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<IngredientFormData['unit']>('g');

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<IngredientFormData>({
    resolver: zodResolver(ingredientSchema) as Resolver<IngredientFormData>,
    defaultValues: { name: '', unit: 'g', price_per_unit: 0, stock: 0, min_stock: 0 },
  });

  const fetchIngredients = useCallback(async (silent?: boolean) => {
    setLoadError(null);
    if (!silent) setIsLoading(true);
    const supabase = getSupabase();
    const { data, error } = await supabase.from('ingredients').select('*').eq('is_active', true).order('name');
    if (error) {
      setLoadError(messageFromPostgrest(error));
      setIsLoading(false);
      return;
    }
    setIngredients(
      (data ?? []).map((i) => ({
        ...i,
        unit: toFormUnit(i.unit),
        price_per_unit: Number(i.price_per_unit),
        stock: Number(i.stock),
        min_stock: Number(i.min_stock),
      }))
    );
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchIngredients();
  }, [fetchIngredients]);

  const openCreate = () => {
    setEditingId(null);
    setSelectedUnit('g');
    reset({ name: '', unit: 'g', price_per_unit: 0, stock: 0, min_stock: 0 });
    setModalOpen(true);
  };

  const openEdit = (ing: IngredientRow) => {
    setEditingId(ing.id);
    const u = toFormUnit(ing.unit);
    setValue('name', ing.name);
    setValue('unit', u);
    setValue('price_per_unit', ing.price_per_unit);
    setValue('stock', ing.stock);
    setValue('min_stock', ing.min_stock);
    setSelectedUnit(u);
    setModalOpen(true);
  };

  const onSubmit = async (fd: IngredientFormData) => {
    setIsSubmitting(true);
    const inputUnit = fd.unit;
    const priceBase = convertToBaseUnit(Number(fd.price_per_unit), inputUnit);
    const stockBase = convertToBaseUnit(Number(fd.stock), inputUnit);
    const minStockBase = convertToBaseUnit(Number(fd.min_stock), inputUnit);

    const payload = {
      name: fd.name,
      unit: stockBase.unit,
      price_per_unit: Number(priceBase.amount),
      stock: Number(stockBase.amount),
      min_stock: Number(minStockBase.amount),
    };
    try {
      const supabase = getSupabase();
      if (editingId) {
        const { error } = await supabase.from('ingredients').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Bahan berhasil diperbarui');
      } else {
        const { error } = await supabase.from('ingredients').insert(payload);
        if (error) throw error;
        toast.success('Bahan berhasil ditambahkan');
      }
      setModalOpen(false);
      fetchIngredients(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan bahan');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert('Hapus', 'Hapus bahan ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          const supabase = getSupabase();
          const { error } = await supabase.from('ingredients').update({ is_active: false }).eq('id', id);
          if (error) toast.error('Gagal menghapus');
          else {
            toast.success('Bahan dihapus');
            fetchIngredients(true);
          }
        },
      },
    ]);
  };

  const columns: Column<IngredientRow>[] = [
    { key: 'name', header: 'Nama', render: (i) => <Text style={{ fontWeight: '600' }}>{i.name}</Text> },
    { key: 'unit', header: 'Satuan', render: (i) => <Text>{i.unit}</Text> },
    { key: 'price', header: 'Harga/Satuan', render: (i) => <Text>{formatCurrency(i.price_per_unit)}</Text> },
    {
      key: 'stock',
      header: 'Stok',
      render: (i) => (
        <Badge variant={i.stock <= i.min_stock ? 'warning' : 'success'}>
          {i.stock} {i.unit}
        </Badge>
      ),
    },
    {
      key: 'min',
      header: 'Min Stok',
      render: (i) => (
        <Text>
          {i.min_stock} {i.unit}
        </Text>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (i) => (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable onPress={() => openEdit(i)}>
            <Text style={{ color: '#d97706' }}>Edit</Text>
          </Pressable>
          <Pressable onPress={() => handleDelete(i.id)}>
            <Text style={{ color: '#dc2626' }}>Hapus</Text>
          </Pressable>
        </View>
      ),
    },
  ];

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void fetchIngredients()} />;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <View style={[styles.headRow, isCompact && styles.headColumn]}>
        <View style={styles.headText}>
          <Text style={styles.h1}>Bahan Baku</Text>
          <Text style={styles.sub}>Kelola bahan baku & stok</Text>
        </View>
        <Button title="Tambah Bahan" onPress={openCreate} style={isCompact ? styles.headBtn : undefined} />
      </View>

      <Card style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          data={ingredients}
          isLoading={isLoading}
          emptyMessage="Belum ada bahan baku"
          keyExtractor={(i) => i.id}
        />
      </Card>

      <AppModal visible={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Bahan' : 'Tambah Bahan'}>
        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, value } }) => (
            <Input label="Nama Bahan" value={value} onChangeText={onChange} error={errors.name?.message} />
          )}
        />
        <Text style={styles.label}>Satuan input</Text>
        <SelectField
          options={UNIT_DEFINITIONS.map((u) => ({ value: u.value, label: u.label }))}
          value={selectedUnit}
          onValueChange={(v) => {
            const u = v as IngredientFormData['unit'];
            setSelectedUnit(u);
            setValue('unit', u);
          }}
        />
        <Controller
          control={control}
          name="price_per_unit"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Harga per satuan (Rp)"
              value={String(value)}
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="numeric"
              error={errors.price_per_unit?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="stock"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Stok saat ini"
              value={String(value)}
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="decimal-pad"
              error={errors.stock?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="min_stock"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Stok minimum"
              value={String(value)}
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="numeric"
            />
          )}
        />
        <Text style={styles.hint}>
          Sistem mengonversi ke satuan dasar saat simpan (berat→g, volume→ml, hitungan→pcs).
        </Text>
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
  label: { fontSize: 13, fontWeight: '500', color: '#374151', marginBottom: 6 },
  hint: { fontSize: 12, color: '#6b7280', marginBottom: 8 },
  modalBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalBtnsStack: { flexDirection: 'column' },
  modalBtnFull: { alignSelf: 'stretch' },
});
