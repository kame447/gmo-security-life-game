let ambientSeed;

export function recordAmbientSeed(seed) {
  if (ambientSeed === undefined) {
    process.once('exit', code => {
      if (code !== 0) console.error(`E2E ambient seed: ${ambientSeed}`);
    });
  }
  ambientSeed = seed;
}

/** 通常ゲームの検査ではタイトルのみ省略する。タイトルは専用E2Eで確認する。 */
export function gameplayUrl(raw) {
  const url = new URL(raw);
  recordAmbientSeed(url.searchParams.get('ambientSeed') ?? 'classic');
  url.searchParams.set('skipOpening', '1');
  return url.href;
}
