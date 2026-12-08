import type { AuthSession, SocialLoginResult, SocialPhoneRequired } from '../types/user';

export type SocialProvider = 'google' | 'apple';

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
export const APPLE_CLIENT_ID = process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || '';
const APPLE_REDIRECT_URI = process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI || '';

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';
const APPLE_SCRIPT = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';

interface GoogleCredentialResponse { credential?: string }
interface GoogleIdApi {
  initialize(config: { client_id: string; callback: (r: GoogleCredentialResponse) => void; nonce?: string; ux_mode?: 'popup'; auto_select?: boolean; itp_support?: boolean }): void;
  renderButton(el: HTMLElement, options: Record<string, unknown>): void;
}
interface AppleSignInResponse {
  authorization?: { id_token?: string };
  user?: { email?: string; name?: { firstName?: string; lastName?: string } };
}
interface AppleIdApi {
  auth: {
    init(config: { clientId: string; scope: string; redirectURI: string; state?: string; nonce?: string; usePopup: boolean }): void;
    signIn(): Promise<AppleSignInResponse>;
  };
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdApi } };
    AppleID?: AppleIdApi;
  }
}

export const isSocialPhoneRequired = (r: SocialLoginResult): r is SocialPhoneRequired => 'needsPhoneVerification' in r && r.needsPhoneVerification === true;
export const isSocialSession = (r: SocialLoginResult): r is AuthSession => 'accessToken' in r && Boolean(r.accessToken);

/** Random value bound into the provider token; the API checks it so a token minted for another page can't be replayed here. */
export function newNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Apple sends the name only on the first authorization. */
export function appleName(user: AppleSignInResponse['user']): { firstName?: string; lastName?: string } | undefined {
  const firstName = user?.name?.firstName?.trim();
  const lastName = user?.name?.lastName?.trim();
  if (!firstName && !lastName) return undefined;
  return { ...(firstName ? { firstName } : {}), ...(lastName ? { lastName } : {}) };
}

/** True when the user closed the Apple popup themselves; not an error worth showing. */
export const appleCancelled = (e: unknown) => {
  const code = typeof e === 'object' && e && 'error' in e ? String((e as { error: unknown }).error) : '';
  return code === 'popup_closed_by_user' || code === 'user_cancelled_authorize' || code === 'user_trigger_new_signin_flow';
};

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string) {
  const cached = scripts.get(src);
  if (cached) return cached;
  const p = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => { scripts.delete(src); reject(new Error('Could not load the sign-in service. Check your connection and try again.')); };
    document.head.appendChild(el);
  });
  scripts.set(src, p);
  return p;
}

/** Renders Google's own button into `el`; `onCredential` receives the ID token and the nonce it was minted with. */
export async function renderGoogleButton(el: HTMLElement, onCredential: (idToken: string, nonce: string) => void) {
  await loadScript(GOOGLE_SCRIPT);
  const api = window.google?.accounts?.id;
  if (!api) throw new Error('Google sign-in is unavailable right now.');
  const nonce = newNonce();
  api.initialize({ client_id: GOOGLE_CLIENT_ID, nonce, ux_mode: 'popup', auto_select: false, itp_support: true, callback: (r) => { if (r.credential) onCredential(r.credential, nonce); } });
  el.innerHTML = '';
  api.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width: Math.min(400, Math.max(160, Math.round(el.clientWidth || 200))) });
}

/** Opens the Apple popup and resolves with the identity token, nonce and first-time name. */
export async function signInWithApple() {
  await loadScript(APPLE_SCRIPT);
  const api = window.AppleID;
  if (!api) throw new Error('Apple sign-in is unavailable right now.');
  const nonce = newNonce();
  api.auth.init({ clientId: APPLE_CLIENT_ID, scope: 'name email', redirectURI: APPLE_REDIRECT_URI || `${window.location.origin}/login`, state: newNonce(), nonce, usePopup: true });
  const res = await api.auth.signIn();
  const identityToken = res.authorization?.id_token;
  if (!identityToken) throw new Error('Apple did not return a sign-in token. Please try again.');
  return { identityToken, nonce, name: appleName(res.user) };
}
