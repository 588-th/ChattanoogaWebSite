export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface ScheduleDay {
  key: DayKey;
  short: string;
  full: string;
  noClasses?: boolean;
}

export interface ScheduleSlot {
  title: string;
  level: string;
  teacher?: string;
  rowSpan?: number;
  isParty?: boolean;
  timeRange?: string;
}

export interface DirectionTeacher {
  name: string;
  role: string;
  bio: string;
  photo: string;
  photoPosition: string;
}

export interface DirectionInfo {
  id: string;
  name: string;
  startDate: string;
  description: string;
  teacher: DirectionTeacher;
}

export interface PricingOptionInfo {
  id: string;
  title: string;
  priceRub: number;
  priceFormatted: string;
  unit: string;
  highlight: string;
  description: string;
  isHighlighted: boolean;
}

export interface VenueInfo {
  id: string;
  address: string;
  studio: string;
  days: string;
  scheduleSummary: string;
}

export interface ClubEventInfo {
  id: string;
  scale: 'Регулярное событие' | 'Крупное событие';
  cadence: string;
  title: string;
  description: string;
  image: string;
  imageFit: 'cover' | 'contain';
  imagePosition: string;
}

export interface GalleryItemInfo {
  id: string;
  src: string;
  alt: string;
  caption: string;
  kind: 'Фотография клуба' | 'Фирменная иллюстрация';
  aspect: 'wide' | 'square';
}

export interface FaqItemInfo {
  id: string;
  question: string;
  answer: string;
}

export const CLUB_INFO = {
  name: 'Chattanooga Swing Dance Club',
  shortName: 'Chattanooga',
  city: 'Пермь',
  entryPhrase: 'Старт с нового набора',
  partnerPhrase: 'Своя пара не требуется, можно прийти как в соло, так и с парой',
  vkUrl: 'https://vk.ru/chattanoogadanceclub',
  telegramUrl: 'https://t.me/+b6EnRk9-3QE5YjU6',
  instagramUrl: 'https://www.instagram.com/chattanooga_dance_club?gwpx=cml2bWl3dGQ0a2l6',
  logo: '/assets/LogoWhite.svg',
  heroImage: '/assets/aistudio/Photo3_a0d8df2f.jpg',
  heroImages: [
    '/assets/aistudio/Photo3_a0d8df2f.jpg',
    '/assets/aistudio/DOHGkaFQ3n03pO5vzF0Wpqrhi8BafD0ZrkG5o05AIS0KlaAGNEGsVi182WzZzM9_IEIOOJoae4_4qs4_MZxoBKvUUZcsVw_d9726f9d.jpg',
    '/assets/aistudio/tB5rZKgkblWnyXbagyomuKtWe-NYtZIKYn0gbV_T3tpkjmhrZPDrrGBlwf-vI5mTSAd2URj9rPQxIVJ95yvWqosp_1b9c6a38.jpg',
  ],
} as const;

export const DIRECTIONS: DirectionInfo[] = [
  {
    id: 'lindy-hop',
    name: 'Линди-хоп',
    startDate: '10 марта',
    description:
      'Базовый парный свинговый танец. Строится на сочетании 6- и 8-счётных фигур, мягкого пружинящего шага (баунса) и свободных переходов между открытой и закрытой позицией. Танцуется в широком диапазоне темпов — от медленного до быстрого джаза — и даёт универсальную основу для остальных направлений.',
    teacher: {
      name: 'Евгений Кобзев',
      role: 'Ведёт группы Линди-хопа',
      bio: 'Объясняет базовый ритм, структуру ведения и взаимодействия в паре с нуля. Делает акцент на понятной механике движения и комфорте обоих партнёров.',
      photo: '/assets/aistudio/TeacherEvgeni_69b4224d.jpg',
      photoPosition: 'object-top',
    },
  },
  {
    id: 'balboa',
    name: 'Бальбоа',
    startDate: '',
    description:
      'Парный танец в близкой закрытой позиции с небольшой амплитудой шага и точной передачей импульса через корпус. Удобен для плотного танцпола на быстром в среднем темпе. Включает Pure Bal (целиком в близкой позиции) и Bal-Swing (с раскрытиями и поворотами).',
    teacher: {
      name: 'Анна Островская',
      role: 'Ведёт группы Бальбоа',
      bio: 'Ставит мягкую близкую позицию, работу корпуса и точный перенос веса. Помогает освоить технику так, чтобы спокойно и без суеты танцевать под быстрый джаз.',
      photo: '/assets/aistudio/TeacherAnna_7e5c7aff.jpg',
      photoPosition: 'object-top',
    },
  },
  {
    id: 'shag',
    name: 'Шэг',
    startDate: '',
    description:
      'Быстрый и ритмичный парный танец в компактной закрытой позиции с акцентом на работу ног: двойные и одинарные шаги, кики, слайды и ритмические вариации. Лучше всего подходит под бодрый темповый джаз и диксиленд.',
    teacher: {
      name: 'Полина Орестова',
      role: 'Ведёт группы Шэга',
      bio: 'Подробно разбирает базовую работу стоп, смену ритмов и координацию на скорости. Помогает выстроить чёткий шаг и свободно комбинировать вариации под музыку.',
      photo: '/assets/aistudio/TeacherPolina_dcd782a3.jpg',
      photoPosition: 'object-top',
    },
  },
];

