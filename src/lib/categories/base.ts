// Built-in categories, keywords and colours, ported 1:1 from the old index.html (~3171-3310):
// `KEYWORDS`, `KEYWORD_PRIORITY`, `BASE_CATEGORIES`, `CAT_COLORS`, `CUSTOM_COLORS`.
// If an entry matches more than one category, the first match in KEYWORD_PRIORITY wins.
// Anything with no match goes to "food".
import { C } from '../../design/jsPalette';

export const BASE_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  gudlax: ['gudlax', 'syrup'],
  fibre: ['sunfiber', 'trulo', 'isabgol', 'psyllium', 'chia', 'lactifiber'],
  stool: ['stool', 'toilet', 'motion', 'potty', 'round'],
  medicines: [
    'iron',
    'elwin',
    'escot',
    'tablet',
    'tab',
    'ointment',
    'cream',
    'vitamin',
    'tetrafol',
    'ace blend',
    'probiotic',
    'vsl',
  ],
  water: ['water', 'ml of water', 'glass', 'bottle', 'sip', 'litre'],
  symptoms: ['ulcer', 'tongue', 'acne', 'gas', 'bloating', 'itch', 'pain', 'burn', 'blood', 'headache', 'dry throat'],
  sleep: ['sleep', 'slept', 'woke', 'wake'],
  weight: ['kg', 'weight'],
  food: [
    'breakfast',
    'lunch',
    'dinner',
    'snack',
    'idli',
    'dosa',
    'rice',
    'dal',
    'roti',
    'chapati',
    'sabzi',
    'sambar',
    'poha',
    'upma',
    'fruit',
    'apple',
    'banana',
    'guava',
    'curd',
    'milk',
    'ice cream',
  ],
};

export const BASE_PRIORITY: readonly string[] = [
  'gudlax',
  'fibre',
  'stool',
  'medicines',
  'water',
  'symptoms',
  'sleep',
  'weight',
  'food',
];

export interface BaseCategory {
  id: string;
  name: string;
  copyLabel: string;
  hint: string;
}

export const BASE_CATEGORIES: readonly BaseCategory[] = [
  { id: 'water', name: 'Water', copyLabel: 'WATER', hint: 'ml and time' },
  { id: 'food', name: 'Food', copyLabel: 'FOOD', hint: 'breakfast / lunch / snack / dinner' },
  { id: 'fibre', name: 'Fibre', copyLabel: 'FIBRE', hint: 'fibre supplements, chia, psyllium' },
  { id: 'gudlax', name: 'Gudlax', copyLabel: 'GUDLAX', hint: 'ml and time' },
  { id: 'stool', name: 'Stool', copyLabel: 'STOOL', hint: 'time, softness, pain, blood yes/no' },
  { id: 'medicines', name: 'Medicines / supplements', copyLabel: 'MEDICINES', hint: 'vitamins, tablets, supplements' },
  { id: 'symptoms', name: 'Symptoms', copyLabel: 'SYMPTOMS', hint: 'headache, gas, itch, pain, anything off' },
  { id: 'sleep', name: 'Sleep', copyLabel: 'SLEEP', hint: 'sleep time, wake time' },
  { id: 'weight', name: 'Weight', copyLabel: 'WEIGHT', hint: '' },
  { id: 'notes', name: 'Notes', copyLabel: 'NOTES', hint: 'anything else' },
];

/** Colours of the built-in categories (old CAT_COLORS; the screens use the CSS tokens, these are for logic/exports). */
export const BASE_CAT_COLORS: Readonly<Record<string, string>> = {
  water: C.c_4f8ea8,
  food: C.c_b99470,
  fibre: C.c_609966,
  gudlax: C.c_8a7bb5,
  stool: C.c_8a6a4a,
  medicines: C.c_c0707f,
  symptoms: C.c_c4584c,
  sleep: C.c_5a76b8,
  weight: C.c_4f8ea8,
  notes: C.c_5f6f52,
};

/** Colours given to your own categories, in order (old CUSTOM_COLORS). */
export const CUSTOM_COLORS: readonly string[] = [
  C.c_e07a5f,
  C.c_3d8fa6,
  C.c_81b29a,
  C.c_f2cc8f,
  C.c_9b7ede,
  C.c_d4829b,
  C.c_6d8f4e,
  C.c_c28a3a,
];

/** Colour of a custom category with no colour, and of an unknown category. */
export const FALLBACK_CAT_COLOR = C.c_b4c2c0;

/** Most custom categories you can have (old category_add check). */
export const MAX_CUSTOM_CATEGORIES = 12;
