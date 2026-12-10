import { Children } from 'react';
import { Text as RNText, StyleSheet, type TextProps } from 'react-native';
import { useLang } from '@/lib/i18n';
import { colors, fonts } from '@/lib/theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'caption' | 'eyebrow' | 'number';

type Props = TextProps & { variant?: Variant; color?: string; align?: 'left' | 'center' | 'right' };

export function Text({ variant = 'body', color, align, style, children, ...rest }: Props) {
  const lang = useLang((s) => s.lang);
  // `textTransform` dile bakmaz ve "Dil"i "DIL" yapar; Türkçede büyük harfe burada çevrilir.
  const upper = variant === 'eyebrow' && lang === 'tr';
  return (
    <RNText
      maxFontSizeMultiplier={1.4}
      style={[styles[variant], color ? { color } : null, align ? { textAlign: align } : null, style]}
      {...rest}
    >
      {upper ? Children.map(children, (c) => (typeof c === 'string' ? c.toLocaleUpperCase('tr-TR') : c)) : children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: -1, color: colors.ink },
  title: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 28, letterSpacing: -0.6, color: colors.ink },
  heading: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.inkSoft },
  bodyStrong: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 17, color: colors.inkMuted },
  eyebrow: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: colors.brand,
  },
  number: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 24,
    letterSpacing: -0.5,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
});
