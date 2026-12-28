import { Image, View } from 'react-native';
import { FRAMES, ICONS } from './badgeArt';
import { useApp } from './store';
import { T } from './ui';

// Each icon and colour: its name, what it stands for, and the group level that opens it.
type Choice = { id: string; level: number; en: [string, string]; bn: [string, string] };
const icon = (id: string, level: number, en: string, enMean: string, bn: string, bnMean: string): Choice => ({ id, level, en: [en, enMean], bn: [bn, bnMean] });
export const BADGE_ICONS: Choice[] = [
  icon('mosque', 1, 'Mosque', 'Worship, unity and effort together', 'মসজিদ', 'ইবাদত, ঐক্য ও সম্মিলিত প্রচেষ্টা'),
  icon('crescent', 1, 'Crescent', 'A new beginning and hope', 'চাঁদ-তারা', 'নতুন সূচনা ও আশা'),
  icon('kaaba', 1, 'Kaaba', 'One direction, one aim', 'কাবা', 'এক কিবলা, এক লক্ষ্য'),
  icon('leaf', 1, 'Leaf', 'Freshness and improvement', 'পাতা', 'নতুন জীবন, সতেজতা ও উন্নতি'),
  icon('tree', 1, 'Tree', 'Deep roots and staying firm', 'গাছ', 'শিকড়, স্থায়িত্ব ও শক্ত ভিত্তি'),
  icon('star', 1, 'Star', 'Brightness and success', 'তারা', 'উজ্জ্বলতা ও সাফল্য'),
  icon('shield', 1, 'Shield', 'Protection and standing together', 'ঢাল', 'সুরক্ষা ও দলীয় সংহতি'),
  icon('book', 5, 'Open book', 'Knowledge and learning', 'খোলা বই', 'জ্ঞান, শিক্ষা ও পাঠাভ্যাস'),
  icon('lantern', 5, 'Lantern', 'Light and guidance', 'ফানুস', 'আলো, হেদায়েত ও আলোকিত পথ'),
  icon('mountain', 5, 'Mountain', 'Courage to overcome', 'পাহাড়', 'দৃঢ়তা, সাহস ও বাধা অতিক্রম'),
  icon('river', 5, 'River', 'Keeping on without stopping', 'নদী', 'ধারাবাহিকতা ও অগ্রযাত্রা'),
  icon('hills', 10, 'Hills', 'Peace and balance', 'টিলা', 'শান্তি ও ভারসাম্য'),
  icon('sunrise', 10, 'Sunrise', 'A new day of possibility', 'সূর্যোদয়', 'নতুন দিন, আশা ও সম্ভাবনা'),
  icon('palm', 10, 'Palm', 'Blessing and dignity', 'খেজুরগাছ', 'বরকত, সমৃদ্ধি ও মর্যাদা'),
  icon('forest', 10, 'Forest', 'Many, strong together', 'বন', 'বৈচিত্র্য ও সম্মিলিত শক্তি'),
  icon('flame', 15, 'Flame', 'Zeal and tireless effort', 'শিখা', 'উদ্দীপনা ও অদম্য প্রচেষ্টা'),
  icon('geometric', 15, 'Pattern', 'Order and balance', 'জ্যামিতিক নকশা', 'শৃঙ্খলা, ভারসাম্য ও ঐতিহ্য'),
  icon('flag', 15, 'Flag', 'A goal and an identity', 'পতাকা', 'লক্ষ্য, পরিচয় ও নেতৃত্ব'),
  icon('crown', 20, 'Crown', 'Leadership and responsibility', 'মুকুট', 'নেতৃত্ব, মর্যাদা ও দায়িত্ব'),
  icon('trophy', 20, 'Trophy', 'Achievement', 'ট্রফি', 'বিজয়, অর্জন ও শ্রেষ্ঠত্ব'),
  icon('diamond', 20, 'Diamond', 'Something precious, hard won', 'হীরা', 'মূল্যবান অর্জন ও অনন্যতা'),
];
const colour = (hex: string, level: number, en: string, enMean: string, bn: string, bnMean: string) => ({ hex, level, en: [en, enMean], bn: [bn, bnMean] });
// The order is what the database stores, so new colours go at the end.
export const BADGE_COLORS = [
  colour('#0F4D22', 1, 'Emerald', 'Growth, balance, life', 'পান্না সবুজ', 'বৃদ্ধি, ভারসাম্য ও প্রাণ'),
  colour('#0B2478', 1, 'Royal blue', 'Trust, stability, discipline', 'রাজকীয় নীল', 'আস্থা, স্থিরতা ও শৃঙ্খলা'),
  colour('#0E6B6E', 5, 'Teal', 'Calm, clarity, focus', 'টিল', 'প্রশান্তি, স্বচ্ছতা ও মনোযোগ'),
  colour('#4B1070', 5, 'Purple', 'Excellence and wisdom', 'বেগুনি', 'উৎকর্ষ ও প্রজ্ঞা'),
  colour('#8E0F14', 10, 'Ruby', 'Energy and courage', 'রুবি লাল', 'উদ্যম ও সাহস'),
  colour('#A8750C', 10, 'Gold', 'Honour and achievement', 'সোনালি', 'সম্মান ও অর্জন'),
  colour('#552A0C', 1, 'Brown', 'Simplicity and reliability', 'বাদামি', 'সরলতা ও নির্ভরযোগ্যতা'),
  colour('#34383D', 1, 'Charcoal', 'Strength and class', 'চারকোল', 'শক্তি ও আভিজাত্য'),
  colour('#8C1D55', 15, 'Rose', 'Love and kindness', 'গোলাপি', 'ভালোবাসা ও মমতা'),
  colour('#4E5B17', 20, 'Olive', 'Peace and patience', 'জলপাই', 'শান্তি ও ধৈর্য'),
];

