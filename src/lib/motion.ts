/** True when the visitor asked the system for less motion (carousels hold still, hero videos stay on their poster). */
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
