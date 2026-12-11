import assert from 'node:assert/strict';
import test from 'node:test';
import { fileError } from './files';
import { dealConfirmed, enquiryProgressPercent, enquiryStepIndex, enquiryStepVisual, listingStepIndex, sellerAgreed } from './pipelines';

test('a new enquiry is on verification, not stuck on submitted', () => {
  const enquiry = { status: 'new', visits: [] } as never;
  assert.equal(enquiryStepIndex(enquiry, false), 1);
  assert.equal(enquiryProgressPercent(enquiry, false), 10);
  assert.equal(enquiryStepVisual(0, 1, { cancelled: false, completed: false, kycRejected: false, lost: false }), 'done');
  assert.equal(enquiryStepVisual(1, 1, { cancelled: false, completed: false, kycRejected: false, lost: false }), 'current');
});

test('a responded enquiry moves to the visit step', () => {
  const enquiry = { status: 'responded', visits: [] } as never;
  assert.equal(enquiryStepIndex(enquiry, false), 2);
  assert.equal(enquiryProgressPercent(enquiry, false), 20);
});

test('token payment stays on KYC until the buyer is verified', () => {
  const enquiry = { status: 'negotiating', visits: [], deal: { stage: 'token_payment' } } as never;
  assert.equal(enquiryStepIndex(enquiry, false), 5);
  assert.equal(enquiryStepIndex(enquiry, true), 6);
  assert.equal(enquiryStepVisual(5, 5, { cancelled: false, completed: false, kycRejected: true, lost: false }), 'failed');
});

test('a closed deal is complete', () => {
  const enquiry = { status: 'negotiating', visits: [], deal: { stage: 'closed' } } as never;
  assert.equal(enquiryStepIndex(enquiry, false), 9);
  assert.equal(enquiryProgressPercent(enquiry, false), 100);
});

test('a rejected listing stops on document verification', () => {
  const listing = { status: 'rejected' } as never;
  assert.equal(listingStepIndex(listing), 2);
});

test('a seller acceptance waits on negotiation until Builtglory confirms the deal', () => {
  const listing = { status: 'negotiating' } as never;
  const offer = { amount: 9000000, status: 'offer_sent', actionable: true, expiresAt: null, counterAmount: null, notes: null };
  const open = { sellRequest: listing, acquisition: { stage: 'negotiation', negotiation: { status: 'offer_sent' } }, offer } as never;
  const accepted = { sellRequest: listing, acquisition: { stage: 'negotiation', negotiation: { status: 'seller_accepted', sellerDecision: { decision: 'accepted' } } }, offer: { ...offer, status: 'seller_accepted', actionable: false } } as never;
  const confirmed = { sellRequest: listing, acquisition: { stage: 'token_to_seller', negotiation: { status: 'seller_accepted' } }, offer: { ...offer, actionable: false } } as never;
  assert.equal(listingStepIndex(listing, open), 6);
  assert.equal(listingStepIndex(listing, accepted), 7);
  assert.equal(sellerAgreed(accepted), true);
  assert.equal(dealConfirmed(accepted), false);
  assert.equal(listingStepIndex(listing, confirmed), 8);
  assert.equal(dealConfirmed(confirmed), true);
});

test('media uploads accept photos and MP4 video only', () => {
  const mp4 = new File([new Uint8Array(8)], 'walk.mp4', { type: 'video/mp4' });
  const pdf = new File([new Uint8Array(8)], 'deed.pdf', { type: 'application/pdf' });
  assert.equal(fileError(mp4, 'media'), null);
  assert.match(fileError(pdf, 'media') ?? '', /MP4/);
});

test('file checks match the 25 MB document and image rules', () => {
  const pdf = new File([new Uint8Array(8)], 'deed.pdf', { type: 'application/pdf' });
  const gif = new File([new Uint8Array(8)], 'photo.gif', { type: 'image/gif' });
  const huge = new File([new Uint8Array(1)], 'big.jpg', { type: 'image/jpeg' });
  Object.defineProperty(huge, 'size', { value: 26 * 1024 * 1024 });
  assert.equal(fileError(pdf, 'document'), null);
  assert.match(fileError(gif, 'image') ?? '', /JPG/);
  assert.match(fileError(huge, 'image') ?? '', /25 MB/);
});
