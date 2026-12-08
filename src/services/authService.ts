import { apiSend } from './api';
import { getDeviceId, getRefreshToken } from '../lib/authStorage';
import type { AuthSession, OtpSendResult, PhoneVerifiedResult, SocialLoginResult } from '../types/user';

type OtpPurpose = 'login' | 'change_phone';

/** POST /auth/customer/otp/send — body: countryCode, phone (10 digits), deviceId, purpose. */
export function sendCustomerOtp(phone: string, purpose: OtpPurpose = 'login') {
  return apiSend<OtpSendResult>('POST', '/auth/customer/otp/send', { countryCode: '+91', phone, deviceId: getDeviceId(), purpose });
}

/** POST /auth/customer/otp/verify — 6-digit OTP. `socialToken` finishes a Google / Apple sign-in by linking it to this phone. */
export function verifyCustomerOtp(phone: string, otp: string, requestId?: string | null, socialToken?: string | null) {
  return apiSend<AuthSession>('POST', '/auth/customer/otp/verify', { countryCode: '+91', phone, otp, requestId: requestId ?? null, purpose: 'login', ...(socialToken ? { socialToken } : {}) });
}

/** POST /auth/customer/oauth/google — Google ID token plus the nonce it was minted with. */
export function loginWithGoogle(idToken: string, nonce: string) {
  return apiSend<SocialLoginResult>('POST', '/auth/customer/oauth/google', { idToken, nonce });
}

/** POST /auth/customer/oauth/apple — Apple identity token; `name` is only present on the first authorization. */
export function loginWithApple(identityToken: string, nonce: string, name?: { firstName?: string; lastName?: string }) {
  return apiSend<SocialLoginResult>('POST', '/auth/customer/oauth/apple', { identityToken, nonce, ...(name ? { name } : {}) });
}

export function verifyPhoneChangeOtp(phone: string, otp: string, requestId?: string | null) {
  return apiSend<PhoneVerifiedResult>('POST', '/auth/customer/otp/verify', { countryCode: '+91', phone, otp, requestId: requestId ?? null, purpose: 'change_phone' });
}

/** POST /auth/customer/password/login — phone or email plus password. */
export function loginWithPassword(identifier: string, password: string) {
  return apiSend<AuthSession>('POST', '/auth/customer/password/login', { identifier, password });
}

/** PUT /me/password — create a password, or change it when currentPassword is sent. */
export function setPassword(password: string, currentPassword?: string) {
  return apiSend<{ updated: boolean; hasPassword?: boolean }>('PUT', '/me/password', {
    password,
    ...(currentPassword ? { currentPassword } : {}),
  });
}

/** POST /auth/customer/password/forgot — sends a reset OTP to an account that already has a password. */
export function forgotPassword(phone: string) {
  return apiSend<OtpSendResult>('POST', '/auth/customer/password/forgot', { countryCode: '+91', phone, deviceId: getDeviceId() });
}

/** POST /auth/customer/password/reset */
export function resetPassword(phone: string, otp: string, newPassword: string, requestId?: string | null) {
  return apiSend<{ reset: boolean }>('POST', '/auth/customer/password/reset', { countryCode: '+91', phone, otp, requestId: requestId ?? null, newPassword });
}

/** POST /auth/logout — revokes the refresh token and blacklists the access token. */
export async function logout() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return;
  await apiSend<{ revoked: boolean }>('POST', '/auth/logout', { refreshToken });
}
