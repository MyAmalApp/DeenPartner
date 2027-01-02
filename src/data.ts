export type Group = 'istighfar' | 'durood' | 'zikr';
export const PHRASES: { id: string; group: Group; ar: string; en: string; bn: string }[] = [
  { id: 'astaghfirullah', group: 'istighfar', ar: 'أَسْتَغْفِرُ اللّٰهَ', en: 'Astaghfirullah', bn: 'আস্তাগফিরুল্লাহ' },
  { id: 'salli', group: 'durood', ar: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ', en: "Allahumma salli 'ala Muhammad", bn: 'আল্লাহুম্মা সাল্লি আলা মুহাম্মাদ' },
  { id: 'sallallahu', group: 'durood', ar: 'صَلَّى اللّٰهُ عَلَيْهِ وَسَلَّمَ', en: "Sallallahu 'alayhi wa sallam", bn: 'সাল্লাল্লাহু আলাইহি ওয়াসাল্লাম' },
  { id: 'subhanallah', group: 'zikr', ar: 'سُبْحَانَ اللّٰهِ', en: 'SubhanAllah', bn: 'সুবহানাল্লাহ' },
  { id: 'alhamdulillah', group: 'zikr', ar: 'الْحَمْدُ لِلّٰهِ', en: 'Alhamdulillah', bn: 'আলহামদুলিল্লাহ' },
  { id: 'akbar', group: 'zikr', ar: 'اللّٰهُ أَكْبَرُ', en: 'Allahu Akbar', bn: 'আল্লাহু আকবার' },
  { id: 'tahlil', group: 'zikr', ar: 'لَا إِلٰهَ إِلَّا اللّٰهُ', en: 'La ilaha illallah', bn: 'লা ইলাহা ইল্লাল্লাহ' },
];
export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
// Ayah count of each surah, 1..114
export const AYAHS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
export const SURAHS = "Al-Fatihah|Al-Baqarah|Ali 'Imran|An-Nisa|Al-Ma'idah|Al-An'am|Al-A'raf|Al-Anfal|At-Tawbah|Yunus|Hud|Yusuf|Ar-Ra'd|Ibrahim|Al-Hijr|An-Nahl|Al-Isra|Al-Kahf|Maryam|Ta-Ha|Al-Anbiya|Al-Hajj|Al-Mu'minun|An-Nur|Al-Furqan|Ash-Shu'ara|An-Naml|Al-Qasas|Al-'Ankabut|Ar-Rum|Luqman|As-Sajdah|Al-Ahzab|Saba|Fatir|Ya-Sin|As-Saffat|Sad|Az-Zumar|Ghafir|Fussilat|Ash-Shura|Az-Zukhruf|Ad-Dukhan|Al-Jathiyah|Al-Ahqaf|Muhammad|Al-Fath|Al-Hujurat|Qaf|Adh-Dhariyat|At-Tur|An-Najm|Al-Qamar|Ar-Rahman|Al-Waqi'ah|Al-Hadid|Al-Mujadilah|Al-Hashr|Al-Mumtahanah|As-Saff|Al-Jumu'ah|Al-Munafiqun|At-Taghabun|At-Talaq|At-Tahrim|Al-Mulk|Al-Qalam|Al-Haqqah|Al-Ma'arij|Nuh|Al-Jinn|Al-Muzzammil|Al-Muddaththir|Al-Qiyamah|Al-Insan|Al-Mursalat|An-Naba|An-Nazi'at|'Abasa|At-Takwir|Al-Infitar|Al-Mutaffifin|Al-Inshiqaq|Al-Buruj|At-Tariq|Al-A'la|Al-Ghashiyah|Al-Fajr|Al-Balad|Ash-Shams|Al-Layl|Ad-Duha|Ash-Sharh|At-Tin|Al-'Alaq|Al-Qadr|Al-Bayyinah|Az-Zalzalah|Al-'Adiyat|Al-Qari'ah|At-Takathur|Al-'Asr|Al-Humazah|Al-Fil|Quraysh|Al-Ma'un|Al-Kawthar|Al-Kafirun|An-Nasr|Al-Lahab|Al-Ikhlas|Al-Falaq|An-Nas".split('|');
export const DEEDS: [string, string, string][] = [
  ['sadaqah', 'Sadaqah', 'সদকা'], ['feed', 'Fed someone hungry', 'ক্ষুধার্তকে খাওয়ানো'], ['help', 'Helped someone in need', 'অভাবীকে সাহায্য'], ['sick', 'Visited the sick', 'অসুস্থকে দেখতে যাওয়া'],
  ['parents', 'Helped parents or family', 'মা-বাবা বা পরিবারকে সাহায্য'], ['teach', 'Taught something beneficial', 'উপকারী কিছু শেখানো'], ['truth', 'Kept to the truth', 'সত্য বলা'], ['patience', 'Was patient', 'ধৈর্য ধরা'],
  ['anger', 'Controlled anger', 'রাগ সংযত করা'], ['backbite', 'Avoided backbiting', 'গিবত থেকে বিরত থাকা'], ['forgive', 'Forgave someone', 'কাউকে ক্ষমা করা'], ['promise', 'Kept a promise', 'ওয়াদা রক্ষা'],
];
