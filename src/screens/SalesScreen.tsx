import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { LoadErrorState } from '../components/LoadErrorState';
import { getSupabase } from '../lib/supabase';
import { messageFromPostgrest } from '../lib/supabase-errors';
import { useScreenLayout } from '../lib/layout';
import { formatCurrency, uuidForRpc } from '../lib/utils';
import { toast } from '../lib/toast';
import { usePOSStore } from '../stores/pos-store';
import { useAuthStore } from '../stores/auth-store';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { SelectField } from '../components/ui/SelectField';

interface ProductOption {
  id: string;
  name: string;
  price: number;
  stock: number;
}

export function SalesScreen() {
  const { scrollPaddingBottom, isCompact } = useScreenLayout();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [qty, setQty] = useState('1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { user } = useAuthStore();

  const { items, paymentMethod, notes, addItem, updateQuantity, removeItem, setPaymentMethod, setNotes, getTotal, clearCart } =
    usePOSStore();

  const loadProducts = useCallback(async (silent?: boolean) => {
    setLoadError(null);
    if (!silent) setIsLoading(true);
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('products')
      .select('id, name, price, product_stocks(quantity)')
      .eq('is_active', true)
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
        price: Number(p.price),
        stock: Number((p.product_stocks as unknown as { quantity: number }[])?.[0]?.quantity ?? 0),
      }))
    );
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleAddItem = () => {
    const product = products.find((p) => p.id === selectedProduct);
    const q = Number(qty);
    if (!product) return toast.error('Pilih produk');
    if (q <= 0) return toast.error('Jumlah harus > 0');

    const existingItem = items.find((i) => i.product_id === product.id);
    const totalQty = (existingItem?.quantity ?? 0) + q;
    if (totalQty > product.stock) {
      return toast.error(`Stok tidak cukup (tersedia: ${product.stock})`);
    }

    addItem({
      product_id: product.id,
      name: product.name,
      quantity: q,
      unit_price: product.price,
      max_stock: product.stock,
    });
    setSelectedProduct('');
    setQty('1');
    toast.success(`${product.name} ditambahkan`);
  };

  const handleCheckout = async () => {
    if (items.length === 0) return toast.error('Keranjang kosong');
    setIsSubmitting(true);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('process_sale', {
        p_items: JSON.stringify(items.map((i) => ({ product_id: i.product_id, quantity: i.quantity }))),
        p_payment_method: paymentMethod,
        p_notes: notes || null,
        p_sold_by: uuidForRpc(user?.id),
      });

      if (error) throw error;

      const result = data as unknown as { success: boolean; error?: string; invoice_number?: string };
      if (!result.success) throw new Error(result.error);

      toast.success(`Penjualan berhasil! ${result.invoice_number ?? ''}`);
      clearCart();
      await loadProducts(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses penjualan');
    } finally {
      setIsSubmitting(false);
    }
  };

  const subPreview =
    (products.find((p) => p.id === selectedProduct)?.price ?? 0) * (Number(qty) || 0);

  if (loadError && !isLoading) {
    return <LoadErrorState message={loadError} onRetry={() => void loadProducts()} />;
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Memuat…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: scrollPaddingBottom }]}>
      <Text style={styles.h1}>Penjualan (POS)</Text>
      <Text style={styles.sub}>Input penjualan cepat</Text>

      <Card style={styles.cardPad}>
        <Text style={styles.cardTitle}>Tambah Produk</Text>
        <SelectField
          label="Produk"
          placeholder="Pilih produk…"
          options={products.map((p) => ({
            value: p.id,
            label: `${p.name} — ${formatCurrency(p.price)} (stok: ${p.stock})`,
          }))}
          value={selectedProduct}
          onValueChange={setSelectedProduct}
        />
        <Input label="Jumlah" value={qty} onChangeText={setQty} keyboardType="numeric" />
        <Input label="Subtotal" value={formatCurrency(subPreview)} onChangeText={() => {}} editable={false} />
        <Button title="Tambah" onPress={handleAddItem} />
      </Card>

      <Card style={styles.cardPad}>
        <Text style={styles.cardTitle}>Keranjang ({items.length} item)</Text>
        {items.length === 0 ? (
          <Text style={styles.muted}>Keranjang kosong</Text>
        ) : (
          items.map((item) => (
            <View key={item.product_id} style={[styles.cartRow, isCompact && styles.cartRowStack]}>
              <View style={styles.cartInfo}>
                <Text style={styles.pname}>{item.name}</Text>
                <Text style={styles.pprice}>{formatCurrency(item.unit_price)} / pcs</Text>
              </View>
              <View style={styles.qtyRow}>
                <Pressable
                  style={styles.qtyBtn}
                  onPress={() => item.quantity > 1 && updateQuantity(item.product_id, item.quantity - 1)}
                >
                  <Text>−</Text>
                </Pressable>
                <Text style={styles.qtyNum}>{item.quantity}</Text>
                <Pressable
                  style={styles.qtyBtn}
                  onPress={() =>
                    item.quantity < item.max_stock && updateQuantity(item.product_id, item.quantity + 1)
                  }
                >
                  <Text>+</Text>
                </Pressable>
              </View>
              <Text style={styles.sub}>{formatCurrency(item.subtotal)}</Text>
              <Pressable onPress={() => removeItem(item.product_id)}>
                <Text style={styles.trash}>🗑</Text>
              </Pressable>
            </View>
          ))
        )}
      </Card>

      <Card style={styles.cardPad}>
        <Text style={styles.cardTitle}>Checkout</Text>
        <SelectField
          label="Metode Pembayaran"
          options={[
            { value: 'cash', label: 'Tunai' },
            { value: 'transfer', label: 'Transfer' },
            { value: 'qris', label: 'QRIS' },
          ]}
          value={paymentMethod}
          onValueChange={(v) => setPaymentMethod(v as 'cash' | 'transfer' | 'qris')}
        />
        <Input
          label="Catatan (opsional)"
          value={notes}
          onChangeText={setNotes}
          placeholder="Catatan tambahan…"
        />
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalVal}>{formatCurrency(getTotal())}</Text>
        </View>
        <View style={[styles.rowBtns, isCompact && styles.rowBtnsStack]}>
          <Button
            title="Batal"
            variant="outline"
            onPress={() => {
              if (items.length === 0) return;
              Alert.alert('Batalkan', 'Kosongkan keranjang?', [
                { text: 'Tidak', style: 'cancel' },
                { text: 'Ya', onPress: () => clearCart() },
              ]);
            }}
            disabled={items.length === 0}
            style={isCompact ? styles.checkoutBtnFull : { flex: 1 }}
          />
          <Button
            title="Bayar"
            onPress={handleCheckout}
            loading={isSubmitting}
            disabled={items.length === 0}
            style={isCompact ? styles.checkoutBtnFull : { flex: 1 }}
          />
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 14, color: '#6b7280', marginBottom: 16 },
  cardPad: { padding: 16, marginBottom: 16 },
  cardTitle: { fontSize: 16, fontWeight: '600', marginBottom: 12, color: '#111827' },
  muted: { color: '#9ca3af', textAlign: 'center', padding: 16 },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f3f4f6',
  },
  cartRowStack: { alignItems: 'flex-start' },
  cartInfo: { flex: 1, minWidth: 120 },
  pname: { fontWeight: '600', color: '#111827' },
  pprice: { fontSize: 12, color: '#6b7280' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  qtyNum: { fontWeight: '600', minWidth: 24, textAlign: 'center' },
  trash: { fontSize: 18, marginLeft: 4 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  totalLabel: { fontSize: 18, fontWeight: '700' },
  totalVal: { fontSize: 18, fontWeight: '700', color: '#d97706' },
  rowBtns: { flexDirection: 'row', gap: 12, marginTop: 16 },
  rowBtnsStack: { flexDirection: 'column' },
  checkoutBtnFull: { alignSelf: 'stretch' },
});
