import type { PhoneModel } from '../phone/model';

// Keep an in-game fallback for browsers which deny access to the system clipboard.
const copiedAddresses = new WeakMap<PhoneModel, string>();

export async function copyGameMailAddress(model: PhoneModel): Promise<boolean> {
  const address = model.gameMailAddress;
  copiedAddresses.set(model, address);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(address);
      return true;
    }
  } catch { /* Some previews and browsers disallow the Clipboard API. */ }
  // Legacy fallback for non-secure local previews. Never claim device success
  // unless the browser reports that it actually copied the text.
  const active = document.activeElement;
  const field = document.createElement('textarea');
  field.value = address;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none;font-size:16px';
  document.body.append(field);
  try {
    field.select();
    field.setSelectionRange(0, address.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (active instanceof HTMLElement) active.focus({ preventScroll: true });
  }
}

export function copiedGameMailAddress(model: PhoneModel): string | undefined {
  return copiedAddresses.get(model);
}
