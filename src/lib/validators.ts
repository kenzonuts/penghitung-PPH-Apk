import { z } from 'zod';

export const productSchema = z.object({
  name: z.string().min(1, 'Nama produk wajib diisi'),
  sku: z.string().optional().nullable(),
  price: z.coerce.number().min(0, 'Harga harus >= 0'),
  unit: z.string().min(1, 'Satuan wajib diisi'),
  category: z.string().optional().nullable(),
  min_stock: z.coerce.number().min(0).default(0),
  recipe_output_qty: z.coerce.number().positive('Hasil resep per batch harus > 0').default(1),
});

export const ingredientSchema = z.object({
  name: z.string().min(1, 'Nama bahan wajib diisi'),
  unit: z.enum(['mg', 'g', 'kg', 'ml', 'l', 'pcs', 'pack', 'dozen'], {
    message: 'Satuan wajib dipilih',
  }),
  price_per_unit: z.coerce.number().min(0, 'Harga harus >= 0'),
  stock: z.coerce.number().min(0, 'Stok harus >= 0'),
  min_stock: z.coerce.number().min(0).default(0),
});

export const recipeItemSchema = z.object({
  ingredient_id: z.string().uuid(),
  quantity_needed: z.coerce.number().positive('Jumlah harus > 0'),
});

export const expenseSchema = z.object({
  category: z.string().min(1, 'Kategori wajib diisi'),
  description: z.string().min(1, 'Deskripsi wajib diisi'),
  amount: z.coerce.number().positive('Jumlah harus > 0'),
  expense_date: z.string().min(1, 'Tanggal wajib diisi'),
});

export type IngredientFormData = z.infer<typeof ingredientSchema>;
export type ExpenseFormData = z.infer<typeof expenseSchema>;
