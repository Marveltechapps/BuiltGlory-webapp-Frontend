import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { completeKyc, dashboardPage, newCustomer, ok, signInWeb, stack, watchPage, type Customer } from './stack';

const PRICE = 7_200_000;
const BUILTUP = 1150;

const continueBtn = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const stepLabel = (page: Page, n: number) => expect(page.getByText(`Step ${n} of 6`, { exact: true })).toBeVisible();

async function mySellRequests(customer: Customer) {
  const rows = await ok('GET', '/me/sell-requests?limit=100', { token: customer.token });
  return (Array.isArray(rows) ? rows : rows.items) as any[];
}

async function startApartment(page: Page) {
  await page.goto('/sell');
  await expect(page.getByRole('heading', { name: 'What Would You Like to Sell?' })).toBeVisible();
  await page.getByRole('button', { name: 'Apartment', exact: true }).and(page.locator('[class*="aspect-"]')).click();
  await expect(page.getByText('Apartment Selected')).toBeVisible();
  await stepLabel(page, 1);
}

const photoFiles = (count: number) => {
  const buffer = fs.readFileSync(stack.samplePng);
  return Array.from({ length: count }, (_, i) => ({ name: `room-${i + 1}.png`, mimeType: 'image/png', buffer }));
};

test.describe.serial('Web · seller journey', () => {
  let seller: Customer;
  let title = '';
  let sellId = '';
  let acqId = '';

  test.beforeAll(async () => {
    seller = await newCustomer('Ravi Seller');
    title = `Lakeview 2 BHK ${Date.now().toString().slice(-6)}`;
  });

  test('a seller lists an apartment through the Sell wizard and it persists', async ({ page }) => {
    const problems = watchPage(page);
    await signInWeb(page, seller);
    await startApartment(page);

    // Basic Details: title needs 8+ characters and a built-up area of at least 50 sqft.
    const next = continueBtn(page, 'Continue to Address');
    await expect(next).toBeDisabled();
    await page.getByPlaceholder('e.g. Bright 3 BHK in Adyar').fill('Flat');
    await expect(page.getByText(/at least 8/)).toBeVisible();
    await page.getByPlaceholder('e.g. 1200').fill(String(BUILTUP));
    await expect(next).toBeDisabled();
    await page.getByPlaceholder('e.g. Bright 3 BHK in Adyar').fill(title);
    await page.getByRole('button', { name: '2 BHK', exact: true }).click();
    await page.getByPlaceholder('e.g. 1200').fill('40');
    await expect(next).toBeDisabled();
    await page.getByPlaceholder('e.g. 1200').fill(String(BUILTUP));
    await next.click();

    // Location: building name and a 6-digit pincode are required.
    await stepLabel(page, 2);
    const toDetails = continueBtn(page, 'Continue to Details');
    await page.getByPlaceholder('e.g. Sunrise Heights').fill('Lakeview Residency');
    await page.getByPlaceholder('e.g. Adyar').fill('Peelamedu');
    await page.getByPlaceholder('6-digit').fill('6410');
    await expect(toDetails).toBeDisabled();
    await page.getByPlaceholder('6-digit').fill('641004');
    await toDetails.click();

    // Details: a furnished home needs furnishing details, and parking needs a type.
    await stepLabel(page, 3);
    const toAmenities = continueBtn(page, 'Continue to Amenities');
    await page.getByRole('button', { name: 'North', exact: true }).click();
    await page.getByRole('button', { name: 'Semi-Furnished', exact: true }).click();
    // Clicking a group's caption must not select its first option.
    await page.getByRole('group', { name: 'Furnishing Status' }).getByText('Furnishing Status', { exact: true }).click();
    await expect(page.getByPlaceholder('e.g. Modular kitchen, wardrobes, ACs')).toBeVisible();
    await expect(toAmenities).toBeDisabled();
    await page.getByPlaceholder('e.g. Modular kitchen, wardrobes, ACs').fill('Modular kitchen, wardrobes');
    await expect(toAmenities).toBeDisabled();
    await page.getByRole('button', { name: 'Covered', exact: true }).click();
    await toAmenities.click();

    await stepLabel(page, 4);
    await continueBtn(page, 'Continue to Photos').click();

    // Photos: non-images are rejected; five real uploads unlock the next step.
    await stepLabel(page, 5);
    const fileInput = page.locator('input[type="file"]');
    await expect(continueBtn(page, 'Continue (0/5 photos)')).toBeDisabled();
    await fileInput.setInputFiles({ name: 'brochure.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(stack.samplePdf) });
    await expect(page.getByText(/brochure\.pdf:/)).toBeVisible();
    await fileInput.setInputFiles(photoFiles(5));
    await expect(page.getByText('5/5 required photos')).toBeVisible({ timeout: 30_000 });

    // Photos upload against a draft created on first upload; Continue saves their URLs onto it.
    const draft = (await mySellRequests(seller)).find((r) => r.propertyTitle === title);
    expect(draft?.status).toBe('draft');
    sellId = String(draft._id);
    await continueBtn(page, 'Continue (5/5 photos)').click();
    await stepLabel(page, 6);
    const withPhotos = await ok('GET', `/me/sell-requests/${sellId}`, { token: seller.token });
    expect(withPhotos.photos).toHaveLength(5);
    expect(withPhotos.draftStep).toBe(5);
    const submit = continueBtn(page, 'Submit Listing');
    await expect(submit).toBeDisabled();
    await page.getByPlaceholder('e.g. 8500000').fill('40000');
    await expect(page.getByText('Minimum asking price is ₹50,000')).toBeVisible();
    await expect(submit).toBeDisabled();
    await page.getByPlaceholder('e.g. 8500000').fill(String(PRICE));
    await expect(page.getByText(`₹ ${Math.round(PRICE / BUILTUP).toLocaleString('en-IN')}`)).toBeVisible();

    // A double click must still submit exactly once.
    await submit.dblclick();
    await expect(page.getByText(/Builtglory team will review within 48 hours/)).toBeVisible();

    const mine = (await mySellRequests(seller)).filter((r) => r.propertyTitle === title);
    expect(mine).toHaveLength(1);
    const saved = await ok('GET', `/me/sell-requests/${sellId}`, { token: seller.token });
    expect(saved).toMatchObject({
      status: 'new',
      propertyType: 'apartment',
      askingPrice: PRICE,
      negotiable: true,
      ownershipType: 'Freehold',
      address: { street: 'Lakeview Residency', locality: 'Peelamedu', pincode: '641004' },
      specifications: { bhk: '2', builtUpArea: BUILTUP, facing: 'North', furnishing: 'Semi-Furnished', parking: 1, parkingType: 'Covered' },
    });
    expect(saved.photos).toHaveLength(5);
    expect(saved.amenities).toEqual(expect.arrayContaining(['Lift', 'Parking', 'Security', 'Power Backup']));

    await page.getByRole('button', { name: 'Sell History' }).click();
    await expect(page).toHaveURL(/\/listings/);
    const card = page.locator('h3', { hasText: title }).locator('xpath=ancestor::div[contains(@class,"cursor-pointer")][1]');
    await expect(card.getByText('In review')).toBeVisible();
    await page.reload();
    await expect(page.locator('h3', { hasText: title })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('the dashboard accepts the listing for acquisition and the seller sees it verified', async ({ page, browser }) => {
    test.skip(!sellId, 'needs the submitted listing');
    const dash = await dashboardPage(browser);
    const dashProblems = watchPage(dash);
    await dash.goto(`/admin/enquiries/sell/${sellId}`);
    await expect(dash.getByText(title).first()).toBeVisible();
    await dash.getByRole('button', { name: /Accept for Acquisition/ }).first().click();
    await dash.getByRole('button', { name: /^(Confirm|Accept anyway)$/ }).click();
    await expect(dash.getByText(/BG-ACQ-.+ is linked to this listing/)).toBeVisible();
    await dash.getByRole('button', { name: 'Open acquisition' }).click();
    await expect(dash).toHaveURL(/\/admin\/acquisition\/[a-f0-9]{24}$/);
    acqId = dash.url().split('/').pop() ?? '';
    expect(dashProblems).toEqual([]);
    await dash.context().close();

    const activity = await ok('GET', `/me/sell-requests/${sellId}/activity`, { token: seller.token });
    expect(activity.sellRequest.status).toBe('accepted');
    expect(String(activity.acquisition?._id)).toBe(acqId);
    expect(activity.acquisition?.stage).toBe('pending_review');

    // Accepting again must not create a second acquisition.
    const again = await ok('POST', `/admin/sell-requests/${sellId}/create-acquisition`, {
      token: (await ok('POST', '/auth/admin/login', { body: stack.admin })).accessToken,
      body: {},
      expect: [200, 201, 409],
    });
    if (again?._id) expect(String(again._id)).toBe(acqId);

    const problems = watchPage(page);
    await signInWeb(page, seller);
    await page.goto('/listings');
    const card = page.locator('h3', { hasText: title }).locator('xpath=ancestor::div[contains(@class,"cursor-pointer")][1]');
    await expect(card.getByText('Verified · offer on the way')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('the seller accepts the offer, and payout opens only after Builtglory confirms the deal', async ({ page }) => {
    test.skip(!acqId, 'needs the acquisition');
    const admin = (await ok('POST', '/auth/admin/login', { body: stack.admin })).accessToken as string;
    for (const body of [{ stage: 'site_inspection', notes: 'E2E inspection' }, { stage: 'valuation', notes: 'E2E valuation' }, { stage: 'negotiation', valuation: { amount: 6900000 } }]) {
      await ok('PATCH', `/admin/acquisitions/${acqId}/stage`, { token: admin, body });
    }
    await ok('PATCH', `/admin/acquisitions/${acqId}/negotiation`, {
      token: admin,
      body: { negotiation: { offers: [{ id: 'offer-e2e-sell', offeredBy: 'builtglory', amount: 6900000, offeredAt: new Date().toISOString(), notes: '', status: 'active' }] } },
    });

    const problems = watchPage(page);
    await signInWeb(page, seller);
    await page.goto(`/listings/${sellId}/offer`);
    await expect(page.getByRole('button', { name: 'Decline offer' })).toBeVisible();
    await page.getByRole('button', { name: 'Accept Offer' }).click();
    await page.getByRole('button', { name: 'Confirm & Accept' }).click();
    await page.getByRole('button', { name: 'Yes, Accept Offer' }).click();
    await expect(page).toHaveURL(new RegExp(`/listings/${sellId}$`));

    const activity = await ok('GET', `/me/sell-requests/${sellId}/activity`, { token: seller.token });
    expect(activity.acquisition.stage).toBe('negotiation');
    expect(activity.offer).toMatchObject({ offerId: 'offer-e2e-sell', actionable: false, status: 'seller_accepted' });
    await expect(page.getByText(/Step 8 of 12 · Negotiation/)).toBeVisible();

    // Bank, payout and registration stay closed in the UI and the API until Builtglory confirms.
    await page.goto(`/listings/${sellId}/offer`);
    await expect(page.getByText('You accepted this offer. Builtglory will confirm the deal and share the term sheet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Accept Offer' })).toHaveCount(0);
    await ok('POST', `/me/sell-requests/${sellId}/payout-schedule/confirm`, { token: seller.token, expect: 422 });
    await page.goto(`/listings/${sellId}/deal-confirmed`);
    await expect(page.getByText('Builtglory has not confirmed this deal yet')).toBeVisible();

    // The confirmation reaches the open page over the socket, without a reload.
    await completeKyc(seller);
    await ok('PATCH', `/admin/acquisitions/${acqId}/stage`, { token: admin, body: { stage: 'token_to_seller', negotiation: { agreedPrice: 6900000 } } });
    await expect(page.getByText('Deal confirmed by Builtglory')).toBeVisible();
    await ok('POST', `/me/sell-requests/${sellId}/payout-schedule/confirm`, { token: seller.token });
    expect(problems).toEqual([]);
  });

  test('a seller saves a draft, resumes it and deletes it', async ({ page }) => {
    const problems = watchPage(page);
    const draftSeller = await newCustomer('Meena Draft');
    const draftTitle = `Draft Villa ${Date.now().toString().slice(-6)}`;
    await signInWeb(page, draftSeller);
    await startApartment(page);
    await page.getByPlaceholder('e.g. Bright 3 BHK in Adyar').fill(draftTitle);
    await page.getByPlaceholder('e.g. 1200').fill('980');
    await page.getByRole('button', { name: 'Save as Draft' }).click();
    await expect(page).toHaveURL(/\/listings\?tab=Drafts/);
    await expect(page.getByText('Not submitted yet')).toBeVisible();
    await expect(page.getByText(draftTitle)).toBeVisible();

    const draft = (await mySellRequests(draftSeller)).find((r) => r.propertyTitle === draftTitle);
    expect(draft).toMatchObject({ status: 'draft', specifications: { builtUpArea: 980 } });

    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(new RegExp(`/sell\\?draft=${draft._id}`));
    await expect(page.getByPlaceholder('e.g. Bright 3 BHK in Adyar')).toHaveValue(draftTitle);
    await expect(page.getByPlaceholder('e.g. 1200')).toHaveValue('980');

    await page.goto('/listings');
    await page.getByRole('button', { name: `Delete ${draftTitle}` }).click();
    await page.getByRole('button', { name: 'Delete Draft', exact: true }).click();
    await expect(page.getByText(draftTitle)).toHaveCount(0);
    await expect.poll(async () => (await mySellRequests(draftSeller)).find((r) => r.propertyTitle === draftTitle)?.status).toBe('paused');
    expect(problems).toEqual([]);
  });
});
