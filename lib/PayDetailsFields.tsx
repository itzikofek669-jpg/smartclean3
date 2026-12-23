import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import TextInput from './DirTextInput';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { linkProblem, payFieldsFor, storedPayField, type PayField, type PayForm } from './payForm';
import { settleWords } from './settleWords';
import { validatePhone } from './validate';

/** The rules' own limits (firestore.rules privateProfileSane); a link is pasted with words around it, and only it is saved. */
const MAX: Record<PayField, number> = { bitLink: 1000, payboxLink: 1000, bitPhone: 30, bankName: 80, bankNum: 80, bankBranch: 80, bankAccount: 80 };

/**
 * "פרטי תשלום", under the four payment buttons of a provider's edit form (Ofek,
 * 23.12.2026): where a client's Bit, PayBox or transfer goes. Only the fields of
 * the ways she ticked. None of them is required — left empty, the app opens by
 * itself and the client is given her number (lib/PaySheet). The website draws
 * the same (components/PayDetailsFields).
 *
 * `opened`: what the form opened with. A link that was stored before and is of
 * the old kind is said so at once; one being typed, once she leaves the field or
 * presses save (`checked`).
 */
export function PayDetailsFields({ ways, value, opened, checked, onChange }: {
  ways: readonly string[];
  value: PayForm;
  opened: PayForm;
  checked: boolean;
  onChange: (field: PayField, text: string) => void;
}) {
  const { lang, isRTL } = useLanguage();
  const C = useAppColors();
  const w = settleWords(lang);
  const [left, setLeft] = useState<ReadonlySet<PayField>>(new Set());
  const shown = payFieldsFor(ways);
  if (!shown.length) return null;

  const problemOf = (k: PayField): string => {
    if (!checked && !left.has(k) && value[k] !== opened[k]) return '';
    if (k === 'bitPhone') return value[k] === opened[k] ? '' : validatePhone(value[k], false) ?? '';
    const key = linkProblem(k, value[k]);
    return key ? w[key] : '';
  };

  const field = (k: PayField, label: string, help = '', half = false) => {
    const problem = problemOf(k);
    const isLink = k === 'bitLink' || k === 'payboxLink';
    return (
      <View key={k} style={half ? s.half : null}>
        <T style={[s.label, { color: C.textSub }]}>{label}</T>
        <TextInput
          style={[s.input, { backgroundColor: C.white, color: C.textDark, borderColor: problem ? '#EF4444' : C.blueBorder,
            // An address or a number reads left to right in every language; a name has its own direction.
            textAlign: k === 'bankName' && isRTL ? 'right' : 'left' }]}
          value={value[k]}
          maxLength={MAX[k]}
          keyboardType={isLink ? 'url' : k === 'bitPhone' ? 'phone-pad' : k === 'bankName' ? 'default' : 'numeric'}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          accessibilityLabel={label}
          accessibilityHint={problem || help || undefined}
          onChangeText={(text) => onChange(k, text)}
          onBlur={() => {
            setLeft((cur) => new Set(cur).add(k));
            // Pasted with a sentence around it: what stays is what is saved.
            const link = isLink ? storedPayField(k, value[k]) : '';
            if (link && link !== value[k]) onChange(k, link);
          }}
        />
        {!!help && <T style={[s.help, { color: C.textSub }]}>{help}</T>}
        {!!problem && <T style={s.problem} accessibilityLiveRegion="polite">{problem}</T>}
      </View>
    );
  };

  return (
    <View style={[s.box, { backgroundColor: C.white, borderColor: C.blueBorder }]}>
      <View>
        <T style={[s.title, { color: C.textDark }]}>{w.formTitle}</T>
        <T style={[s.help, { color: C.textSub, marginTop: 2 }]}>{w.formNote}</T>
      </View>
      {shown.includes('bitLink') && field('bitLink', w.bitLink, w.bitLinkHelp)}
      {shown.includes('bitPhone') && field('bitPhone', w.payPhone, w.payPhoneHint)}
      {shown.includes('payboxLink') && field('payboxLink', w.payboxLink, w.payboxLinkHelp)}
      {shown.includes('bankAccount') && (
        <>
          {field('bankName', w.bankHolder)}
          <View style={s.pair}>
            {field('bankNum', w.bankNum, '', true)}
            {field('bankBranch', w.bankBranch, '', true)}
          </View>
          {field('bankAccount', w.bankAccount)}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box:     { borderRadius: 12, padding: 14, borderWidth: 1, gap: 12, marginTop: 10 },
  title:   { fontSize: 14, fontWeight: '800', textAlign: 'right' },
  label:   { fontSize: 12, fontWeight: '700', marginBottom: 6, textAlign: 'right' },
  input:   { borderRadius: 12, padding: 13, fontSize: 14, borderWidth: 1 },
  help:    { fontSize: 12, marginTop: 4, lineHeight: 17, textAlign: 'right' },
  problem: { fontSize: 12, fontWeight: '700', marginTop: 4, lineHeight: 17, color: '#DC2626', textAlign: 'right' },
  pair:    { flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 10 },
  half:    { flex: 1 },
});
