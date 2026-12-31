import React, { useState } from 'react';
import { Alert, Modal, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { bookingMayHavePhotos, jobPhotosOf } from './JobPhotos';
import { whyNotSaved } from './statusChange';
import { logError } from './logError';
import { trNow } from './trNow';
import { BTN_SM, BTN_SM_TEXT } from './buttonStyles';
import HeaderButton from './HeaderButton';
import { useWindowBar } from './ownWindow';
import { T, useAppColors, useLanguage } from './LanguageContext';

/**
 * The photos the client attached, on the booking's own card (24.12.2026): they
 * were drawn on the board alone, and whoever took the job could not look at
 * them again. As on the website (components/BookingPhotos there).
 *
 * A board job carries them itself. An urgent one left them on its request — up
 * to 1.2 MB, so they are read at the press and not with the card. Handed back,
 * or gone: the button goes, and nothing is said.
 *
 * `onOpen`: the screen's own viewer. Left out in a sheet, where another window of
 * the screen does not open on an iPhone: there it has one of its own, inside it.
 */
export function BookingPhotos({ b, onOpen }: { b: any; onOpen?: (uris: string[], at: number) => void }) {
  const { t } = useLanguage();
  const C = useAppColors();
  // An iPad's own window has its buttons where a photo has its "close" (lib/ownWindow).
  const windowBar = useWindowBar();
  const [read, setRead] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState('');
  const pics = read ?? jobPhotosOf(b.photos);
  const words = t.viewPhotos;

  const show = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setRead(jobPhotosOf((await getDoc(doc(db, 'urgentRequests', String(b.urgentRequestId)))).data()?.photos));
    } catch (err) {
      if (whyNotSaved(err) === 'offline') Alert.alert('', trNow('stNoNet'));
      else { logError('bookingPhotos', err); setRead([]); }
    } finally {
      setBusy(false);
    }
  };

  if (!pics.length) {
    return read || !bookingMayHavePhotos(b) ? null : (
      <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={show} style={{ ...BTN_SM, alignSelf: 'flex-end', backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue }}>
        <T style={{ ...BTN_SM_TEXT, color: C.blue, textAlign: 'center' }}>{busy ? '…' : words}</T>
      </TouchableOpacity>
    );
  }
  return (
    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
      {pics.map((uri, i) => (
        <TouchableOpacity key={i} accessibilityRole="imagebutton" accessibilityLabel={`${words} ${i + 1}`} onPress={() => (onOpen ? onOpen(pics, i) : setZoom(uri))}>
          <Image source={{ uri }} style={{ width: 64, height: 64, borderRadius: 8 }} contentFit="cover" />
        </TouchableOpacity>
      ))}
      {!onOpen && (
        <Modal visible={!!zoom} transparent animationType="fade" onRequestClose={() => setZoom('')}>
          <TouchableOpacity activeOpacity={1} onPress={() => setZoom('')} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.93)', justifyContent: 'center', alignItems: 'center' }}>
            <HeaderButton label={trNow('closeBtn')} onPress={() => setZoom('')} style={{ position: 'absolute', top: 50 + windowBar, end: 20, zIndex: 10 }} />
            {!!zoom && <Image source={{ uri: zoom }} style={{ width: '90%', height: '70%', borderRadius: 12 }} contentFit="contain" />}
          </TouchableOpacity>
        </Modal>
      )}
    </View>
  );
}
