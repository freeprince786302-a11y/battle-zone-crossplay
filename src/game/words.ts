export type CategoryId = 'food' | 'animals' | 'places' | 'school' | 'shaadi';
export type CategorySelection = 'mix' | CategoryId;

export interface CategoryDef {
  id: CategoryId;
  name: string;
  emoji: string;
  words: string[];
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'food',
    name: 'Khana',
    emoji: '🍛',
    words: [
      'Biryani',
      'Gol Gappe',
      'Samosa',
      'Nihari',
      'Haleem',
      'Jalebi',
      'Chai',
      'Paratha',
      'Lassi',
      'Pulao',
      'Karahi',
      'Seekh Kabab',
      'Kheer',
      'Pakora',
      'Bun Kabab',
      'Shawarma',
      'Dahi Bhalle',
      'Chana Chaat',
      'Halwa Poori',
      'Noodles',
      'Pizza',
      'Burger',
      'Fries',
      'Ice Cream',
      'Gulab Jamun',
      'Barfi',
      'Ras Malai',
      'Kulfi',
      'Falooda',
      'Mango Shake',
      'Shami Kabab',
      'Chapli Kabab',
      'Tikka',
      'Malai Boti',
      'Naan',
      'Roghni Naan',
      'Daal Chawal',
      'Korma',
      'Paye',
      'Aloo Paratha',
      'Omelette',
      'Popcorn',
      'Chocolate',
      'Jaggery (Gur)',
      'Dates (Khajoor)',
      'Rooh Afza',
    ],
  },
  {
    id: 'animals',
    name: 'Janwar',
    emoji: '🐐',
    words: [
      'Bakri',
      'Murghi',
      'Billi',
      'Kutta',
      'Haathi',
      'Sher',
      'Bandar',
      'Oont',
      'Gaaye',
      'Bhains',
      'Khargosh',
      'Chuha',
      'Batakh',
      'Mendhak',
      'Tota',
      'Ullu',
      'Lomri',
      'Bhalu',
      'Panda',
      'Mor',
      'Ghora',
      'Gadha',
      'Bhed',
      'Machhli',
      'Kachhwa',
      'Saanp',
      'Chipkali',
      'Machhar',
      'Titli',
      'Cheel',
      'Kabootar',
      'Kauwa',
      'Chidiya',
      'Murgha',
      'Penguin',
      'Giraffe',
      'Zebra',
      'Kangaroo',
      'Magarmach',
      'Dolphin',
      'Shark',
      'Hiran',
      'Gilahri',
      'Bichoo',
    ],
  },
  {
    id: 'places',
    name: 'Jagah',
    emoji: '📍',
    words: [
      'Bazaar',
      'Hospital',
      'Airport',
      'Masjid',
      'Park',
      'Cinema',
      'Beach',
      'Railway Station',
      'Dentist',
      'Chai Dhabba',
      'Gym',
      'Salon',
      'Zoo',
      'Museum',
      'Library',
      'Cricket Stadium',
      'Shopping Mall',
      'Bakery',
      'Pharmacy',
      'Bank',
      'Post Office',
      'Petrol Pump',
      'Bus Adda',
      'Restaurant',
      'Rooftop',
      'Kitchen',
      'Fridge',
      'Bedroom',
      'Garden',
      'Swimming Pool',
      'Pahaar',
      'River',
      'Jungle',
      'Gaon',
      'Hotel',
      'Tailor Shop',
      'Sabzi Mandi',
      'Book Shop',
      'Police Station',
      'Fire Station',
      'Hostel',
      'Office',
      'Gali',
      'Balcony',
    ],
  },
  {
    id: 'school',
    name: 'School',
    emoji: '📚',
    words: [
      'Homework',
      'Blackboard',
      'Monitor',
      'Principal',
      'Canteen',
      'Exam',
      'Report Card',
      'Assembly',
      'School Bus',
      'Geometry Box',
      'Chalk',
      'Duster',
      'Notebook',
      'Uniform',
      'Recess',
      'Math Teacher',
      'Proxy',
      'Back Bench',
      'Lunch Box',
      'Water Bottle',
      'Pencil',
      'Eraser',
      'Sharpener',
      'Ruler',
      'Compass',
      'Backpack',
      'Playground',
      'Bell',
      'Surprise Test',
      'Attendance',
      'Chhutti',
      'Sports Day',
      'Whiteboard',
      'Projector',
      'Dictionary',
      'Atlas',
      'Science Lab',
      'Art Class',
      'PT Period',
      'Diary',
      'Marker',
      'Bag',
      'Shoes',
      'Tie',
    ],
  },
  {
    id: 'shaadi',
    name: 'Shaadi',
    emoji: '🎊',
    words: [
      'Dulha',
      'Dulhan',
      'Baraat',
      'Rukhsati',
      'Mehndi',
      'Dholak',
      'DJ',
      'Photographer',
      'Biryani Deg',
      'Sherwani',
      'Lehnga',
      'Salami',
      'Joota Chupai',
      'Stage',
      'Genda Phool',
      'Valima',
      'Qazi',
      'Phuppo',
      'Sehra',
      'Dupatta',
      'Bangles',
      'Fairy Lights',
      'Shadi Card',
      'Car Decoration',
      'Dance Floor',
      'Bhangra',
      'Salad Bar',
      'Sweet Dish',
      'Cold Drink',
      'Boti Plate',
      'Selfie Point',
      'Chai Counter',
      'Gift Envelope',
      'Gajra',
      'Parlor',
      'Rishta Aunty',
      'Uncle Group',
      'Kids Running',
      'Mic',
      'Generator',
      'Tent',
      'Carpet',
      'Sofa',
      'Fireworks',
    ],
  },
];

