import { expect, test, type Page } from '@playwright/test';
import { adminToken, api, inDays, listProperty, newCustomer, ok, signInWeb, stack, watchPage, type Customer } from './stack';

const SLOT = /^\d{1,2}:\d{2}/;

async function pickFirstSlot(page: Page) {
  await page.locator('button:not([disabled])', { hasText: SLOT }).first().click();
}

/** Buyer submits an enquiry through the property page and lands on the confirmation screen. */
async function enquireOnWeb(page: Page, propertyId: string, message = 'Looking to buy soon.') {
  await page.goto(`/properties/${propertyId}`);
  await page.getByRole('button', { name: 'Submit enquiry' }).click();
  await expect(page).toHaveURL(new RegExp(`/properties/${propertyId}/enquiry`));
  await page.getByPlaceholder('Any specific requirements or questions?').fill(message);
  await page.getByText('I agree to be contacted by Builtglory regarding this enquiry').click();
  await page.getByRole('button', { name: 'Submit Enquiry' }).click();
  await expect(page.getByRole('heading', { name: 'Enquiry submitted!' })).toBeVisible();
}

async function myEnquiry(customer: Customer, propertyId: string) {
  const rows = await ok('GET', '/me/buy-enquiries', { token: customer.token });
  const items = Array.isArray(rows) ? rows : rows.items;
  const row = items.find((e: any) => String(e.propertyId?._id ?? e.propertyId) === propertyId);
  expect(row, `enquiry for ${propertyId}`).toBeTruthy();
  return row;
}

const currentStep = (page: Page, title: string) => expect(page.getByText(new RegExp(`Step \\d+ of 10 · ${title}`)).first()).toBeVisible();

