import assert from 'node:assert/strict';
import test from 'node:test';
import { NRI_SERVICES } from './catalog';
import { nriOf, nriPayload, nriPurchaseOf, nriTags } from './nriEnquiry';

const ALL = NRI_SERVICES.map(([, label]) => label);
const BASE = ['Interest: More Details', 'Budget: Within listed price', 'Planning to buy: Within 3 months'];

test('an NRI enquiry with every service fits the API limits (10 tags, 80 characters each)', () => {
  const tags = [...BASE, ...nriTags({ plan: 'maintain', country: 'Saudi Arabia', services: ALL })];
  assert.ok(tags.length <= 10, `${tags.length} tags`);
  for (const t of tags) assert.ok(t.length <= 80, t);
});

test('the NRI choice reads back exactly as it was sent', () => {
  assert.deepEqual(nriPurchaseOf([...BASE, ...nriTags({ plan: 'maintain', country: 'UAE', services: ALL })]), { plan: 'maintain', country: 'UAE', services: ALL });
  assert.deepEqual(nriPurchaseOf(nriTags({ plan: 'self', country: 'UK', services: ALL })), { plan: 'self', country: 'UK', services: [] });
});

test('regular enquiries have no NRI purchase; the earlier tag form still reads', () => {
  assert.equal(nriPurchaseOf(BASE), null);
  assert.equal(nriPurchaseOf(undefined), null);
  assert.deepEqual(nriPurchaseOf(['NRI plan: Buy + Builtglory Maintenance', 'NRI country: USA', 'NRI service: Safe key custody'])?.services, ['Safe key custody']);
});

test('the stored nri field wins over legacy tags', () => {
  const tags = nriTags({ plan: 'self', country: 'UK', services: [] });
  assert.deepEqual(nriOf({ nri: { plan: 'maintain', country: 'UAE', services: ['Rent collection'] }, enquiryTypes: tags }), { plan: 'maintain', country: 'UAE', services: ['Rent collection'] });
  assert.deepEqual(nriOf({ enquiryTypes: tags }), { plan: 'self', country: 'UK', services: [] });
  assert.equal(nriOf({ nri: null, enquiryTypes: BASE }), null);
});

test('the create payload drops services for the buy-only plan', () => {
  assert.deepEqual(nriPayload({ plan: 'self', country: 'UK', services: ALL }), { plan: 'self', country: 'UK', services: [] });
  assert.deepEqual(nriPayload({ plan: 'maintain', country: '', services: ['Rent collection'] }), { plan: 'maintain', services: ['Rent collection'] });
});
