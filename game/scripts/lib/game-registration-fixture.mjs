import assert from 'node:assert/strict';

// These fixed values belong only to isolated local game test contexts.
// The production generator and account checks are unchanged.
const sampleCode = '314159';
export async function useGameRegistrationFixture(context, url) {
  await context.addInitScript(origin => {
    if (location.origin === origin) Math.random = () => 0.31415925;
  }, new URL(url).origin);
}

export async function confirmGameFixture(page, press, id, subject) {
  await page.locator('[data-app-password="code"]').waitFor();
  await press(page.getByRole('button', { name: 'メールを確認', exact: true }));
  await press(page.locator('[data-mail^="login-code-' + id + '-"]').filter({ hasText: subject }).first());
  assert.ok((await page.locator('[data-mail-detail]').innerText()).includes(sampleCode), 'fixture message is displayed');
  await press('#phone-home');
  await press('[data-app="' + id + '"]');
  await page.locator('[data-app-password="code"]').waitFor();
  await page.locator('[data-login-code]').fill('000000');
  await press('[data-code-submit]');
  await page.getByRole('status').filter({ hasText: '認証コードが違います。' }).waitFor();
  assert.equal(await page.locator('[data-puzzle-app], [data-social-guest], [data-story-index]').count(), 0);
  await page.locator('[data-login-code]').fill(sampleCode);
  await press('[data-code-submit]');
  await page.locator(id === 'picdays' ? '[data-social-app]' : '[data-puzzle-app]').waitFor();
}

export async function registerGameFixture(page, press, id, sampleWord) {
  const addressField = page.locator('[data-account-email]');
  await addressField.waitFor();
  assert.equal(await addressField.inputValue(), '', 'new forms start empty');
  await press(page.getByRole('button', { name: 'メールアプリで確認', exact: true }));
  await press('[data-mail-account-open]');
  assert.equal(await page.locator('[data-mail-own-address]').innerText(), 'player@life-mail.example');
  await press('[data-mail-address-copy]');
  await press('#phone-home');
  await press('[data-app="' + id + '"]');
  await press('[data-mail-address-paste]');
  assert.equal(await addressField.inputValue(), 'player@life-mail.example');
  await page.locator('[data-password-field="new"]').fill(sampleWord);
  await page.locator('[data-password-field="confirm"]').fill(sampleWord);
  await press('[data-password-submit]');
  await page.locator('[data-registration-code]').waitFor();
  await confirmGameFixture(page, press, id, 'アカウント登録認証コード');
}
