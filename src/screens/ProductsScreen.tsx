import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { formatCurrency } from '../lib/utils';
import { productSchema } from '../lib/validators';
import { toast } from '../lib/toast';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { AppModal } from '../components/ui/AppModal';
import { Badge } from '../components/ui/Badge';
import { DataTable, type Column } from '../components/ui/DataTable';
import type { z } from 'zod';

type FormData = z.infer<typeof productSchema>;

interface ProductRow {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  unit: string;
  category: string | null;
  is_active: boolean;
  stock: number;
  min_stock: number;
}

export function ProductsScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(productSchema) as Resolver<FormData>,
    defaultValues: {
      name: '',
      sku: '',
      price: 0,
      unit: 'pcs',
      category: '',
      min_stock: 0,
      recipe_output_qty: 1,
    },
  });

  const fetchProducts = useCallback(async (silent?: boolean) => {
    setLoadError(null);
    if (!silent) setIsLoading(true);
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('products')
      .select('*, product_stocks(quantity, min_stock)')
      .order('name');

    if (error) {
      setLoadError(messageFromPostgrest(error));
      setIsLoading(false);
      return;
    }

    setProducts(
      (data ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        price: Number(p.price),
        unit: p.unit,
        category: p.category,
        is_active: p.is_active,
        stock: Number((p.product_stocks as unknown as { quantity: number }[])?.[0]?.quantity ?? 0),
        min_stock: Number((p.product_stocks as unknown as { min_stock: number }[])?.[0]?.min_stock ?? 0),
      }))
    );
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const openCreate = () => {
    setEditingId(null);
    reset({ name: '', sku: '', price: 0, unit: 'pcs', category: '', min_stock: 0, recipe_output_qty: 1 });
    setModalOpen(true);
  };

  const openEdit = (product: ProductRow) => {
    setEditingId(product.id);
    setValue('name', product.name);
    setValue('sku', product.sku ?? '');
    setValue('price', product.price);
    setValue('unit', product.unit);
    setValue('category', product.category ?? '');
    setValue('min_stock', product.min_stock);
    setModalOpen(true);
  };

  const onSubmit = async (fd: FormData) => {
    setIsSubmitting(true);
    const name = fd.name;
    const sku = fd.sku ? String(fd.sku) : null;
    const price = Number(fd.price);
    const unit = fd.unit;
    const category = fd.category ? String(fd.category) : null;
    const min_stock = Number(fd.min_stock);
    try {
      const supabase = getSupabase();
      if (editingId) {
        const { error } = await supabase.from('products').update({ name, sku, price, unit, category }).eq('id', editingId);
        if (error) throw error;

        await supabase.from('product_stocks').upsert(
          { product_id: editingId, min_stock },
          { onConflict: 'product_id' }
        );

        toast.success('Produk berhasil diperbarui');
      } else {
        const { data, error } = await supabase.from('products').insert({ name, sku, price, unit, category }).select().single();
        if (error) throw error;

        await supabase.from('product_stocks').insert({
          product_id: data.id,
          quantity: 0,
          min_stock,
        });

        toast.success('Produk berhasil ditambahkan');
      }
      setModalOpen(false);
      fetchProducts(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan produk');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert('Hapus produk', 'Hapus produk ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          const supabase = getSupabase();
          const { error } = await supabase.from('products').update({ is_active: false }).eq('id', id);
          if (error) toast.error('Gagal menghapus produk');
          else {
            toast.success('Produk dihapus');
            fetchProducts(true);
          }
        },
      },
    ]);
  };

  const columns: Column<ProductRow>[] = [
    {
      key: 'name',
      header: 'Nama',
      render: (p) => (
        <View>
          <Text style={{ fontWeight: '600' }}>{p.name}</Text>
          {p.sku ? <Text style={{ fontSize: 11, color: '#9ca3af' }}>{p.sku}</Text> : null}
        </View>
      ),
    },
    { key: 'category', header: 'Kategori', render: (p) => <Text>{p.category || '—'}</Text> },
    { key: 'price', header: 'Harga', render: (p) => <Text>{formatCurrency(p.price)}</Text> },
    {
      key: 'stock',
      header: 'Stok',
      render: (p) => (
        <Badge variant={p.stock <= p.min_stock ? 'warning' : 'success'}>
          {p.stock} {p.unit}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (p) => (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable onPress={() => openEdit(p)}>
            <Text style={{ color: '#d97706' }}>Edit</Text>
          </Pressable>
          <Pressable onPress={() => handleDelete(p.id)}>
            <Text style={{ color: '#dc2626' }}>Hapus</Text>
          </Pressable>
        </View>
      ),
    },
  ];

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void fetchProducts()} />;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <View style={[styles.headRow, isCompact && styles.headColumn]}>
        <View style={styles.headText}>
          <Text style={styles.h1}>Produk</Text>
          <Text style={styles.sub}>Kelola produk bakery</Text>
        </View>
        <Button title="Tambah Produk" onPress={openCreate} style={isCompact ? styles.headBtn : undefined} />
      </View>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <DataTable
          columns={columns}
          data={products}
          isLoading={isLoading}
          emptyMessage="Belum ada produk"
          keyExtractor={(p) => p.id}
        />
      </Card>

      <AppModal visible={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Produk' : 'Tambah Produk'}>
        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, value } }) => (
            <Input label="Nama Produk" value={value} onChangeText={onChange} error={errors.name?.message} />
          )}
        />
        <Controller
          control={control}
          name="sku"
          render={({ field: { onChange, value } }) => (
            <Input label="SKU (opsional)" value={value ?? ''} onChangeText={onChange} />
          )}
        />
        <Controller
          control={control}
          name="price"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Harga (Rp)"
              value={String(value)} 
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="numeric"
              error={errors.price?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="unit"
          render={({ field: { onChange, value } }) => (
            <Input label="Satuan" value={value} onChangeText={onChange} error={errors.unit?.message} />
          )}
        />
        <Controller
          control={control}
          name="category"
          render={({ field: { onChange, value } }) => (
            <Input label="Kategori" value={value ?? ''} onChangeText={onChange} />
          )}
        />
        <Controller
          control={control}
          name="min_stock"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Stok Minimum"
              value={String(value)}
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="numeric"
            />
          )}
        />
        <View style={[styles.modalBtns, isCompact && styles.modalBtnsStack]}>
          <Button title="Batal" variant="outline" onPress={() => setModalOpen(false)} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
          <Button
            title={editingId ? 'Simpan' : 'Tambah'}
            onPress={handleSubmit(onSubmit)}
            loading={isSubmitting}
            style={isCompact ? styles.modalBtnFull : { flex: 1 }}
          />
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
