/**
 * Event creation and handling for NIP-HDI
 * Manages Identity Control Events and Child Metadata Events
 */

import { hexToBytes } from "@noble/hashes/utils";
import {
  Event as NostrEvent,
  finalizeEvent,
  validateEvent,
  verifyEvent as verifySignature,
} from "nostr-tools";
import {
  ChildMetadataEvent,
  ExtendedKey,
  IdentityControlEvent,
} from "../types";
import { getNostrKeys } from "./crypto";

/**
 * Create Identity Control Event (kind: 10003)
 * This replaceable event declares which child key is active
 */
export function createIdentityControlEvent(
  masterKey: ExtendedKey,
  activeChildPubkey: string,
  relayUrl?: string
): IdentityControlEvent {
  const { privateKey, publicKey } = getNostrKeys(masterKey);

  const content = JSON.stringify({
    active_pubkey: activeChildPubkey,
    rotated_at: Math.floor(Date.now() / 1000),
    relay_hint: relayUrl,
  });

  const event: Partial<IdentityControlEvent> = {
    kind: 10003,
    pubkey: publicKey,
    created_at: Math.floor(Date.now() / 1000),
    content,
    tags: [
      ["d", "nostr-hdi-identity"], // Required for replaceable event
    ],
  };

  // Finalize and sign the event (convert hex to Uint8Array)
  const privKeyBytes = hexToBytes(privateKey);
  const signedEvent = finalizeEvent(event as NostrEvent, privKeyBytes);

  return signedEvent as IdentityControlEvent;
}

/**
 * Create Child Metadata Event (kind: 0)
 * Links child key back to master
 */
export function createChildMetadataEvent(
  childKey: ExtendedKey,
  masterPubkey: string,
  metadata: {
    name?: string;
    about?: string;
    picture?: string;
    nip05?: string;
    [key: string]: any;
  },
  relayUrl?: string
): ChildMetadataEvent {
  const { privateKey, publicKey } = getNostrKeys(childKey);

  const event: Partial<ChildMetadataEvent> = {
    kind: 0,
    pubkey: publicKey,
    created_at: Math.floor(Date.now() / 1000),
    content: JSON.stringify(metadata),
    tags: [
      // Link to master with 'master' marker
      ["p", masterPubkey, relayUrl || "", "master"],
    ],
  };

  // Finalize and sign the event (convert hex to Uint8Array)
  const privKeyBytes = hexToBytes(privateKey);
  const signedEvent = finalizeEvent(event as NostrEvent, privKeyBytes);

  return signedEvent as ChildMetadataEvent;
}

/**
 * Parse Identity Control Event content
 */
export function parseIdentityControlEvent(event: NostrEvent): {
  activePubkey: string;
  rotatedAt?: number;
  relayHint?: string;
} | null {
  if (event.kind !== 10003) {
    return null;
  }

  try {
    const content = JSON.parse(event.content);
    return {
      activePubkey: content.active_pubkey,
      rotatedAt: content.rotated_at,
      relayHint: content.relay_hint,
    };
  } catch {
    return null;
  }
}

/**
 * Extract master pubkey from Child Metadata Event
 */
export function extractMasterPubkey(event: NostrEvent): string | null {
  if (event.kind !== 0) {
    return null;
  }

  // Look for 'p' tag with 'master' marker
  const masterTag = event.tags.find(
    (tag) => tag[0] === "p" && tag[3] === "master"
  );

  return masterTag ? masterTag[1] : null;
}

/**
 * Create a revocation event (new Identity Control Event)
 * This replaces the previous one due to replaceable event semantics
 */
export function createRevocationEvent(
  masterKey: ExtendedKey,
  newChildPubkey: string,
  reason?: string,
  relayUrl?: string
): IdentityControlEvent {
  const { privateKey, publicKey } = getNostrKeys(masterKey);

  const content = JSON.stringify({
    active_pubkey: newChildPubkey,
    rotated_at: Math.floor(Date.now() / 1000),
    reason: reason || "Key rotation",
    relay_hint: relayUrl,
  });

  const event: Partial<IdentityControlEvent> = {
    kind: 10003,
    pubkey: publicKey,
    created_at: Math.floor(Date.now() / 1000), // Must be newer than previous
    content,
    tags: [["d", "nostr-hdi-identity"]],
  };

  const privKeyBytes = hexToBytes(privateKey);
  const signedEvent = finalizeEvent(event as NostrEvent, privKeyBytes);

  return signedEvent as IdentityControlEvent;
}

/**
 * Verify event signature and structure
 */
export function verifyEvent(event: NostrEvent): boolean {
  return validateEvent(event) && verifySignature(event);
}

/**
 * Check if an Identity Control Event is valid
 */
export function isValidIdentityControlEvent(event: NostrEvent): boolean {
  if (event.kind !== 10003) {
    return false;
  }

  // Check for required 'd' tag
  const hasIdentityTag = event.tags.some(
    (tag) => tag[0] === "d" && tag[1] === "nostr-hdi-identity"
  );

  if (!hasIdentityTag) {
    return false;
  }

  // Verify content structure
  const parsed = parseIdentityControlEvent(event);
  if (!parsed || !parsed.activePubkey) {
    return false;
  }

  // Verify signature
  return verifyEvent(event);
}

/**
 * Check if a Child Metadata Event has master link
 */
export function hasValidMasterLink(event: NostrEvent): boolean {
  if (event.kind !== 0) {
    return false;
  }

  const masterPubkey = extractMasterPubkey(event);
  return masterPubkey !== null && verifyEvent(event);
}
