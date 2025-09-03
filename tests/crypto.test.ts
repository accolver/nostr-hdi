/**
 * Tests for cryptographic primitives
 */

import { describe, it, expect } from 'vitest';
import {
  generateMnemonic,
  validateMnemonic,
  deriveMasterKey,
  deriveChildKey,
  getNostrKeys,
  verifyKeyDerivation,
  getDerivationPath
} from '../src/core/crypto';

describe('Cryptographic Primitives', () => {
  const testMnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art';
  
  describe('Mnemonic Generation', () => {
    it('should generate valid 24-word mnemonic', () => {
      const mnemonic = generateMnemonic(256);
      const words = mnemonic.split(' ');
      
      expect(words).toHaveLength(24);
      expect(validateMnemonic(mnemonic)).toBe(true);
    });

    it('should generate valid 12-word mnemonic', () => {
      const mnemonic = generateMnemonic(128);
      const words = mnemonic.split(' ');
      
      expect(words).toHaveLength(12);
      expect(validateMnemonic(mnemonic)).toBe(true);
    });

    it('should validate known test mnemonic', () => {
      expect(validateMnemonic(testMnemonic)).toBe(true);
    });

    it('should reject invalid mnemonic', () => {
      const invalid = 'invalid word sequence that is not a valid mnemonic phrase';
      expect(validateMnemonic(invalid)).toBe(false);
    });
  });

  describe('Key Derivation', () => {
    it('should derive master key from mnemonic', () => {
      const masterKey = deriveMasterKey(testMnemonic);
      
      expect(masterKey.privateKey).toBeInstanceOf(Uint8Array);
      expect(masterKey.privateKey).toHaveLength(32);
      expect(masterKey.chainCode).toBeInstanceOf(Uint8Array);
      expect(masterKey.chainCode).toHaveLength(32);
      expect(masterKey.publicKey).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should derive different master key with passphrase', () => {
      const key1 = deriveMasterKey(testMnemonic);
      const key2 = deriveMasterKey(testMnemonic, 'passphrase');
      
      expect(key1.publicKey).not.toBe(key2.publicKey);
    });

    it('should derive hardened child keys', () => {
      const masterKey = deriveMasterKey(testMnemonic);
      const child0 = deriveChildKey(masterKey, 0);
      const child1 = deriveChildKey(masterKey, 1);
      
      expect(child0.publicKey).not.toBe(child1.publicKey);
      expect(child0.privateKey).not.toEqual(child1.privateKey);
    });

    it('should generate correct derivation path', () => {
      expect(getDerivationPath(0)).toBe("m/44'/1237'/0'/0/0");
      expect(getDerivationPath(1)).toBe("m/44'/1237'/1'/0/0");
      expect(getDerivationPath(99)).toBe("m/44'/1237'/99'/0/0");
    });
  });

  describe('Nostr Key Format', () => {
    it('should convert to Nostr-compatible keys', () => {
      const masterKey = deriveMasterKey(testMnemonic);
      const nostrKeys = getNostrKeys(masterKey);
      
      // Check hex format (64 chars = 32 bytes)
      expect(nostrKeys.privateKey).toMatch(/^[0-9a-f]{64}$/);
      expect(nostrKeys.publicKey).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should produce deterministic keys', () => {
      const masterKey1 = deriveMasterKey(testMnemonic);
      const masterKey2 = deriveMasterKey(testMnemonic);
      
      const keys1 = getNostrKeys(masterKey1);
      const keys2 = getNostrKeys(masterKey2);
      
      expect(keys1.privateKey).toBe(keys2.privateKey);
      expect(keys1.publicKey).toBe(keys2.publicKey);
    });
  });

  describe('Key Verification', () => {
    it('should verify correct child derivation', () => {
      const masterKey = deriveMasterKey(testMnemonic);
      const child = deriveChildKey(masterKey, 0);
      const { publicKey } = getNostrKeys(child);
      
      expect(verifyKeyDerivation(masterKey, publicKey, 0)).toBe(true);
    });

    it('should reject incorrect child derivation', () => {
      const masterKey = deriveMasterKey(testMnemonic);
      const child = deriveChildKey(masterKey, 0);
      const { publicKey } = getNostrKeys(child);
      
      // Check with wrong index
      expect(verifyKeyDerivation(masterKey, publicKey, 1)).toBe(false);
    });

    it('should handle invalid verification gracefully', () => {
      const masterKey = deriveMasterKey(testMnemonic);
      const invalidPubkey = '0'.repeat(64);
      
      expect(verifyKeyDerivation(masterKey, invalidPubkey, 0)).toBe(false);
    });
  });
});