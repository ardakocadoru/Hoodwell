import { NativeTabs } from 'expo-router/native-tabs';
import { isStaff } from '@/lib/permissions';
import { useSession } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function TabsLayout() {
  const profile = useSession((s) => s.profile);
  const staff = isStaff(profile);

  return (
    <NativeTabs tintColor={colors.brand} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Harita</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} md="map" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="neighbourhood">
        <NativeTabs.Trigger.Label>Mahallem</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'list.bullet.rectangle', selected: 'list.bullet.rectangle.fill' }}
          md="list_alt"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="manage" hidden={!staff}>
        <NativeTabs.Trigger.Label>Yönetim</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'checkmark.shield', selected: 'checkmark.shield.fill' }} md="verified_user" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
          md="account_circle"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
