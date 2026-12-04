/* eslint-disable @next/next/no-img-element -- size comes from the caller's className, so a fixed next/image box would change the logo */

/** App icon (rounded tile) — auth screens, About, term sheet. */
export function LogoMark({ className = '' }: { className?: string }) {
  return <img src="/logo.png" alt="" className={className} />;
}

/** Full Builtglory wordmark (top nav, drawer, footer). */
export function BrandLogo({ className = '' }: { className?: string }) {
  return <img src="/img/logo.png" alt="Builtglory" className={className} />;
}

/** House-and-handshake mark without the tile (sign-in prompt). */
export function BrandMark({ className = '' }: { className?: string }) {
  return <img src="/img/logo-mark.png" alt="Builtglory" className={className} />;
}
