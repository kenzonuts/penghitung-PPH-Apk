import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest, pickFirstError } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import {
  formatCurrency,
  formatDateTime,
  formatRecipeQty,
  formatRecipeStockIssuesId,
  getRecipeStockShortages,
  mapProcessProductionError,
  normalizeUnit,
  uuidForRpc,
} from '../lib/utils';
import { toast } from '../lib/toast';
import { useAuthStore } from '../stores/auth-store';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { AppModal } from '../components/ui/AppModal';
import { DataTable, type Column } from '../components/ui/DataTable';
import { SelectField } from '../components/ui/SelectField';

interface ProductOption {
  id: string;
  name: string;
  recipe_output_qty: number;
}

interface RecipeItem {
  ingredient_id: string;
  ingredient_name: string;
  quantity_needed: number;
  unit: string;
  stock: number;
  price_per_unit: number;
}

interface ProductionRow {
  id: string;
  product_name: string;
  qty_produced: number;
  total_cost: number;
  hpp: number;
  produced_at: string;
  notes: string | null;
}

export function ProductionScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [productions, setProductions] = useState<ProductionRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [mode, setMode] = useState<'qty' | 'ingredients'>('ingredients');
  const [qtyProduced, setQtyProduced] = useState(1);
  const [notes, setNotes] = useState('');
  const [recipe, setRecipe] = useState<RecipeItem[]>([]);
  const [ingredientInputs, setIngredientInputs] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuthStore();

  const loadLists = useCallback(async (silent?: boolean) => {
    setLoadError(null);
    if (!silent) setIsLoading(true);
    const supabase = getSupabase();
    const [prodRes, optRes] = await Promise.all([
      supabase
        .from('productions')
        .select('*, products(name)')
        .order('produced_at', { ascending: false })
        .limit(50),
      supabase.from('products').select('id, name, recipe_output_qty').eq('is_active', true).order('name'),
    ]);
    const qErr = pickFirstError(prodRes, optRes);
    if (qErr) {
      setLoadError(messageFromPostgrest(qErr));
      setIsLoading(false);
      return;
    }

    setProductions(
      (prodRes.data ?? []).map((p) => ({
        id: p.id,
        product_name: (p.products as unknown as { name: string })?.name ?? '—',
        qty_produced: Number(p.qty_produced),
        total_cost: Number(p.total_cost),
        hpp: Number(p.hpp),
        produced_at: p.produced_at,
        notes: p.notes,
      }))
    );
    setProducts((optRes.data ?? []).map((p) => ({ ...p, recipe_output_qty: Number(p.recipe_output_qty ?? 1) })));
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  useEffect(() => {
    if (!selectedProduct) {
      setRecipe([]);
      setIngredientInputs({});
      return;
    }
    const fetchRecipe = async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('recipes')
        .select('ingredient_id, quantity_needed, ingredients(name, unit, stock, price_per_unit)')
        .eq('product_id', selectedProduct);

      if (error) {
        toast.error(error.message);
        setRecipe([]);
        setIngredientInputs({});
        return;
      }

      const nextRecipe = (data ?? []).map((r) => {
        const ing = r.ingredients as unknown as { name: string; unit: string; stock: number; price_per_unit: number };
        return {
          ingredient_id: r.ingredient_id,
          ingredient_name: ing.name,
          quantity_needed: Number(r.quantity_needed),
          unit: normalizeUnit(ing.unit),
          stock: Number(ing.stock),
          price_per_unit: Number(ing.price_per_unit),
        };
      });
      setRecipe(nextRecipe);
      setIngredientInputs(
        nextRecipe.reduce<Record<string, number>>((acc, item) => {
          acc[item.ingredient_id] = Number(item.stock);
          return acc;
        }, {})
      );
    };
    fetchRecipe();
  }, [selectedProduct]);

  const selectedProductMeta = useMemo(
    () => products.find((p) => p.id === selectedProduct),
    [products, selectedProduct]
  );
  const recipeOutputQty = selectedProductMeta ? Number(selectedProductMeta.recipe_output_qty) : 1;

  const effectiveQtyProduced = useMemo(() => {
    if (mode === 'qty') return qtyProduced;
    if (recipe.length === 0 || recipeOutputQty <= 0) return 0;

    let minBatches = Number.POSITIVE_INFINITY;
    for (const row of recipe) {
      const inputQty = Number(ingredientInputs[row.ingredient_id] ?? 0);
      minBatches = Math.min(minBatches, inputQty / row.quantity_needed);
    }
    if (!Number.isFinite(minBatches) || minBatches <= 0) return 0;
    return Math.floor(minBatches * recipeOutputQty);
  }, [ingredientInputs, mode, qtyProduced, recipe, recipeOutputQty]);

  const limitingIngredient = useMemo(() => {
    if (mode !== 'ingredients' || recipe.length === 0) return null;
    let minBatches = Number.POSITIVE_INFINITY;
    let limiter: string | null = null;
    for (const row of recipe) {
      const inputQty = Number(ingredientInputs[row.ingredient_id] ?? 0);
      const batches = inputQty / row.quantity_needed;
      if (batches < minBatches) {
        minBatches = batches;
        limiter = row.ingredient_name;
      }
    }
    return limiter;
  }, [ingredientInputs, mode, recipe]);

  const effectiveBatchFactor = recipeOutputQty > 0 ? effectiveQtyProduced / recipeOutputQty : 0;
  const totalCost = recipe.reduce(
    (sum, row) => sum + row.quantity_needed * effectiveBatchFactor * row.price_per_unit,
    0
  );
  const hpp = effectiveQtyProduced > 0 ? totalCost / effectiveQtyProduced : 0;

  const plannedQtyForStockCheck = mode === 'qty' ? qtyProduced : effectiveQtyProduced;
  const stockIssues = useMemo(
    () => getRecipeStockShortages(recipe, recipeOutputQty, plannedQtyForStockCheck),
    [recipe, recipeOutputQty, plannedQtyForStockCheck]
  );

  const handleIngredientInputChange = (ingredientId: string, value: string) => {
    const parsed = Number(value);
    setIngredientInputs((prev) => ({
      ...prev,
      [ingredientId]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
    }));
  };

  const handleSubmitProd = async () => {
    if (!selectedProduct) return toast.error('Pilih produk');
    if (recipeOutputQty <= 0) return toast.error('Output resep per batch belum valid');
    if (recipe.length === 0) return toast.error('Produk belum memiliki resep');
    if (effectiveQtyProduced <= 0) {
      return toast.error(
        mode === 'qty'
          ? 'Jumlah produksi harus lebih dari 0'
          : 'Bahan tidak cukup untuk menghasilkan produk. Sesuaikan jumlah bahan atau tambah stok di menu Bahan Baku.'
      );
    }

    const shortages = getRecipeStockShortages(recipe, recipeOutputQty, effectiveQtyProduced);
    if (shortages.length > 0) {
      Alert.alert(
        'Stok bahan tidak cukup',
        `${formatRecipeStockIssuesId(shortages)}\n\nKurangi jumlah produksi atau tambah stok di menu Bahan Baku.`,
        [{ text: 'Mengerti' }]
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('process_production', {
        p_product_id: selectedProduct,
        p_qty_produced: effectiveQtyProduced,
        p_notes: notes || null,
        p_produced_by: uuidForRpc(user?.id),
      });
      if (error) throw error;

      const result = data as unknown as { success: boolean; error?: string };
      if (!result.success) throw new Error(result.error);

      toast.success('Produksi berhasil dicatat');
      setModalOpen(false);
      setSelectedProduct('');
      setQtyProduced(1);
      setNotes('');
      setIngredientInputs({});
      loadLists(true);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const { title, detail } = mapProcessProductionError(raw);
      if (detail) {
        Alert.alert(title, detail, [{ text: 'OK' }]);
      } else {
        toast.error(title);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: Column<ProductionRow>[] = [
    { key: 'd', header: 'Tanggal', render: (p) => <Text>{formatDateTime(p.produced_at)}</Text> },
    { key: 'pn', header: 'Produk', render: (p) => <Text>{p.product_name}</Text> },
    { key: 'q', header: 'Jumlah', render: (p) => <Text>{p.qty_produced} pcs</Text> },
    { key: 'tc', header: 'Total Biaya', render: (p) => <Text>{formatCurrency(p.total_cost)}</Text> },
    { key: 'hpp', header: 'HPP/pcs', render: (p) => <Text>{formatCurrency(p.hpp)}</Text> },
    { key: 'n', header: 'Catatan', render: (p) => <Text>{p.notes || '—'}</Text> },
  ];

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void loadLists()} />;
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <View style={[styles.headRow, isCompact && styles.headColumn]}>
        <View style={styles.headText}>
          <Text style={styles.h1}>Produksi</Text>
          <Text style={styles.sub}>Catat produksi & hitung HPP</Text>
        </View>
        <Button title="Input Produksi" onPress={() => setModalOpen(true)} style={isCompact ? styles.headBtn : undefined} />
      </View>

      <Card style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          data={productions}
          isLoading={isLoading}
          emptyMessage="Belum ada data produksi"
          keyExtractor={(p) => p.id}
        />
      </Card>

      <AppModal visible={modalOpen} onClose={() => setModalOpen(false)} title="Input Produksi">
        <SelectField
          label="Produk"
          placeholder="Pilih produk…"
          options={products.map((p) => ({ value: p.id, label: p.name }))}
          value={selectedProduct}
          onValueChange={setSelectedProduct}
        />

        <Text style={styles.label}>Mode input produksi</Text>
        <View style={[styles.modeRow, isCompact && styles.modeRowStack]}>
          <Button
            title="Berdasarkan Bahan"
            variant={mode === 'ingredients' ? 'primary' : 'outline'}
            onPress={() => setMode('ingredients')}
            style={isCompact ? styles.modeBtnFull : { flex: 1 }}
          />
          <Button
            title="Jumlah Manual"
            variant={mode === 'qty' ? 'primary' : 'outline'}
            onPress={() => setMode('qty')}
            style={isCompact ? styles.modeBtnFull : { flex: 1 }}
          />
        </View>
        <Text style={styles.hint}>Output resep per batch: {recipeOutputQty} pcs</Text>

        {selectedProduct && recipe.length > 0 && plannedQtyForStockCheck > 0 && stockIssues.length > 0 ? (
          <View style={styles.warnBox}>
            <Text style={styles.warnTitle}>Stok bahan kurang</Text>
            <Text style={styles.warnIntro}>
              Untuk produksi ±{plannedQtyForStockCheck} pcs, stok di gudang tidak mencukupi:
            </Text>
            {stockIssues.map((i) => (
              <Text key={i.ingredientName} style={styles.warnLine}>
                • {i.ingredientName}: perlu {formatRecipeQty(i.need)} {i.unit}, stok saat ini{' '}
                {formatRecipeQty(i.have)} {i.unit}
              </Text>
            ))}
            <Text style={styles.warnHint}>Kurangi jumlah produksi atau tambah stok di menu Bahan Baku.</Text>
          </View>
        ) : null}

        {mode === 'qty' ? (
          <Input label="Jumlah Produksi" value={String(qtyProduced)} onChangeText={(t) => setQtyProduced(Number(t) || 0)} keyboardType="numeric" />
        ) : (
          recipe.length > 0 && (
            <View style={styles.ingBlock}>
              <Text style={styles.blockTitle}>Input bahan yang dipakai</Text>
              {recipe.map((r) => (
                <Input
                  key={r.ingredient_id}
                  label={`${r.ingredient_name} (${r.unit})`}
                  value={String(ingredientInputs[r.ingredient_id] ?? 0)}
                  onChangeText={(v) => handleIngredientInputChange(r.ingredient_id, v)}
                  keyboardType="decimal-pad"
                />
              ))}
              <Text style={styles.hint}>
                Maksimal hasil: <Text style={{ fontWeight: '700' }}>{effectiveQtyProduced} pcs</Text>
                {limitingIngredient ? ` (bahan pembatas: ${limitingIngredient})` : ''}
              </Text>
            </View>
          )
        )}

        {recipe.length > 0 && (
          <View style={styles.ingBlock}>
            <Text style={styles.blockTitle}>Ringkasan kebutuhan bahan</Text>
            {recipe.map((r) => {
              const needed = r.quantity_needed * effectiveBatchFactor;
              const cost = needed * r.price_per_unit;
              const insufficient = needed > r.stock + 1e-6;
              return (
                <View key={r.ingredient_id} style={styles.sumLine}>
                  <Text style={{ flex: 1 }}>{r.ingredient_name}</Text>
                  <Text style={[styles.sumSmall, insufficient && styles.sumWarn]}>
                    Butuh {formatRecipeQty(needed)} {r.unit} · Stok {formatRecipeQty(r.stock)} {r.unit}
                    {insufficient ? ' · kurang' : ''}
                  </Text>
                  <Text style={{ fontWeight: '600' }}>{formatCurrency(cost)}</Text>
                </View>
              );
            })}
            <View style={styles.sumTotal}>
              <Text style={{ fontWeight: '600' }}>Total Biaya</Text>
              <Text style={{ fontWeight: '600' }}>{formatCurrency(totalCost)}</Text>
            </View>
            <View style={styles.sumHpp}>
              <Text style={{ fontWeight: '700', color: '#d97706' }}>HPP / pcs</Text>
              <Text style={{ fontWeight: '700', color: '#d97706' }}>{formatCurrency(hpp)}</Text>
            </View>
            <Text style={styles.hint}>Jumlah diproduksi: {effectiveQtyProduced} pcs</Text>
          </View>
        )}

        <Input label="Catatan (opsional)" value={notes} onChangeText={setNotes} multiline />

        <View style={[styles.modalBtns, isCompact && styles.modalBtnsStack]}>
          <Button title="Batal" variant="outline" onPress={() => setModalOpen(false)} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
          <Button title="Proses Produksi" onPress={handleSubmitProd} loading={isSubmitting} style={isCompact ? styles.modalBtnFull : { flex: 1 }} />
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
  label: { fontSize: 13, fontWeight: '500', marginTop: 8, marginBottom: 8 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  modeRowStack: { flexDirection: 'column' },
  modeBtnFull: { alignSelf: 'stretch' },
  hint: { fontSize: 12, color: '#6b7280', marginBottom: 8 },
  ingBlock: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  blockTitle: { fontWeight: '600', marginBottom: 8, color: '#374151' },
  sumLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6, alignItems: 'center' },
  sumSmall: { fontSize: 12, color: '#6b7280', flex: 1 },
  sumTotal: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  sumHpp: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  modalBtns: { flexDirection: 'row', gap: 12, marginTop: 12 },
  modalBtnsStack: { flexDirection: 'column' },
  modalBtnFull: { alignSelf: 'stretch' },
  warnBox: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  warnTitle: { fontSize: 15, fontWeight: '700', color: '#b45309', marginBottom: 6 },
  warnIntro: { fontSize: 13, color: '#78350f', marginBottom: 8 },
  warnLine: { fontSize: 13, color: '#92400e', marginBottom: 4, lineHeight: 18 },
  warnHint: { fontSize: 12, color: '#a16207', marginTop: 8, fontStyle: 'italic' },
  sumWarn: { color: '#b45309', fontWeight: '600' },
});
