import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen, Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { errorText, useT } from '@/lib/i18n';
import { getNeighbourhood, NEIGHBOURHOODS, type NeighbourhoodId } from '@/lib/neighbourhoods';
import { useSession } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { StaffRole, StaffRoleAssignment, StaffRoleInput } from '@/lib/types';

const roles: StaffRole[] = ['problem_manager', 'problem_reviewer', 'outage_manager'];

export default function StaffRolesScreen() {
  const t = useT();
  const profile = useSession((state) => state.profile)!;
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('problem_manager');
  const [hood, setHood] = useState<NeighbourhoodId>(profile.neighbourhoodId);
  const [assignments, setAssignments] = useState<StaffRoleAssignment[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  const loadAssignments = useCallback(() =>
    backend.listStaffRoles()
      .then(setAssignments, (e: unknown) => {
        setAssignments(null);
        setError(e);
      })
      .finally(() => setLoading(false)),
  []);

  useEffect(() => { void loadAssignments(); }, [loadAssignments]);

  async function refresh() {
    setError(null);
    setLoading(true);
    await loadAssignments();
  }

  async function change(input: StaffRoleInput) {
    if (busy) return;
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      await backend.setStaffRole(input);
      if (input.grant) setEmail('');
      const current = await backend.listStaffRoles();
      setAssignments(current);
      const grants = current.filter((item) => item.userId === profile.id)
        .map((item) => ({ role: item.role, neighbourhoodId: item.neighbourhoodId }));
      useSession.setState((state) =>
        state.profile?.id === profile.id ? { profile: { ...state.profile, grants } } : state,
      );
      setSaved(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  function revoke(item: StaffRoleAssignment) {
    Alert.alert(t.roleAdmin.revoke, t.roleAdmin.confirm(item.email, t.roles[item.role]), [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.roleAdmin.revoke,
        style: 'destructive',
        onPress: () => void change({ ...item, grant: false }),
      },
    ]);
  }

  return (
    <Screen
      title={t.roleAdmin.title}
      right={(
        <Pressable accessibilityLabel={t.common.close} onPress={() => router.back()} style={styles.close}>
          <Icon name="xmark" size={16} color={colors.ink} />
        </Pressable>
      )}
    >
      {loading ? <ActivityIndicator color={colors.brand} /> : null}
      {error ? (
        <Text variant="caption" color={colors.open} accessibilityLiveRegion="polite">
          {errorText(error, t, 'actionFailed')}
        </Text>
      ) : null}
      {!assignments && !loading ? (
        <Button label={t.roleAdmin.reload} onPress={refresh} variant="secondary" />
      ) : null}
      {assignments ? (
        <>
          <Section title={t.roleAdmin.grant}>
            <TextField
              label={t.roleAdmin.email}
              inputMode="email"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              editable={!busy}
            />
            <Text variant="caption">{t.roleAdmin.role}</Text>
            <View style={styles.choices}>
              {roles.map((value) => (
                <Choice key={value} label={t.roles[value]} selected={value === role} onPress={() => setRole(value)} />
              ))}
            </View>
            <Text variant="caption">{t.roleAdmin.area}</Text>
            <View style={styles.choices}>
              {NEIGHBOURHOODS.map(({ id, name }) => (
                <Choice key={id} label={name} selected={id === hood} onPress={() => setHood(id)} />
              ))}
            </View>
            <Button
              label={t.roleAdmin.grant}
              icon="checkmark.shield.fill"
              onPress={() => change({ email: email.trim(), role, neighbourhoodId: hood, grant: true })}
              loading={busy}
              disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
            />
            {saved ? <Text variant="caption" color={colors.resolved}>{t.roleAdmin.saved}</Text> : null}
          </Section>
          <Section title={t.roleAdmin.assignments}>
            {!assignments.length ? <Text variant="caption">{t.roleAdmin.empty}</Text> : null}
            {assignments.map((item) => (
              <View key={`${item.userId}:${item.role}:${item.neighbourhoodId}`} style={styles.assignment}>
                <View style={styles.details}>
                  <Text variant="bodyStrong">{item.fullName ?? item.email}</Text>
                  {item.fullName ? <Text variant="caption">{item.email}</Text> : null}
                  <Text variant="caption">{t.roles[item.role]} · {getNeighbourhood(item.neighbourhoodId).name}</Text>
                </View>
                <Button label={t.roleAdmin.revoke} variant="ghost" size="md" onPress={() => revoke(item)} disabled={busy} />
              </View>
            ))}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.selected]}>
      <Text variant="caption" color={selected ? colors.white : colors.ink}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.line },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, justifyContent: 'center', backgroundColor: colors.line, paddingHorizontal: 12, borderRadius: radius.pill },
  selected: { backgroundColor: colors.brand },
  assignment: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  details: { flex: 1, gap: 3 },
});
