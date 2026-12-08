/* eslint-disable @next/next/no-img-element -- size comes from the caller's className, so a fixed next/image box would change the logo */

/** Full Builtglory wordmark (top nav, drawer, footer, auth screens, About, term sheet). */
export function BrandLogo({ className = '' }: { className?: string }) {
  return <img src="/img/logo.png" alt="Builtglory" className={className} />;
}

/** House-and-handshake mark without the tile (sign-in prompt, splash). */
export function BrandMark({ className = '' }: { className?: string }) {
  return <img src="/img/logo-mark.png" alt="Builtglory" className={className} />;
}
