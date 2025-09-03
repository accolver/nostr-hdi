/**
 * Reference client implementation for NIP-HDI
 * Demonstrates full lifecycle of hierarchical identity
 */

import { Filter, Event as NostrEvent, SimplePool } from "nostr-tools";
import "websocket-polyfill";
import { getNostrKeys } from "../core/crypto";
import { HierarchicalIdentityManager } from "../core/identity";
import { HierarchicalIdentityVerifier } from "../core/verification";
import {
  ChildMetadataEvent,
  HierarchicalIdentity,
  IdentityControlEvent,
  IdentitySetupParams,
  IdentityVerification,
  RelayConfig,
} from "../types";

/**
 * NIP-HDI aware Nostr client
 */
export class NostrHDIClient {
  private pool: SimplePool;
  private identityManager: HierarchicalIdentityManager;
  private verifier: HierarchicalIdentityVerifier;
  private relays: string[];
  private subscriptions: Map<string, any> = new Map();

  constructor(relayConfig: RelayConfig) {
    this.pool = new SimplePool();
    this.identityManager = new HierarchicalIdentityManager();
    this.verifier = new HierarchicalIdentityVerifier();
    this.relays = relayConfig.urls;
  }

  /**
   * Initialize a new hierarchical identity
   */
  async initializeIdentity(params: IdentitySetupParams = {}): Promise<{
    identity: HierarchicalIdentity;
    mnemonic: string;
    masterPubkey: string;
    childPubkey: string;
  }> {
    const identity = await this.identityManager.setupIdentity(params);
    const mnemonic = this.identityManager.exportMnemonic();
    const masterPubkey = this.identityManager.getMasterPublicKey();
    const { publicKey: childPubkey } =
      this.identityManager.getActiveChildKeys();

    return {
      identity,
      mnemonic,
      masterPubkey,
      childPubkey,
    };
  }

  /**
   * Restore identity from mnemonic
   */
  async restoreIdentity(
    mnemonic: string,
    password?: string,
    activeChildIndex: number = 0
  ): Promise<HierarchicalIdentity> {
    return await this.identityManager.restoreIdentity(
      mnemonic,
      password,
      activeChildIndex
    );
  }

  /**
   * Publish identity establishment events
   */
  async establishIdentity(
    metadata: {
      name?: string;
      about?: string;
      picture?: string;
      [key: string]: any;
    } = {}
  ): Promise<{
    identityControlEvent: IdentityControlEvent;
    childMetadataEvent: ChildMetadataEvent;
    success: boolean;
  }> {
    const { identityControlEvent, childMetadataEvent } =
      this.identityManager.generateEstablishmentEvents(metadata);

    // Publish both events to relays
    const promises = [
      this.pool.publish(this.relays, identityControlEvent),
      this.pool.publish(this.relays, childMetadataEvent),
    ];

    try {
      await Promise.all(promises);
      return {
        identityControlEvent,
        childMetadataEvent,
        success: true,
      };
    } catch (error) {
      console.error("Failed to establish identity:", error);
      return {
        identityControlEvent,
        childMetadataEvent,
        success: false,
      };
    }
  }

  /**
   * Rotate to a new child key
   */
  async rotateKey(reason?: string): Promise<{
    success: boolean;
    newChildPubkey: string;
    revocationEvent: IdentityControlEvent;
  }> {
    const { newIdentity, revocationEvent, newChildMetadata } =
      await this.identityManager.rotateKey(reason);

    const { publicKey: newChildPubkey } = getNostrKeys(
      newIdentity.activeChildKey
    );

    try {
      // Publish revocation (new control event) and new child metadata
      await Promise.all([
        this.pool.publish(this.relays, revocationEvent),
        this.pool.publish(this.relays, newChildMetadata),
      ]);

      return {
        success: true,
        newChildPubkey,
        revocationEvent,
      };
    } catch (error) {
      console.error("Failed to rotate key:", error);
      return {
        success: false,
        newChildPubkey,
        revocationEvent,
      };
    }
  }

