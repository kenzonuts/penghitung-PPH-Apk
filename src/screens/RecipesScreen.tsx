import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest, pickFirstError } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { convertToBaseUnit, formatNumber, getCompatibleUnits, normalizeUnit } from '../lib/utils';
import { recipeItemSchema } from '../lib/validators';
import type { z } from 'zod';
import { toast } from '../lib/toast';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { AppModal } from '../components/ui/AppModal';
import { DataTable, type Column } from '../components/ui/DataTable';
import { SelectField } from '../components/ui/SelectField';

type RecipeForm = z.infer<typeof recipeItemSchema>;

interface ProductOption {
  id: string;
  name: string;
  recipe_output_qty: number;
}

interface IngredientOption {
  id: string;
  name: string;
  unit: string;
}

interface RecipeRow {
  id: string;
  product_id: string;
  ingredient_id: string;
  ingredient_name: string;
  ingredient_unit: string;
  quantity_needed: number;
}

export function RecipesScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [ingredients, setIngredients] = useState<IngredientOption[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [rows, setRows] = useState<RecipeRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recipeOutputQty, setRecipeOutputQty] = useState(1);
  const [isSavingOutputQty, setIsSavingOutputQty] = useState(false);
  const [selectedRecipeInputUnit, setSelectedRecipeInputUnit] = useState('g');

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<RecipeForm>({
    resolver: zodResolver(recipeItemSchema) as Resolver<RecipeForm>,
    defaultValues: { ingredient_id: '', quantity_needed: 1 },
  });
  const selectedIngredientInForm = watch('ingredient_id');

  const loadCatalog = useCallback(async (silent?: boolean) => {
    setCatalogError(null);
    if (!silent) setCatalogLoading(true);
    const supabase = getSupabase();
    const [pRes, iRes] = await Promise.all([
      supabase.from('products').select('id, name, recipe_output_qty').eq('is_active', true).order('name'),
      supabase.from('ingredients').select('id, name, unit').eq('is_active', true).order('name'),
    ]);
    const qErr = pickFirstError(pRes, iRes);
    if (qErr) {
      setCatalogError(messageFromPostgrest(qErr));
      if (!silent) setCatalogLoading(false);
      return;
    }
    setProducts((pRes.data ?? []).map((p) => ({ ...p, recipe_output_qty: Number(p.recipe_output_qty ?? 1) })));
    setIngredients((iRes.data ?? []).map((item) => ({ ...item, unit: normalizeUnit(item.unit) })));
    if (!silent) setCatalogLoading(false);
  }, []);

  const fetchRecipe = useCallback(async (productId: string) => {
    if (!productId) {
      setRows([]);
      return;
    }
    setIsLoading(true);
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('recipes')
      .select('id, product_id, ingredient_id, quantity_needed, ingredients(name, unit)')
      .eq('product_id', productId)
      .order('created_at');

    if (error) {
      toast.error(error.message);
      setRows([]);
      setIsLoading(false);
      return;
    }

    setRows(
      (data ?? []).map((r) => {
        const ing = r.ingredients as unknown as { name: string; unit: string } | null;
        return {
          id: r.id,
          product_id: r.product_id,
          ingredient_id: r.ingredient_id,
          quantity_needed: Number(r.quantity_needed),
          ingredient_name: ing?.name ?? '—',
          ingredient_unit: normalizeUnit(ing?.unit ?? ''),
        };
      })
    );
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    fetchRecipe(selectedProductId);
  }, [selectedProductId, fetchRecipe]);

  useEffect(() => {
    const selected = products.find((p) => p.id === selectedProductId);
    setRecipeOutputQty(selected ? Number(selected.recipe_output_qty) : 1);
  }, [products, selectedProductId]);

  const ingredientIdsInRecipe = useMemo(() => new Set(rows.map((r) => r.ingredient_id)), [rows]);

  const ingredientOptionsForAdd = useMemo(() => {
    if (editingRecipeId) {
      return ingredients.map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` }));
    }
    return ingredients
      .filter((i) => !ingredientIdsInRecipe.has(i.id))
      .map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` }));
  }, [ingredients, ingredientIdsInRecipe, editingRecipeId]);

  useEffect(() => {
    if (editingRecipeId) return;
    const selectedIngredient = ingredients.find((item) => item.id === selectedIngredientInForm);
    if (selectedIngredient) {
      setSelectedRecipeInputUnit(selectedIngredient.unit);
    }
  }, [editingRecipeId, ingredients, selectedIngredientInForm]);

  const openCreate = () => {
    if (!selectedProductId) {
      toast.error('Pilih produk dulu');
      return;
    }
    setEditingRecipeId(null);
    reset({ ingredient_id: '', quantity_needed: 1 });
    setSelectedRecipeInputUnit('g');
    setModalOpen(true);
  };

  const openEdit = (row: RecipeRow) => {
    setEditingRecipeId(row.id);
    setValue('ingredient_id', row.ingredient_id);
    setValue('quantity_needed', row.quantity_needed);
    setSelectedRecipeInputUnit(row.ingredient_unit || 'g');
    setModalOpen(true);
  };

  const onSubmit = async (fd: RecipeForm) => {
    if (!selectedProductId) return;
    const quantityInput = Number(fd.quantity_needed);
    let ingredient_id = String(fd.ingredient_id ?? '');
    let ingredientUnit = '';

    if (editingRecipeId) {
      const editingRow = rows.find((row) => row.id === editingRecipeId);
      if (!editingRow) {
        toast.error('Data resep tidak ditemukan');
        return;
      }
      ingredient_id = editingRow.ingredient_id;
      ingredientUnit = editingRow.ingredient_unit;
    } else {
      const selectedIngredient = ingredients.find((item) => item.id === ingredient_id);
      if (!selectedIngredient) {
        toast.error('Bahan tidak ditemukan');
        return;
      }
      ingredientUnit = selectedIngredient.unit;
    }

    const convertedQuantity = convertToBaseUnit(quantityInput, selectedRecipeInputUnit);
    if (normalizeUnit(convertedQuantity.unit) !== normalizeUnit(ingredientUnit)) {
      toast.error('Satuan tidak kompatibel dengan satuan bahan baku');
      return;
    }
    const quantity_needed = convertedQuantity.amount;
    setIsSubmitting(true);
    try {
      const supabase = getSupabase();
      if (editingRecipeId) {
        const { error } = await supabase.from('recipes').update({ quantity_needed }).eq('id', editingRecipeId);
        if (error) throw error;
        toast.success('Resep diperbarui');
      } else {
        const { error } = await supabase.from('recipes').insert({
          product_id: selectedProductId,
          ingredient_id,
          quantity_needed,
        });
        if (error) {
          if (error.message.includes('unique') || error.code === '23505') {
            throw new Error('Bahan ini sudah ada di resep produk ini');
          }
          throw error;
        }
        toast.success('Bahan ditambahkan ke resep');
      }
      setModalOpen(false);
      fetchRecipe(selectedProductId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan resep');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert('Hapus', 'Hapus bahan dari resep ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            const supabase = getSupabase();
            const { error } = await supabase.from('recipes').delete().eq('id', id);
            if (error) throw error;
            toast.success('Dihapus dari resep');
            fetchRecipe(selectedProductId);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus');
          }
        },
      },
    ]);
  };

  const saveRecipeOutputQty = async () => {
    if (!selectedProductId) {
      toast.error('Pilih produk dulu');
      return;
    }
    if (recipeOutputQty <= 0) {
      toast.error('Output per batch harus > 0');
      return;
    }

    setIsSavingOutputQty(true);
    try {
      const supabase = getSupabase();
      const { error } = await supabase.from('products').update({ recipe_output_qty: recipeOutputQty }).eq('id', selectedProductId);
      if (error) throw error;
      toast.success('Output per batch disimpan');
      loadCatalog(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan output batch');
    } finally {
      setIsSavingOutputQty(false);
    }
  };

  const columns: Column<RecipeRow>[] = [
    {
      key: 'ing',
      header: 'Bahan baku',
      render: (r) => <Text style={{ fontWeight: '600' }}>{r.ingredient_name}</Text>,
    },
    {
      key: 'qty',
      header: 'Jumlah kebutuhan',
      render: (r) => (
        <Text>
          {formatNumber(r.quantity_needed)} <Text style={{ color: '#6b7280' }}>{r.ingredient_unit}</Text>
        </Text>
      ),
    },
    {
      key: 'act',
      header: 'Aksi',
      render: (r) => (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable onPress={() => openEdit(r)}>
            <Text style={{ color: '#d97706' }}>Edit</Text>
          </Pressable>
          <Pressable onPress={() => handleDelete(r.id)}>
            <Text style={{ color: '#dc2626' }}>Hapus</Text>
          </Pressable>
        </View>
      ),
    },
  ];

  const compatibleUnitOptions = (() => {
    const selectedIngredient = ingredients.find((item) => item.id === selectedIngredientInForm);
    const compatible = selectedIngredient ? getCompatibleUnits(selectedIngredient.unit) : [];
    return compatible.map((unit) => ({ value: unit.value, label: unit.label }));
  })();

  if (catalogError && !catalogLoading) {
    return <LoadErrorState message={catalogError} onRetry={() => void loadCatalog()} />;
  }

  if (catalogLoading && !catalogError) {
    return (
      <View style={styles.catalogCenter}>
        <Text style={styles.muted}>Memuat produk & bahan…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <Text style={styles.h1}>Resep Produk</Text>
      <Text style={styles.sub}>Atur kebutuhan bahan baku per batch resep dan hasil produk per batch.</Text>

      <View style={styles.headRow}>
        <Button title="Tambah bahan" onPress={openCreate} disabled={!selectedProductId} />
      </View>

      <Card style={styles.cardPad}>
        <Text style={styles.label}>Pilih produk</Text>
        <SelectField
          placeholder="— Pilih produk —"
          options={products.map((p) => ({ value: p.id, label: p.name }))}
          value={selectedProductId}
          onValueChange={setSelectedProductId}
        />
        <Text style={[styles.label, { marginTop: 12 }]}>Hasil per 1 batch resep (pcs)</Text>
        <View style={[styles.outRow, isCompact && styles.outRowStack]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Input
              label=""
              value={String(recipeOutputQty)}
              onChangeText={(t) => setRecipeOutputQty(Number(t) || 0)}
              keyboardType="numeric"
            />
          </View>
          <Button
            title="Simpan output"
            variant="outline"
            onPress={saveRecipeOutputQty}
            loading={isSavingOutputQty}
            disabled={!selectedProductId}
            style={isCompact ? styles.outBtn : undefined}
          />
        </View>
        <Text style={styles.hint}>Contoh: 1 batch adonan menghasilkan 30 roti, isi 30.</Text>
      </Card>

      {!selectedProductId ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.muted}>Pilih produk di atas untuk melihat atau mengedit resep.</Text>
        </Card>
      ) : (
        <Card style={{ padding: 0 }}>
          <DataTable
            columns={columns}
            data={rows}
            isLoading={isLoading}
            emptyMessage="Belum ada resep. Tambah bahan baku untuk produk ini."
            keyExtractor={(r) => r.id}
          />
        </Card>
      )}

      <AppModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRecipeId ? 'Ubah jumlah bahan' : 'Tambah bahan ke resep'}
      >
        {!editingRecipeId && (
          <Controller
            control={control}
            name="ingredient_id"
            render={({ field: { value, onChange } }) => (
              <SelectField
                label="Bahan baku"
                placeholder="Pilih bahan…"
                options={ingredientOptionsForAdd}
                value={value}
                onValueChange={onChange}
                error={errors.ingredient_id?.message}
                disabled={ingredientOptionsForAdd.length === 0}
              />
            )}
          />
        )}
        {editingRecipeId ? (
          <Text style={styles.hint}>Edit hanya jumlah kebutuhan. Untuk ganti bahan, hapus lalu tambah lagi.</Text>
        ) : null}
        <Controller
          control={control}
          name="quantity_needed"
          render={({ field: { onChange, value } }) => (
            <Input
              label="Jumlah kebutuhan (per 1 batch resep)"
              value={String(value)}
              onChangeText={(t) => onChange(t === '' ? 0 : Number(t))}
              keyboardType="decimal-pad"
              error={errors.quantity_needed?.message}
            />
          )}
        />
        {!editingRecipeId && (
          <SelectField
            label="Satuan input kebutuhan"
            options={compatibleUnitOptions}
            value={selectedRecipeInputUnit}
            onValueChange={setSelectedRecipeInputUnit}
            disabled={!selectedIngredientInForm}
          />
        )}
        <Text style={styles.hint}>Input boleh kg/liter/dll; sistem konversi ke satuan dasar bahan saat simpan.</Text>
        <View style={[styles.modalBtns, isCompact && styles.modalBtnsStack]}>
          <Button title="Batal" variant="outline" onPress={() => setModalOpen(false)} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
          <Button title="Simpan" onPress={handleSubmit(onSubmit)} loading={isSubmitting} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
        </View>
      </AppModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  catalogCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f9fafb', padding: 24 },
  scroll: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16 },
  h1: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 14, color: '#6b7280', marginBottom: 12 },
  headRow: { alignItems: 'flex-end', marginBottom: 12 },
  cardPad: { padding: 16, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '500', color: '#374151', marginBottom: 6 },
  outRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  outRowStack: { flexDirection: 'column', alignItems: 'stretch' },
  outBtn: { alignSelf: 'stretch' },
  hint: { fontSize: 12, color: '#6b7280', marginTop: 8, marginBottom: 8 },
  emptyCard: { padding: 32, alignItems: 'center' },
  muted: { color: '#9ca3af', textAlign: 'center' },
  modalBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalBtnsStack: { flexDirection: 'column' },
  modalBtnFull: { alignSelf: 'stretch' },
});
