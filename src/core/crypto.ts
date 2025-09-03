/**
 * Cryptographic primitives for NIP-HDI
 * Implements BIP32/BIP39 key derivation for Nostr
 */

import { bytesToHex } from "@noble/hashes/utils";
import * as secp256k1 from "@noble/secp256k1";
import { HDKey } from "@scure/bip32";
import * as bip39 from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english";
import { ExtendedKey } from "../types";

/**
 * Standard Nostr derivation path as per NIP-06
 * m/44'/1237'/account'/0/0
 * 1237 is Nostr's coin type in SLIP-44
 */
const NOSTR_PURPOSE = 44;
const NOSTR_COIN_TYPE = 1237;

/**
 * Generate a new BIP39 mnemonic
 */
export function generateMnemonic(strength: 128 | 256 = 256): string {
  return bip39.generateMnemonic(wordlist, strength);
}

/**
 * Validate a BIP39 mnemonic
 */
export function validateMnemonic(mnemonic: string): boolean {
  return bip39.validateMnemonic(mnemonic, wordlist);
}

/**
 * Derive master key from mnemonic
 */
export function deriveMasterKey(
  mnemonic: string,
  passphrase: string = ""
): ExtendedKey {
  if (!validateMnemonic(mnemonic)) {
    throw new Error("Invalid mnemonic phrase");
  }

  const seed = bip39.mnemonicToSeedSync(mnemonic, passphrase);
  const hdKey = HDKey.fromMasterSeed(seed);

  if (!hdKey.privateKey) {
    throw new Error("Failed to derive master private key");
  }

  const publicKey = secp256k1.getPublicKey(hdKey.privateKey, true);

  return {
    privateKey: hdKey.privateKey!,
    chainCode: hdKey.chainCode!,
    publicKey: bytesToHex(publicKey).substring(2), // Remove '02' or '03' prefix
  };
}

/**
 * Derive hardened child key from master
 * CRITICAL: Must use hardened derivation to prevent master key compromise
 */
export function deriveChildKey(
  masterKey: ExtendedKey,
  accountIndex: number
): ExtendedKey {
  // Reconstruct HDKey from master
  const hdKey = new HDKey({
    privateKey: masterKey.privateKey,
    chainCode: masterKey.chainCode,
  });

  // Build hardened derivation path
  // m/44'/1237'/account'/0/0
  const path = `m/${NOSTR_PURPOSE}'/${NOSTR_COIN_TYPE}'/${accountIndex}'/0/0`;

  const childHdKey = hdKey.derive(path);

  if (!childHdKey.privateKey) {
    throw new Error("Failed to derive child private key");
  }

  const publicKey = secp256k1.getPublicKey(childHdKey.privateKey, true);

  return {
    privateKey: childHdKey.privateKey!,
    chainCode: childHdKey.chainCode!,
    publicKey: bytesToHex(publicKey).substring(2),
  };
}

/**
 * Get Nostr-compatible keys from ExtendedKey
 */
export function getNostrKeys(extKey: ExtendedKey): {
  privateKey: string; // hex-encoded nsec
  publicKey: string; // hex-encoded npub
} {
  const privKeyHex = bytesToHex(extKey.privateKey);

  // Get x-only public key (32 bytes) for Nostr
  const pubKeyBytes = secp256k1.getPublicKey(extKey.privateKey, false);
  const xOnlyPubKey = pubKeyBytes.slice(1, 33); // Remove the y-coordinate prefix

  return {
    privateKey: privKeyHex,
    publicKey: bytesToHex(xOnlyPubKey),
  };
}

/**
 * Verify that a child key was derived from a master key
 * Note: This requires knowing the derivation path
 */
export function verifyKeyDerivation(
  masterKey: ExtendedKey,
  childPubkey: string,
  accountIndex: number
): boolean {
  try {
    const derivedChild = deriveChildKey(masterKey, accountIndex);
    const { publicKey } = getNostrKeys(derivedChild);
    return publicKey === childPubkey;
  } catch {
    return false;
  }
}

/**
 * Generate full derivation path for account
 */
export function getDerivationPath(accountIndex: number): string {
  return `m/${NOSTR_PURPOSE}'/${NOSTR_COIN_TYPE}'/${accountIndex}'/0/0`;
}
