import { create } from 'zustand';

export interface CartItem {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  max_stock: number;
}

interface POSState {
  items: CartItem[];
  paymentMethod: 'cash' | 'transfer' | 'qris';
  notes: string;
  addItem: (item: Omit<CartItem, 'subtotal'>) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  setPaymentMethod: (method: 'cash' | 'transfer' | 'qris') => void;
  setNotes: (notes: string) => void;
  getTotal: () => number;
  clearCart: () => void;
}

export const usePOSStore = create<POSState>((set, get) => ({
  items: [],
  paymentMethod: 'cash',
  notes: '',

  addItem: (item) => {
    const { items } = get();
    const existing = items.find((i) => i.product_id === item.product_id);
    if (existing) {
      set({
        items: items.map((i) =>
          i.product_id === item.product_id
            ? {
                ...i,
                quantity: i.quantity + item.quantity,
                subtotal: (i.quantity + item.quantity) * i.unit_price,
              }
            : i
        ),
      });
    } else {
      set({
        items: [...items, { ...item, subtotal: item.quantity * item.unit_price }],
      });
    }
  },

  updateQuantity: (productId, quantity) => {
    set({
      items: get().items.map((i) =>
        i.product_id === productId ? { ...i, quantity, subtotal: quantity * i.unit_price } : i
      ),
    });
  },

  removeItem: (productId) => {
    set({ items: get().items.filter((i) => i.product_id !== productId) });
  },

  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  setNotes: (notes) => set({ notes }),

  getTotal: () => get().items.reduce((sum, i) => sum + i.subtotal, 0),

  clearCart: () => set({ items: [], paymentMethod: 'cash', notes: '' }),
}));
