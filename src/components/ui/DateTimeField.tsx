import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, StyleSheet, View } from 'react-native';
import { formatDayTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { colors, radius } from '@/lib/theme';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

type Props = { label: string; value: Date; onChange: (d: Date) => void; minimumDate?: Date };

export function DateTimeField({ label, value, onChange, minimumDate }: Props) {
  const { locale } = useT();
  if (Platform.OS === 'ios') {
    return (
      <View style={styles.row}>
        <Text variant="bodyStrong">{label}</Text>
        <DateTimePicker
          value={value}
          mode="datetime"
          display="compact"
          locale={locale}
          minimumDate={minimumDate}
          accentColor={colors.brand}
          onValueChange={(_, d) => onChange(d)}
        />
      </View>
    );
  }

  // Android'de tarih ve saat ayrı diyaloglarla seçilir.
  const open = () =>
    DateTimePickerAndroid.open({
      value,
      mode: 'date',
      minimumDate,
      onValueChange: (_, date) =>
        DateTimePickerAndroid.open({
          value: date,
          mode: 'time',
          is24Hour: true,
          onValueChange: (_e, time) => onChange(time),
        }),
    });

  return (
    <Pressable onPress={open} haptic="selection" style={styles.row}>
      <Text variant="bodyStrong">{label}</Text>
      <View style={styles.androidValue}>
        <Icon name="calendar" size={14} color={colors.ink} />
        <Text variant="bodyStrong">{formatDayTime(value.toISOString())}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  androidValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