test.describe('Web · buyer discovery', () => {
  test('a guest browses, searches and opens every property sub-page', async ({ page }) => {
    const problems = watchPage(page);
    const villa = stack.properties.villa;

    // /browse opens the category picker first; ?all=1 skips straight to the live catalog.
    await page.goto('/browse?all=1');
    await expect(page.getByText(villa.title).first()).toBeVisible();
    await expect(page.getByText(stack.properties.apartment.title).first()).toBeVisible();

    await page.locator('#bw-q').fill('Saravanampatti');
    await page.locator('#bw-q').press('Enter');
    await expect(page.getByText(villa.title).first()).toBeVisible();
    await expect(page.getByText(stack.properties.apartment.title)).toHaveCount(0);

    await page.goto('/search');
    const searchBox = page.getByRole('textbox', { name: 'Search' });
    await searchBox.fill('Whitefield');
    await searchBox.press('Enter');
    await expect(page).toHaveURL(/\/browse\?search=Whitefield/);
    await expect(page.getByText(stack.properties.apartment.title).first()).toBeVisible();

    await page.goto(`/properties/${villa.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(villa.title);
    await expect(page.getByText('Legally verified').or(page.getByText('Facts & features')).first()).toBeVisible();
    await expect(page.getByText(/₹\s*1\.85\s*Cr/).or(page.getByText(/1,85,00,000/))).toHaveCount(0);
    await expect(page.getByText(/Est\. EMI|Price per sqft|Price negotiable|Fixed price/)).toHaveCount(0);

    await page.getByRole('button', { name: 'Submit enquiry' }).click();
    // Guests are prompted with the in-page auth modal (not a hard redirect to /login).
    await expect(page.getByRole('dialog').or(page.getByRole('button', { name: 'Sign in' })).first()).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('a signed-in buyer saves a home, compares it and opens its media pages', async ({ page }) => {
    const problems = watchPage(page);
    const customer = await newCustomer('Priya Browser');
    await signInWeb(page, customer);
    const villa = stack.properties.villa;

    await page.goto(`/properties/${villa.id}`);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
    await expect.poll(async () => (await ok('GET', '/me/favorites', { token: customer.token }).catch(() => [])).length ?? 0).toBeGreaterThan(0);

    await page.goto('/favorites');
    await expect(page.getByText(villa.title).first()).toBeVisible();

    for (const sub of ['specs', 'location', 'floor-plan', 'aerial', 'vr-tour', 'compare']) {
      await page.goto(`/properties/${villa.id}/${sub}`);
      await expect(page.getByText(/something went wrong|property not found/i)).toHaveCount(0);
      await expect(page.getByText(villa.title).first()).toBeVisible();
    }

    await page.goto(`/properties/${villa.id}`);
    await page.getByRole('button', { name: 'Saved', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
    await page.goto('/favorites');
    await expect(page.getByText('No saved properties yet')).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test.describe('Web · buyer journey from enquiry to registration', () => {
  test('enquiry → callback → visit and reschedule → deal → KYC → token → registration → completed', async ({ page }) => {
    test.setTimeout(300_000);
    const problems = watchPage(page);
    const home = await listProperty('Flow Buy Journey Residency');
    const buyer = await newCustomer('Arjun Buyer');
    await signInWeb(page, buyer);
    const admin = await adminToken();

    await enquireOnWeb(page, home.id);
    const enquiry = await myEnquiry(buyer, home.id);

    await page.getByRole('button', { name: 'View My Enquiries' }).click();
    await expect(page.getByText(home.title).first()).toBeVisible();
    await page.goto(`/enquiries/${enquiry._id}`);
    await currentStep(page, 'Verification Call');
    await page.getByRole('button', { name: 'Request Callback' }).last().click();
    const sheet = page.getByRole('dialog', { name: 'Request Callback' });
    await sheet.getByRole('button', { name: 'Tomorrow morning' }).click();
    await sheet.getByRole('button', { name: /^Confirm/ }).click();
    await expect(page.getByText('Callback requested')).toBeVisible();
    const callbacks = await ok('GET', '/admin/callbacks?limit=50', { token: admin });
    expect((callbacks.items ?? callbacks).some((c: any) => String(c.reason ?? '').includes(enquiry.referenceId))).toBe(true);

    await page.goto(`/properties/${home.id}/visit?enquiryId=${enquiry._id}`);
    await pickFirstSlot(page);
    await page.getByRole('button', { name: 'Confirm Visit' }).click();
    await expect(page.getByRole('heading', { name: 'Visit scheduled!' })).toBeVisible();
    await page.getByRole('button', { name: 'Change Time' }).click();
    await page.locator('button:not([disabled])', { hasText: SLOT }).nth(1).click();
    await page.getByRole('button', { name: 'Confirm Reschedule' }).click();
    await expect(page.getByRole('heading', { name: 'Visit rescheduled!' })).toBeVisible();
    await page.getByRole('button', { name: 'Go to My Visits' }).click();
    await expect(page.getByText(home.title).first()).toBeVisible();

    const deal = await ok('POST', `/admin/buy-enquiries/${enquiry._id}/convert-to-deal`, { token: admin, body: {} });
    for (const stage of ['site_visits', 'negotiation']) await ok('PATCH', `/admin/sales/deals/${deal._id}/stage`, { token: admin, body: { stage } });
    await page.goto(`/enquiries/${enquiry._id}`);
    await currentStep(page, 'Deal Confirmed');
    await expect(page.getByText('Builtglory will share a price offer with you here.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Review Offer' })).toHaveCount(0);

    // The admin's offer reaches the open page over the socket, without a reload.
    await ok('PATCH', `/admin/sales/deals/${deal._id}/offer`, { token: admin, body: { offeredPrice: 6300000, offerId: 'offer-e2e-buy', message: 'Final price after your visit' } });
    await page.getByRole('button', { name: 'Review Offer' }).last().click();
    const review = page.getByRole('dialog', { name: 'Review Offer' });
    await expect(review.getByText('Final price after your visit')).toBeVisible();
    await review.getByRole('button', { name: /Accept this offer/ }).click();
    await review.getByRole('button', { name: /^Confirm/ }).click();
    await expect(page.getByText('Offer accepted — Builtglory will confirm the deal')).toBeVisible();
    await expect(page.getByText(/You accepted .+ Builtglory will confirm the deal and open token payment\./)).toBeVisible();

    // Accepting the offer does not move the deal or open token payment; Builtglory does that from the Dashboard.
    const accepted = await ok('GET', `/me/deals/${deal._id}`, { token: buyer.token });
    expect(accepted.stage).toBe('negotiation');
    expect(accepted.financials.agreedPrice).toBe(6300000);
    expect(accepted.offers).toEqual([expect.objectContaining({ offerId: 'offer-e2e-buy', status: 'accepted' })]);
    await expect(page.getByRole('button', { name: 'Pay Token Amount' })).toHaveCount(0);
    expect((await api('POST', '/payments/token', { token: buyer.token, body: { dealId: deal._id, amount: 250000, method: 'bank' } })).status).toBe(422);

    await ok('PATCH', `/admin/sales/deals/${deal._id}/stage`, { token: admin, body: { stage: 'token_payment' } });
    await currentStep(page, 'KYC Verified');
    await page.getByRole('button', { name: 'Complete KYC' }).last().click();
    const kyc = page.getByRole('dialog', { name: 'Complete KYC' });
    await kyc.locator('#kyc-aadhaar').fill('234123412346');
    await kyc.locator('#kyc-pan').fill('ABCDE1234F');
    const inputs = page.locator('input[type=file]');
    for (let i = 0; i < 3; i += 1) await inputs.nth(i).setInputFiles(stack.samplePdf);
    await kyc.getByRole('button', { name: /^Confirm/ }).click();
    await expect(page.getByText('KYC documents submitted — awaiting verification')).toBeVisible();

    const user = await ok('GET', `/admin/users/${buyer.userId}`, { token: admin });
    expect(user.kycStatus).toBe('pending');
    expect(user.kycDocuments.length).toBe(3);
    await ok('PATCH', `/admin/users/${buyer.userId}/kyc`, { token: admin, body: { status: 'verified', documentUpdates: user.kycDocuments.map((d: any) => ({ documentId: String(d._id), status: 'verified' })) } });

    await page.reload();
    await currentStep(page, 'Token Payment');
    await page.getByRole('button', { name: 'Pay Token Amount' }).last().click();
    const pay = page.getByRole('dialog', { name: 'Pay Token Amount' });
    await expect(pay.getByText('₹ 2,50,000').first()).toBeVisible();
    await pay.getByRole('button', { name: 'Net Banking' }).click();
    await pay.getByRole('button', { name: 'HDFC Bank' }).click();
    await expect(pay.getByText('50100234567891')).toBeVisible();
    await pay.getByRole('button', { name: /^Pay ₹ 2,50,000/ }).click();
    await expect(page.getByText(/Payment submitted \(.+\) — Builtglory is verifying it/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay Token Amount' })).toHaveCount(0);

    const payments = await ok('GET', '/admin/payments?limit=50', { token: admin });
    const payment = (payments.items ?? payments).find((p: any) => String(p.dealId?._id ?? p.dealId) === String(deal._id));
    expect(payment, 'token payment row for the deal').toBeTruthy();
    expect(payment.status).toBe('pending');
    await ok('PATCH', `/admin/payments/${payment._id}/verify`, { token: admin, body: { decision: 'paid', notes: 'E2E statement matched' } });
    await expect(page.getByText('Token payment verified — Builtglory will confirm the next step')).toBeVisible();
    const reserved = await api('GET', `/properties/${home.id}`);
    expect(reserved.body.data?.status ?? 'hidden').not.toBe('available');

    await ok('PATCH', `/admin/sales/deals/${deal._id}/payment-plan`, { token: admin, body: { paymentType: 'full', totalPaid: 6300000 } });
    await ok('PATCH', `/admin/sales/deals/${deal._id}/stage`, { token: admin, body: { stage: 'full_payment' } });
    await page.reload();
    await currentStep(page, 'Payment Method');
    await expect(page.getByText('This step is updated by your advisor. The timeline refreshes on its own.')).toBeVisible();

    await ok('PATCH', `/admin/sales/deals/${deal._id}/stage`, { token: admin, body: { stage: 'documentation' } });
    await ok('PATCH', `/admin/sales/deals/${deal._id}/documentation`, {
      token: admin,
      body: { documentation: { workflow: { registration: { date: inDays(10), office: 'Sub-Registrar Office, Peelamedu', sub: '11:00 AM' } } } }
    });
    await page.reload();
    await currentStep(page, 'Registration');
    await page.getByRole('button', { name: 'View Appointment' }).last().click();
    const reg = page.getByRole('dialog', { name: 'View Appointment' });
    await expect(reg.getByText('Sub-Registrar Office, Peelamedu')).toBeVisible();
    await reg.getByRole('button', { name: 'Original Sale Deed' }).click();
    await reg.getByRole('button', { name: /I've registered/ }).click();
    await expect(page.getByText('Thanks — your advisor will confirm the registration')).toBeVisible();

    await ok('PATCH', `/admin/sales/deals/${deal._id}/close`, { token: admin, body: { notes: 'E2E registration complete' } });
    await page.reload();
    await expect(page.getByText('All steps completed')).toBeVisible();
    await page.goto('/deals');
    // Closed deals land under Completed (Active is the default tab).
    await page.getByRole('button', { name: 'View completed' }).or(page.getByRole('button', { name: 'Completed', exact: true })).first().click();
    await expect(page.getByText(home.title).first()).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('an NRI buyer enquires with Builtglory maintenance and the plan reaches the backend', async ({ page }) => {
    const problems = watchPage(page);
    const buyer = await newCustomer('Nisha Abroad');
    await signInWeb(page, buyer);
    const nri = stack.properties.nri;

    await page.goto(`/properties/${nri.id}/enquiry?nri=1`);
    await expect(page.getByRole('switch', { name: /Buying from abroad/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('button', { name: 'Submit Enquiry' })).toBeDisabled();
    await page.getByRole('radio').nth(1).click();
    await page.getByLabel('Country of residence').selectOption({ index: 1 });
    await page.getByText('I agree to be contacted by Builtglory regarding this enquiry').click();
    await page.getByRole('button', { name: 'Submit Enquiry' }).click();
    await expect(page.getByRole('heading', { name: 'Enquiry submitted!' })).toBeVisible();
    await expect(page.getByText('NRI purchase · your choice')).toBeVisible();

    const enquiry = await myEnquiry(buyer, nri.id);
    expect(enquiry.nri?.plan).toBe('maintain');
    expect(enquiry.nri?.services?.length).toBeGreaterThan(0);
    const adminView = await ok('GET', `/admin/buy-enquiries/${enquiry._id}`, { token: await adminToken() });
    expect(adminView.nri?.plan).toBe('maintain');
    expect(problems).toEqual([]);
  });

  test('a buyer cancels a visit and then cancels the enquiry', async ({ page }) => {
    const problems = watchPage(page);
    const buyer = await newCustomer('Kavya Cancel');
    await signInWeb(page, buyer);
    const plot = stack.properties.plot;

    await enquireOnWeb(page, plot.id, 'Please share the documents first.');
    await page.getByRole('button', { name: 'Schedule a Visit' }).click();
    await pickFirstSlot(page);
    await page.getByRole('button', { name: 'Confirm Visit' }).click();
    await expect(page.getByRole('heading', { name: 'Visit scheduled!' })).toBeVisible();

    await page.goto('/visits');
    await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel Visit' }).click();
    await expect(page.getByText('Visit cancelled')).toBeVisible();
    const visits = await ok('GET', '/me/visits', { token: buyer.token });
    expect((visits.items ?? visits).every((v: any) => v.status === 'cancelled')).toBe(true);

    const enquiry = await myEnquiry(buyer, plot.id);
    await page.goto(`/enquiries/${enquiry._id}`);
    await page.getByRole('button', { name: 'Cancel Enquiry' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel Enquiry' }).click();
    await expect(page).toHaveURL(/\/enquiries$/);
    expect((await myEnquiry(buyer, plot.id)).status).toBe('closed');
    expect(problems).toEqual([]);
  });
});
