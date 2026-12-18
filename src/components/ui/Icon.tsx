import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import type { ColorValue } from 'react-native';

// SF Symbol adı tek kaynak; Android'de ve web'de karşılık gelen Material Symbol kullanılır.
const ANDROID: Partial<Record<SFSymbol, AndroidSymbol>> = {
  'map.fill': 'map',
  map: 'map',
  'list.bullet.rectangle.fill': 'list_alt',
  'list.bullet.rectangle': 'list_alt',
  'person.crop.circle.fill': 'account_circle',
  'person.crop.circle': 'account_circle',
  'checkmark.shield.fill': 'verified_user',
  'checkmark.shield': 'verified_user',
  plus: 'add',
  'xmark': 'close',
  'chevron.right': 'chevron_right',
  'chevron.left': 'chevron_left',
  'location.fill': 'near_me',
  'location.north.fill': 'navigation',
  'cube.fill': 'view_in_ar',
  'square.stack.3d.up.fill': 'layers',
  'flame.fill': 'local_fire_department',
  'mappin': 'location_on',
  'mappin.and.ellipse': 'pin_drop',
  'road.lanes': 'road',
  'cone.fill': 'construction',
  'signpost.right.fill': 'signpost',
  'ellipsis.circle.fill': 'more_horiz',
  'lightbulb.fill': 'lightbulb',
  'trash.fill': 'delete',
  'drop.fill': 'water_drop',
  'tree.fill': 'park',
  'light.beacon.max.fill': 'traffic',
  'speaker.wave.3.fill': 'volume_up',
  'bolt.fill': 'bolt',
  bell: 'notifications',
  'sun.max.fill': 'sunny',
  'moon.stars.fill': 'bedtime',
  'cloud.sun.fill': 'partly_cloudy_day',
  'cloud.moon.fill': 'partly_cloudy_night',
  'cloud.fill': 'cloud',
  'cloud.fog.fill': 'foggy',
  'cloud.drizzle.fill': 'rainy_light',
  'cloud.rain.fill': 'rainy',
  'cloud.heavyrain.fill': 'rainy_heavy',
  'cloud.snow.fill': 'weather_snowy',
  'cloud.bolt.rain.fill': 'thunderstorm',
  'checkmark.circle.fill': 'check_circle',
  'checkmark': 'check',
  'clock.fill': 'schedule',
  'eye.fill': 'visibility',
  'exclamationmark.triangle.fill': 'warning',
  'sparkles': 'auto_awesome',
  'paperplane.fill': 'send',
  'rectangle.portrait.and.arrow.right': 'logout',
  'arrow.counterclockwise': 'restart_alt',
  'calendar': 'calendar_today',
  'building.2.fill': 'apartment',
  'lock.fill': 'lock',
  'bubble.left.and.text.bubble.right.fill': 'forum',
  'person.2.fill': 'group',
  'scope': 'my_location',
  hourglass: 'hourglass_top',
  'xmark.circle.fill': 'cancel',
  'stop.circle.fill': 'stop_circle',
  'camera.fill': 'photo_camera',
  'photo.on.rectangle': 'photo_library',
  photo: 'image',
  'arrow.uturn.backward': 'undo',
  'person.3.fill': 'groups',
  'hand.draw.fill': 'draw',
  'eye.slash.fill': 'visibility_off',
};

type Props = {
  name: SFSymbol;
  size?: number;
  color?: ColorValue;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
};

export function Icon({ name, size = 20, color, weight = 'semibold' }: Props) {
  return (
    <SymbolView
      name={{ ios: name, android: ANDROID[name] ?? 'circle', web: ANDROID[name] ?? 'circle' }}
      size={size}
      tintColor={color}
      weight={weight}
      resizeMode="scaleAspectFit"
    />
  );
}
