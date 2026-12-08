import { expect, test, type Page } from '@playwright/test';

/** Visitors land on Home as guests; account pages sit behind a sign-in prompt. */

/** The Home 'Browse by category' grid (the nav bar and footer repeat some category names). */
const categories = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Browse by category' }) });

/** An Organic page category photo, named e.g. "Plot: 4 listings, show them". */
const organicTab = (page: Page, label: string) => page.getByRole('group', { name: 'Organic categories' }).getByRole('button', { name: new RegExp(`^${label}:`) });

const noSideScroll = async (page: Page) => {
  const overflow = await page.evaluate(() => {
    const main = document.getElementById('wa-main');
    return Math.max(document.documentElement.scrollWidth - window.innerWidth, main ? main.scrollWidth - main.clientWidth : 0);
  });
  expect(overflow).toBeLessThanOrEqual(1);
};

test('a visitor lands on Home as a guest', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Choose Organic Home\./ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('home shows categories, both hero slides and the live catalog', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Browse by category' })).toBeVisible();
  await expect(categories(page).getByRole('button', { name: /^Senior\s*Citizen$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^All properties/ })).toBeVisible();
  await expect(page.getByText(/\d+ (home or plot|homes and plots) · for sale and upcoming launches/)).toBeVisible();
  await page.getByRole('button', { name: 'Show slide 2: Buy & Sell' }).click();
  await expect(page.getByRole('heading', { name: /Buy smart\.\s*Sell fast\./ })).toBeVisible();
  await page.getByRole('button', { name: 'Show slide 1: Organic' }).click();
  await page.getByRole('button', { name: 'Explore organic homes' }).click();
  await expect(page).toHaveURL(/\/organic$/);
});

test('Organic page groups the live listings by tab', async ({ page }) => {
  await page.goto('/organic?sub=plot');
  await expect(page.getByRole('heading', { name: 'Find your organic space' })).toBeVisible();
  await expect(organicTab(page, 'Plot')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Plot listings' })).toBeVisible();
  await organicTab(page, 'All').click();
  await expect(page.getByRole('heading', { name: 'All listings' })).toBeVisible();
  await expect(page).toHaveURL(/\/organic\?sub=all$/);
  await expect(page.getByRole('button', { name: 'Back to categories' })).toBeInViewport();
  await expect(page.getByText('Sample reading')).toBeVisible();
});

test('the Organic category tile and top link open the Organic page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await categories(page).getByRole('button', { name: /^Organic\s*Home$/ }).click();
  await expect(page).toHaveURL(/\/organic\?sub=homes$/);
  await expect(organicTab(page, 'Homes')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Organic', exact: true }).click();
  await expect(page).toHaveURL(/\/organic$/);
});

test('the top-bar Organic menu switches tabs on the open page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/organic');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await nav.getByRole('button', { name: 'Organic', exact: true }).hover();
  await nav.getByRole('button', { name: '3D Homes' }).click();
  await expect(page).toHaveURL(/\/organic\?sub=3d$/);
  await expect(page.getByRole('heading', { name: '3D Homes listings' })).toBeInViewport();
});

test('sellers pick from 13 categories, without Organic', async ({ page }) => {
  await page.goto('/sell');
  const picker = page.locator('#wa-main .grid').first();
  await expect(picker.getByRole('button', { name: /^Luxury\s*Mansion$/ })).toBeVisible();
  await expect(picker.getByRole('button')).toHaveCount(13);
  await expect(picker.getByRole('button', { name: /^Organic/ })).toHaveCount(0);
});

test('NRI Services and Senior Citizen open their buying modes', async ({ page }) => {
  await page.goto('/browse?nri=1');
  await expect(page.getByText('Buying from abroad (NRI)')).toBeVisible();
  await page.goto('/browse?type=senior');
  await expect(page.getByRole('heading', { name: 'Senior-friendly homes' })).toBeVisible();
  await expect(page.getByText('Senior Citizen assisted buying')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request a call back' })).toBeVisible();
});

test('visits, deals and sell history ask for a customer session', async ({ page }) => {
  await page.goto('/visits');
  await expect(page.getByText('Sign in to see your visits')).toBeVisible();
  await page.goto('/deals');
  await expect(page.getByText('Sign in to see your deals')).toBeVisible();
  await page.goto('/listings');
  await expect(page.getByText('Sign in to see your listings')).toBeVisible();
});

test('login offers password and OTP without sending a code', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Password', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'OTP', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'OTP', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Send OTP' })).toBeVisible();
});

test('search and protected areas render for a guest', async ({ page }) => {
  await page.goto('/search');
  await expect(page.getByRole('textbox', { name: 'Search' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Browse by type' })).toBeVisible();
  await page.goto('/favorites');
  await expect(page.getByText('Sign in to see saved properties')).toBeVisible();
  await page.goto('/support');
  await expect(page.getByText('Sign in to see your support tickets.')).toBeVisible();
  await page.goto('/notifications');
  await expect(page.getByText('Sign in to see notifications')).toBeVisible();
});

// Android / iOS phone widths, a tablet and a desktop.
for (const [name, width, height] of [['Android phone', 360, 800], ['iPhone', 390, 844], ['tablet', 768, 1024], ['desktop', 1440, 900]] as const) {
  test(`key screens fit a ${name} (${width}px) without sideways scrolling`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    for (const path of ['/', '/organic', '/search', '/sell', '/browse?type=apartment']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await noSideScroll(page);
    }
    await expect(page.getByRole('heading', { name: 'Apartment for sale' })).toBeVisible();
    await page.getByRole('button', { name: 'Beds' }).click();
    await expect(page.getByRole('button', { name: '5+ BHK' })).toBeVisible();
    const mapToggle = page.getByRole('button', { name: /^(Map|List)$/ });
    if (width < 1024) await expect(mapToggle).toBeVisible();
    else await expect(mapToggle).toHaveCount(0);
  });
}
