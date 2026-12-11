import { expect, test, type Page } from '@playwright/test';
import { api, newCustomer, newPhone, ok, otpFor, watchPage } from './stack';

async function typeOtp(page: Page, phone: string) {
  await expect(page.getByRole('heading', { name: 'Verify your number' })).toBeVisible();
  const otp = await otpFor(phone);
  for (let i = 0; i < 6; i += 1) await page.getByLabel(`Digit ${i + 1}`).fill(otp.charAt(i));
  await page.getByRole('button', { name: 'Verify & continue' }).click();
}

const submitLogin = (page: Page) => page.getByRole('button', { name: 'Log in', exact: true }).last().click();

test.describe('Web · sign up, sign in, password reset, sign out', () => {
  test('a new customer signs up with OTP and a password, then the account exists with that profile', async ({ page }) => {
    const problems = watchPage(page);
    const phone = newPhone();
    await page.goto('/login?mode=signup');
    await page.getByLabel('Full name').fill('Asha Flow');
    await page.getByLabel('Mobile number').fill(phone);
    await page.getByLabel('Email').fill(`asha.${phone}@builtglory.test`);
    await page.getByLabel('Password', { exact: true }).fill('Flow#Pass2026');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await typeOtp(page, phone);
    await expect(page.getByRole('heading', { name: 'Welcome, Asha!' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue to Builtglory' }).click();
    await expect(page).not.toHaveURL(/\/login/);

    const login = await ok('POST', '/auth/customer/password/login', { body: { identifier: phone, password: 'Flow#Pass2026' } });
    const me = await ok('GET', '/me', { token: login.accessToken });
    expect(me).toMatchObject({ name: 'Asha Flow', email: `asha.${phone}@builtglory.test` });
    expect(problems).toEqual([]);
  });

  test('an existing customer logs in with password, sees their name, and logs out', async ({ page }) => {
    const customer = await newCustomer('Ravi Password');
    await ok('PUT', '/me/password', { token: customer.token, body: { password: 'Ravi#Pass2026' } });

    await page.goto('/login?mode=login');
    await page.getByLabel('Phone or email').fill(customer.phone);
    await page.getByLabel('Password', { exact: true }).fill('wrong-password-1');
    await submitLogin(page);
    await expect(page.getByText(/incorrect|invalid|wrong/i).first()).toBeVisible();

    await page.getByLabel('Password', { exact: true }).fill('Ravi#Pass2026');
    await submitLogin(page);
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue to Builtglory' }).click();
    await page.goto('/profile');
    await expect(page.getByText('Ravi Password').first()).toBeVisible();

    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Log out$/ }).click();
    await page.goto('/visits');
    await expect(page.getByText(/log in|sign in/i).first()).toBeVisible();
    const refreshed = await api('POST', '/auth/refresh', { body: { refreshToken: customer.refreshToken } });
    expect(refreshed.status, 'the API-issued session is independent of the browser session').toBe(200);
  });

  test('a customer logs in with OTP; a wrong code is rejected first', async ({ page }) => {
    const customer = await newCustomer('Meena Otp');
    await page.goto('/login?mode=login');
    await page.getByRole('button', { name: 'OTP', exact: true }).click();
    await page.getByLabel('Mobile number').fill(customer.phone);
    await page.getByRole('button', { name: 'Send OTP' }).click();
    await expect(page.getByRole('heading', { name: 'Verify your number' })).toBeVisible();
    const real = await otpFor(customer.phone);
    const wrong = real === '000000' ? '111111' : '000000';
    for (let i = 0; i < 6; i += 1) await page.getByLabel(`Digit ${i + 1}`).fill(wrong.charAt(i));
    await page.getByRole('button', { name: 'Verify & continue' }).click();
    await expect(page.getByText('Invalid OTP.')).toBeVisible();
    for (let i = 0; i < 6; i += 1) await page.getByLabel(`Digit ${i + 1}`).fill(real.charAt(i));
    await page.getByRole('button', { name: 'Verify & continue' }).click();
    await expect(page.getByRole('heading', { name: 'Create a password' })).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill('Meena#Pass2026');
    await page.getByLabel('Confirm password').fill('Meena#Pass2026');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible();
    await ok('POST', '/auth/customer/password/login', { body: { identifier: customer.phone, password: 'Meena#Pass2026' } });
  });

  test('forgot password resets it with an OTP; the old password stops working', async ({ page }) => {
    const customer = await newCustomer('Kiran Reset');
    await ok('PUT', '/me/password', { token: customer.token, body: { password: 'Old#Pass2026' } });
    await page.goto('/login?mode=login');
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.getByLabel('Mobile number').fill(customer.phone);
    await page.getByRole('button', { name: 'Send reset code' }).click();
    await expect(page.getByRole('heading', { name: 'Verify your number' })).toBeVisible();
    const otp = await otpFor(customer.phone);
    for (let i = 0; i < 6; i += 1) await page.getByLabel(`Digit ${i + 1}`).fill(otp.charAt(i));
    await page.getByRole('button', { name: 'Verify & continue' }).click();
    await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    await page.getByLabel('New password').fill('New#Pass2026');
    await page.getByLabel('Confirm password').fill('New#Pass2026');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    expect((await api('POST', '/auth/customer/password/login', { body: { identifier: customer.phone, password: 'Old#Pass2026' } })).status).toBe(401);
    await ok('POST', '/auth/customer/password/login', { body: { identifier: customer.phone, password: 'New#Pass2026' } });
  });

  test('protected pages send a guest to sign in, then open Home', async ({ page }) => {
    const customer = await newCustomer('Guest Return');
    await ok('PUT', '/me/password', { token: customer.token, body: { password: 'Guest#Pass2026' } });
    await page.goto('/favorites');
    await expect(page.getByText(/log in|sign in/i).first()).toBeVisible();
    await page.goto('/login?mode=login&next=%2Ffavorites');
    await page.getByLabel('Phone or email').fill(customer.phone);
    await page.getByLabel('Password', { exact: true }).fill('Guest#Pass2026');
    await submitLogin(page);
    await page.getByRole('button', { name: 'Continue to Builtglory' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page).not.toHaveURL(/\/favorites/);
  });
});