// What a badge looks like until its admin picks a colour.
const usual = (level: number) => (level <= 5 ? ['#552A0C', '#77777C', '#A8750C', '#0F4D22', '#0B2478'][level - 1] : level <= 10 ? ['#3A1150', '#0E5A5C', '#102F63', '#14491D', '#6D0F14'][level - 6]
  : level <= 15 ? '#10421F' : level <= 20 ? '#5C0D0D' : level <= 30 ? '#0D3D24' : level <= 35 ? '#3D0B35' : level <= 40 ? '#0D3D33' : level <= 45 ? '#0C2350' : '#5C0D0D');

// The frame changes every five levels; the middle, the icon and the number are drawn on top of each other.
export function LevelBadge({ level, size = 44, icon, color }: { level: number; size?: number; icon?: string | null; color?: number | null }) {
  const lv = Math.max(1, Math.min(50, level));
  const art = FRAMES[Math.floor((lv - 1) / 5)];
  const picture = icon ? ICONS[icon] : undefined;
  const fill = { position: 'absolute', left: 0, top: 0, width: size, height: size } as const;
  const middle = art.h * size;
  const number = middle * (picture ? 0.34 : 0.44);
  return (
    <View accessibilityLabel={`Level ${level}${picture ? ` ${icon}` : ''}`} style={{ width: size, height: size }}>
      <Image source={{ uri: art.mid }} style={[fill, { tintColor: BADGE_COLORS[color ?? -1]?.hex ?? usual(lv) }]} />
      <Image source={{ uri: art.frame }} style={fill} />
      <View style={{ position: 'absolute', left: art.x * size - size / 2, width: size, top: art.y * size + middle * (picture ? 0.08 : 0.24), alignItems: 'center' }}>
        <T size={number} w="black" color="#FFF8E6" style={{ lineHeight: number * 1.2 }}>{level}</T>
        {!!picture && <Image source={{ uri: picture }} style={{ width: middle * 0.42, height: middle * 0.42 }} />}
      </View>
    </View>
  );
}

// The line that explains an icon or a colour.
export function useMeaning() {
  const { data } = useApp();
  return (x: { en: string[]; bn: string[] }) => { const [name, mean] = data.lang === 'en' ? x.en : x.bn; return `${name}: ${mean}`; };
}