export interface AvatarDef {
  id: string;
  emoji: string;
  label: string;
}

export const AVATARS: AvatarDef[] = [
  { id: 'chacha', emoji: '🧔', label: 'Chacha' },
  { id: 'phuppo', emoji: '🧕', label: 'Phuppo' },
  { id: 'dada', emoji: '👴', label: 'Dada' },
  { id: 'dadi', emoji: '👵', label: 'Dadi' },
  { id: 'billi', emoji: '😼', label: 'Billi' },
  { id: 'bakri', emoji: '🐐', label: 'Bakri' },
  { id: 'murghi', emoji: '🐔', label: 'Murghi' },
  { id: 'bandar', emoji: '🐒', label: 'Bandar' },
  { id: 'topper', emoji: '🤓', label: 'Topper' },
  { id: 'dj', emoji: '🕺', label: 'DJ' },
  { id: 'munna', emoji: '👶', label: 'Munna' },
  { id: 'panda', emoji: '🐼', label: 'Panda' },
];

export interface ReactionDef {
  id: string;
  emoji: string;
  label: string;
}

export const REACTIONS: ReactionDef[] = [
  { id: 'sus', emoji: '🤨', label: 'Shak hai!' },
  { id: 'cap', emoji: '🧢', label: 'Pakka Jhoot!' },
  { id: 'laugh', emoji: '😂', label: 'Haha!' },
  { id: 'shock', emoji: '😱', label: 'Oye!' },
  { id: 'fire', emoji: '🔥', label: 'Zabardast!' },
  { id: 'clap', emoji: '👏', label: 'Wah!' },
];

export const WINNER_TITLES: string[] = [
  'Sherlock Desi',
  'Sach ka Badshah',
  'Jhoota Pakarne Wala',
  'Mohalle ka CID',
  'Dimaag ka Topper',
  'Pakka Jasus',
];

export const LOSER_TITLES: string[] = [
  'Sab se Bara Shakki',
  'Bhola Badshah',
  'Khali Haath Chai Wala',
  'Kaan ka Kacha',
  'Aankh Band Detective',
  'Agli Baar Pakka',
];

export const JHOOTA_ESCAPED_LINES: string[] = [
  'Wah! Jhoota aaram se chai pee kar nikal gaya!',
  'Sab ko ghooma diya! Asli Oscar isko do!',
  'Masoom ko phansa diya — jhoota hans raha hai!',
];

export const JHOOTA_CAUGHT_LINES: string[] = [
  'Pakra gaya! Ab bol kya kehna hai?',
  'CID level detective ho tum sab!',
  'Chappal nikalne se pehle hi qabool kar liya!',
];

export const JHOOTA_STOLE_LINES: string[] = [
  'Haye Allah! Pakre jaane ke baad bhi jeet gaya!',
  'Yeh toh asli jadugar nikla — lafz pakar liya!',
  'Plot twist! Jhoota ne sabki baazi palat di!',
];

export const TIE_LINES: string[] = [
  'Vote tie ho gaye! Confusion mein jhoota bach nikla!',
  'Aadha mohalla idhar, aadha udhar — jhoota khush!',
];

export function pickCategoryAndWord(
  selection: CategorySelection,
  usedWords: Set<string>,
): { category: CategoryDef; word: string; decoys: string[] } {
  const cat =
    selection === 'mix'
      ? CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)]
      : CATEGORIES.find((c) => c.id === selection) ?? CATEGORIES[0];

  const available = cat.words.filter((w) => !usedWords.has(w));
  const pool = available.length > 0 ? available : cat.words;
  const word = pool[Math.floor(Math.random() * pool.length)];

  // Pick 7 unique decoy words from the same category for the Jhoota's steal guess
  const others = cat.words.filter((w) => w !== word);
  const shuffled = others.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }
  const decoys = shuffled.slice(0, 7);

  return { category: cat, word, decoys };
}

export function getCategoryById(id: string): CategoryDef {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}
