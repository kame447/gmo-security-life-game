// API の Lambda（仮置き）。
// 認証は API Gateway の JWT オーソライザーが済ませ、検証済みの claims が event に入る。
// クラウドセーブの読み書き（Issue #20）はここに実装する。テーブル名は環境変数 TABLE_NAME。

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  const route = `${event.requestContext?.http?.method} ${event.rawPath}`;

  if (route === 'GET /api/health') {
    return json(200, { ok: true });
  }

  // ここから先は API Gateway で認証済み。ユーザーの識別には sub を使う
  const sub = event.requestContext?.authorizer?.jwt?.claims?.sub;
  if (!sub) {
    return json(401, { error: 'unauthorized' });
  }

  if (route === 'GET /api/me') {
    return json(200, { sub });
  }

  return json(501, { error: 'not implemented' });
};
