/**
 * NIP-HDI: Hierarchical Deterministic Identity for Nostr
 *
 * Main entry point for the library
 */

// Core exports
export * from "./core/crypto";
export * from "./core/events";
export * from "./core/identity";
export * from "./core/verification";

// Client exports
export * from "./client/NostrHDIClient";
export * from "./client/UXFlow";

// Type exports
export * from "./types";

// Version
export const VERSION = "0.1.0";

// NIP-HDI specification constants
export const NIP_HDI = {
  KIND: {
    IDENTITY_CONTROL: 10003, // Replaceable event for active child declaration
    CHILD_METADATA: 0, // Standard metadata with master link
  },
  TAGS: {
    IDENTITY_MARKER: "nostr-hdi-identity", // 'd' tag value for control event
    MASTER_MARKER: "master", // 'p' tag marker for master link
  },
  DERIVATION: {
    PURPOSE: 44, // BIP44 purpose
    COIN_TYPE: 1237, // Nostr coin type in SLIP-44
    PATH_TEMPLATE: "m/44'/1237'/<account>'/0/0",
  },
} as const;
