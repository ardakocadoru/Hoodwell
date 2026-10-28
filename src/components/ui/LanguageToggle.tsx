import { StyleSheet, View } from 'react-native';
import { LANGS, useLang } from '@/lib/i18n';
import { colors, fonts } from '@/lib/theme';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** TR | EN anahtarı. Seçim cihazda saklanır, uygulama anında o dile geçer. */
export function LanguageToggle({ dark }: { dark?: boolean }) {
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  return (
    <View style={[styles.wrap, dark ? styles.wrapDark : styles.wrapLight]} accessibilityRole="radiogroup">
      {LANGS.map((l) => {
        const active = l.id === lang;
        return (
          <Pressable
            key={l.id}
            haptic="selection"
            onPress={() => setLang(l.id)}
            style={[styles.item, active && (dark ? styles.activeDark : styles.activeLight)]}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={l.name}
          >
            <Text
              style={[
                styles.label,
                { color: active ? (dark ? colors.ink : colors.white) : dark ? 'rgba(255,255,255,0.6)' : colors.inkMuted },
              ]}
            >
              {l.id.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Profil ekranı için tam adlı dil listesi. */
export function LanguageList() {
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  return (
    <View style={styles.list}>
      {LANGS.map((l, i) => {
        const active = l.id === lang;
        return (
          <Pressable
            key={l.id}
            haptic="selection"
            scaleTo={0.99}
            onPress={() => setLang(l.id)}
            style={[styles.row, i > 0 && styles.rowBorder]}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
          >
            <View style={styles.code}>
              <Text style={styles.codeText}>{l.id.toUpperCase()}</Text>
            </View>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {l.name}
            </Text>
            <View style={[styles.radio, active && styles.radioOn]}>{active ? <View style={styles.radioDot} /> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderRadius: 999, padding: 3, gap: 2 },
  wrapDark: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  wrapLight: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  item: { height: 30, minWidth: 40, paddingHorizontal: 10, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  activeDark: { backgroundColor: colors.white },
  activeLight: { backgroundColor: colors.ink },
  label: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.8 },
  list: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 56 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  code: {
    width: 34,
    height: 24,
    borderRadius: 6,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 0.6, color: colors.inkSoft },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
});
