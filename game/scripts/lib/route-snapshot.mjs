// Only the driver's read-only planning snapshot is retried. A static
// disconnection is fatal immediately; actors must actually move to clear a route.
export async function waitForRouteSnapshot(plan, wait, { attempts = 16, intervalMs = 250, onBlocked = () => {} } = {}) {
  let snapshot = await plan();
  if (snapshot.route || !snapshot.staticReachable) return snapshot;
  onBlocked(snapshot);
  for (let i = 0; i < attempts; i++) {
    await wait(intervalMs);
    snapshot = await plan();
    if (snapshot.route || !snapshot.staticReachable) return snapshot;
  }
  return snapshot;
}
