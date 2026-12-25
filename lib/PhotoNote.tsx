import React from 'react';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { pictureGoes } from './chatPhoto';

/**
 * Under a picture in every chat of the app (Ofek, 24.12.2026): both sides are told
 * that it is deleted. Only of one that will be (lib/chatPhoto). As on the website
 * (pages/Messages).
 */
export function PhotoNote({ at }: { at: unknown }) {
  const { t } = useLanguage();
  const C = useAppColors();
  if (!pictureGoes(at)) return null;
  return <T style={{ fontSize: 11, color: C.textSub, marginTop: 3, maxWidth: 210 }}>{(t as any).chatPhotoNote}</T>;
}
