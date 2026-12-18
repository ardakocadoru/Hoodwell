// Tarayıcı demosu: yerel tarih-saat seçici yerine tarayıcının kendi datetime-local alanı.
import { createElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';
import { Text } from './Text';

type Props = { label: string; value: Date; onChange: (d: Date) => void; minimumDate?: Date };

const pad = (n: number) => String(n).padStart(2, '0');
const toLocalInput = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function DateTimeField({ label, value, onChange, minimumDate }: Props) {
  return (
    <View style={styles.row}>
      <Text variant="bodyStrong">{label}</Text>
      {createElement('input', {
        type: 'datetime-local',
        value: toLocalInput(value),
        min: minimumDate ? toLocalInput(minimumDate) : undefined,
        'aria-label': label,
        onChange: (e: { target: { value: string } }) => {
          const next = new Date(e.target.value);
          if (!Number.isNaN(next.getTime())) onChange(next);
        },
        style: {
          border: 'none',
          outline: 'none',
          background: colors.paper,
          borderRadius: 10,
          padding: '8px 10px',
          fontFamily: fonts.bodySemi,
          fontSize: 15,
          color: colors.ink,
          accentColor: colors.brand,
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
});
