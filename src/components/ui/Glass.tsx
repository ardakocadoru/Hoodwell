import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

const liquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

type Props = ViewProps & {
  style?: StyleProp<ViewStyle>;
  tint?: string;
  interactive?: boolean;
  /** Koyu harita üzerinde (gece ışığı) koyu cam kullan. */
  dark?: boolean;
};

/** iOS 26'da Liquid Glass, diğer sürümlerde buzlu cam. */
export function Glass({ style, tint, interactive, dark, children, ...rest }: Props) {
  if (liquidGlass) {
    return (
      <GlassView
        glassEffectStyle="regular"
        // Cam, arkasındaki içeriğe göre koyulaşabilir; metin rengiyle uyumlu kalması için tonu sabitliyoruz.
        tintColor={tint ?? (dark ? 'rgba(20,20,18,0.45)' : 'rgba(255,255,255,0.6)')}
        isInteractive={interactive}
        style={[styles.base, style]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.base, styles.fallback, dark && styles.fallbackDark, style]} {...rest}>
      <BlurView
        intensity={Platform.OS === 'ios' ? 60 : 40}
        tint={dark ? 'systemThickMaterialDark' : 'systemThickMaterialLight'}
        style={StyleSheet.absoluteFill}
      />
      {tint ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, opacity: 0.35 }]} /> : null}
      {children}
    </View>
  );
}

export const hasLiquidGlass = liquidGlass;

const styles = StyleSheet.create({
  base: { overflow: 'hidden' },
  fallback: {
    backgroundColor: Platform.OS === 'android' ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  fallbackDark: { backgroundColor: 'rgba(20,20,18,0.55)', borderColor: 'rgba(255,255,255,0.12)' },
});
