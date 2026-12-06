import type { PhoneModel } from '../phone/model';

// The game clipboard is independent of the device clipboard.
const copiedAddresses = new WeakMap<PhoneModel, string>();

export function copyGameMailAddress(model: PhoneModel): void {
  copiedAddresses.set(model, model.gameMailAddress);
}

export function copiedGameMailAddress(model: PhoneModel): string | undefined {
  return copiedAddresses.get(model);
}
