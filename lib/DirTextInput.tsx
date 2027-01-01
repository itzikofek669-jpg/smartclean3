/**
 * TextInput that follows the language. The app is drawn right to left and the
 * whole tree is mirrored for the left-to-right languages (LayoutDirection in
 * app/_layout.tsx) — under that mirror an input with no alignment of its own,
 * or one written `textAlign: 'right'` for Hebrew, stayed on the right in
 * English. In en/ru/fr/hi/uk those align left; Hebrew and Arabic unchanged.
 *
 * And the hint of an empty field after an Android tablet is turned, in Hebrew and
 * Arabic (1.1.2027). A turn makes Android's field lay its words out anew: the line
 * itself, as ever, in a width of a million points, scrolled to its right end, but
 * the hint in the field's own width, so it stood far outside what is seen until the
 * field was measured again. React Native measures a field only when its size changes:
 * one pixel narrower, between standing and lying, is such a change (a pixel lower was
 * not, on a tablet of 600 points).
 */
import React, { forwardRef } from 'react';
import { Platform, TextInput as RNTextInput, StyleSheet, useWindowDimensions, type TextInputProps } from 'react-native';
import { isRtlNow } from './trNow';

const rightOf = (style: TextInputProps['style']): number => {
  const s = StyleSheet.flatten(style) ?? {};
  return Number(s.marginRight ?? s.marginEnd ?? s.marginHorizontal ?? s.margin) || 0;
};

const DirTextInput = forwardRef<RNTextInput, TextInputProps>(function DirTextInput(props, ref) {
  const { width, height } = useWindowDimensions();
  if (isRtlNow()) return <RNTextInput ref={ref} {...props} {...(Platform.OS === 'android' && width > height && { style: [props.style, { marginRight: rightOf(props.style) + StyleSheet.hairlineWidth }] })} />;
  const flat = (StyleSheet.flatten(props.style) ?? {}) as { textAlign?: string };
  const align = props.textAlign ?? flat.textAlign;
  const fixed = (align == null || align === 'right' ? 'left' : align) as TextInputProps['textAlign'];
  return <RNTextInput ref={ref} {...props} textAlign={fixed} style={[props.style, { textAlign: fixed }]} />;
});

export default DirTextInput;
