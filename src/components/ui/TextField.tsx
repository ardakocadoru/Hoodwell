import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';
import { Text } from './Text';

type Props = TextInputProps & { label: string; hint?: string; error?: string | null; counter?: number };

export function TextField({ label, hint, error, counter, style, multiline, onFocus, onBlur, value, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text variant="caption" color={colors.ink} style={styles.label}>
          {label}
        </Text>
        {counter ? (
          <Text variant="caption" style={{ fontVariant: ['tabular-nums'] }}>
            {(value ?? '').length}/{counter}
          </Text>
        ) : null}
      </View>
      <TextInput
        placeholderTextColor={colors.inkMuted}
        selectionColor={colors.brand}
        cursorColor={colors.brand}
        multiline={multiline}
        value={value}
        maxLength={counter}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && styles.multiline,
          focused && styles.focused,
          !!error && styles.errored,
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text variant="caption" color={colors.open}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption">{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bodySemi },
  input: {
    minHeight: 54,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingHorizontal: 16,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  multiline: { minHeight: 120, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top', lineHeight: 22 },
  focused: { borderColor: colors.ink },
  errored: { borderColor: colors.open },
});
