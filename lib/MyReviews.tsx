import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { newestReviews, reviewDate, shapeReview } from './docShape';
import { AppColors, T, useAppColors, useLanguage } from './LanguageContext';
import { BTN_SM } from './buttonStyles';
import { logError } from './logError';
import { ReportReview } from './ReportSheet';

const SHOWN = 3;

/**
 * A provider's own rating and reviews, on their profile (Ofek, 23.12.2026):
 * only clients could read them, from the provider's card. Closed it is one row
 * with the number clients see; a tap opens the reviews, newest first. The
 * website's twin is components/MyReviews.
 */
export function MyReviews({ uid, name, rating, count }: { uid: string; name: string; rating: number; count: number }) {
  const { t: tBase, highContrast } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const s = createS(C);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reviews, setReviews] = useState<any[] | 'loading' | 'failed'>('loading');

  useEffect(() => {
    if (!open || !uid) return;
    let alive = true;
    setReviews('loading');
    getDocs(collection(db, 'users', uid, 'reviews'))
      .then((snap) => {
        // With no connection the read does not fail: it answers "none", from the cache.
        if (snap.empty && snap.metadata.fromCache) throw new Error('reviews: no connection');
        if (alive) setReviews(newestReviews(snap.docs.map((d) => ({ ...(shapeReview(d.data()) as any), id: d.id }))));
      })
      .catch((err) => { logError('myReviews', err); if (alive) setReviews('failed'); });
    return () => { alive = false; };
  }, [open, uid, attempt]);

  const has = count > 0 && rating > 0;
  const list = Array.isArray(reviews) ? reviews : [];
  return (
    <View style={s.box}>
      <TouchableOpacity
        style={s.head} activeOpacity={0.8} disabled={!has} onPress={() => setOpen((v) => !v)}
        accessibilityRole={has ? 'button' : undefined} accessibilityState={has ? { expanded: open } : undefined}
      >
        <View style={{ flex: 1 }}>
          <T style={s.title}>{t.myReviewsTitle}</T>
          <T style={s.sub}>{has ? String(t.myReviewsCount).replace('{n}', String(count)) : t.myReviewsNone}</T>
        </View>
        {has && (
          <View style={{ alignItems: 'center' }}>
            <T style={s.num}>{'\u200E'}<T style={{ color: C.gold }}>★</T> {rating.toFixed(1)}</T>
            <T style={s.link}>{open ? t.closeBtn : t.myReviewsShow}</T>
          </View>
        )}
      </TouchableOpacity>
      {open && has && (
        <View style={{ marginTop: 10, gap: 8 }}>
          {reviews === 'loading' && <T style={[s.sub, { textAlign: 'center' }]}>{t.reviewsLoading}</T>}
          {Array.isArray(reviews) && reviews.length === 0 && <T style={[s.sub, { textAlign: 'center' }]}>{t.reviewsNoText}</T>}
          {reviews === 'failed' && (
            <>
              <T style={[s.sub, { textAlign: 'center' }]}>{t.reviewsFailed}</T>
              <TouchableOpacity style={s.more} onPress={() => setAttempt((n) => n + 1)} accessibilityRole="button">
                <T style={s.moreText}>{t.tryAgainBtn}</T>
              </TouchableOpacity>
            </>
          )}
          {(all ? list : list.slice(0, SHOWN)).map((r) => {
            const when = reviewDate(r);
            return (
              <View key={r.id} style={s.card}>
                <View style={s.cardTop}>
                  <T style={s.name}>{r.name || r.clientName || r.authorName || t.clientWord}</T>
                  {!!when && (
                    <T style={s.date}>{when.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' })}</T>
                  )}
                </View>
                <View style={{ flexDirection: 'row-reverse', gap: 1 }} accessible accessibilityLabel={`★ ${Number(r.stars) || 0}`}>
                  {[1, 2, 3, 4, 5].map((i) => <T key={i} style={{ fontSize: 12, color: i <= Math.round(Number(r.stars) || 0) ? C.gold : C.grayBorder }}>{highContrast && i > Math.round(Number(r.stars) || 0) ? '☆' : '★'}</T>)}
                </View>
                {!!r.text && <T style={s.text}>{r.text}</T>}
                <ReportReview r={r} cleanerId={uid} cleanerName={name} />
              </View>
            );
          })}
          {list.length > SHOWN && (
            <TouchableOpacity style={s.more} onPress={() => setAll((v) => !v)} accessibilityRole="button">
              <T style={s.moreText}>{all ? t.closeBtn : `${t.allReviewsPrefix} (${list.length})`}</T>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const createS = (c: AppColors) => StyleSheet.create({
  box:      { backgroundColor: c.blueLight, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, marginHorizontal: 16, marginTop: 12 },
  head:     { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  title:    { fontSize: 15, fontWeight: '800', color: c.textDark, textAlign: 'right' },
  sub:      { fontSize: 12, color: c.textSub, marginTop: 2, textAlign: 'right' },
  num:      { fontSize: 18, fontWeight: '900', color: c.textDark, textAlign: 'center' },
  link:     { fontSize: 12, fontWeight: '700', color: c.blue, textAlign: 'center', marginTop: 1 },
  card:     { backgroundColor: c.white, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: c.blueBorder },
  cardTop:  { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 3 },
  name:     { flexShrink: 1, fontSize: 13, fontWeight: '700', color: c.textDark, textAlign: 'right' },
  date:     { fontSize: 11, color: c.textSub },
  text:     { fontSize: 13, color: c.textMid, lineHeight: 20, textAlign: 'right', marginTop: 6 },
  more:     { ...BTN_SM, backgroundColor: c.white, borderWidth: 1, borderColor: c.blueBorder },
  moreText: { fontSize: 13, fontWeight: '800', color: c.blue, textAlign: 'center' },
});
