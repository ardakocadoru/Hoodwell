import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { MuhtarPicker } from '@/components/MuhtarPicker';
import { PushSettings } from '@/components/PushSettings';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LanguageList } from '@/components/ui/LanguageToggle';
import { Screen, Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { backend } from '@/lib/backend';
import { initials } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { useProblemSync } from '@/lib/problem-sync';
import { useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import type { StaffRole } from '@/lib/types';

export default function ProfileScreen() {
  const t = useT();
  const profile = useSession((s) => s.profile)!;
  const signOut = useSession((s) => s.signOut);
  const [busy, setBusy] = useState(false);
  const [adminOwner, setAdminOwner] = useState<string | null>(null);
  const online = useProblemSync((state) => state.online);
  const userId = profile.id;

  useEffect(() => {
    if (backend.kind !== 'supabase' || online !== true) return;
    let active = true;
    void backend.listStaffRoles().then(
      () => { if (active) setAdminOwner(userId); },
      () => { if (active) setAdminOwner(null); },
    );
    return () => { active = false; };
  }, [online, userId]);
  const hood = getNeighbourhood(profile.neighbourhoodId);

  const byRole = profile.grants.reduce<Partial<Record<StaffRole, string[]>>>((acc, g) => {
    (acc[g.role] ??= []).push(getNeighbourhood(g.neighbourhoodId).name);
    return acc;
  }, {});

  return (
    <Screen eyebrow={t.profile.eyebrow} title={profile.fullName.split(' ')[0]!}>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initials(profile.fullName)}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{profile.fullName}</Text>
          <Text variant="caption">{profile.email}</Text>
        </View>
      </View>

      <Section title={t.profile.address}>
        <View style={styles.row}>
          <Icon name="building.2.fill" size={18} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t.hood.full(hood.name)}</Text>
            <Text variant="caption">{t.profile.addressHint(hood.district)}</Text>
          </View>
        </View>
      </Section>

      <Section title={t.profile.permissions}>
        {Object.keys(byRole).length ? (
          (Object.entries(byRole) as [StaffRole, string[]][]).map(([role, names]) => (
            <View key={role} style={styles.row}>
              <Icon name="checkmark.shield.fill" size={18} color={colors.resolved} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t.roles[role]}</Text>
                <Text variant="caption">{names.join(', ')}</Text>
              </View>
            </View>
          ))
        ) : (
          <View style={styles.row}>
            <Icon name="person.2.fill" size={18} color={colors.neighbour} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{t.common.resident}</Text>
              <Text variant="caption">{t.profile.residentHint}</Text>
            </View>
          </View>
        )}
        <Text variant="caption">{t.profile.permissionsNote}</Text>
        {adminOwner === userId && online === true ? (
          <Button
            label={t.roleAdmin.title}
            variant="secondary"
            icon="checkmark.shield.fill"
            onPress={() => router.push('/staff-roles')}
          />
        ) : null}
      </Section>

      <PushSettings key={profile.id} userId={profile.id} />

      <Section title={t.profile.language}>
        <LanguageList />
      </Section>

      <Section title={t.profile.muhtar}>
        <MuhtarPicker />
        <Text variant="caption">{t.profile.muhtarHint}</Text>
      </Section>

      <Section title={t.profile.connection}>
        <View style={styles.row}>
          <View style={[styles.dot, { backgroundColor: backend.kind === 'supabase' ? colors.resolved : colors.review }]} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {backend.kind === 'supabase' ? t.profile.live : t.profile.local}
          </Text>
        </View>
        {backend.resetDemoData ? (
          <Button
            label={t.profile.reset}
            variant="secondary"
            size="md"
            icon="arrow.counterclockwise"
            onPress={() =>
              Alert.alert(t.profile.resetTitle, t.profile.resetBody, [
                { text: t.common.cancel, style: 'cancel' },
                { text: t.profile.resetConfirm, style: 'destructive', onPress: () => backend.resetDemoData?.() },
              ])
            }
          />
        ) : null}
      </Section>

      <Button
        label={t.profile.signOut}
        variant="ghost"
        icon="rectangle.portrait.and.arrow.right"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          await signOut();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.neighbour,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: fonts.display, fontSize: 20, color: colors.white },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
