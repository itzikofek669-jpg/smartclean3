import { trNow } from './trNow';
import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { PlainText as Text } from './PlainText';
import { logError } from './logError';
import { router } from 'expo-router';
import { BTN } from './buttonStyles';
import { TEXT } from './textColors';

/**
 * Catches render-time crashes and shows a recoverable screen.
 *
 * Without one, a React Native render error unmounts the whole tree: in a
 * release build the user gets a blank screen with no message and no way back —
 * their only option is to force-quit the app. For someone mid-booking that
 * reads as "the app is broken", not "something went wrong once".
 *
 * Deliberately a class component: `componentDidCatch` has no hook equivalent.
 *
 * Does NOT catch errors in event handlers, async code, or native modules —
 * those still need their own try/catch (see lib/logError).
 */
interface Props {
  children: ReactNode;
  context?: string;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logError(`ErrorBoundary/${this.props.context ?? 'app'}`, {
      error,
      componentStack: info.componentStack,
    });
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <View style={s.wrap}>
        <Text style={s.title}>{trNow('errBoundaryTitle')}</Text>
        <Text style={s.body}>
          {trNow('errBoundaryBody')}
        </Text>

        {/* Re-rendering the subtree usually clears a transient failure without
            losing the session, so it's the primary action. */}
        <TouchableOpacity
          style={s.btn}
          onPress={this.reset}
          accessibilityRole="button"
          accessibilityLabel={trNow('tryAgainBtn')}
        >
          <Text style={s.btnText}>{trNow('tryAgainBtn')}</Text>
        </TouchableOpacity>

        {/* A crash that comes from the data on this screen comes straight back
            on "try again": a way to the home screen too (audit 22.11.2026). */}
        <TouchableOpacity
          style={[s.btn, { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#0D4F96' }]}
          // The navigator is unmounted while this screen shows: remount, then go.
          onPress={() => { this.reset(); setTimeout(() => { try { router.replace('/home'); } catch { /* no navigator yet */ } }, 0); }}
          accessibilityRole="button"
          accessibilityLabel={trNow('backToHome')}
        >
          <Text style={[s.btnText, { color: '#0D4F96' }]}>{trNow('backToHome')}</Text>
        </TouchableOpacity>

        {__DEV__ && (
          <ScrollView style={s.stackBox}>
            <Text style={s.stack}>{error.stack || error.message}</Text>
          </ScrollView>
        )}
      </View>
    );
  }
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10, backgroundColor: '#fff' },
  emoji: { fontSize: 44 },
  title: { fontSize: 20, fontWeight: '800', color: '#111' },
  body: { fontSize: 14, color: '#666', textAlign: 'center', maxWidth: 320, lineHeight: 20 },
  btn: { ...BTN, marginTop: 10, backgroundColor: '#0D4F96', paddingHorizontal: 28 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  stackBox: { marginTop: 18, maxHeight: 200, alignSelf: 'stretch' },
  stack: { fontSize: 10, color: TEXT.grey, writingDirection: 'ltr' },
});
