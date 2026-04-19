import type { ComponentType } from 'react';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../stores/auth-store';
import { isSupabaseConfigured } from '../lib/supabase';
import { uuidForRpc } from '../lib/utils';
import { SetupScreen } from '../screens/SetupScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { SalesScreen } from '../screens/SalesScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { RecipesScreen } from '../screens/RecipesScreen';
import { ProductionScreen } from '../screens/ProductionScreen';
import { IngredientsScreen } from '../screens/IngredientsScreen';
import { ExpensesScreen } from '../screens/ExpensesScreen';
import { CashflowScreen } from '../screens/CashflowScreen';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { StockMovementsScreen } from '../screens/StockMovementsScreen';

export type AppRouteName =
  | 'Dashboard'
  | 'Sales'
  | 'Products'
  | 'Recipes'
  | 'Production'
  | 'Ingredients'
  | 'Expenses'
  | 'Cashflow'
  | 'Analytics'
  | 'StockMovements';

const ROUTES: {
  name: AppRouteName;
  title: string;
  roles: ('admin' | 'cashier' | 'owner')[];
  component: ComponentType<object>;
}[] = [
  { name: 'Dashboard', title: 'Dashboard', roles: ['admin', 'cashier', 'owner'], component: DashboardScreen },
  { name: 'Sales', title: 'Penjualan', roles: ['admin', 'cashier'], component: SalesScreen },
  { name: 'Products', title: 'Produk', roles: ['admin', 'cashier'], component: ProductsScreen },
  { name: 'Recipes', title: 'Resep', roles: ['admin', 'cashier'], component: RecipesScreen },
  { name: 'Production', title: 'Produksi', roles: ['admin', 'cashier'], component: ProductionScreen },
  { name: 'Ingredients', title: 'Bahan Baku', roles: ['admin'], component: IngredientsScreen },
  { name: 'Expenses', title: 'Pengeluaran', roles: ['admin'], component: ExpensesScreen },
  { name: 'Cashflow', title: 'Arus Kas', roles: ['admin', 'owner'], component: CashflowScreen },
  { name: 'Analytics', title: 'Analitik', roles: ['admin', 'owner'], component: AnalyticsScreen },
  { name: 'StockMovements', title: 'Riwayat Stok', roles: ['admin'], component: StockMovementsScreen },
];

const Stack = createNativeStackNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#f9fafb',
    primary: '#d97706',
    card: '#f9fafb',
  },
};

/** Navigasi tanpa react-native-reanimated — kompatibel dengan Expo Go (hindari error NativeWorklets / installTurboModule). */
function AppShell() {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<AppRouteName>('Dashboard');
  const profile = useAuthStore((s) => s.profile);
  const role = profile?.role ?? 'admin';
  const visibleRoutes = ROUTES.filter((r) => r.roles.includes(role));
  const current = ROUTES.find((r) => r.name === active) ?? ROUTES[0];
  const Screen = current.component;

  const go = (name: AppRouteName) => {
    setActive(name);
    setMenuOpen(false);
  };

  return (
    <View style={styles.shell}>
      <SafeAreaView style={styles.headerSafe} edges={['top']}>
        <View style={styles.header}>
          <Pressable onPress={() => setMenuOpen(true)} hitSlop={12} style={styles.menuBtn}>
            <Text style={styles.menuIcon}>☰</Text>
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {current.title}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <View style={styles.body}>
        <Screen />
      </View>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.modalRow}>
          <View style={styles.drawerPanel}>
            <ScrollView contentContainerStyle={[styles.drawerScroll, { paddingBottom: Math.max(insets.bottom, 24) }]}>
              <View style={styles.brand}>
                <View style={styles.brandIcon}>
                  <Text style={styles.brandEmoji}>🥖</Text>
                </View>
                <Text style={styles.brandTitle}>Roti Bakery</Text>
                {profile ? (
                  <View style={styles.profileBox}>
                    <Text style={styles.profileName}>{profile.full_name}</Text>
                    <Text style={styles.profileRole}>{profile.role}</Text>
                  </View>
                ) : null}
                {profile && uuidForRpc(profile.id) === null ? (
                  <Text style={styles.singleUser}>Mode lokal — penjualan/produksi memakai null untuk field Supabase UUID</Text>
                ) : null}
              </View>
              {visibleRoutes.map((r) => (
                <Pressable
                  key={r.name}
                  style={[styles.menuItem, active === r.name && styles.menuItemActive]}
                  onPress={() => go(r.name)}
                >
                  <Text style={[styles.menuItemText, active === r.name && styles.menuItemTextActive]}>{r.title}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        </View>
      </Modal>
    </View>
  );
}

export function RootNavigator() {
  if (!isSupabaseConfigured()) {
    return <SetupScreen />;
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Main" component={AppShell} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f9fafb' },
  headerSafe: { backgroundColor: '#111827' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
  },
  menuBtn: { padding: 4 },
  menuIcon: { color: '#fff', fontSize: 22 },
  headerTitle: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  headerSpacer: { width: 36 },
  body: { flex: 1 },
  modalRow: { flex: 1, flexDirection: 'row' },
  drawerPanel: {
    width: 280,
    maxWidth: '85%',
    height: '100%',
    backgroundColor: '#111827',
  },
  drawerScroll: { paddingTop: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  brand: { paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#374151' },
  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#d97706',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  brandEmoji: { fontSize: 22 },
  brandTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  profileBox: {
    marginTop: 12,
    backgroundColor: '#1f2937',
    borderRadius: 8,
    padding: 10,
  },
  profileName: { color: '#fff', fontWeight: '600' },
  profileRole: { color: '#9ca3af', fontSize: 12, textTransform: 'capitalize' },
  singleUser: { color: '#6b7280', fontSize: 11, marginTop: 12, paddingHorizontal: 4 },
  menuItem: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#374151',
  },
  menuItemActive: { backgroundColor: '#d97706' },
  menuItemText: { color: '#e5e7eb', fontSize: 16 },
  menuItemTextActive: { color: '#fff', fontWeight: '600' },
});
