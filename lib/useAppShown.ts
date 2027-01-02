import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Is the app in front? Under a system sheet or the notifications it still is: only "background" is away. */
export function useAppShown(): boolean {
  const [shown, setShown] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setShown(false);
      else if (state === 'active') setShown(true);
    });
    return () => sub.remove();
  }, []);
  return shown;
}
