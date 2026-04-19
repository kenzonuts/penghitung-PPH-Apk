import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Di bawah ini: layar sempit — header tombol ditumpuk, grid dashboard 1 kolom, dll. */
const COMPACT_WIDTH = 390;

export function useScreenLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return useMemo(() => {
    const bottom = Math.max(insets.bottom, 0);
    return {
      width,
      height,
      isCompact: width < COMPACT_WIDTH,
      isTablet: width >= 768,
      insets,
      /** Untuk `contentContainerStyle` ScrollView — hindari konten tertutup home indicator */
      scrollPaddingBottom: bottom + 28,
    };
  }, [width, height, insets]);
}