export const SCHEDULE_DAYS: ScheduleDay[] = [
  { key: 'mon', short: 'Пн', full: 'Понедельник' },
  { key: 'tue', short: 'Вт', full: 'Вторник', noClasses: true },
  { key: 'wed', short: 'Ср', full: 'Среда' },
  { key: 'thu', short: 'Чт', full: 'Четверг' },
  { key: 'fri', short: 'Пт', full: 'Пятница', noClasses: true },
  { key: 'sat', short: 'Сб', full: 'Суббота' },
  { key: 'sun', short: 'Вс', full: 'Воскресенье' },
];

export const SCHEDULE_HOURS = [
  { hour: '18:00', rangeLabel: '18:00–19:00' },
  { hour: '19:00', rangeLabel: '19:00–20:00' },
  { hour: '20:00', rangeLabel: '20:00–21:00' },
  { hour: '21:00', rangeLabel: '21:00–22:00' },
  { hour: '22:00', rangeLabel: '22:00–23:00' },
] as const;

export const SCHEDULE_GRID: Record<
  (typeof SCHEDULE_HOURS)[number]['hour'],
  Partial<Record<DayKey, ScheduleSlot | 'spanned'>>
> = {
  '18:00': {
    sun: { title: 'Шэг', level: 'все уровни', teacher: 'Полина Орестова' },
  },
  '19:00': {
    sun: { title: 'Линди-хоп', level: 'начинающие', teacher: 'Евгений Кобзев' },
  },
  '20:00': {
    mon: { title: 'Бальбоа', level: 'начинающие', teacher: 'Анна Островская' },
    wed: { title: 'Линди-хоп', level: 'начинающие', teacher: 'Евгений Кобзев' },
    thu: { title: 'Бальбоа', level: 'продолжающие', teacher: 'Анна Островская' },
    sat: {
      title: 'Вечеринка',
      level: 'раз в 2–3 недели',
      rowSpan: 3,
      isParty: true,
      timeRange: '20:00–23:00',
    },
    sun: { title: 'Линди-хоп', level: 'продолжающие', teacher: 'Евгений Кобзев' },
  },
  '21:00': {
    mon: { title: 'Шэг', level: 'начинающие', teacher: 'Полина Орестова' },
    wed: { title: 'Линди-хоп', level: 'продолжающие', teacher: 'Евгений Кобзев' },
    thu: { title: 'Шэг', level: 'продолжающие', teacher: 'Полина Орестова' },
    sat: 'spanned',
  },
  '22:00': {
    sat: 'spanned',
  },
};

export const PRICING_OPTIONS: PricingOptionInfo[] = [];

export const VENUES: VenueInfo[] = [
  {
    id: 'okulova',
    address: 'ул. Окулова, 75 к1',
    studio: 'Сальс актив',
    days: 'Среда · Суббота',
    scheduleSummary: 'Линди-хоп по средам и субботние вечеринки',
  },
  {
    id: 'kuibysheva',
    address: 'ул. Куйбышева, 52',
    studio: 'Студия VivaTango',
    days: 'Воскресенье',
    scheduleSummary: 'Линди-хоп и Шэг по воскресеньям',
  },
  {
    id: 'chernyshevskogo',
    address: 'ул. Чернышевского, 19А/1',
    studio: '',
    days: 'Понедельник · Четверг',
    scheduleSummary: 'Бальбоа и Шэг по понедельникам и четвергам',
  },
];

export const CLUB_EVENTS: ClubEventInfo[] = [
  {
    id: 'party',
    scale: 'Регулярное событие',
    cadence: 'Раз в 2–3 недели · суббота',
    title: 'Клубная вечеринка',
    description:
      'Тёплый субботний вечер с диджеями клуба, свинговой музыкой и свободным танцполом. Отличный повод потанцевать в удовольствие и познакомиться со всеми группами.',
    image: '/assets/aistudio/Photo2_23a8eca3.jpg',
    imageFit: 'cover',
    imagePosition: 'object-center',
  },
  {
    id: 'open-air',
    scale: 'Регулярное событие',
    cadence: 'Тёплый сезон · Пермь',
    title: 'Летние опен-эйры',
    description:
      'Выходим танцевать под открытым небом — на городские набережные, площади и в парки. Тёплый ветер, переносная колонка и живой городской джаз.',
    image: '/assets/aistudio/Photo1_ee37466c.jpg',
    imageFit: 'cover',
    imagePosition: 'object-center',
  },
  {
    id: 'birthday-fest',
    scale: 'Крупное событие',
    cadence: 'Ежегодный фестиваль',
    title: 'Фестиваль «День рождения клуба»',
    description:
      'Главный праздник Chattanooga с приглашёнными преподавателями, мастер-классами, живым джазом и гостями из соседних городов. Танцуем все выходные.',
    image: '/assets/aistudio/DesignArt1_26063b30.jpg',
    imageFit: 'contain',
    imagePosition: 'object-center',
  },
  {
    id: 'jazz-square',
    scale: 'Крупное событие',
    cadence: 'Большой уикенд',
    title: '«Джазовый квадрат»',
    description:
      'Яркое свинговое событие с насыщенной программой, дружескими соревнованиями и большими вечерними танцами. Место встречи танцоров со всего региона.',
    image: '/assets/aistudio/FrsignArt3_1164a260.jpg',
    imageFit: 'contain',
    imagePosition: 'object-center',
  },
];

