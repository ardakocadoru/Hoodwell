import type { SFSymbol } from 'expo-symbols';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ink' | 'secondary' | 'ghost' | 'success';
  icon?: SFSymbol;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'lg' | 'md';
};

const PALETTE = {
  primary: { bg: colors.brand, fg: colors.white, border: colors.brand },
  ink: { bg: colors.ink, fg: colors.white, border: colors.ink },
  success: { bg: colors.resolved, fg: colors.white, border: colors.resolved },
  secondary: { bg: colors.card, fg: colors.ink, border: colors.line },
  ghost: { bg: 'transparent', fg: colors.ink, border: 'transparent' },
};

export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, style, size = 'lg' }: Props) {
  const p = PALETTE[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      haptic={variant === 'ghost' ? 'selection' : 'medium'}
      onPress={onPress}
      style={[
        styles.base,
        size === 'md' && styles.md,
        { backgroundColor: p.bg, borderColor: p.border, opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={17} color={p.fg} /> : null}
          <Text style={[styles.label, size === 'md' && styles.labelMd, { color: p.fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 56,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  md: { height: 44, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontFamily: fonts.bodySemi, fontSize: 16, letterSpacing: -0.2 },
  labelMd: { fontSize: 15 },
});
