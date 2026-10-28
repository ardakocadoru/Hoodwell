import { View } from 'react-native';
import { CATEGORIES } from '@/lib/catalog';
import type { ProblemCategory } from '@/lib/types';
import { Icon } from './Icon';

type Props = { category: ProblemCategory; size?: number; inverted?: boolean };

/** Kategori rozeti: kategori renginin açık tonunda yuvarlatılmış kare ve ikon. */
export function CategoryBadge({ category, size = 44, inverted }: Props) {
  const { sf, tint } = CATEGORIES[category];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.34,
        backgroundColor: inverted ? 'rgba(255,255,255,0.14)' : `${tint}1F`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={sf} size={size * 0.46} color={inverted ? '#FFFFFF' : tint} />
    </View>
  );
}
