'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { useToast } from '../../context/ToastContext';
import { loginWithApple, loginWithGoogle } from '../../services/authService';
import { errorMessage } from '../../services/api';
import { APPLE_CLIENT_ID, GOOGLE_CLIENT_ID, appleCancelled, renderGoogleButton, signInWithApple } from '../../lib/socialAuth';
import { cx } from '../../lib/format';
import type { SocialLoginResult } from '../../types/user';

const BTN = 'h-11 rounded-xl border border-ink-200 bg-white text-[14px] font-semibold text-ink-800 flex items-center justify-center gap-2 hover:border-ink-300 hover:bg-ink-50 hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-60 disabled:hover:translate-y-0';

/** Google + Apple buttons. Resolves the provider token with the API and hands back a session or a phone-verification step. */
export function SocialSignIn({ onResult }: { onResult: (result: SocialLoginResult) => void }) {
  const { toast, toastError } = useToast();
  const googleRef = useRef<HTMLDivElement>(null);
  const onResultRef = useRef(onResult);
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);
  const [googleFailed, setGoogleFailed] = useState(false);

  useEffect(() => { onResultRef.current = onResult; }, [onResult]);

  useEffect(() => {
    const el = googleRef.current;
    if (!GOOGLE_CLIENT_ID || !el) return undefined;
    let live = true;
    const render = () => renderGoogleButton(el, (idToken, nonce) => {
      setBusy('google');
      loginWithGoogle(idToken, nonce)
        .then((r) => { if (live) onResultRef.current(r); })
        .catch((e: unknown) => { if (live) toastError(errorMessage(e, 'Google sign-in failed. Please try again.')); })
        .finally(() => {
          if (!live) return;
          setBusy(null);
          void render().catch(() => {});
        });
    });
    render().catch((e: unknown) => { if (live) { setGoogleFailed(true); toastError(errorMessage(e, 'Google sign-in is unavailable right now.')); } });
    return () => { live = false; };
  }, [toastError]);

  const notSetUp = (name: string) => toast(`${name} sign-in isn't set up yet — continue with your mobile number`, 'info');

  const apple = async () => {
    if (!APPLE_CLIENT_ID) { notSetUp('Apple'); return; }
    setBusy('apple');
    try {
      const { identityToken, nonce, name } = await signInWithApple();
      onResult(await loginWithApple(identityToken, nonce, name));
    } catch (e) {
      if (!appleCancelled(e)) toastError(errorMessage(e, 'Apple sign-in failed. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  const spinner = <Icon name="loader-circle" size={17} style={{ animation: 'spin .8s linear infinite' }} />;
  return (
    <div className="grid grid-cols-2 gap-3">
      {GOOGLE_CLIENT_ID && !googleFailed ? (
        <div className="relative h-11 flex items-center justify-center overflow-hidden rounded-xl" aria-busy={busy === 'google'}>
          <div ref={googleRef} className={cx('w-full flex justify-center', busy === 'google' && 'opacity-40 pointer-events-none')} />
          {busy === 'google' && <span className="absolute inset-0 grid place-items-center">{spinner}</span>}
        </div>
      ) : (
        <button type="button" onClick={() => (googleFailed ? toastError('Google sign-in is unavailable right now. Please try again later.') : notSetUp('Google'))} className={BTN}><Icon name="chrome" size={17} />Google</button>
      )}
      <button type="button" onClick={() => void apple()} disabled={busy !== null} className={BTN}>
        {busy === 'apple' ? spinner : <Icon name="apple" size={17} />}Apple
      </button>
    </div>
  );
}
