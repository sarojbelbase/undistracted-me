import { describe, it, expect } from 'vitest';
import { createVault, memoryKeyStore, VaultError, flowAad } from '../../../app/flows/vault.js';

const aad = flowAad('f_test');

describe('vault', () => {
  it('roundtrips a payload', async () => {
    const vault = createVault(memoryKeyStore());
    const enc = await vault.encryptJson({ startUrl: 'https://example.com', steps: [] }, aad);
    expect(enc.v).toBe(1);
    expect(enc.iv).toBeTruthy();
    expect(enc.ct).toBeTruthy();
    expect(await vault.decryptJson(enc, aad)).toEqual({ startUrl: 'https://example.com', steps: [] });
  });

  it('uses a fresh IV per call', async () => {
    const vault = createVault(memoryKeyStore());
    const one = await vault.encryptJson({ a: 1 }, aad);
    const two = await vault.encryptJson({ a: 1 }, aad);
    expect(one.iv).not.toBe(two.iv);
    expect(one.ct).not.toBe(two.ct);
  });

  it('fails on tampered ciphertext', async () => {
    const vault = createVault(memoryKeyStore());
    const enc = await vault.encryptJson({ a: 1 }, aad);
    const bytes = atob(enc.ct).split('');
    bytes[0] = String.fromCharCode(bytes[0].charCodeAt(0) ^ 1);
    await expect(vault.decryptJson({ ...enc, ct: btoa(bytes.join('')) }, aad)).rejects.toMatchObject({
      code: 'corrupt',
    });
  });

  it('fails when the AAD does not match', async () => {
    const vault = createVault(memoryKeyStore());
    const enc = await vault.encryptJson({ a: 1 }, aad);
    await expect(vault.decryptJson(enc, flowAad('f_other'))).rejects.toMatchObject({ code: 'corrupt' });
  });

  it('reports a missing key without crashing', async () => {
    const store = memoryKeyStore();
    const vault = createVault(store);
    const enc = await vault.encryptJson({ a: 1 }, aad);
    await store.remove();
    const reopened = createVault(store);
    await expect(reopened.decryptJson(enc, aad)).rejects.toBeInstanceOf(VaultError);
  });

  it('survives two writers creating the first key at once', async () => {
    const store = memoryKeyStore();
    const one = createVault(store);
    const two = createVault(store);
    const [a, b] = await Promise.all([
      one.encryptJson({ writer: 1 }, aad),
      two.encryptJson({ writer: 2 }, aad),
    ]);
    expect(await one.decryptJson(a, aad)).toEqual({ writer: 1 });
    expect(await two.decryptJson(b, aad)).toEqual({ writer: 2 });
    expect(store.size()).toBe(1);
  });

  it('rejects a malformed envelope', async () => {
    const vault = createVault(memoryKeyStore());
    await expect(vault.decryptJson({ v: 2 }, aad)).rejects.toMatchObject({ code: 'corrupt' });
    await expect(vault.decryptJson(null, aad)).rejects.toMatchObject({ code: 'corrupt' });
  });
});
