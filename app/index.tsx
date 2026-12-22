import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StatusBar, View } from 'react-native';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAppColors } from '../lib/LanguageContext';
import { frontView } from '../lib/authRoute';
import HomeScreen from './home';

// '/' — the visitor's home (the client home, signed out), as on the website
// (Ofek, 22.12.2026). The sign-in form is '/login'. The Stack mounts only once
// auth has answered (_layout `shown`), so auth.currentUser is the answer here,
// never a guess. Signed in: the same spinner the home screen shows before the
// role is known, while the layout moves on to /home or /admin — never the
// visitor's home, not even for a frame.
export default function Front() {
  const C = useAppColors();
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (frontView(!!user) === 'wait') {
    return (
      <View style={{ flex: 1, backgroundColor: C.bluePale, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }
  return <HomeScreen visitor />;
}
