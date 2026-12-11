import { expect, test, type Page, type Request } from '@playwright/test';
import { adminToken, listProperty, newCustomer, ok, signInWeb, stack, watchPage, type Customer } from './stack';

/** API calls the page completed (aborted duplicates from React dev double-mounts are not counted). */
function recordApi(page: Page) {
  const calls: Array<{ method: string; path: string }> = [];
  page.on('requestfinished', (req: Request) => {
    const url = req.url();
    if (!url.startsWith(stack.apiV1)) return;
    calls.push({ method: req.method(), path: url.slice(stack.apiV1.length).split('?')[0]! });
  });
  return {
    calls,
    since: (mark: number) => calls.slice(mark),
    get mark() { return calls.length; },
  };
}

const mutations = (calls: Array<{ method: string; path: string }>) => calls.filter((c) => c.method !== 'GET');
const settle = (page: Page, ms = 2500) => page.waitForTimeout(ms);

async function negotiationDeal(buyer: Customer, title: string) {
  const admin = await adminToken();
  const home = await listProperty(title);
  const enquiry = await ok('POST', '/buy-enquiries', { token: buyer.token, body: { propertyId: home.id, preferredContact: 'phone', interestType: 'price_negotiation' } });
  const deal = await ok('POST', `/admin/buy-enquiries/${enquiry._id}/convert-to-deal`, { token: admin, body: {} });
  for (const stage of ['site_visits', 'negotiation']) await ok('PATCH', `/admin/sales/deals/${deal._id}/stage`, { token: admin, body: { stage } });
  return { admin, home, enquiryId: String(enquiry._id), dealId: String(deal._id) };
}

