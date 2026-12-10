import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useMuhtarCharacter, type MuhtarCharacter } from '@/lib/muhtar-character';

const SKIN = '#F0BC93';
const SKIN_SHADE = '#D99A6E';
const NOSE = '#E8A47A';
const HAIR = '#DCD7CF';
const BROW = '#8F867C';
const STACHE = '#3A2F2A';
const STACHE_HI = '#6A5A50';
const SUIT = '#263052';
const SUIT_DARK = '#1A2140';
const FRAME = '#3A2E28';
const BOB = '#5A3728';
const BOB_DARK = '#43281D';
const BOB_HI = '#8A5A42';
const SCARF = '#C8361B';
const SCARF_DARK = '#A82C14';
const PEARL = '#FFF6E9';

function FemaleMuhtar() {
  return (
    <>
      {/* Boyun ve fular */}
      <Rect x="52.5" y="74" width="15" height="20" rx="6.5" fill={SKIN_SHADE} />
      <Path d="M47 88 C 52 93.5, 68 93.5, 73 88 L 75 94 C 69 101, 51 101, 45 94 Z" fill={SCARF} />
      <Path d="M58 97.5 L 50 115 L 58.5 112.5 L 61.5 98.5 Z" fill={SCARF_DARK} />
      <Path d="M62 97.5 L 70.5 113.5 L 62.5 113 L 58.5 98.5 Z" fill={SCARF} />
      <Circle cx="60" cy="97.5" r="4.2" fill={SCARF_DARK} />

      {/* Baş */}
      <Ellipse cx="60" cy="55" rx="23.8" ry="28" fill={SKIN} />

      {/* Yana taranmış kâkül */}
      <Path
        d="M35 60 C 32.5 38, 43 25, 61 25 C 78 25, 88 38, 85 60 C 83.5 50, 79.5 42.5, 72 35.5 C 64 43, 49 46.5, 40.5 47.5 C 37.5 51, 36 55, 35 60 Z"
        fill={BOB}
      />
      <Path d="M70 34 C 62 39.5, 52 42, 43.5 43" stroke={BOB_HI} strokeWidth={1.5} strokeLinecap="round" fill="none" opacity={0.8} />
      <Path d="M76 33 C 81.5 38, 84.5 45, 85.5 53" stroke={BOB_HI} strokeWidth={1.5} strokeLinecap="round" fill="none" opacity={0.8} />

      {/* Kaşlar */}
      <Path d="M42.5 47 C 45.5 44.4, 50.5 44.2, 54 46" stroke={BOB_DARK} strokeWidth={2.2} strokeLinecap="round" fill="none" />
      <Path d="M77.5 47 C 74.5 44.4, 69.5 44.2, 66 46" stroke={BOB_DARK} strokeWidth={2.2} strokeLinecap="round" fill="none" />

      {/* Gözler, kirpikler ve gözlük */}
      <Ellipse cx="48.5" cy="54.5" rx="2.7" ry="3.2" fill="#2B2320" />
      <Ellipse cx="71.5" cy="54.5" rx="2.7" ry="3.2" fill="#2B2320" />
      <Circle cx="49.4" cy="53.3" r="0.95" fill="#FFFFFF" />
      <Circle cx="72.4" cy="53.3" r="0.95" fill="#FFFFFF" />
      <Path d="M44 52.6 C 45.6 50.4, 50.4 49.8, 52.4 52" stroke="#2B2320" strokeWidth={1.7} strokeLinecap="round" fill="none" />
      <Path d="M76 52.6 C 74.4 50.4, 69.6 49.8, 67.6 52" stroke="#2B2320" strokeWidth={1.7} strokeLinecap="round" fill="none" />
      <Circle cx="48.5" cy="54.5" r="8" fill="#FFFFFF" fillOpacity={0.16} stroke={FRAME} strokeWidth={1.7} />
      <Circle cx="71.5" cy="54.5" r="8" fill="#FFFFFF" fillOpacity={0.16} stroke={FRAME} strokeWidth={1.7} />
      <Path d="M56.4 53.8 C 58.3 52.4, 61.7 52.4, 63.6 53.8" stroke={FRAME} strokeWidth={1.7} fill="none" />

      {/* Yanaklar ve burun */}
      <Circle cx="43" cy="67" r="4.6" fill="#EE7F66" opacity={0.38} />
      <Circle cx="77" cy="67" r="4.6" fill="#EE7F66" opacity={0.38} />
      <Ellipse cx="60" cy="64.2" rx="3.9" ry="3.3" fill={NOSE} />

      {/* Gülümseme */}
      <Path d="M51.5 71.8 C 55.5 70.4, 58 70.6, 60 71.6 C 62 70.6, 64.5 70.4, 68.5 71.8 C 65 77.6, 55 77.6, 51.5 71.8 Z" fill="#B8412F" />
      <Path d="M53.6 72.3 C 57 73.3, 63 73.3, 66.4 72.3 C 63.5 74.6, 56.5 74.6, 53.6 72.3 Z" fill="#FFFFFF" />

      {/* İnci küpeler */}
      <Circle cx="35.2" cy="69.5" r="2.5" fill={PEARL} />
      <Circle cx="84.8" cy="69.5" r="2.5" fill={PEARL} />
    </>
  );
}

function MaleMuhtar() {
  return (
    <>
      {/* Kravat */}
      <Path d="M56.5 91.5 L63.5 91.5 L62 97 L58 97 Z" fill="#A82C14" />
      <Path d="M58 97 L62 97 L64.5 113 L60 119 L55.5 113 Z" fill="#C8361B" />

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
    </>
  );
}

/**
 * Muhtar karakteri. Tamamen vektör; 40 px'te bile saç, gözlük ve bıyıktan tanınır.
 * `character` verilmezse kullanıcının seçtiği görünüm çizilir. Her şey daireye kırpılır.
 */
export function MuhtarAvatar({
  size = 48,
  ring = true,
  character,
}: {
  size?: number;
  ring?: boolean;
  character?: MuhtarCharacter;
}) {
  const selected = useMuhtarCharacter((s) => s.character);
  const female = (character ?? selected) === 'female';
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

        {/* Omuz hizasına inen saçın arka kısmı, ceketin ardında kalır */}
        {female ? (
          <Path
            d="M60 18.5 C 36 18.5, 27 35, 27 55 C 27 68, 24.5 78, 29 87 C 36 93.5, 45 93, 49 91 L 71 91 C 75 93, 84 93.5, 91 87 C 95.5 78, 93 68, 93 55 C 93 35, 84 18.5, 60 18.5 Z"
            fill={BOB_DARK}
          />
        ) : null}

        {/* Takım elbise, gömlek, bayrak rozeti */}
        <Path d="M8 132 C 12 101, 35 90, 60 90 C 85 90, 108 101, 112 132 Z" fill={SUIT} />
        <Path d="M49 89 L60 107 L71 89 Z" fill="#FFFFFF" />
        <Path d="M49 89 L60 107 L51.5 113 L41 94 Z" fill={SUIT_DARK} />
        <Path d="M71 89 L60 107 L68.5 113 L79 94 Z" fill={SUIT_DARK} />
        <Circle cx="44.5" cy="104" r="2.6" fill="#E30A17" />
        <Circle cx="44.1" cy="104" r="1.5" fill="#FFFFFF" />
        <Circle cx="44.6" cy="104" r="1.25" fill="#E30A17" />

        {female ? <FemaleMuhtar /> : <MaleMuhtar />}
      </G>

      {ring ? <Circle cx="60" cy="60" r="58" fill="none" stroke="#FFFFFF" strokeWidth={4} /> : null}
    </Svg>
  );
}
