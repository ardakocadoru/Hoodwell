// react-native-web'de Alert.alert hiçbir şey göstermez. Tarayıcı demosunda onay ve hata pencereleri
// uygulamanın kendi görünümüyle burada açılır; çağıran kodlar telefondakiyle aynı kalır.
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View, type AlertButton } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { colors, radius } from '@/lib/theme';

type Pending = { title: string; message?: string; buttons: AlertButton[] };

let show: ((p: Pending) => void) | null = null;
const queue: Pending[] = [];

Alert.alert = (title, message, buttons) => {
  const pending: Pending = { title: title ?? '', message: message ?? undefined, buttons: buttons?.length ? [...buttons] : [] };
  if (show) show(pending);
  else queue.push(pending);
};

export function AlertHost() {
  const t = useT();
  // Bileşen kurulmadan önce açılmak istenen pencere varsa ilk o gösterilir.
  const [current, setCurrent] = useState<Pending | null>(() => queue.shift() ?? null);

  useEffect(() => {
    show = (p) => setCurrent((c) => (c ? (queue.push(p), c) : p));
    return () => {
      show = null;
    };
  }, []);

  if (!current) return null;

  const buttons: AlertButton[] = current.buttons.length ? current.buttons : [{ text: t.common.ok }];
  // Telefondaki gibi: vazgeç solda, asıl eylem sağda.
  const ordered = [...buttons.filter((b) => b.style === 'cancel'), ...buttons.filter((b) => b.style !== 'cancel')];

  function press(b: AlertButton) {
    setCurrent(queue.shift() ?? null);
    b.onPress?.();
  }

  return (
    <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} style={styles.scrim}>
      <Animated.View entering={ZoomIn.duration(180)} style={styles.card} accessibilityRole="alert">
        <Text variant="heading">{current.title}</Text>
        {current.message ? <Text color={colors.inkSoft}>{current.message}</Text> : null}
        <View style={[styles.row, ordered.length > 2 && styles.column]}>
          {ordered.map((b, i) => (
            <Button
              key={`${b.text}-${i}`}
              label={b.text ?? t.common.ok}
              size="md"
              variant={b.style === 'cancel' ? 'secondary' : b.style === 'destructive' ? 'primary' : 'ink'}
              onPress={() => press(b)}
              style={ordered.length > 2 ? undefined : { flex: 1 }}
            />
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', maxWidth: 340, gap: 10, padding: 20, borderRadius: radius.xl, backgroundColor: colors.card },
  row: { flexDirection: 'row', gap: 10, marginTop: 8 },
  column: { flexDirection: 'column' },
});
