import { Rng } from './import/generate.ts';

/**
 * Fake data made in-house (T17.M21): a seeded generator, so the same seed always gives the same values. No dependency,
 * no network: the lists below are small on purpose, and image addresses point at the engine's own placeholder route.
 * It feeds `{{fake.*}}` in responses and "Generate N rows" for a table.
 */

const FIRST_EN = [
  'Ada',
  'Ben',
  'Chloe',
  'Dev',
  'Eli',
  'Fay',
  'Gus',
  'Hana',
  'Ivy',
  'Jon',
  'Kai',
  'Lena',
  'Max',
  'Nora',
  'Omar',
  'Pia',
  'Quinn',
  'Ravi',
  'Sara',
  'Theo',
  'Uma',
  'Vik',
  'Wren',
  'Yara',
  'Zane',
];
const LAST_EN = [
  'Rivera',
  'Okafor',
  'Lindqvist',
  'Haddad',
  'Moreau',
  'Tanaka',
  'Silva',
  'Novak',
  'Brandt',
  'Castillo',
  'Dubois',
  'Eriksen',
  'Fofana',
  'Grant',
  'Holm',
  'Ibarra',
  'Jovanovic',
  'Khan',
  'Larsen',
  'Meyer',
];
const FIRST_AR = [
  'أحمد',
  'محمد',
  'عمر',
  'يوسف',
  'خالد',
  'سلمى',
  'ليلى',
  'نور',
  'مريم',
  'هدى',
  'كريم',
  'رنا',
  'زياد',
  'منى',
  'طارق',
  'دينا',
];
const LAST_AR = [
  'الحداد',
  'المصري',
  'العلي',
  'الخطيب',
  'النجار',
  'السيد',
  'الشامي',
  'القاسم',
  'العمري',
  'البغدادي',
  'التميمي',
  'الفارس',
];
const STREETS = [
  'Maple',
  'Cedar',
  'Harbor',
  'Station',
  'Garden',
  'Mill',
  'Orchard',
  'River',
  'Summit',
  'Willow',
  'Market',
  'Lake',
];
const STREET_KINDS = ['Street', 'Avenue', 'Road', 'Lane', 'Boulevard', 'Way'];
const CITIES = [
  'Cairo',
  'Alexandria',
  'Dubai',
  'Riyadh',
  'Amman',
  'Beirut',
  'Casablanca',
  'Tunis',
  'Lisbon',
  'Oslo',
  'Toronto',
  'Osaka',
  'Lima',
  'Nairobi',
  'Hamburg',
  'Austin',
];
const LOREM = [
  'lorem',
  'ipsum',
  'dolor',
  'sit',
  'amet',
  'consectetur',
  'adipiscing',
  'elit',
  'sed',
  'do',
  'eiusmod',
  'tempor',
  'incididunt',
  'ut',
  'labore',
  'et',
  'dolore',
  'magna',
  'aliqua',
  'enim',
  'ad',
  'minim',
  'veniam',
  'quis',
  'nostrud',
  'exercitation',
  'ullamco',
  'laboris',
  'nisi',
  'aliquip',
  'ex',
  'ea',
  'commodo',
  'consequat',
  'duis',
  'aute',
  'irure',
  'in',
  'reprehenderit',
  'voluptate',
  'velit',
  'esse',
  'cillum',
  'fugiat',
  'nulla',
  'pariatur',
  'excepteur',
  'sint',
  'occaecat',
  'cupidatat',
  'non',
  'proident',
];
const DOMAINS = ['example.com', 'example.org', 'example.net'];

const DAY = 86_400_000;

/** The values `fake.ts` can make, by the name used in `{{fake.<name>}}`. */
export const FAKE_HELPERS = [
  'name',
  'firstName',
  'lastName',
  'nameAr',
  'email',
  'phone',
  'street',
  'city',
  'address',
  'image',
  'avatar',
  'word',
  'words',
  'sentence',
  'paragraph',
  'pastDate',
  'futureDate',
  'uuid',
  'boolean',
  'number',
] as const;
export type FakeHelper = (typeof FAKE_HELPERS)[number];

export interface FakeOptions {
  /** Where "now" is for `pastDate` and `futureDate`. Defaults to the real clock. */
  now?: () => Date;
  /** The address start of image URLs, such as `http://192.168.1.4:8443`. Empty gives a path only. */
  origin?: string;
  /** The public prefix of a team-server mount, put before `/__placeholder`. */
  prefix?: string;
}

const capital = (text: string): string => text.replace(/^./, (first) => first.toUpperCase());
const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

export class Fake {
  private readonly rng: Rng;
  private readonly now: () => Date;
  private readonly origin: string;
  private readonly prefix: string;

  /** A string or number seed; the same seed gives the same sequence. Pass an existing `Rng` to share its stream. */
  constructor(seed: string | number | Rng, options: FakeOptions = {}) {
    this.rng = seed instanceof Rng ? seed : new Rng(String(seed));
    this.now = options.now ?? (() => new Date());
    this.origin = options.origin ?? '';
    this.prefix = options.prefix ?? '';
  }

  firstName(): string {
    return this.rng.pick(FIRST_EN);
  }

  lastName(): string {
    return this.rng.pick(LAST_EN);
  }

