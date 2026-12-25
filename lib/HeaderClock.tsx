import React from 'react';
import { StatusBar, useWindowDimensions } from 'react-native';
import { columnWidth } from './wide';

/**
 * The clock and the battery over a screen's blue header: white. On a window wider
 * than the app's column (lib/wide) they stand over its pale sides, and are dark.
 */
export default function HeaderClock({ color }: { color: string }) {
  const { width } = useWindowDimensions();
  return <StatusBar barStyle={columnWidth(width) < width ? 'dark-content' : 'light-content'} backgroundColor={color} />;
}
