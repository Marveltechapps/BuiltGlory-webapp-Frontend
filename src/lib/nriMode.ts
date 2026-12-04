// "Buying from abroad" mode: set by Buy › NRI Services, read by the enquiry form so NRI buyers
// see the Buy only / Buy + Builtglory Maintenance choice without re-selecting it. Tab-scoped.
const KEY = 'bg.nriMode';

export function setNriMode(on: boolean) {
  try {
    if (on) sessionStorage.setItem(KEY, '1');
    else sessionStorage.removeItem(KEY);
  } catch { /* storage blocked — the enquiry toggle still works */ }
}

export function isNriMode() {
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
}
