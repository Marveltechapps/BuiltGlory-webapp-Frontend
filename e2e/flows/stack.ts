/**
 * Shared helpers for the cross-app E2E flows. They run only against the isolated stack started by
 * `node scripts/e2e-stack.mjs` in BG-Service (API :5101, in-memory MongoDB, Redis DB 14).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Browser, type Page } from '@playwright/test';

export type Fixture = { id: string; title: string; type: string; price: number; photo: string };
export type Stack = {
  api: string;
  apiV1: string;
  redisDb: string;
  admin: { email: string; password: string };
  web: string;
  dashboard: string;
  samplePng: string;
  samplePdf: string;
  properties: Record<'villa' | 'apartment' | 'nri' | 'plot' | 'organic' | 'commercial' | 'farmhouse' | 'holiday', Fixture>;
};

const STACK_FILE = process.env.E2E_STACK_FILE || path.resolve(__dirname, '../../../BG-Service/.e2e/stack.json');

export function loadStack(): Stack {
  if (!fs.existsSync(STACK_FILE)) throw new Error(`Start the E2E stack first: cd BG-Service && node scripts/e2e-stack.mjs (missing ${STACK_FILE})`);
  const stack = JSON.parse(fs.readFileSync(STACK_FILE, 'utf8')) as Stack;
  if (!/:5101$/.test(stack.api)) throw new Error(`Refusing to run flows against ${stack.api}; only the isolated E2E API is allowed`);
  return stack;
}

// Read on first use: test files are collected before Playwright's webServer has started the stack.
let loaded: Stack | undefined;
export const stack = new Proxy({} as Stack, {
  get: (_target, key) => (loaded ??= loadStack())[key as keyof Stack],
});

export type ApiResult<T = any> = { status: number; body: { data: T; meta?: Record<string, unknown>; error?: { code: string; message: string } } };

export async function api<T = any>(method: string, url: string, opts: { token?: string; body?: unknown; form?: FormData } = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(stack.apiV1 + url, { method, headers, body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** Calls the API and fails the test with the response body when the status is unexpected. */
export async function ok<T = any>(method: string, url: string, opts: { token?: string; body?: unknown; form?: FormData; expect?: number | number[] } = {}) {
  const res = await api<T>(method, url, opts);
  const allowed = opts.expect === undefined ? [200, 201] : Array.isArray(opts.expect) ? opts.expect : [opts.expect];
  expect(allowed, `${method} ${url} → ${res.status} ${JSON.stringify(res.body).slice(0, 600)}`).toContain(res.status);
  return res.body.data;
}

const redis = (...args: string[]) => execFileSync('redis-cli', ['-n', stack.redisDb, ...args], { encoding: 'utf8' }).trim();

