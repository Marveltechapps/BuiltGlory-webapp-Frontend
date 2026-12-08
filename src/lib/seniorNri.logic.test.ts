import assert from 'node:assert/strict';
import test from 'node:test';
import { ORGANIC_SUBS, PROPERTY_TYPES, SUBTYPES, buyTypeHref, organicSub, seniorPropType, typeByApi, typeById } from './catalog';
import { isSeniorFriendly, seniorAccessNote } from './property';
import type { Property } from '../types/property';

const home = (amenities: string[], floor?: string | number) => ({ _id: 'x', referenceId: 'r', title: 't', type: 'apartment', status: 'available', price: 1, amenities, specs: { floor } }) as Property;

test('the design lists 14 categories with Senior Citizen before Interior', () => {
  assert.equal(PROPERTY_TYPES.length, 14);
  const ids = PROPERTY_TYPES.map((t) => t.id);
  assert.equal(ids.indexOf('senior'), ids.indexOf('interior') - 1);
  assert.equal(typeById('senior')?.api, null);
});

test('senior is a mode, never matched as a backend type', () => {
  assert.equal(typeByApi(undefined), undefined);
  assert.equal(typeByApi('apartment')?.id, 'apartment');
});

test('NRI Services browses every home in NRI mode, Organic opens its page; other categories open the listing', () => {
  assert.equal(buyTypeHref('nri'), '/browse?nri=1');
  assert.equal(buyTypeHref('organic'), '/organic?sub=homes');
  assert.equal(buyTypeHref('villa'), '/browse?type=villa');
  assert.equal(buyTypeHref('senior'), '/browse?type=senior');
});

test('Organic tabs group the regular listing types like the design', () => {
  assert.deepEqual(ORGANIC_SUBS.map(([k]) => k), ['all', 'residential', 'commercial', 'plot', 'farmhouse', 'apartment', 'villa', 'homes', '3d', 'senior']);
  assert.equal(organicSub('all')[3], null);
  assert.deepEqual(organicSub('plot')[3], ['plot', 'land']);
  assert.deepEqual(organicSub('homes')[3], ['organic_home', '3d_printing', 'ceo_mansion', 'holiday_home']);
  assert.deepEqual(organicSub('3d')[3], ['3d_printing']);
  assert.equal(organicSub('senior')[3], 'senior');
  assert.equal(organicSub('nope')[0], 'all');
});

test('senior selling lists under the picked property type', () => {
  assert.deepEqual(SUBTYPES.senior, ['Apartment', 'Villa', 'Independent House', 'Plot', 'Commercial']);
  assert.equal(seniorPropType('Independent House'), 'villa');
  assert.equal(seniorPropType('Plot'), 'plot');
  assert.equal(seniorPropType(''), undefined);
});

test('senior-friendly means a lift or a ground-floor home', () => {
  assert.equal(isSeniorFriendly(home(['Lift', 'Gym'], 7)), true);
  assert.equal(isSeniorFriendly(home(['Elevators'], '3')), true);
  assert.equal(isSeniorFriendly(home(['Pool'], 'G')), true);
  assert.equal(isSeniorFriendly(home(['Pool'], 'Ground')), true);
  assert.equal(isSeniorFriendly(home(['Pool'], 4)), false);
  assert.equal(isSeniorFriendly(home(['Uplift lounge'], 4)), false);
  assert.equal(seniorAccessNote(home(['Lift'], 'G')), 'Lift · Ground floor');
  assert.equal(seniorAccessNote(home([], 5)), '');
});