async function sellRequest(seller: Customer, title: string) {
  const photos = Object.values(stack.properties).slice(0, 5).map((p) => p.photo);
  const sell = await ok('POST', '/sell-requests', {
    token: seller.token,
    body: {
      propertyType: 'villa',
      propertyTitle: title,
      askingPrice: 8_500_000,
      negotiable: true,
      address: { street: '12 E2E Lane', locality: 'Saravanampatti', city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641035' },
      specifications: { bhk: '3 BHK', builtUpArea: 1800, plotArea: 2400, facing: 'East' },
      ownershipType: 'Freehold',
      photos,
    },
  });
  return String(sell._id);
}

test.describe('Web · requests, offers and API discipline', () => {
  test('a Builtglory request: live arrival, uploads, rejection with note, resubmission, verification and history', async ({ page }) => {
    const problems = watchPage(page);
    const buyer = await newCustomer('Request Buyer');
    const { admin, enquiryId, dealId } = await negotiationDeal(buyer, 'Flow Request Residency');
    await signInWeb(page, buyer);
    await page.goto(`/enquiries/${enquiryId}`);
    await expect(page.getByText('Builtglory will share a price offer with you here.')).toBeVisible();
    await expect(page.getByText('Requests from Builtglory')).toHaveCount(0);

    const created = await ok('POST', '/admin/customer-requests', {
      token: admin,
      body: {
        entityType: 'sales_deal',
        entityId: dealId,
        title: 'Home loan details',
        message: 'Needed before we confirm the price.',
        items: [
          { label: 'Loan sanction letter', kind: 'document', required: true },
          { label: 'Sanctioned amount', kind: 'number', required: true },
          { label: 'Current home photos', kind: 'media', required: false },
        ],
      },
    });
    const keys = Object.fromEntries(created.items.map((i: any) => [i.label, i.key]));

    // Arrives over the socket, no reload.
    await expect(page.getByText('Requests from Builtglory')).toBeVisible();
    await expect(page.getByText('Home loan details')).toBeVisible();

    const send = page.getByRole('button', { name: 'Send to Builtglory' });
    await send.click();
    await expect(page.getByText('Fill in: Loan sanction letter, Sanctioned amount')).toBeVisible();

    await page.getByLabel('Sanctioned amount').fill('5000000');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload file' }).click();
    await (await chooser).setFiles(stack.samplePdf);
    await expect(page.getByText(/\.pdf$/).first()).toBeVisible();
    const mediaChooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Add photos or video' }).click();
    await (await mediaChooser).setFiles(stack.samplePng);
    await expect(page.getByText(/\.png$/).first()).toBeVisible();
    await send.click();
    await expect(page.getByText('In review').first()).toBeVisible();

    const afterSubmit = (await ok('GET', `/admin/customer-requests?entityType=sales_deal&entityId=${dealId}`, { token: admin }))[0];
    expect(afterSubmit.status).toBe('submitted');
    const letter = afterSubmit.items.find((i: any) => i.key === keys['Loan sanction letter']);
    expect(letter).toEqual(expect.objectContaining({ status: 'submitted' }));
    expect(letter.documentIds).toHaveLength(1);
    expect(String(afterSubmit.items.find((i: any) => i.key === keys['Sanctioned amount']).value)).toBe('5000000');
    expect(afterSubmit.items.find((i: any) => i.key === keys['Current home photos']).documentIds).toHaveLength(1);

    await ok('PATCH', `/admin/customer-requests/${created._id}/review`, {
      token: admin,
      body: { items: [
        { key: keys['Loan sanction letter'], decision: 'rejected', note: 'The letter is not signed by the bank.' },
        { key: keys['Sanctioned amount'], decision: 'verified' },
        { key: keys['Current home photos'], decision: 'verified' },
      ] },
    });
    await expect(page.getByText('The letter is not signed by the bank.')).toBeVisible();
    await expect(page.getByText('Resubmit').first()).toBeVisible();

    const again = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload file' }).click();
    await (await again).setFiles(stack.samplePdf);
    await expect(page.getByText(/\.pdf$/).first()).toBeVisible();
    await send.click();
    await expect(page.getByText('The letter is not signed by the bank.')).toHaveCount(0);

    await ok('PATCH', `/admin/customer-requests/${created._id}/review`, { token: admin, body: { items: [{ key: keys['Loan sanction letter'], decision: 'verified' }] } });
    await expect(page.getByRole('button', { name: 'Send to Builtglory' })).toHaveCount(0);
    await expect(page.getByText('Verified').first()).toBeVisible();

    const done = (await ok('GET', `/admin/customer-requests?entityType=sales_deal&entityId=${dealId}`, { token: admin }))[0];
    expect(done.status).toBe('verified');
    const history = done.items.find((i: any) => i.key === keys['Loan sanction letter']).submissions;
    expect(history.map((s: any) => s.reviewStatus)).toEqual(['rejected', 'verified']);
    expect(history[0].reviewNote).toBe('The letter is not signed by the bank.');
    expect(done.history.map((h: any) => h.action)).toEqual(expect.arrayContaining(['created', 'submitted', 'rejected', 'verified']));
    // Answering a request never moves the deal.
    expect((await ok('GET', `/me/deals/${dealId}`, { token: buyer.token })).stage).toBe('negotiation');
    expect(problems).toEqual([]);
  });

  test('the buyer declines an offer; the deal stays in negotiation and a revised offer arrives live', async ({ page }) => {
    const problems = watchPage(page);
    const buyer = await newCustomer('Declining Buyer');
    const { admin, enquiryId, dealId } = await negotiationDeal(buyer, 'Flow Decline Residency');
    await signInWeb(page, buyer);
    await page.goto(`/enquiries/${enquiryId}`);
    await ok('PATCH', `/admin/sales/deals/${dealId}/offer`, { token: admin, body: { offeredPrice: 7000000, offerId: 'offer-decline-1', message: 'Opening price' } });
    await page.getByRole('button', { name: 'Review Offer' }).last().click();
    const review = page.getByRole('dialog', { name: 'Review Offer' });
    await review.getByRole('button', { name: /Decline this offer/ }).click();
    await review.getByPlaceholder('Reason (optional)').fill('Above my budget');
    await review.getByRole('button', { name: /^Confirm/ }).click();
    await expect(page.getByText('You declined the last offer. Builtglory may send a revised one.')).toBeVisible();

    const declined = await ok('GET', `/me/deals/${dealId}`, { token: buyer.token });
    expect(declined.stage).toBe('negotiation');
    expect(declined.offers).toEqual([expect.objectContaining({ offerId: 'offer-decline-1', status: 'rejected' })]);
    expect(declined.financials.agreedPrice ?? null).toBeNull();

    await ok('PATCH', `/admin/sales/deals/${dealId}/offer`, { token: admin, body: { offeredPrice: 6800000, offerId: 'offer-decline-2', message: 'Revised price' } });
    await page.getByRole('button', { name: 'Review Offer' }).last().click();
    await expect(page.getByRole('dialog', { name: 'Review Offer' }).getByText('Revised price')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('opening buy and sell pages runs no mutations or cross-flow calls, and only the affected record refreshes', async ({ page }) => {
    const customer = await newCustomer('Audit Customer');
    const other = await newCustomer('Other Customer');
    const { admin, enquiryId, dealId } = await negotiationDeal(customer, 'Flow Audit Residency');
    const otherDeal = await negotiationDeal(other, 'Flow Audit Other Residency');
    const sellId = await sellRequest(customer, 'Flow Audit Villa');
    await signInWeb(page, customer);
    const api = recordApi(page);
    let openSockets = 0;
    page.on('websocket', (ws) => {
      if (!ws.url().includes('socket.io')) return;
      openSockets += 1;
      ws.on('close', () => { openSockets -= 1; });
    });

    await page.goto(`/enquiries/${enquiryId}`);
    await expect(page.getByText('Builtglory will share a price offer with you here.')).toBeVisible();
    await settle(page);
    expect(openSockets, 'every realtime hook on the page shares one connection').toBe(1);
    const buyLoad = api.since(0);
    expect(mutations(buyLoad), 'opening an enquiry must not change anything').toEqual([]);
    expect(buyLoad.filter((c) => /payments|sell-requests|acquisitions|documents/.test(c.path))).toEqual([]);
    expect(buyLoad.some((c) => c.path === `/me/deals/${dealId}`)).toBe(true);

    // Another customer's deal and this customer's own sell request change: the enquiry page fetches nothing.
    let mark = api.mark;
    await ok('PATCH', `/admin/sales/deals/${otherDeal.dealId}/offer`, { token: otherDeal.admin, body: { offeredPrice: 6100000, offerId: 'offer-other' } });
    await ok('POST', `/admin/sell-requests/${sellId}/create-acquisition`, { token: admin, body: {} });
    await settle(page);
    expect(api.since(mark), 'unrelated changes must not refetch this enquiry').toEqual([]);

    // A change to this deal refetches this deal's data once, with no mutations.
    mark = api.mark;
    await ok('PATCH', `/admin/sales/deals/${dealId}/offer`, { token: admin, body: { offeredPrice: 6200000, offerId: 'offer-audit' } });
    await expect(page.getByRole('button', { name: 'Review Offer' }).first()).toBeVisible();
    await settle(page);
    const refresh = api.since(mark);
    expect(mutations(refresh)).toEqual([]);
    expect(refresh.filter((c) => c.path === `/me/deals/${dealId}`)).toHaveLength(1);
    const perPath = refresh.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.path]: (acc[c.path] ?? 0) + 1 }), {});
    expect(Object.values(perPath).every((n) => n === 1), JSON.stringify(perPath)).toBe(true);
    expect(refresh.filter((c) => /sell-requests|acquisitions|payments/.test(c.path))).toEqual([]);

    mark = api.mark;
    await page.goto(`/listings/${sellId}`);
    await expect(page.getByText('Flow Audit Villa').first()).toBeVisible();
    await settle(page);
    const sellLoad = api.since(mark);
    expect(mutations(sellLoad), 'opening a listing must not change anything').toEqual([]);
    expect(sellLoad.filter((c) => /\/me\/deals|buy-enquiries|payments/.test(c.path))).toEqual([]);
  });

  test('polling runs only while the socket is down and stops once it reconnects', async ({ page }) => {
    const buyer = await newCustomer('Offline Buyer');
    const { admin, enquiryId, dealId } = await negotiationDeal(buyer, 'Flow Offline Residency');
    await signInWeb(page, buyer);
    let socketBlocked = true;
    await page.routeWebSocket(/socket\.io/, (ws) => {
      if (socketBlocked) ws.close();
      else ws.connectToServer();
    });
    await page.route(/socket\.io\/\?.*transport=polling/, (route) => (socketBlocked ? route.abort() : route.continue()));
    await page.clock.install();
    const api = recordApi(page);
    const dealReads = (from: number) => api.since(from).filter((c) => c.method === 'GET' && c.path === `/me/deals/${dealId}`).length;

    await page.goto(`/enquiries/${enquiryId}`);
    await expect(page.getByText('Builtglory will share a price offer with you here.')).toBeVisible();
    let mark = api.mark;
    await page.clock.runFor(31_000);
    await expect.poll(() => dealReads(mark)).toBeGreaterThanOrEqual(2);

    // The admin's offer reaches the page through the poll while the socket is down.
    await ok('PATCH', `/admin/sales/deals/${dealId}/offer`, { token: admin, body: { offeredPrice: 6500000, offerId: 'offer-offline' } });
    await page.clock.runFor(16_000);
    await expect(page.getByRole('button', { name: 'Review Offer' }).first()).toBeVisible();

    // Fake time after reconnecting stays under the server heartbeat window (pingInterval 25s + pingTimeout 30s),
    // otherwise the client would rightly treat the socket as dead and resume polling.
    socketBlocked = false;
    await page.clock.runFor(8_000);
    // Proof the socket is live again: a change arrives without waiting for a poll.
    await ok('PATCH', `/admin/sales/deals/${dealId}/offer`, { token: admin, body: { offeredPrice: 6400000, offerId: 'offer-online', message: 'Live again' } });
    await page.getByRole('button', { name: 'Review Offer' }).last().click();
    await expect(page.getByRole('dialog', { name: 'Review Offer' }).getByText('Live again')).toBeVisible();
    await page.keyboard.press('Escape');

    mark = api.mark;
    await page.clock.runFor(31_000);
    await settle(page, 1000);
    expect(dealReads(mark), 'no polling while the socket is connected').toBe(0);
  });
});
