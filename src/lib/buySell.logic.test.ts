import assert from 'node:assert/strict';
import test from 'node:test';
import { fileError } from './files';
import { enquiryProgressPercent, enquiryStepIndex, enquiryStepVisual, listingStepIndex } from './pipelines';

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

test('file checks match the 25 MB document and image rules', () => {
  const pdf = new File([new Uint8Array(8)], 'deed.pdf', { type: 'application/pdf' });
  const gif = new File([new Uint8Array(8)], 'photo.gif', { type: 'image/gif' });
  const huge = new File([new Uint8Array(1)], 'big.jpg', { type: 'image/jpeg' });
  Object.defineProperty(huge, 'size', { value: 26 * 1024 * 1024 });
  assert.equal(fileError(pdf, 'document'), null);
  assert.match(fileError(gif, 'image') ?? '', /JPG/);
  assert.match(fileError(huge, 'image') ?? '', /25 MB/);
});
