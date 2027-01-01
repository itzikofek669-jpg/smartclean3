import React, { createContext, useContext, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, SafeAreaView, StatusBar, useWindowDimensions, View,
  type KeyboardAvoidingViewProps,
} from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import { modalTop } from './modalTop';
import { useOwnWindow, WINDOW_BAR } from './ownWindow';
import { tellWindow } from './realWindow';
import { MID, windowColumn } from './wide';

/** What a KeyboardAvoidingView cannot know by itself: how far down the screen its window starts. */
const WindowKb = createContext(0);
export const useWindowKb = () => useContext(WindowKb);

/**
 * A window of the app's own: the booking, a profile, a chat, a report.
 *
 * On a phone, as it always was: the iPhone's sheet that starts under the clock, and
 * on Android a whole window with the room for the clock (lib/modalTop). From 560
 * wide (lib/wide), a whole window with its content in a column in the middle, as on
 * the website. Not the iPad's own sheet: how far down that one starts is known to
 * nobody here, and the keyboard covers the line being written by just as much. The
 * same in half an iPad, narrow as it is: the sheet there is Apple's too (31.12.2026).
 *
 * Sheet or whole is decided when it opens and stays while it is up: iOS does not
 * change a window that is on the screen, and an iPad can be turned or split under it.
 */
export function AppWindow({ visible, onRequestClose, onShow, color, kind = 'sheet', frame, edges, over, children }: {
  visible: boolean;
  onRequestClose?: () => void;
  onShow?: () => void;
  /** The window's own ground, and from 560 its sides too. */
  color: string;
  /** 'fullScreen': whole on a phone as well. Its header makes its own room for the clock. */
  kind?: 'sheet' | 'fullScreen';
  /** The view around the content, where it is not react-native's own (safe-area-context's pads by itself on Android too). */
  frame?: React.ComponentType<any>;
  edges?: Edge[];
  /** What stands above the content and is no part of the column: another window, a question. */
  over?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const own = useOwnWindow();
  const [open, setOpen] = useState(visible);
  const [whole, setWhole] = useState(width >= MID || own);
  const [up, setUp] = useState(false);
  if (visible !== open) {
    setOpen(visible);
    setUp(false);
    if (visible) setWhole(width >= MID || own);
  }
  const ios = Platform.OS === 'ios';
  const sheet = kind === 'sheet';
  // A whole window on an iPad: react-native's own, which reads the clock's room from the window it is in.
  const Frame: React.ComponentType<any> = sheet ? (whole && ios ? SafeAreaView : frame ?? SafeAreaView) : frame ?? View;
  const ground = { flex: 1, backgroundColor: color };
  const style = [
    ground,
    sheet && !frame ? modalTop(insets) : null,
    whole ? { width: '100%' as const, maxWidth: windowColumn(width), alignSelf: 'center' as const } : null,
  ];
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={sheet && !whole ? 'pageSheet' : 'fullScreen'}
      backdropColor={whole ? color : undefined}
      onRequestClose={onRequestClose}
      onShow={() => { setUp(true); onShow?.(); }}
    >
      {/* The size of the window, which the root under it no longer hears (lib/realWindow). Only when it
          stands: before that iOS lays it out at the size of the screen and not of the window. */}
      {ios && whole && up && <View collapsable={false} pointerEvents="none" onLayout={tellWindow} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />}
      <WindowKb.Provider value={ios && sheet && !whole ? insets.top : 0}>
        <Frame style={style} {...(edges && { edges })}>
          {/* The room of the window buttons, on a view of its own: a SafeAreaView has no padding but the system's. */}
          {sheet && whole && own && <View style={{ height: WINDOW_BAR }} />}
          {children}
        </Frame>
        {/* The clock stands over the window's light ground, whatever the screen under it or the
            chat inside asked for. After the content: the last one asked is the one that counts. */}
        {whole && (sheet || width >= MID) && <StatusBar barStyle="dark-content" />}
        {over}
      </WindowKb.Provider>
    </Modal>
  );
}

/** The part of an AppWindow the keyboard pushes up, measured from where that window starts. */
export function WindowKeys({ children, ...rest }: Omit<KeyboardAvoidingViewProps, 'keyboardVerticalOffset'>) {
  const offset = useWindowKb();
  return <KeyboardAvoidingView {...rest} keyboardVerticalOffset={offset}>{children}</KeyboardAvoidingView>;
}
