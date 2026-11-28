// A photo or a voice note sets the chat's lastMessage to a marker ('📷' / '🎤').
// The marker stays in the data, as every version of the app and the site writes
// and reads it; on screen it is a word in the reader's language, since the app
// shows no icons (Ofek, 28.11.2026).
const WORDS: Record<string, { photo: string; voice: string }> = {
  he: { photo: 'תמונה', voice: 'הקלטה' },
  en: { photo: 'Photo', voice: 'Voice message' },
  ru: { photo: 'Фото', voice: 'Голосовое сообщение' },
  ar: { photo: 'صورة', voice: 'رسالة صوتية' },
  fr: { photo: 'Photo', voice: 'Message vocal' },
  hi: { photo: 'फ़ोटो', voice: 'वॉइस संदेश' },
  uk: { photo: 'Фото', voice: 'Голосове повідомлення' },
};

export function chatPreview(text: string | null | undefined, lang: string): string {
  const s = String(text ?? '');
  const w = Object.prototype.hasOwnProperty.call(WORDS, lang) ? WORDS[lang] : WORDS.he;
  if (s === '📷') return w.photo;
  if (s === '🎤') return w.voice;
  return s;
}
