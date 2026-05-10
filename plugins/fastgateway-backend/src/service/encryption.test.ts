import { Encryptor } from './encryption';

const HEX_KEY_32_BYTES = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('Encryptor', () => {
  it('round-trips a string through encrypt/decrypt', () => {
    const e = new Encryptor(HEX_KEY_32_BYTES);
    const ct = e.encrypt('fg_pat_secret_value');
    expect(ct).not.toContain('fg_pat_secret_value');
    expect(e.decrypt(ct)).toBe('fg_pat_secret_value');
  });

  it('produces different ciphertexts for the same plaintext (random IV)', () => {
    const e = new Encryptor(HEX_KEY_32_BYTES);
    expect(e.encrypt('same')).not.toBe(e.encrypt('same'));
  });

  it('rejects keys that are not 32 bytes of hex', () => {
    expect(() => new Encryptor('tooshort')).toThrow();
    // 64 chars but contains a non-hex char
    expect(() => new Encryptor('not-hex-not-hex-not-hex-not-hex-not-hex-not-hex-not-hex-not-hex!!')).toThrow();
  });

  it('fails to decrypt tampered ciphertext', () => {
    const e = new Encryptor(HEX_KEY_32_BYTES);
    const ct = e.encrypt('plaintext');
    const tampered = ct.slice(0, -2) + (ct.endsWith('aa') ? 'bb' : 'aa');
    expect(() => e.decrypt(tampered)).toThrow();
  });
});