export const GALLERY_ITEMS: GalleryItemInfo[] = [
  {
    id: 'photo-group',
    src: '/assets/aistudio/Photo1_ee37466c.jpg',
    alt: 'Общая фотография участников клуба Chattanooga Swing Dance Club',
    caption: '',
    kind: 'Фотография клуба',
    aspect: 'wide',
  },
  {
    id: 'photo-floor',
    src: '/assets/aistudio/Photo2_23a8eca3.jpg',
    alt: 'Танцующие пары на вечерней клубной вечеринке',
    caption: '',
    kind: 'Фотография клуба',
    aspect: 'wide',
  },
  {
    id: 'photo-pair',
    src: '/assets/aistudio/Photo3_a0d8df2f.jpg',
    alt: 'Пара танцует свинг на вечеринке клуба',
    caption: '',
    kind: 'Фотография клуба',
    aspect: 'wide',
  },
  {
    id: 'photo-class',
    src: '/assets/aistudio/Photo4_c00d8925.jpg',
    alt: 'Занятие по свинговым танцам в зале',
    caption: '',
    kind: 'Фотография клуба',
    aspect: 'wide',
  },
  {
    id: 'art-18',
    src: '/assets/aistudio/DesignArt1_26063b30.jpg',
    alt: 'Фирменная иллюстрация Chattanooga Swing Dance Club к 18-летию',
    caption: '',
    kind: 'Фирменная иллюстрация',
    aspect: 'square',
  },
  {
    id: 'art-perm',
    src: '/assets/aistudio/DesignArt2_5f22f4e7.jpg',
    alt: 'Фирменная иллюстрация клуба с силуэтами Перми',
    caption: '',
    kind: 'Фирменная иллюстрация',
    aspect: 'square',
  },
  {
    id: 'art-fest',
    src: '/assets/aistudio/FrsignArt3_1164a260.jpg',
    alt: 'Фирменная иллюстрация клуба для гостей фестиваля',
    caption: '',
    kind: 'Фирменная иллюстрация',
    aspect: 'square',
  },
];

export const FAQ_ITEMS: FaqItemInfo[] = [
  {
    id: 'no-partner',
    question: 'Нужна ли своя пара, чтобы прийти в клуб?',
    answer:
      'Нет, своя пара не требуется — можно прийти как в соло, так и с парой. На наших встречах мы постоянно меняемся партнёрами: так и освоиться проще, и за один вечер успеваешь познакомиться со всей компанией.',
  },
  {
    id: 'no-experience',
    question: 'Я никогда раньше не танцевал — получится ли влиться?',
    answer:
      'Да, большинство ребят приходят к нам без какого-либо танцевального опыта. Каждый новый набор начинается с базового ритма и простых шагов в комфортном темпе.',
  },
  {
    id: 'clothes-shoes',
    question: 'В чём приходить и какая обувь подойдёт?',
    answer:
      'Удобная повседневная одежда, в которой легко двигаться, и сменная обувь на не слишком цепкой подошве — подойдут классические туфли, лёгкие кроссовки или мягкие туфли без высокого каблука.',
  },
  {
    id: 'which-dance',
    question: 'С чего лучше начать: Линди-хоп, Бальбоа или Шэг?',
    answer:
      'Линди-хоп — самая универсальная база под любой темп джаза. Бальбоа подойдёт тем, кому нравится компактный танец в близкой позиции под быструю музыку, а Шэг — любителям динамичной и ритмичной работы ног. Можно попробовать одно направление или совмещать несколько.',
  },
  {
    id: 'venues-news',
    question: 'Где мы собираемся и как следить за новостями?',
    answer:
      'У клуба нет одного постоянного зала — мы встречаемся в трёх залах в центре Перми. Точные адреса, анонсы новых наборов, вечеринок и переносы публикуем в наших группах ВКонтакте и Telegram.',
  },
];

export function getNextIndex(current: number, length: number): number {
  if (length <= 0) return 0;
  return (current + 1) % length;
}

export function getPrevIndex(current: number, length: number): number {
  if (length <= 0) return 0;
  return (current - 1 + length) % length;
}

export function computeCarouselScrollTarget(
  currentScrollLeft: number,
  step: number,
  direction: 'prev' | 'next',
  maxScroll: number,
): number {
  const safeMax = Math.max(0, maxScroll);
  const delta = direction === 'next' ? step : -step;
  const target = currentScrollLeft + delta;
  if (target <= 0) return 0;
  if (target >= safeMax) return safeMax;
  return target;
}

export function toggleFaqItem(currentOpenId: string | null, clickedId: string): string | null {
  return currentOpenId === clickedId ? null : clickedId;
}
