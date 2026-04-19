/** Supabase RPC params typed as UUID + FK to profiles reject placeholder ids (e.g. single-user mode). */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function uuidForRpc(value: string | null | undefined): string | null {
  if (!value) return null;
  return UUID_RE.test(value.trim()) ? value.trim() : null;
}

/** Tampilan angka kebutuhan/stok bahan (lokal ID). */
export function formatRecipeQty(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 }).format(n);
}

export type RecipeStockIssue = {
  ingredientName: string;
  need: number;
  have: number;
  unit: string;
};

/** Sama logika dengan `process_production` di DB: kebutuhan = quantity_needed × (qtyProduced / recipeOutputQty). */
export function getRecipeStockShortages(
  rows: { quantity_needed: number; stock: number; ingredient_name: string; unit: string }[],
  recipeOutputQty: number,
  qtyProduced: number
): RecipeStockIssue[] {
  if (qtyProduced <= 0 || recipeOutputQty <= 0 || rows.length === 0) return [];
  const batchFactor = qtyProduced / recipeOutputQty;
  const eps = 1e-6;
  const issues: RecipeStockIssue[] = [];
  for (const row of rows) {
    const need = row.quantity_needed * batchFactor;
    if (row.stock + eps < need) {
      issues.push({
        ingredientName: row.ingredient_name,
        need,
        have: row.stock,
        unit: row.unit,
      });
    }
  }
  return issues;
}

export function formatRecipeStockIssuesId(issues: RecipeStockIssue[]): string {
  return issues
    .map(
      (i) =>
        `• ${i.ingredientName}: perlu ${formatRecipeQty(i.need)} ${i.unit}, stok ${formatRecipeQty(i.have)} ${i.unit}`
    )
    .join('\n');
}

/** Ubah pesan error bahasa Inggris dari RPC jadi judul/detail yang jelas. */
export function mapProcessProductionError(raw: string): { title: string; detail?: string } {
  const m = raw.match(
    /^Insufficient stock for ingredient:\s*(.+?)\s*\(need:\s*([^,]+),\s*have:\s*([^)]+)\)\s*$/i
  );
  if (m) {
    const name = m[1].trim();
    const need = m[2].trim();
    const have = m[3].trim();
    return {
      title: 'Stok bahan tidak cukup',
      detail: `${name}: dibutuhkan ${need}, tersedia ${have}`,
    };
  }
  const fixed: Record<string, string> = {
    'Quantity produced must be greater than 0': 'Jumlah produksi harus lebih dari 0',
    'Product not found': 'Produk tidak ditemukan',
    'Invalid recipe output quantity': 'Output resep per batch tidak valid di data produk',
    'No recipe found for this product': 'Produk ini belum punya resep bahan',
  };
  if (fixed[raw]) return { title: fixed[raw] };
  return { title: raw };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('id-ID').format(num);
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));
}

export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}

export type UnitCategory = 'weight' | 'volume' | 'count';

export interface UnitDefinition {
  value: string;
  label: string;
  category: UnitCategory;
  baseUnit: string;
  toBaseFactor: number;
}

export const UNIT_DEFINITIONS: UnitDefinition[] = [
  { value: 'mg', label: 'Milligram (mg)', category: 'weight', baseUnit: 'g', toBaseFactor: 0.001 },
  { value: 'g', label: 'Gram (g)', category: 'weight', baseUnit: 'g', toBaseFactor: 1 },
  { value: 'kg', label: 'Kilogram (kg)', category: 'weight', baseUnit: 'g', toBaseFactor: 1000 },
  { value: 'ml', label: 'Milliliter (ml)', category: 'volume', baseUnit: 'ml', toBaseFactor: 1 },
  { value: 'l', label: 'Liter (l)', category: 'volume', baseUnit: 'ml', toBaseFactor: 1000 },
  { value: 'pcs', label: 'Pieces (pcs)', category: 'count', baseUnit: 'pcs', toBaseFactor: 1 },
  { value: 'pack', label: 'Pack (pack)', category: 'count', baseUnit: 'pcs', toBaseFactor: 1 },
  { value: 'dozen', label: 'Dozen (dozen)', category: 'count', baseUnit: 'pcs', toBaseFactor: 12 },
];

const UNIT_MAP = new Map(UNIT_DEFINITIONS.map((unit) => [unit.value, unit] as const));
const UNIT_ALIASES: Record<string, string> = {
  gram: 'g',
  kilogram: 'kg',
  mililiter: 'ml',
  milliliter: 'ml',
  liter: 'l',
  piece: 'pcs',
  pieces: 'pcs',
};

export function normalizeUnit(unit: string): string {
  const normalized = unit.trim().toLowerCase();
  return UNIT_ALIASES[normalized] ?? normalized;
}

export function getUnitDefinition(unit: string): UnitDefinition | null {
  return UNIT_MAP.get(normalizeUnit(unit)) ?? null;
}

export function convertToBaseUnit(amount: number, unit: string): { amount: number; unit: string } {
  const def = getUnitDefinition(unit);
  if (!def) return { amount, unit };
  return {
    amount: amount * def.toBaseFactor,
    unit: def.baseUnit,
  };
}

export function convertBetweenUnits(amount: number, fromUnit: string, toUnit: string): number {
  if (fromUnit === toUnit) return amount;
  const fromDef = getUnitDefinition(fromUnit);
  const toDef = getUnitDefinition(toUnit);
  if (!fromDef || !toDef || fromDef.category !== toDef.category) return amount;

  const amountInBase = amount * fromDef.toBaseFactor;
  return amountInBase / toDef.toBaseFactor;
}

export function getUnitsByCategory(category: UnitCategory): UnitDefinition[] {
  return UNIT_DEFINITIONS.filter((unit) => unit.category === category);
}

export function getCompatibleUnits(unit: string): UnitDefinition[] {
  const def = getUnitDefinition(unit);
  if (!def) return [];
  return getUnitsByCategory(def.category);
}
