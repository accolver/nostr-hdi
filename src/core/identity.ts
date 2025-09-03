/**
 * Core identity management for NIP-HDI
 * Handles establishment, rotation, and recovery
 */

import {
  ChildMetadataEvent,
  ExtendedKey,
  HierarchicalIdentity,
  IdentityControlEvent,
  IdentitySetupParams,
} from "../types";
import {
  deriveChildKey,
  deriveMasterKey,
  generateMnemonic,
  getDerivationPath,
  getNostrKeys,
  validateMnemonic,
} from "./crypto";
import {
  createChildMetadataEvent,
  createIdentityControlEvent,
  createRevocationEvent,
} from "./events";

/**
 * Establish a new hierarchical identity
 */
export class HierarchicalIdentityManager {
  private masterKey: ExtendedKey | null = null;
  private activeChildKey: ExtendedKey | null = null;
  private childIndex: number = 0;
  private mnemonic: string | null = null;

  /**
   * Initialize a new hierarchical identity
   */
  async setupIdentity(
    params: IdentitySetupParams = {}
  ): Promise<HierarchicalIdentity> {
    // Generate or validate mnemonic
    if (params.mnemonic) {
      if (!validateMnemonic(params.mnemonic)) {
        throw new Error("Invalid mnemonic phrase provided");
      }
      this.mnemonic = params.mnemonic;
    } else {
      this.mnemonic = generateMnemonic();
    }

    // Derive master key
    this.masterKey = deriveMasterKey(this.mnemonic, params.password);

    // Derive initial child key
    this.childIndex = params.initialChildIndex || 0;
    this.activeChildKey = deriveChildKey(this.masterKey, this.childIndex);

    return this.getIdentity();
  }

  /**
   * Restore identity from mnemonic
   */
  async restoreIdentity(
    mnemonic: string,
    password?: string,
    activeChildIndex: number = 0
  ): Promise<HierarchicalIdentity> {
    if (!validateMnemonic(mnemonic)) {
      throw new Error("Invalid mnemonic phrase");
    }

    this.mnemonic = mnemonic;
    this.masterKey = deriveMasterKey(mnemonic, password);
    this.childIndex = activeChildIndex;
    this.activeChildKey = deriveChildKey(this.masterKey, this.childIndex);

    return this.getIdentity();
  }

  /**
   * Rotate to a new child key
   */
  async rotateKey(reason?: string): Promise<{
    newIdentity: HierarchicalIdentity;
    revocationEvent: IdentityControlEvent;
    newChildMetadata: ChildMetadataEvent;
  }> {
    if (!this.masterKey) {
      throw new Error("Identity not initialized");
    }

    // Increment to next child
    const newChildIndex = this.childIndex + 1;
    const newChildKey = deriveChildKey(this.masterKey, newChildIndex);

    // Create revocation event (new Identity Control Event)
    const { publicKey: newChildPubkey } = getNostrKeys(newChildKey);
    const revocationEvent = createRevocationEvent(
      this.masterKey,
      newChildPubkey,
      reason
    );

    // Create new child metadata
    const { publicKey: masterPubkey } = getNostrKeys(this.masterKey);
    const newChildMetadata = createChildMetadataEvent(
      newChildKey,
      masterPubkey,
      {
        name: `Identity #${newChildIndex}`,
        about: "Hierarchical Nostr Identity (NIP-HDI)",
        rotated_at: new Date().toISOString(),
      }
    );

    // Update internal state
    this.childIndex = newChildIndex;
    this.activeChildKey = newChildKey;

    return {
      newIdentity: this.getIdentity(),
      revocationEvent,
      newChildMetadata,
    };
  }

  /**
   * Generate initial establishment events
   */
  generateEstablishmentEvents(
    metadata: {
      name?: string;
      about?: string;
      picture?: string;
      [key: string]: any;
    } = {}
  ): {
    identityControlEvent: IdentityControlEvent;
    childMetadataEvent: ChildMetadataEvent;
  } {
    if (!this.masterKey || !this.activeChildKey) {
      throw new Error("Identity not initialized");
    }

    const { publicKey: childPubkey } = getNostrKeys(this.activeChildKey);
    const { publicKey: masterPubkey } = getNostrKeys(this.masterKey);

    const identityControlEvent = createIdentityControlEvent(
      this.masterKey,
      childPubkey
    );

    const childMetadataEvent = createChildMetadataEvent(
      this.activeChildKey,
      masterPubkey,
      {
        ...metadata,
        identity_type: "hierarchical",
        nip: "NIP-HDI",
      }
    );

    return {
      identityControlEvent,
      childMetadataEvent,
    };
  }

  /**
   * Get current identity state
   */
  getIdentity(): HierarchicalIdentity {
    if (!this.masterKey || !this.activeChildKey) {
      throw new Error("Identity not initialized");
    }

    return {
      masterKey: this.masterKey,
      activeChildKey: this.activeChildKey,
      childIndex: this.childIndex,
      derivationPath: getDerivationPath(this.childIndex),
    };
  }

  /**
   * Get Nostr-compatible keys for current child
   */
  getActiveChildKeys(): { privateKey: string; publicKey: string } {
    if (!this.activeChildKey) {
      throw new Error("Identity not initialized");
    }
    return getNostrKeys(this.activeChildKey);
  }

  /**
   * Get master public key (for verification)
   */
  getMasterPublicKey(): string {
    if (!this.masterKey) {
      throw new Error("Identity not initialized");
    }
    return getNostrKeys(this.masterKey).publicKey;
  }

  /**
   * Export mnemonic (SENSITIVE - handle with care)
   */
  exportMnemonic(): string {
    if (!this.mnemonic) {
      throw new Error("Mnemonic not available");
    }
    return this.mnemonic;
  }

  /**
   * Clear sensitive data from memory
   */
  destroy(): void {
    // Overwrite sensitive data
    if (this.masterKey) {
      this.masterKey.privateKey.fill(0);
      this.masterKey.chainCode.fill(0);
    }
    if (this.activeChildKey) {
      this.activeChildKey.privateKey.fill(0);
      this.activeChildKey.chainCode.fill(0);
    }

    this.masterKey = null;
    this.activeChildKey = null;
    this.mnemonic = null;
    this.childIndex = 0;
  }
}