  /**
   * Verify a hierarchical identity
   */
  async verifyIdentity(childPubkey: string): Promise<IdentityVerification> {
    try {
      // Fetch child metadata (kind: 0)
      const childMetadataFilter: Filter = {
        kinds: [0],
        authors: [childPubkey],
        limit: 1,
      };

      const childMetadata = await this.pool.get(
        this.relays,
        childMetadataFilter
      );

      if (!childMetadata) {
        return {
          isValid: false,
          error: "Child metadata not found",
        };
      }

      // Extract master pubkey from child metadata
      const masterTag = childMetadata.tags.find(
        (tag) => tag[0] === "p" && tag[3] === "master"
      );

      if (!masterTag) {
        return {
          isValid: false,
          error: "No master link found in child metadata",
        };
      }

      const masterPubkey = masterTag[1];

      // Fetch identity control event from master
      const controlFilter: Filter = {
        kinds: [10003],
        authors: [masterPubkey],
        "#d": ["nostr-hdi-identity"],
        limit: 1,
      };

      const identityControl = await this.pool.get(this.relays, controlFilter);

      if (!identityControl) {
        return {
          isValid: false,
          error: "Identity control event not found",
        };
      }

      // Verify the relationship
      return await this.verifier.verifyIdentity(
        childPubkey,
        childMetadata,
        identityControl
      );
    } catch (error) {
      return {
        isValid: false,
        error: `Verification failed: ${error}`,
      };
    }
  }

  /**
   * Subscribe to identity updates for a master key
   */
  subscribeToIdentityUpdates(
    masterPubkey: string,
    onUpdate: (event: NostrEvent) => void
  ): string {
    const subId = `identity-${masterPubkey}-${Date.now()}`;

    const filter: Filter = {
      kinds: [10003],
      authors: [masterPubkey],
      "#d": ["nostr-hdi-identity"],
    };

    // Note: In nostr-tools v2, subscriptions work differently
    // This is a simplified version - in production, use proper subscription handling
    const sub = this.pool.subscribeMany(this.relays, [filter], {
      onevent: (event: NostrEvent) => {
        onUpdate(event);
      },
    });

    this.subscriptions.set(subId, sub);
    return subId;
  }

  /**
   * Unsubscribe from updates
   */
  unsubscribe(subId: string): void {
    const sub = this.subscriptions.get(subId);
    if (sub) {
      sub.close();
      this.subscriptions.delete(subId);
    }
  }

  /**
   * Publish a regular Nostr event using active child key
   */
  async publishEvent(
    kind: number,
    content: string,
    tags: string[][] = []
  ): Promise<NostrEvent> {
    const { privateKey, publicKey } = this.identityManager.getActiveChildKeys();

    const event: NostrEvent = {
      kind,
      pubkey: publicKey,
      created_at: Math.floor(Date.now() / 1000),
      content,
      tags,
      id: "",
      sig: "",
    };

    // Sign with child key
    const { finalizeEvent } = await import("nostr-tools");
    const { hexToBytes } = await import("@noble/hashes/utils");
    const privKeyBytes = hexToBytes(privateKey);
    const signedEvent = finalizeEvent(event, privKeyBytes);

    await this.pool.publish(this.relays, signedEvent);
    return signedEvent;
  }

  /**
   * Get current identity keys
   */
  getCurrentKeys(): {
    masterPubkey: string;
    childPubkey: string;
    childPrivkey: string;
  } {
    const masterPubkey = this.identityManager.getMasterPublicKey();
    const { privateKey: childPrivkey, publicKey: childPubkey } =
      this.identityManager.getActiveChildKeys();

    return {
      masterPubkey,
      childPubkey,
      childPrivkey,
    };
  }

  /**
   * Cleanup and disconnect
   */
  async disconnect(): Promise<void> {
    // Unsubscribe all
    for (const [subId, sub] of this.subscriptions) {
      sub.close();
    }
    this.subscriptions.clear();

    // Clear sensitive data
    this.identityManager.destroy();
    this.verifier.clearCache();
  }
}
