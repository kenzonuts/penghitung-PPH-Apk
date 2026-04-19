import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Roti Bakery',
  slug: 'roti-native',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  /** Matikan agar kompatibel dengan Expo Go (hindari error "runtime not ready" / mismatch native). */
  newArchEnabled: false,
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#fff7ed',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.rotibakery.app',
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#fff7ed',
    },
    edgeToEdgeEnabled: true,
    package: 'com.rotibakery.app',
    /** Aplikasi tidak baca/menulis file lokal; kurangi izin untuk review Play Store. */
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
};

export default config;
