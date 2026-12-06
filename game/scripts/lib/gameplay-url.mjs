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
  // Trains run every 90 s in play; browser checks use a 30 s timetable so waits for a train stay short.
  url.searchParams.set('trainInterval', process.env.SLG_TRAIN_INTERVAL || '30');
  return url.href;
}
