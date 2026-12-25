# חוקי Firestore, חלק ב' — עוד לא להפעיל

נותן השירות לא רואה את פרטי הלקוח יותר מחמישה ימים אחרי סוף הניקיון, גם אם השרת עוד לא סגר אותם.
זה גיבוי: את הסגירה עצמה, אחרי שלושה ימים, עושה השרת (`worker/README.md`, "מה נסגר אחרי ניקיון").

**מתי מפעילים:** רק אחרי שביומן של השרת כתוב `"backlog":"done"`. לפני זה הזמנות ישנות שעוד לא נסגרו
נחסמות לפני שהפרטים שלהן הועתקו, ואצל נותן שירות שמחכה לתשלום נעלם הטלפון.

**איך מפעילים:** ב-`firestore.rules` מחליפים את הקטע הראשון בשני (הוא מופיע שם פעם אחת, תחת
`match /bookings/{bookingId}` ← `match /private/{detailId}`), מעתיקים את הקובץ לשני המאגרים, מריצים
`node scripts/shared-hash.mjs --write` בשניהם ואת בדיקות החוקים, ואופק פורס. את הקובץ הזה ואת שורת
`rulesPartB` שב-`scripts/shared-hash.mjs` מוחקים.

`test/rules.test.mjs` (באתר) מחיל את ההחלפה הזאת על עותק ובודק אותה בכל ריצה.

במקום:

```
          || (signedIn() && parent().get('cleanerId', '') == uid()
              && parent().get('status', '') in ['confirmed', 'onway', 'active', 'done']);
```

לכתוב:

```
          // …until the server has closed them, and no longer than five days after its
          // booked end (432000000) if it did not (24.12.2026). Closed: only what is
          // still hers, the phone while something is to be paid.
          || (signedIn() && parent().get('cleanerId', '') == uid()
              && parent().get('status', '') in ['confirmed', 'onway', 'active', 'done']
              && detailId == 'details'
              && (resource == null || 'closedAt' in resource.data
                  || !slotReads(parent()) || !pastBookedEnd(parent(), -432000000)));
```
