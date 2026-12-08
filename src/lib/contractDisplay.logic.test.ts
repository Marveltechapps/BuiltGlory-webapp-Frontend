import assert from 'node:assert/strict';
import test from 'node:test';
import { BYTES } from './catalog';
import { advisorInitials, advisorName, advisorRating, advisorTel } from './advisor';
import { mergeBytes, organicCopy, type BytesPanelContent, type CopyRow } from './organicContent';
import { acquisitionStageLabel, listingFloor, listingStatusLabel } from './listing';
import { activeOffer, currentPrice, isVerified, offerPrice, propertyRating } from './property';
import type { Property } from '../types/property';
import type { SellRequest } from '../types/sellRequest';

const prop = (over: Partial<Property>): Property => ({ _id: 'p1', referenceId: 'R1', title: 'Home', type: 'apartment', status: 'available', price: 100, ...over });

test('verified badge follows the verification flag, not the listing status', () => {
  assert.equal(isVerified(prop({ status: 'available' })), false);
  assert.equal(isVerified(prop({ isVerified: true })), true);
  assert.equal(isVerified(prop({ verification: { isVerified: true } })), true);
});

test('listing rating reads the { average, count } object', () => {
  assert.equal(propertyRating(prop({ rating: { count: 0 } })), null);
  assert.equal(propertyRating(prop({ rating: { average: 4.46, count: 12 } })), '4.5 (12)');
  assert.equal(propertyRating(prop({})), null);
});

test('offers show only while live', () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  assert.equal(activeOffer(prop({ offer: null }), now), null);
  assert.equal(activeOffer(prop({ offer: { label: '' } }), now), null);
  assert.equal(activeOffer(prop({ offer: { label: 'Festive', expiresAt: '2026-12-06T00:00:00Z' } }), now), null);
  assert.equal(activeOffer(prop({ offer: { label: 'Festive', expiresAt: '2026-12-09T00:00:00Z' } }), now)?.label, 'Festive');
});

test('the offer price counts only when live and below the list price', () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  assert.equal(offerPrice(prop({ offer: { label: 'Festive', price: 90 } }), now), 90);
  assert.equal(offerPrice(prop({ offer: { label: 'Festive', price: 100 } }), now), null);
  assert.equal(offerPrice(prop({ offer: { label: 'Festive' } }), now), null);
  assert.equal(offerPrice(prop({ offer: { label: 'Festive', price: 90, expiresAt: '2026-12-06T00:00:00Z' } }), now), null);
  assert.equal(currentPrice(prop({ offer: { label: 'Festive', price: 90 } })), 90);
  assert.equal(currentPrice(prop({})), 100);
});

test('sellers see words, not raw status codes', () => {
  assert.equal(listingStatusLabel('active'), 'Live');
  assert.equal(listingStatusLabel('changes_requested'), 'Changes requested');
  assert.equal(listingStatusLabel('brand_new_state'), 'Brand new state');
  assert.equal(acquisitionStageLabel('token_to_seller'), 'Token payment');
});

test('floor reads as an ordinal', () => {
  const at = (floor: string | number, totalFloors?: number) => listingFloor({ specifications: { floor, totalFloors } } as SellRequest);
  assert.equal(at('7', 12), '7th of 12');
  assert.equal(at(1), '1st');
  assert.equal(at(11, 20), '11th of 20');
  assert.equal(at(22, 30), '22nd of 30');
  assert.equal(at('Ground', 2), 'Ground of 2');
});

test('advisor card falls back cleanly when nothing is assigned', () => {
  assert.equal(advisorName(null), null);
  assert.equal(advisorInitials(null), 'B');
  assert.equal(advisorTel({ name: 'A', phone: '+91 98765 43210', rating: null }), 'tel:+919876543210');
  assert.equal(advisorTel({ name: 'A', phone: '9876543210', rating: null }), 'tel:+919876543210');
  assert.equal(advisorTel({ name: 'A', phone: '123', rating: null }), null);
  assert.equal(advisorRating({ name: 'Priya Nair', phone: null, rating: 4.62, ratingCount: 12 }), '4.6★ (12)');
  assert.equal(advisorRating({ name: 'Priya Nair', phone: null, rating: null }), null);
  assert.equal(advisorInitials({ name: 'Priya Nair', phone: null, rating: null }), 'PN');
});

const DESIGN_ROWS: CopyRow[] = [['leaf', 'Design A', 'a'], ['sun', 'Design B', 'b']];
const DESIGN = {
  badge: 'Live Organic', primaryLabel: 'Explore', secondaryLabel: 'Contact',
  whyTitle: 'Why', whyText: 'Because', why: DESIGN_ROWS,
  wellnessTitle: 'Wellness', wellnessText: 'Calm', wellness: DESIGN_ROWS,
  closingTitle: 'Build', closingText: 'Plan', closingPrimary: 'Talk', closingSecondary: 'Browse',
};

test('organic page keeps the design copy until the dashboard publishes text', () => {
  assert.deepEqual(organicCopy(DESIGN, null), { ...DESIGN, headline: null, intro: null });
  const copy = organicCopy(DESIGN, {
    hero: { image: '', badge: '', headline: 'Live well', intro: '', primary: { label: 'See homes', action: 'scroll_listings' }, secondary: { label: '', action: 'open_call_us' } },
    why: { title: 'Healthy by design', text: '', cards: [{ id: 'c1', icon: 'not-an-icon', title: 'Earth walls', line: 'Cool rooms', visible: true }, { id: 'c2', icon: 'sun', title: 'Hidden', line: '', visible: false }] },
    wellness: { title: '', text: '', features: [] },
  });
  assert.equal(copy.headline, 'Live well');
  assert.equal(copy.intro, null);
  assert.equal(copy.primaryLabel, 'See homes');
  assert.equal(copy.secondaryLabel, 'Contact');
  assert.equal(copy.whyTitle, 'Healthy by design');
  assert.equal(copy.whyText, 'Because');
  assert.deepEqual(copy.why, [['leaf', 'Earth walls', 'Cool rooms']]);
  assert.deepEqual(copy.wellness, DESIGN_ROWS);
});

test('bytes panels overlay edited fields and keep the design colours and disclaimer', () => {
  const empty: BytesPanelContent = { key: 'plots_land', name: '', badge: '', whyHeading: '', title: '', intro: '', stats: [], points: [], disclaimer: '' };
  assert.deepEqual(mergeBytes([empty]).plot, BYTES.plot);
  const merged = mergeBytes([{ ...empty, key: 'commercial', title: 'Rent that grows', stats: [{ id: 's', value: '8%', label: 'Yield' }] }]).commercial!;
  assert.equal(merged.title, 'Rent that grows');
  assert.deepEqual(merged.stats, [['8%', 'Yield']]);
  assert.equal(merged.tint, BYTES.commercial!.tint);
  assert.equal(merged.note, BYTES.commercial!.note);
  assert.deepEqual(merged.points, BYTES.commercial!.points);
});
