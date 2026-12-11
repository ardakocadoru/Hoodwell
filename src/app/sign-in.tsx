import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NightStreets } from '@/components/NightStreets';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { config } from '@/lib/config';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccount } from '@/lib/demoAccounts';
import { initials } from '@/lib/format';
import { errorText, useT, type Dict, type ErrorKey } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';

function demoCaption(a: DemoAccount, t: Dict) {
  if (a.grants.some((g) => g.role === 'problem_manager')) return t.demo.problemOnly;
  if (a.grants.some((g) => g.role === 'outage_manager')) return t.demo.outageOnly;
  if (a.grants.some((g) => g.role === 'problem_reviewer')) return t.demo.reviewerOnly;
  return t.demo.resident(getNeighbourhood(a.neighbourhoodId).name);
}

export default function SignIn() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const signIn = useSession((s) => s.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ e?: unknown; key?: ErrorKey } | null>(() =>
    useSession.getState().expired ? { key: 'sessionExpired' } : null,
  );

  async function submit() {
    if (!email.trim() || !password) {
      setError({ key: 'emptyCredentials' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError({ e });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <NightStreets />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInUp.duration(600)} style={styles.brandRow}>
            <View style={styles.brandDot} />
            <Text style={styles.brand}>Hoodwell</Text>
            <View style={{ flex: 1 }} />
            <LanguageToggle dark />
          </Animated.View>

          <Animated.View entering={FadeInUp.delay(120).duration(700)} style={styles.hero}>
            <Text style={styles.headline}>{t.signIn.headline}</Text>
            <Text style={styles.sub}>{t.signIn.sub}</Text>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(220).springify().damping(18)} style={styles.card}>
            <Text variant="title">{t.signIn.title}</Text>
            <TextField
              label={t.signIn.email}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(null);
              }}
              placeholder={t.signIn.emailPlaceholder}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="username"
              returnKeyType="next"
            />
            <TextField
              label={t.signIn.password}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                setError(null);
              }}
              placeholder="••••••••"
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            {error ? (
              <Animated.View entering={FadeInDown.duration(220)} style={styles.error} accessibilityLiveRegion="polite">
                <Icon name="exclamationmark.triangle.fill" size={15} color={colors.open} />
                <Text variant="bodyStrong" color={colors.open} style={{ flex: 1, fontSize: 14 }}>
                  {error.key ? t.errors[error.key] : errorText(error.e, t, 'signInFailed')}
                </Text>
              </Animated.View>
            ) : null}
            <Button label={t.signIn.submit} onPress={submit} loading={busy} variant="ink" />
          </Animated.View>

          {config.showDemoAccounts ? (
            <Animated.View entering={FadeInDown.delay(380).duration(500)} style={styles.demo}>
              <Text variant="eyebrow" color="rgba(255,255,255,0.55)">
                {t.signIn.demoAccounts}
              </Text>
              {DEMO_ACCOUNTS.map((a) => (
                <Pressable
                  key={a.id}
                  haptic="selection"
                  onPress={() => {
                    setEmail(a.email);
                    setPassword(DEMO_PASSWORD);
                    setError(null);
                  }}
                  style={[styles.demoRow, email === a.email && styles.demoRowActive]}
                  accessibilityLabel={t.signIn.fillA11y(a.fullName, demoCaption(a, t))}
                >
                  <View style={[styles.demoAvatar, a.grants.length > 0 && { backgroundColor: colors.brand }]}>
                    <Text style={styles.demoInitials}>{initials(a.fullName)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" color={colors.white}>
                      {a.fullName}
                    </Text>
                    <Text variant="caption" color="rgba(255,255,255,0.55)">
                      {demoCaption(a, t)}
                    </Text>
                  </View>
                  <Icon
                    name={email === a.email ? 'checkmark.circle.fill' : 'chevron.right'}
                    size={16}
                    color={email === a.email ? colors.brand : 'rgba(255,255,255,0.4)'}
                  />
                </Pressable>
              ))}
            </Animated.View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.night },
  scroll: { paddingHorizontal: 20, gap: 28 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brand },
  brand: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.white, letterSpacing: -0.2 },
  hero: { gap: 14, marginTop: 24 },
  headline: { fontFamily: fonts.display, fontSize: 46, lineHeight: 48, letterSpacing: -1.8, color: colors.white },
  sub: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: 'rgba(255,255,255,0.68)', maxWidth: 320 },
  card: { backgroundColor: colors.paper, borderRadius: radius.xl, padding: 20, gap: 16 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.openSoft,
    borderRadius: radius.sm,
    padding: 12,
  },
  demo: { gap: 8 },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  demoRowActive: { borderColor: colors.brand, backgroundColor: 'rgba(238,90,36,0.12)' },
  demoAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.neighbour,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoInitials: { fontFamily: fonts.display, fontSize: 14, color: colors.white },
});
