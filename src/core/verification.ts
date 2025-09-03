/**
 * Verification logic for NIP-HDI
 * Verifies hierarchical identity relationships
 */

import { Event as NostrEvent } from "nostr-tools";
import { IdentityVerification } from "../types";
import {
  extractMasterPubkey,
  hasValidMasterLink,
  isValidIdentityControlEvent,
  parseIdentityControlEvent,
} from "./events";

/**
 * Cache for verified identities to avoid repeated lookups
 */
class VerificationCache {
  private cache: Map<
    string,
    {
      verification: IdentityVerification;
      timestamp: number;
    }
  > = new Map();

  private readonly TTL = 12 * 60 * 60 * 1000; // 12 hours

  set(pubkey: string, verification: IdentityVerification): void {
    this.cache.set(pubkey, {
      verification,
      timestamp: Date.now(),
    });
  }

  get(pubkey: string): IdentityVerification | null {
    const entry = this.cache.get(pubkey);
    if (!entry) return null;

    // Check if cache entry is still valid
    if (Date.now() - entry.timestamp > this.TTL) {
      this.cache.delete(pubkey);
      return null;
    }

    return entry.verification;
  }

  clear(): void {
    this.cache.clear();
  }
}

/**
 * Verifier for hierarchical identities
 */
export class HierarchicalIdentityVerifier {
  private cache = new VerificationCache();

  /**
   * Verify a hierarchical identity
   * @param childPubkey The public key to verify
   * @param childMetadata The child's kind:0 event
   * @param identityControl The master's kind:10003 event
   */
  async verifyIdentity(
    childPubkey: string,
    childMetadata: NostrEvent | null,
    identityControl: NostrEvent | null
  ): Promise<IdentityVerification> {
    // Check cache first
    const cached = this.cache.get(childPubkey);
    if (cached) {
      return cached;
    }

    // Validate inputs
    if (!childMetadata || !identityControl) {
      return {
        isValid: false,
        error: "Missing required events for verification",
      };
    }

    // Step 1: Verify child metadata event
    if (!hasValidMasterLink(childMetadata)) {
      return {
        isValid: false,
        error: "Child metadata has no valid master link",
      };
    }

    // Step 2: Extract master pubkey from child metadata
    const masterPubkey = extractMasterPubkey(childMetadata);
    if (!masterPubkey) {
      return {
        isValid: false,
        error: "Could not extract master pubkey from child metadata",
      };
    }

    // Step 3: Verify identity control event
    if (!isValidIdentityControlEvent(identityControl)) {
      return {
        isValid: false,
        error: "Invalid identity control event",
      };
    }

    // Step 4: Verify control event is from claimed master
    if (identityControl.pubkey !== masterPubkey) {
      return {
        isValid: false,
        error: "Identity control event not from claimed master",
      };
    }

    // Step 5: Parse and verify active child
    const controlData = parseIdentityControlEvent(identityControl);
    if (!controlData) {
      return {
        isValid: false,
        error: "Could not parse identity control event",
      };
    }

    // Step 6: Verify child is declared as active
    if (controlData.activePubkey !== childPubkey) {
      return {
        isValid: false,
        error: "Child is not declared as active by master",
      };
    }

    // All checks passed
    const verification: IdentityVerification = {
      isValid: true,
      masterPubkey,
      activePubkey: childPubkey,
    };

    // Cache the result
    this.cache.set(childPubkey, verification);

    return verification;
  }

  /**
   * Check if a pubkey has been revoked
   * @param childPubkey The public key to check
   * @param latestControlEvent The most recent identity control event from master
   */
  isRevoked(childPubkey: string, latestControlEvent: NostrEvent): boolean {
    if (!isValidIdentityControlEvent(latestControlEvent)) {
      return false;
    }

    const controlData = parseIdentityControlEvent(latestControlEvent);
    if (!controlData) {
      return false;
    }

    // If this child is not the active one, it's been revoked
    return controlData.activePubkey !== childPubkey;
  }

  /**
   * Compare two identity control events to find the latest
   */
  getLatestControlEvent(event1: NostrEvent, event2: NostrEvent): NostrEvent {
    // Replaceable events use created_at for ordering
    return event1.created_at > event2.created_at ? event1 : event2;
  }

  /**
   * Clear verification cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Batch verify multiple identities
   */
  async batchVerify(
    identities: Array<{
      childPubkey: string;
      childMetadata: NostrEvent;
      identityControl: NostrEvent;
    }>
  ): Promise<Map<string, IdentityVerification>> {
    const results = new Map<string, IdentityVerification>();

    for (const { childPubkey, childMetadata, identityControl } of identities) {
      const verification = await this.verifyIdentity(
        childPubkey,
        childMetadata,
        identityControl
      );
      results.set(childPubkey, verification);
    }

    return results;
  }
}
