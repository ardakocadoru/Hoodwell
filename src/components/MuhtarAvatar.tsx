import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const SKIN = '#EDB68C';
const SKIN_SHADE = '#D99A6E';
const HAIR = '#D4CFC7';
const STACHE = '#4A403A';

/** Bıyıklı Muhtar karakteri. Tamamen vektör, her boyutta keskin. */
export function MuhtarAvatar({ size = 48, ring = true }: { size?: number; ring?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FF8A4C" />
          <Stop offset="1" stopColor="#EE5A24" />
        </LinearGradient>
      </Defs>
      <Circle cx="50" cy="50" r="50" fill="url(#bg)" />
      <G>
        {/* Ceket ve gömlek */}
        <Path d="M12 104 C 16 80, 32 71, 50 71 C 68 71, 84 80, 88 104 Z" fill="#283048" />
        <Path d="M41 72 L50 86 L59 72 Z" fill="#FFFFFF" />
        <Path d="M48 78 L52 78 L53.5 92 L50 96 L46.5 92 Z" fill="#B23A16" />
        <Path d="M41 72 L50 86 L44 90 L36 75 Z" fill="#1E2438" />
        <Path d="M59 72 L50 86 L56 90 L64 75 Z" fill="#1E2438" />
        {/* Boyun ve kulaklar */}
        <Rect x="43" y="58" width="14" height="16" rx="5" fill={SKIN_SHADE} />
        <Ellipse cx="29.5" cy="47" rx="5" ry="6.5" fill={SKIN_SHADE} />
        <Ellipse cx="70.5" cy="47" rx="5" ry="6.5" fill={SKIN_SHADE} />
        {/* Kafa */}
        <Ellipse cx="50" cy="44" rx="20.5" ry="23.5" fill={SKIN} />
        {/* Yanlardan ağarmış saç, açık alın */}
        <Path
          d="M29.5 46 C 27.5 32, 33 22, 41 20 C 37 25, 35.5 31, 35 38 C 33 40, 31 43, 29.5 46 Z"
          fill={HAIR}
        />
        <Path
          d="M70.5 46 C 72.5 32, 67 22, 59 20 C 63 25, 64.5 31, 65 38 C 67 40, 69 43, 70.5 46 Z"
          fill={HAIR}
        />
        <Path d="M41 20.5 C 46 18.5, 54 18.5, 59 20.5 C 55 21.5, 45 21.5, 41 20.5 Z" fill={HAIR} />
        {/* Kaşlar */}
        <Path d="M36 37.5 C 39 35, 44 35, 47 37" stroke="#8C847B" strokeWidth="3" strokeLinecap="round" fill="none" />
        <Path d="M53 37 C 56 35, 61 35, 64 37.5" stroke="#8C847B" strokeWidth="3" strokeLinecap="round" fill="none" />
        {/* Gözlük */}
        <Circle cx="41.5" cy="44.5" r="6.8" fill="rgba(255,255,255,0.28)" stroke="#2B2522" strokeWidth="2" />
        <Circle cx="58.5" cy="44.5" r="6.8" fill="rgba(255,255,255,0.28)" stroke="#2B2522" strokeWidth="2" />
        <Path d="M48.3 44 C 49.3 43, 50.7 43, 51.7 44" stroke="#2B2522" strokeWidth="2" fill="none" />
        <Circle cx="41.5" cy="45" r="1.9" fill="#2B2522" />
        <Circle cx="58.5" cy="45" r="1.9" fill="#2B2522" />
        {/* Yanak */}
        <Circle cx="36" cy="54" r="4" fill="#F29C7A" opacity={0.45} />
        <Circle cx="64" cy="54" r="4" fill="#F29C7A" opacity={0.45} />
        {/* Burun */}
        <Path d="M50 46 C 47.5 51, 46.5 54, 49 55.5 C 51 56.3, 53 55.5, 52.5 54" stroke={SKIN_SHADE} strokeWidth="2" strokeLinecap="round" fill="none" />
        {/* Gülümseme */}
        <Path d="M45 63.5 C 47.5 65.5, 52.5 65.5, 55 63.5" stroke="#9C5A3C" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        {/* Gür bıyık */}
        <Path
          d="M50 56.5 C 46 54, 40 54, 36.5 57.5 C 34 60, 32 60.5, 30 59.5 C 31.5 63.5, 36 64.5, 40 62.5 C 43.5 61, 47 60.5, 50 61.5 C 53 60.5, 56.5 61, 60 62.5 C 64 64.5, 68.5 63.5, 70 59.5 C 68 60.5, 66 60, 63.5 57.5 C 60 54, 54 54, 50 56.5 Z"
          fill={STACHE}
        />
        <Path d="M42 57.5 C 44 57, 46.5 57.3, 48.5 58.3" stroke="#6B5E55" strokeWidth="1" strokeLinecap="round" fill="none" />
        <Path d="M58 57.5 C 56 57, 53.5 57.3, 51.5 58.3" stroke="#6B5E55" strokeWidth="1" strokeLinecap="round" fill="none" />
      </G>
      {ring ? <Circle cx="50" cy="50" r="48.5" fill="none" stroke="#FFFFFF" strokeWidth="3" /> : null}
    </Svg>
  );
}