  name(): string {
    return `${this.firstName()} ${this.lastName()}`;
  }

  /** An Arabic full name (first name and family name, in Arabic script). */
  nameAr(): string {
    return `${this.rng.pick(FIRST_AR)} ${this.rng.pick(LAST_AR)}`;
  }

  email(): string {
    return `${slug(this.firstName())}.${slug(this.lastName())}${String(this.rng.int(1, 99))}@${this.rng.pick(DOMAINS)}`;
  }

  /** `+<country> <area> <number>`, E.164-shaped, always made-up. */
  phone(): string {
    const country = this.rng.pick(['20', '44', '49', '966', '971', '1']);
    return `+${country}${String(this.rng.int(100, 999))}${String(this.rng.int(1_000_000, 9_999_999))}`;
  }

  street(): string {
    return `${String(this.rng.int(1, 999))} ${this.rng.pick(STREETS)} ${this.rng.pick(STREET_KINDS)}`;
  }

  city(): string {
    return this.rng.pick(CITIES);
  }

  address(): string {
    return `${this.street()}, ${this.city()}`;
  }

  /** An address of the engine's own placeholder route (`/__placeholder/<w>x<h>.svg`): a picture needs no outside host. */
  image(width = 400, height = 300): string {
    const w = Math.min(Math.max(Math.trunc(width), 16), 2000);
    const h = Math.min(Math.max(Math.trunc(height), 16), 2000);
    return `${this.origin}${this.prefix}/__placeholder/${String(w)}x${String(h)}.svg?c=${this.rng.hex(6)}`;
  }

  avatar(): string {
    return this.image(128, 128);
  }

  word(): string {
    return this.rng.pick(LOREM);
  }

  words(count = 3): string {
    return Array.from({ length: Math.min(Math.max(Math.trunc(count), 1), 200) }, () =>
      this.word(),
    ).join(' ');
  }

  sentence(): string {
    return `${capital(this.words(this.rng.int(5, 10)))}.`;
  }

  paragraph(): string {
    return Array.from({ length: this.rng.int(3, 5) }, () => this.sentence()).join(' ');
  }

  /** An ISO date-time up to a year before now. */
  pastDate(): string {
    return new Date(this.now().getTime() - this.rng.int(1, 365 * 24 * 60) * 60_000).toISOString();
  }

  /** An ISO date-time up to a year after now. */
  futureDate(): string {
    return new Date(this.now().getTime() + this.rng.int(1, 365 * 24 * 60) * 60_000).toISOString();
  }

  /** A date (no time) between 18 and 80 years ago. */
  birthDate(): string {
    return new Date(this.now().getTime() - this.rng.int(18 * 365, 80 * 365) * DAY)
      .toISOString()
      .slice(0, 10);
  }

  uuid(): string {
    return `${this.rng.hex(8)}-${this.rng.hex(4)}-4${this.rng.hex(3)}-${this.rng.pick(['8', '9', 'a', 'b'])}${this.rng.hex(3)}-${this.rng.hex(12)}`;
  }

  boolean(): boolean {
    return this.rng.next() < 0.5;
  }

  /** A whole number from `min` to `max`, both included (swapped when given the wrong way round). */
  number(min = 0, max = 100): number {
    return this.rng.int(Math.min(min, max), Math.max(min, max));
  }

  /** The value of `{{fake.<helper>}}`, or `undefined` for an unknown name. `args` are the optional integers after it. */
  helper(name: string, args: readonly number[] = []): string | number | boolean | undefined {
    switch (name) {
      case 'name':
        return this.name();
      case 'firstName':
        return this.firstName();
      case 'lastName':
        return this.lastName();
      case 'nameAr':
        return this.nameAr();
      case 'email':
        return this.email();
      case 'phone':
        return this.phone();
      case 'street':
        return this.street();
      case 'city':
        return this.city();
      case 'address':
        return this.address();
      case 'image':
        return this.image(args[0], args[1]);
      case 'avatar':
        return this.avatar();
      case 'word':
        return this.word();
      case 'words':
        return this.words(args[0]);
      case 'sentence':
        return this.sentence();
      case 'paragraph':
        return this.paragraph();
      case 'pastDate':
        return this.pastDate();
      case 'futureDate':
        return this.futureDate();
      case 'uuid':
        return this.uuid();
      case 'boolean':
        return this.boolean();
      case 'number':
        return this.number(args[0], args[1]);
      default:
        return undefined;
    }
  }
}

/** A plain SVG picture for `/__placeholder/<w>x<h>.svg`: a tinted rectangle with its size, never any outside file. */
export function placeholderSvg(width: number, height: number, colour: string): string {
  const hue = Number.parseInt(colour.slice(0, 6).padEnd(6, '0'), 16) % 360;
  const label = `${String(width)} × ${String(height)}`;
  const size = Math.max(12, Math.round(Math.min(width, height) / 8));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}"><rect width="100%" height="100%" fill="hsl(${String(Number.isFinite(hue) ? hue : 200)} 35% 82%)"/><text x="50%" y="50%" font-family="sans-serif" font-size="${String(size)}" fill="hsl(${String(Number.isFinite(hue) ? hue : 200)} 25% 30%)" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`;
}
