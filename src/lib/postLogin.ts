/**
 * Where a successful sign-in goes.
 * A previous page, deep link, or `next` query is never used.
 * An account that still needs a name finishes setup, then Home.
 */
export function postLoginHref(needsProfile: boolean): string {
  return needsProfile ? '/onboarding?stage=setup' : '/';
}
