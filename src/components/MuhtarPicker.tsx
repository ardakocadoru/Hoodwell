import { StyleSheet, View } from 'react-native';
import { useT } from '@/lib/i18n';
import { MUHTAR_CHARACTERS, useMuhtarCharacter } from '@/lib/muhtar-character';
import { colors, radius } from '@/lib/theme';
import { MuhtarAvatar } from './MuhtarAvatar';
import { Pressable } from './ui/Pressable';
import { Text } from './ui/Text';

/** Kadın ve erkek Muhtar arasında seçim. Seçilen karakter harita, ana ekran ve sohbette görünür. */
export function MuhtarPicker() {
  const t = useT();
  const character = useMuhtarCharacter((s) => s.character);
  const setCharacter = useMuhtarCharacter((s) => s.setCharacter);
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {MUHTAR_CHARACTERS.map((option) => {
        const active = option === character;
        return (
          <Pressable
            key={option}
            haptic="selection"
            scaleTo={0.98}
            onPress={() => setCharacter(option)}
            style={[styles.option, active && styles.active]}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${t.muhtar.name[option]}, ${t.muhtar.character[option]}`}
          >
            <MuhtarAvatar size={64} character={option} />
            <View style={styles.label}>
              <Text variant="bodyStrong" color={active ? colors.ink : colors.inkMuted}>
                {t.muhtar.name[option]}
              </Text>
              <Text variant="caption">{t.muhtar.character[option]}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  option: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.line,
  },
  label: { alignItems: 'center' },
  active: { borderColor: colors.brand },
});
