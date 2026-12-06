import { describe, expect, it, vi } from 'vitest';
import { worldEditorSavePlugin } from '../scripts/world-editor-save.mjs';

const origin = 'http://127.0.0.1:5173';
const headers = { host: '127.0.0.1:5173', origin, 'x-world-editor': '1', 'content-type': 'application/json' };
type Request = { url: string; method: string; headers: Record<string, string>; [Symbol.asyncIterator]: () => AsyncIterator<string> };
type Response = { statusCode: number; setHeader: (name: string, value: string) => void; end: (value: string) => void };
type Middleware = (req: Request, res: Response, next: () => void) => Promise<void>;

async function invoke({ url = '/__world-editor/save', method = 'POST', host = '127.0.0.1', address = true,
  requestHeaders = headers, body = '{' } = {}) {
  let middleware: Middleware | undefined;
  const configure = worldEditorSavePlugin().configureServer;
  if (typeof configure !== 'function') throw new Error('Expected a configureServer hook');
  configure({
    config: { server: { host }, root: '/nonexistent-test-root' },
    httpServer: { address: () => address ? { port: 5173 } : null },
    middlewares: { use: (value: Middleware) => { middleware = value; } },
  } as unknown as Parameters<typeof configure>[0]);
  const consume = vi.fn();
  const request = { url, method, headers: requestHeaders, async *[Symbol.asyncIterator]() { consume(); yield body; } };
  const response = { statusCode: 0, setHeader: vi.fn(), end: vi.fn() };
  const next = vi.fn();
  await middleware!(request, response, next);
  return { response, consume, next };
}

describe('world editor HTTP save boundary', () => {
  it('passes unrelated routes through without consuming a body', async () => {
    const { next, consume, response } = await invoke({ url: '/assets/example.js' });
    expect(next).toHaveBeenCalledOnce();
    expect(consume).not.toHaveBeenCalled();
    expect(response.end).not.toHaveBeenCalled();
  });
  it('reports availability on the loopback development server only', async () => {
    const { response, consume } = await invoke({ url: '/__world-editor/status?probe=1', method: 'GET' });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.end.mock.calls[0][0])).toEqual({ enabled: true });
    expect(consume).not.toHaveBeenCalled();
  });
  it.each([
    { host: '0.0.0.0' }, { address: false }, { requestHeaders: { ...headers, host: 'example.invalid' } },
    { requestHeaders: { ...headers, origin: 'http://example.invalid' } },
    { requestHeaders: { ...headers, origin: '' } },
    { requestHeaders: { ...headers, 'x-world-editor': '' } },
    { requestHeaders: { ...headers, 'content-type': 'text/plain' } },
  ])('rejects disallowed save context before reading the body: %j', async options => {
    for (const url of ['/__world-editor/save', '/__world-editor/preview']) {
      const { response, consume, next } = await invoke({ ...options, url });
      expect(response.statusCode).toBe(403);
      expect(consume).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  });
  it.each([{ method: 'GET' }, { method: 'DELETE' }, { url: '/__world-editor/unknown' }])('rejects unsupported operation: %j', async options => {
    const { response, consume } = await invoke(options);
    expect(response.statusCode).toBe(405);
    expect(consume).not.toHaveBeenCalled();
  });
  it('accepts same-origin JSON headers but rejects malformed data without writing', async () => {
    const { response, consume } = await invoke({ requestHeaders: { ...headers, 'content-type': 'application/json; charset=utf-8' } });
    expect(consume).toHaveBeenCalledOnce();
    expect(response.statusCode).toBe(400);
  });
});
