import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Screen, Section } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { backend } from '@/lib/backend';
import { ROLE_LABEL } from '@/lib/catalog';
import { initials } from '@/lib/format';
import { getNeighbourhood } from '@/lib/neighbourhoods';
import { useSession } from '@/lib/store';
import { colors, fonts, radius } from '@/lib/theme';
import type { StaffRole } from '@/lib/types';

export default function ProfileScreen() {
  const profile = useSession((s) => s.profile)!;
  const signOut = useSession((s) => s.signOut);
  const [busy, setBusy] = useState(false);
  const hood = getNeighbourhood(profile.neighbourhoodId);

  const byRole = profile.grants.reduce<Partial<Record<StaffRole, string[]>>>((acc, g) => {
    (acc[g.role] ??= []).push(getNeighbourhood(g.neighbourhoodId).name);
    return acc;
  }, {});

  return (
    <Screen eyebrow="Profil" title={profile.fullName.split(' ')[0]!}>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initials(profile.fullName)}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{profile.fullName}</Text>
          <Text variant="caption">{profile.email}</Text>
        </View>
      </View>

      <Section title="Kayıtlı adres">
        <View style={styles.row}>
          <Icon name="building.2.fill" size={18} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{hood.name} Mahallesi</Text>
            <Text variant="caption">{hood.district}, İstanbul · kesinti bildirimleri bu adrese göre gelir</Text>
          </View>
        </View>
      </Section>

      <Section title="Yetkiler">
        {Object.keys(byRole).length ? (
          (Object.entries(byRole) as [StaffRole, string[]][]).map(([role, names]) => (
            <View key={role} style={styles.row}>
              <Icon name="checkmark.shield.fill" size={18} color={colors.resolved} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{ROLE_LABEL[role]}</Text>
                <Text variant="caption">{names.join(', ')}</Text>
              </View>
            </View>
          ))
        ) : (
          <View style={styles.row}>
            <Icon name="person.2.fill" size={18} color={colors.neighbour} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">Mahalle sakini</Text>
              <Text variant="caption">Sorun bildirebilir, durumlarını ve yetkili yanıtlarını takip edebilirsin.</Text>
            </View>
          </View>
        )}
        <Text variant="caption">Yetkiler yönetici tarafından atanır; uygulama içinden değiştirilemez.</Text>
      </Section>

      <Section title="Bağlantı">
        <View style={styles.row}>
          <View style={[styles.dot, { backgroundColor: backend.kind === 'supabase' ? colors.resolved : colors.review }]} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {backend.kind === 'supabase' ? 'Canlı sunucu (Supabase)' : 'Cihaz içi demo verisi'}
          </Text>
        </View>
        {backend.resetDemoData ? (
          <Button
            label="Demo verisini sıfırla"
            variant="secondary"
            size="md"
            icon="arrow.counterclockwise"
            onPress={() =>
              Alert.alert('Demo verisi sıfırlansın mı?', 'Prova sırasında eklenen bildirim ve kesintiler silinir.', [
                { text: 'Vazgeç', style: 'cancel' },
                { text: 'Sıfırla', style: 'destructive', onPress: () => backend.resetDemoData?.() },
              ])
            }
          />
        ) : null}
      </Section>

      <Button
        label="Çıkış yap"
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
