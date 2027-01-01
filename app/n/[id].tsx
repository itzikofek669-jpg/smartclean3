import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { auth } from '../../lib/firebase';
import { useAppColors } from '../../lib/LanguageContext';
import { isAdminEmail } from '../../lib/authRoute';
import { askLink, leaveLink, linkHome } from '../../lib/linkAsk';
import { linkId } from '../../lib/personalLink';
import { signUpHeld } from '../../lib/signUpHold';
import { trNow } from '../../lib/trNow';
import { anyUnsaved } from '../../lib/unsaved';

// A provider's personal link, https://<the site>/n/<her id> (lib/personalLink, 1.1.2027).
// No screen of its own: the id goes to the home (lib/linkAsk), which opens her profile, and
// this goes away, with nothing left to swipe back to. Until then, the ground of '/'
// (app/index). The Stack mounts once auth has answered, so auth.currentUser is the answer.
export default function PersonalLink() {
  const C = useAppColors();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const gone = useRef(false);
  useEffect(() => {
    if (gone.current) return;
    gone.current = true;
    askLink(linkId(id), Date.now());
    const user = auth.currentUser;
    leaveLink(router, linkHome(!!user, isAdminEmail(user?.email), signUpHeld()), anyUnsaved(), (leave) => {
      Alert.alert(trNow('leaveAsk'), '', [
        { text: trNow('stayBtn'), style: 'cancel' },
        { text: trNow('leaveBtn'), style: 'destructive', onPress: leave },
      ]);
    });
  }, [id, router]);
  return (
    <View style={{ flex: 1, backgroundColor: C.bluePale, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="large" color="#10B981" />
    </View>
  );
}
