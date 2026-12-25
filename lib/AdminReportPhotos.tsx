import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { T } from './LanguageContext';
import { BTN_SM } from './buttonStyles';
import { ChatPhotoViewer } from './ChatPhotoViewer';
import { logError } from './logError';
import { reportPair } from './reportKinds';
import { reportPhotos } from './reportPhotos';

/**
 * On an open report about a person (24.12.2026): the photos of the cleanings it is
 * about are kept until it is closed (lib/reportKinds reportKeeps), and can be looked
 * at from here when the report says which. The website's twin is components/AdminReportPhotos.
 */
export function AdminReportPhotos({ report, C }: { report: any; C: { text: string; sub: string; blue: string; red: string } }) {
  const [state, setState] = useState<'' | 'busy' | 'failed'>('');
  const [pics, setPics] = useState<string[] | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const show = async () => {
    setState('busy');
    try {
      setPics(await reportPhotos(report));
      setState('');
    } catch (err) {
      logError('reportPhotos', err);
      setState('failed');
    }
  };
  const small = { fontSize: 12, color: C.sub, textAlign: 'right' as const };
  return (
    <View style={{ gap: 6, marginBottom: 10 }}>
      <T style={small}>תמונות העבודה נשמרות עד שהדיווח ייסגר.</T>
      {!pics && !!(report.bookingId || reportPair(report)) && (
        <TouchableOpacity accessibilityRole="button" disabled={state === 'busy'} onPress={() => { void show(); }} style={{ ...BTN_SM, alignSelf: 'flex-end', borderWidth: 1, borderColor: C.blue }}>
          <T style={{ fontSize: 13, fontWeight: '800', color: C.blue }}>{state === 'busy' ? '...' : 'תמונות העבודה'}</T>
        </TouchableOpacity>
      )}
      {state === 'failed' && <T style={{ ...small, color: C.red }}>התמונות לא נטענו. אפשר לנסות שוב.</T>}
      {!!pics && (pics.length ? (
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
          {pics.map((uri, i) => (
            <TouchableOpacity key={i} accessibilityRole="imagebutton" accessibilityLabel={`תמונות העבודה ${i + 1}`} onPress={() => setZoom(uri)}>
              <Image source={{ uri }} style={{ width: 64, height: 64, borderRadius: 8 }} contentFit="cover" />
            </TouchableOpacity>
          ))}
        </View>
      ) : <T style={small}>אין תמונות.</T>)}
      <ChatPhotoViewer uri={zoom} onClose={() => setZoom(null)} />
    </View>
  );
}
