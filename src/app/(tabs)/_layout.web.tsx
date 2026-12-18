// Tarayıcı sürümü (canlı demo). Yerel sekme çubuğu web'de üstte çizildiği için uygulamadaki gibi altta duran sekmeler.
import { Tabs } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import type { ColorValue, ViewStyle } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { isStaff } from '@/lib/permissions';
import { useSession } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

// backdropFilter yalnızca web'de var; React Native'in stil türlerinde tanımlı değil.
const tabBar = {
  position: 'absolute',
  backgroundColor: 'rgba(14,15,18,0.9)',
  borderTopColor: 'rgba(255,255,255,0.08)',
  backdropFilter: 'saturate(1.6) blur(18px)',
} as ViewStyle;

const icon = (name: SFSymbol, selected: SFSymbol) =>
  function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Icon name={focused ? selected : name} size={22} color={color} />;
  };

export default function TabsLayout() {
  const profile = useSession((s) => s.profile);
  const staff = isStaff(profile);
  const t = useT();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: 'rgba(255,255,255,0.6)',
        tabBarLabelStyle: { fontFamily: fonts.bodySemi, fontSize: 11 },
        tabBarStyle: tabBar,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.map, tabBarIcon: icon('map', 'map.fill') }} />
      <Tabs.Screen
        name="neighbourhood"
        options={{ title: t.tabs.neighbourhood, tabBarIcon: icon('list.bullet.rectangle', 'list.bullet.rectangle.fill') }}
      />
      <Tabs.Screen
        name="manage"
        options={{ title: t.tabs.manage, href: staff ? undefined : null, tabBarIcon: icon('checkmark.shield', 'checkmark.shield.fill') }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t.tabs.profile, tabBarIcon: icon('person.crop.circle', 'person.crop.circle.fill') }}
      />
    </Tabs>
  );
}
