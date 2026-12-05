import { describe, it, expect, vi } from 'vitest';
import { fictionalAccountToken, sha256Fallback } from '../src/phone/fictional-account-token';
describe('fictional account token LAN compatibility',()=>{
  it.each([["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"], ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"], ["あいうえお", "fdb481ea956fdb654afcc327cff9b626966b2abdabc3f3e6dbcb1667a888ed9a"], ["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318"], ["xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "04c26261370ee7541549d16dee320c723e3fd14671e66a099afe0a377c16888e"], ["日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日日", "d73fcaa7c8eafd4daf591c5a32903299d7eb9b13b30dbe3aef7445e70937ae67"]])('matches the SHA-256 reference', (value,expected)=>{
    expect(sha256Fallback(new TextEncoder().encode(value))).toBe(expected);
  });
  it('uses the same token when Web Crypto is unavailable on HTTP', async () => {
    const reference = await fictionalAccountToken('game-only-example');
    vi.stubGlobal('crypto', {});
    try {
      expect(await fictionalAccountToken('game-only-example')).toBe(reference);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('keeps the same token as existing accounts',async()=>{
    expect(await fictionalAccountToken('fictional-demo-704')).toBe('e12c85e29a16b63472c68301de34ce9cf01466f2e39c044897b991380fae29df');
  });
});
