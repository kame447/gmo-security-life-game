// Shared by the local full test and CI's independently scheduled viewport runs.
export const railViewports = Object.freeze([
  Object.freeze(['desktop', 1280, 800, false]),
  Object.freeze(['portrait', 390, 844, true]),
  Object.freeze(['landscape', 844, 390, true]),
]);

export function selectRailViewports(args) {
  if (args.length === 0) return railViewports;
  if (args.length === 2 && args[0] === '--viewport') {
    const selected = railViewports.find(([name]) => name === args[1]);
    if (selected) return [selected];
  }
  throw new Error('Usage: e2e-rail-structure.mjs [--viewport desktop|portrait|landscape]');
}
