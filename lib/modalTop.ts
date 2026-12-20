import { Platform } from 'react-native';

/**
 * Keeps the header of a full-height <Modal> clear of Android's status bar.
 *
 * On iOS a `pageSheet` starts below the status bar. On Android there is no
 * sheet: the modal is a window of its own drawn from the very top of the
 * screen, and react-native's SafeAreaView does nothing there — so the clock and
 * the battery were drawn over "close" and the title (Ofek, 20.12.2026).
 *
 * For the modal's outer view, with the insets of the screen it opens from.
 */
export function modalTop(insets: { top: number }): { paddingTop: number } | null {
  return Platform.OS === 'android' ? { paddingTop: insets.top } : null;
}
