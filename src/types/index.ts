/**
 * NIP-HDI Type Definitions
 * Types for Hierarchical Deterministic Identity on Nostr
 */

import { Event as NostrEvent } from "nostr-tools";

/**
 * Extended key containing both private key and chain code
 */
export interface ExtendedKey {
  privateKey: Uint8Array;
  chainCode: Uint8Array;
  publicKey: string; // hex-encoded public key
}

/**
 * Hierarchical Identity structure
 */
export interface HierarchicalIdentity {
  masterKey: ExtendedKey;
  activeChildKey: ExtendedKey;
  childIndex: number;
  derivationPath: string;
}

/**
 * Identity Control Event (kind: 10003)
 * Published by master key to declare active child
 */
export interface IdentityControlEvent extends NostrEvent {
  kind: 10003;
  content: string; // JSON with active_pubkey
  tags: Array<["d", string]>; // Must include ['d', 'nostr-hdi-identity']
}

/**
 * Child Metadata Event (kind: 0)
 * Published by child key to acknowledge master
 */
export interface ChildMetadataEvent extends NostrEvent {
  kind: 0;
  content: string; // User profile metadata
  tags: Array<any>; // Must include ['p', master_pubkey, relay_url?, 'master']
}

/**
 * Identity status after verification
 */
export interface IdentityVerification {
  isValid: boolean;
  masterPubkey?: string;
  activePubkey?: string;
  error?: string;
}

/**
 * Key rotation request
 */
export interface KeyRotationRequest {
  masterSeed: string; // BIP39 mnemonic
  oldChildIndex: number;
  newChildIndex: number;
  reason?: string;
}

/**
 * Identity establishment parameters
 */
export interface IdentitySetupParams {
  mnemonic?: string; // Optional: generate if not provided
  password?: string; // Optional: BIP39 passphrase
  initialChildIndex?: number; // Default: 0
}

/**
 * Relay configuration for publishing events
 */
export interface RelayConfig {
  urls: string[];
  timeout?: number;
}
