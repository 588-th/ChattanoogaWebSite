import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLUB_EVENTS,
  CLUB_INFO,
  computeCarouselScrollTarget,
  DIRECTIONS,
  FAQ_ITEMS,
  GALLERY_ITEMS,
  getNextIndex,
  getPrevIndex,
  PRICING_OPTIONS,
  SCHEDULE_DAYS,
  SCHEDULE_GRID,
  SCHEDULE_HOURS,
  toggleFaqItem,
  VENUES,
} from './clubData.ts';
import { DEFAULT_SITE_CONFIG } from './cmsSchema.ts';

test('DIRECTIONS defines exact 3 swing styles with paired teachers, concrete traits, and no historical background or blues', () => {
  assert.equal(DIRECTIONS.length, 3);

  const byId = new Map(DIRECTIONS.map((d) => [d.id, d]));
  assert.equal(byId.get('lindy-hop')?.teacher.name, 'Евгений Кобзев');
  assert.equal(byId.get('balboa')?.teacher.name, 'Анна Островская');
  assert.equal(byId.get('shag')?.teacher.name, 'Полина Орестова');

  const allText = DIRECTIONS.map((d) => `${d.name} ${d.description} ${d.teacher.bio}`).join(' ');
  assert.equal(/блюз|blues/i.test(allText), false);
  assert.equal(/1920|1930|гарлем|калифорни/i.test(allText), false);
});

test('club copy excludes commercial pricing, forbidden phrases, and keeps gallery captions empty', () => {
  assert.equal(PRICING_OPTIONS.length, 0);
  assert.ok(GALLERY_ITEMS.length === 7);
  assert.ok(GALLERY_ITEMS.every((g) => g.caption === ''));

  const combinedCopy = [
    DEFAULT_SITE_CONFIG.heroEyebrow,
    DEFAULT_SITE_CONFIG.heroDescription,
    DEFAULT_SITE_CONFIG.intakeDescription,
    DEFAULT_SITE_CONFIG.scheduleDescription,
    DEFAULT_SITE_CONFIG.venuesDescription,
    DEFAULT_SITE_CONFIG.eventsDescription,
    DEFAULT_SITE_CONFIG.galleryDescription,
    DEFAULT_SITE_CONFIG.faqDescription,
    DEFAULT_SITE_CONFIG.footerDescription,
    ...FAQ_ITEMS.map((f) => `${f.question} ${f.answer}`),
  ].join(' ');

  assert.equal(/дружн\w* клуб по интересам/i.test(combinedCopy), false);
  assert.equal(/просто заглядывайте на первую встречу/i.test(combinedCopy), false);
  assert.equal(/абонемент|стоимость|руб/i.test(combinedCopy), false);
});

test('VENUES contains all 3 Perm venues with exact studio names and day mappings', () => {
  assert.equal(VENUES.length, 3);
  assert.equal(VENUES[0].address, 'ул. Окулова, 75 к1');
  assert.equal(VENUES[0].studio, 'Сальс актив');
  assert.equal(VENUES[1].address, 'ул. Куйбышева, 52');
  assert.equal(VENUES[1].studio, 'Студия VivaTango');
  assert.equal(VENUES[2].address, 'ул. Чернышевского, 19А/1');
  assert.equal(VENUES[2].studio, '');
});

test('CLUB_INFO preserves entry/partner phrases and exact social links', () => {
  assert.equal(CLUB_INFO.entryPhrase, 'Старт с нового набора');
  assert.equal(
    CLUB_INFO.partnerPhrase,
    'Своя пара не требуется, можно прийти как в соло, так и с парой',
  );
  assert.equal(CLUB_INFO.vkUrl, 'https://vk.ru/chattanoogadanceclub');
  assert.equal(CLUB_INFO.telegramUrl, 'https://t.me/+b6EnRk9-3QE5YjU6');
  assert.equal(
    CLUB_INFO.instagramUrl,
    'https://www.instagram.com/chattanooga_dance_club?gwpx=cml2bWl3dGQ0a2l6',
  );
  const byId = new Map(DIRECTIONS.map((d) => [d.id, d]));
  assert.equal(byId.get('lindy-hop')?.startDate, '10 марта');
  assert.equal(byId.get('balboa')?.startDate, '');
  assert.equal(byId.get('shag')?.startDate, '');
});

test('SCHEDULE_GRID covers Mon–Sun and 18:00–23:00 with expected teachers and Saturday party', () => {
  assert.equal(SCHEDULE_DAYS.length, 7);
  assert.equal(SCHEDULE_HOURS.length, 5);
  assert.equal(SCHEDULE_HOURS[0].hour, '18:00');
  assert.equal(SCHEDULE_HOURS[4].rangeLabel, '22:00–23:00');

  const satParty = SCHEDULE_GRID['20:00'].sat;
  assert.ok(satParty && satParty !== 'spanned');
  assert.equal(satParty.isParty, true);
  assert.equal(satParty.rowSpan, 3);
  assert.equal(SCHEDULE_GRID['21:00'].sat, 'spanned');
  assert.equal(SCHEDULE_GRID['22:00'].sat, 'spanned');
});

test('CLUB_EVENTS includes both regular and major events', () => {
  assert.equal(CLUB_EVENTS.length, 4);
  assert.ok(CLUB_EVENTS.some((e) => e.scale === 'Регулярное событие'));
  assert.ok(CLUB_EVENTS.some((e) => e.scale === 'Крупное событие'));
});

test('getNextIndex and getPrevIndex wrap around safely', () => {
  assert.equal(getNextIndex(0, 5), 1);
  assert.equal(getNextIndex(4, 5), 0);
  assert.equal(getNextIndex(0, 0), 0);

  assert.equal(getPrevIndex(0, 5), 4);
  assert.equal(getPrevIndex(2, 5), 1);
  assert.equal(getPrevIndex(0, 0), 0);
});

test('computeCarouselScrollTarget clamps cleanly within bounds', () => {
  assert.equal(computeCarouselScrollTarget(0, 320, 'prev', 900), 0);
  assert.equal(computeCarouselScrollTarget(0, 320, 'next', 900), 320);
  assert.equal(computeCarouselScrollTarget(700, 320, 'next', 900), 900);
  assert.equal(computeCarouselScrollTarget(200, 320, 'prev', 900), 0);
});

test('FAQ_ITEMS excludes pricing and toggleFaqItem opens/closes items cleanly', () => {
  assert.equal(FAQ_ITEMS.length, 5);
  assert.equal(toggleFaqItem(null, 'no-partner'), 'no-partner');
  assert.equal(toggleFaqItem('no-partner', 'no-partner'), null);
  assert.equal(toggleFaqItem('no-partner', 'clothes-shoes'), 'clothes-shoes');
});
