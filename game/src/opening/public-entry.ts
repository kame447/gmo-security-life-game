/** Public launch has no review/query-controlled gameplay. Run before importing any game module. */
const url = new URL(location.href);
for (const key of [...url.searchParams.keys()]) {
  // Campaign attribution is harmless; all gameplay/testing options are private to review builds.
  if (!/^utm_[a-z_]+$/i.test(key)) url.searchParams.delete(key);
}
if (url.href !== location.href) history.replaceState(history.state, '', url.href);

void import('./entry').catch(error => {
  console.error('ゲームを起動できませんでした', error);
  const warning = document.getElementById('opening-error');
  const menu = document.getElementById('opening-menu');
  if (warning && menu) {
    warning.textContent = 'ゲームを起動できませんでした。再読み込みしてください。';
    warning.hidden = false;
    menu.hidden = false;
  }
});
