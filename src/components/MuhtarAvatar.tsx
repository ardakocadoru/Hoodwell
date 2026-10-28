import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const SKIN = '#F0BC93';
const SKIN_SHADE = '#D99A6E';
const NOSE = '#E8A47A';
const HAIR = '#DCD7CF';
const BROW = '#8F867C';
const STACHE = '#3A2F2A';
const STACHE_HI = '#6A5A50';
const SUIT = '#263052';
const SUIT_DARK = '#1A2140';

/**
 * Bıyıklı Muhtar karakteri. Tamamen vektör; 40 px'te bile bıyık ve gözlükten tanınır.
 * Her şey daireye kırpılır, gövde dışarı taşmaz.
 */
export function MuhtarAvatar({ size = 48, ring = true }: { size?: number; ring?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bg = `muhtar-bg-${uid}`;
  const clip = `muhtar-clip-${uid}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <LinearGradient id={bg} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FF9A5C" />
          <Stop offset="1" stopColor="#EE5A24" />
        </LinearGradient>
        <ClipPath id={clip}>
          <Circle cx="60" cy="60" r="60" />
        </ClipPath>
      </Defs>

      <G clipPath={`url(#${clip})`}>
        <Rect x="0" y="0" width="120" height="120" fill={`url(#${bg})`} />
        <Circle cx="60" cy="60" r="44" fill="#FFFFFF" opacity={0.08} />

        {/* Takım elbise, gömlek, kravat */}
        <Path d="M8 132 C 12 101, 35 90, 60 90 C 85 90, 108 101, 112 132 Z" fill={SUIT} />
        <Path d="M49 89 L60 107 L71 89 Z" fill="#FFFFFF" />
        <Path d="M56.5 91.5 L63.5 91.5 L62 97 L58 97 Z" fill="#A82C14" />
        <Path d="M58 97 L62 97 L64.5 113 L60 119 L55.5 113 Z" fill="#C8361B" />
        <Path d="M49 89 L60 107 L51.5 113 L41 94 Z" fill={SUIT_DARK} />
        <Path d="M71 89 L60 107 L68.5 113 L79 94 Z" fill={SUIT_DARK} />
        <Circle cx="44.5" cy="104" r="2.6" fill="#E30A17" />
        <Circle cx="44.1" cy="104" r="1.5" fill="#FFFFFF" />
        <Circle cx="44.6" cy="104" r="1.25" fill="#E30A17" />

        {/* Boyun ve kulaklar */}
        <Rect x="51.5" y="74" width="17" height="20" rx="7" fill={SKIN_SHADE} />
        <Ellipse cx="34.5" cy="58" rx="5.5" ry="7.5" fill={SKIN_SHADE} />
        <Ellipse cx="85.5" cy="58" rx="5.5" ry="7.5" fill={SKIN_SHADE} />

        {/* Baş */}
        <Ellipse cx="60" cy="54" rx="25.5" ry="29.5" fill={SKIN} />
        <Ellipse cx="51" cy="35" rx="7" ry="3.4" fill="#FFFFFF" opacity={0.28} />

        {/* Ağarmış yan saçlar, açık alın */}
        <Path d="M34.5 62 C 31.5 46, 35.5 33.5, 44 28.5 C 41 35.5, 40 43, 40 50 C 38 53, 36 57, 34.5 62 Z" fill={HAIR} />
        <Path d="M85.5 62 C 88.5 46, 84.5 33.5, 76 28.5 C 79 35.5, 80 43, 80 50 C 82 53, 84 57, 85.5 62 Z" fill={HAIR} />
        <Path d="M49 27.5 C 54 25.5, 66 25.5, 71 27.5" stroke={HAIR} strokeWidth={2.4} strokeLinecap="round" fill="none" />

        {/* Gür kaşlar */}
        <Path d="M40.5 45.5 C 44.5 40.5, 51 40.5, 55.5 44" stroke={BROW} strokeWidth={4.4} strokeLinecap="round" fill="none" />
        <Path d="M79.5 45.5 C 75.5 40.5, 69 40.5, 64.5 44" stroke={BROW} strokeWidth={4.4} strokeLinecap="round" fill="none" />

        {/* Gözler ve gözlük */}
        <Ellipse cx="48" cy="52.5" rx="2.6" ry="3" fill="#2B2320" />
        <Ellipse cx="72" cy="52.5" rx="2.6" ry="3" fill="#2B2320" />
        <Circle cx="48.9" cy="51.4" r="0.9" fill="#FFFFFF" />
        <Circle cx="72.9" cy="51.4" r="0.9" fill="#FFFFFF" />
        <Circle cx="48" cy="52.5" r="8.2" fill="#FFFFFF" fillOpacity={0.16} stroke="#3A2E28" strokeWidth={1.9} />
        <Circle cx="72" cy="52.5" r="8.2" fill="#FFFFFF" fillOpacity={0.16} stroke="#3A2E28" strokeWidth={1.9} />
        <Path d="M56.2 51.8 C 58.2 50.2, 61.8 50.2, 63.8 51.8" stroke="#3A2E28" strokeWidth={1.9} fill="none" />
        <Path d="M39.8 51 L 35.5 49.5" stroke="#3A2E28" strokeWidth={1.6} strokeLinecap="round" />
        <Path d="M80.2 51 L 84.5 49.5" stroke="#3A2E28" strokeWidth={1.6} strokeLinecap="round" />

        {/* Yanaklar ve burun */}
        <Circle cx="41.5" cy="65" r="4.6" fill="#EE8F6E" opacity={0.35} />
        <Circle cx="78.5" cy="65" r="4.6" fill="#EE8F6E" opacity={0.35} />
        <Ellipse cx="60" cy="63.5" rx="5.4" ry="4.6" fill={NOSE} />
        <Ellipse cx="58.3" cy="62" rx="1.8" ry="1.2" fill="#FFFFFF" opacity={0.35} />

        {/* Gülümseme */}
        <Path d="M52.5 79.5 C 56 82.2, 64 82.2, 67.5 79.5" stroke="#A0573B" strokeWidth={2.1} strokeLinecap="round" fill="none" />

        {/* Pala bıyık */}
        <Path
          d="M60 68.6 C 55 65, 47 64.4, 41.5 67.8 C 37.6 70.3, 35 70.9, 31.5 69 C 31 72.6, 33.6 76.2, 38.2 76.7 C 43.2 77.2, 48 74.6, 52 73.6 C 55 72.9, 58 73.1, 60 74.1 C 62 73.1, 65 72.9, 68 73.6 C 72 74.6, 76.8 77.2, 81.8 76.7 C 86.4 76.2, 89 72.6, 88.5 69 C 85 70.9, 82.4 70.3, 78.5 67.8 C 73 64.4, 65 65, 60 68.6 Z"
          fill={STACHE}
        />
        <Path d="M31.5 69 C 29.2 67.4, 29.6 64.6, 32.2 64.1" stroke={STACHE} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Path d="M88.5 69 C 90.8 67.4, 90.4 64.6, 87.8 64.1" stroke={STACHE} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Path d="M44.5 69.6 C 48 68.9, 52.5 69.4, 56.5 71" stroke={STACHE_HI} strokeWidth={1.1} strokeLinecap="round" fill="none" />
        <Path d="M75.5 69.6 C 72 68.9, 67.5 69.4, 63.5 71" stroke={STACHE_HI} strokeWidth={1.1} strokeLinecap="round" fill="none" />
      </G>

      {ring ? <Circle cx="60" cy="60" r="58" fill="none" stroke="#FFFFFF" strokeWidth={4} /> : null}
    </Svg>
  );
}