/** The API runs with SMS_DELIVERY_MODE=log, which keeps the plain OTP readable in Redis for tests. */
export async function otpFor(phone: string): Promise<string> {
  for (let i = 0; i < 40; i += 1) {
    const requestId = redis('GET', `otp:latest:91${phone}`);
    const otp = requestId ? redis('GET', `otp:plain:${requestId}`) : '';
    if (/^\d{6}$/.test(otp)) return otp;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No OTP in Redis for ${phone}`);
}

let seq = 0;
/** Unique Indian mobile numbers per run, starting with 6-9 so the clients accept them. */
export const newPhone = () => `${7 + (seq % 3)}${String(Date.now()).slice(-7)}${String(++seq).padStart(2, '0')}`.slice(0, 10);

export type Customer = { phone: string; name: string; email: string; token: string; refreshToken: string; userId: string };

export async function newCustomer(name = 'E2E Customer', profile: Record<string, unknown> = {}): Promise<Customer> {
  const phone = newPhone();
  const send = await ok('POST', '/auth/customer/otp/send', { body: { phone, countryCode: '+91' } });
  const verify = await ok('POST', '/auth/customer/otp/verify', { body: { phone, countryCode: '+91', otp: await otpFor(phone), requestId: send.requestId } });
  const email = `e2e.${phone}@builtglory.test`;
  await ok('PATCH', '/me', { token: verify.accessToken, body: { name, email, role: 'both', userType: 'resident', city: 'Coimbatore', ...profile } });
  return { phone, name, email, token: verify.accessToken, refreshToken: verify.refreshToken, userId: String(verify.user._id || verify.user.id) };
}

/** Puts a customer session into the web app's storage before any page script runs. */
export async function signInWeb(page: Page, customer: Pick<Customer, 'token' | 'refreshToken'>) {
  const session = { access: customer.token, refresh: customer.refreshToken };
  await page.addInitScript((tokens: { access: string; refresh: string }) => {
    window.localStorage.setItem('bg_access_token', tokens.access);
    window.localStorage.setItem('bg_refresh_token', tokens.refresh);
    window.localStorage.removeItem('bg_guest');
  }, session);
}

let adminTokenCache: { token: string; at: number } | null = null;
export async function adminToken() {
  if (adminTokenCache && Date.now() - adminTokenCache.at < 5 * 60_000) return adminTokenCache.token;
  const data = await ok('POST', '/auth/admin/login', { body: stack.admin });
  adminTokenCache = { token: data.accessToken, at: Date.now() };
  return data.accessToken as string;
}

/** Opens the dashboard in a separate browser context, signed in through its real login form. */
export async function dashboardPage(browser: Browser, creds = stack.admin) {
  const context = await browser.newContext({ baseURL: stack.dashboard });
  const page = await context.newPage();
  await page.goto('/login');
  await page.locator('#email').fill(creds.email);
  await page.locator('#password').fill(creds.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/admin\//, { timeout: 30_000 });
  return page;
}

/** Collects API 5xx responses and uncaught page errors so a flow fails on hidden breakage. */
export function watchPage(page: Page) {
  const problems: string[] = [];
  page.on('response', (res) => {
    if (res.url().startsWith(stack.api) && res.status() >= 500) problems.push(`${res.status()} ${res.request().method()} ${res.url()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  return problems;
}

/** Uploads a real file through POST /documents (the stack stores it on local disk). */
export async function uploadDoc(token: string, fields: { purpose: string; ownerType: string; ownerId: string; documentType: string }, kind: 'png' | 'pdf' = 'pdf') {
  const file = kind === 'png' ? stack.samplePng : stack.samplePdf;
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(file)], { type: kind === 'png' ? 'image/png' : 'application/pdf' }), path.basename(file));
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return ok('POST', '/documents', { token, form });
}

/** Customer submits PAN + Aadhaar, then an admin verifies them, as the dashboard KYC review does. */
export async function completeKyc(customer: Customer) {
  const docs = [];
  for (const type of ['pan', 'aadhaar']) {
    const doc = await uploadDoc(customer.token, { purpose: 'kyc', ownerType: 'user', ownerId: customer.userId, documentType: type });
    docs.push({ documentId: String(doc._id || doc.id), type });
  }
  await ok('POST', '/me/kyc', { token: customer.token, body: { documents: docs } });
  const admin = await adminToken();
  const user = await ok('GET', `/admin/users/${customer.userId}`, { token: admin });
  await ok('PATCH', `/admin/users/${customer.userId}/kyc`, {
    token: admin,
    body: { status: 'verified', documentUpdates: (user.kycDocuments || []).map((d: any) => ({ documentId: String(d._id), status: 'verified' })) }
  });
}

let listingSeq = 0;
/** Publishes a fresh listing the way the dashboard does, so journeys that reserve or sell a home don't touch shared fixtures. */
export async function listProperty(title: string, overrides: Record<string, unknown> = {}) {
  const token = await adminToken();
  const created = await ok('POST', '/admin/properties', {
    token,
    body: {
      title,
      description: `${title}, listed by the E2E flows.`,
      type: 'apartment',
      status: 'draft',
      price: 6400000 + (++listingSeq * 10000),
      isNegotiable: true,
      address: { line1: `${listingSeq} Flow Street`, locality: 'Peelamedu', city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641004' },
      specs: { bhk: 2, builtUpArea: 1100, floor: 3, totalFloors: 8 },
      amenities: ['Parking', 'Lift'],
      ...overrides
    }
  });
  const id = String(created._id || created.id);
  const photo = await uploadDoc(token, { purpose: 'property_media', ownerType: 'property', ownerId: id, documentType: 'photo' }, 'png');
  await ok('PATCH', `/admin/properties/${id}`, { token, body: { media: { photos: [photo.url], coverPhoto: photo.url }, isVisibleOnApp: true } });
  await ok('PATCH', `/admin/properties/${id}/status`, { token, body: { status: 'available' } });
  return { id, title };
}

export const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
