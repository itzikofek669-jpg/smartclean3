import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether VoiceOver or TalkBack is on, now and as it is switched (24.12.2026).
 * With one on, a double tap is a press and nothing can be held down.
 */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let gone = false;
    AccessibilityInfo.isScreenReaderEnabled().then((v) => { if (!gone) setOn(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => { gone = true; sub.remove(); };
  }, []);
  return on;
}
