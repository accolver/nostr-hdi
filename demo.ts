#!/usr/bin/env tsx
/**
 * Interactive Demo of NIP-HDI - Hierarchical Deterministic Identity for Nostr
 * This demo runs locally without requiring network connections
 */

import { parseIdentityControlEvent } from "./src/core/events";
import { HierarchicalIdentityManager } from "./src/core/identity";
import { HierarchicalIdentityVerifier } from "./src/core/verification";

console.log(
  "╔═══════════════════════════════════════════════════════════════╗"
);
console.log("║   NIP-HDI: Hierarchical Deterministic Identity Demo          ║");
console.log("║   Solving Nostr's Key Management Problem                     ║");
console.log(
  "╚═══════════════════════════════════════════════════════════════╝\n"
);

async function runDemo() {
  const manager = new HierarchicalIdentityManager();
  const verifier = new HierarchicalIdentityVerifier();

  // Step 1: Create a new hierarchical identity
  console.log("📝 STEP 1: Creating New Hierarchical Identity");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const identity = await manager.setupIdentity();
  const mnemonic = manager.exportMnemonic();
  const masterPubkey = manager.getMasterPublicKey();
  const { publicKey: childPubkey } = manager.getActiveChildKeys();

  console.log("✅ Identity Created!\n");
  console.log("🔑 Master Seed Phrase (24 words):");
  console.log("   " + mnemonic.split(" ").slice(0, 12).join(" "));
  console.log("   " + mnemonic.split(" ").slice(12).join(" "));
  console.log(
    "\n⚠️  In production, this would be stored offline in cold storage!\n"
  );

  console.log("📊 Identity Structure:");
  console.log(`   Master Public Key: ${masterPubkey}`);
  console.log(`   Active Child Key:  ${childPubkey}`);
  console.log(`   Derivation Path:   ${identity.derivationPath}\n`);

  // Step 2: Generate establishment events
  console.log("📜 STEP 2: Creating Protocol Events");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const { identityControlEvent, childMetadataEvent } =
    manager.generateEstablishmentEvents({
      name: "Demo User",
      about: "Testing NIP-HDI hierarchical identity",
    });

  console.log("✅ Events Created!\n");
  console.log("Identity Control Event (kind: 10003):");
  console.log(`   ID: ${identityControlEvent.id}`);
  console.log(`   Author: ${identityControlEvent.pubkey} (master)`);
  console.log(`   Content: ${identityControlEvent.content}\n`);

  console.log("Child Metadata Event (kind: 0):");
  console.log(`   ID: ${childMetadataEvent.id}`);
  console.log(`   Author: ${childMetadataEvent.pubkey} (child)`);
  console.log(`   Master Link: ${childMetadataEvent.tags[0][1]}\n`);

  // Step 3: Demonstrate verification
  console.log("🔍 STEP 3: Verifying Identity Relationship");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const verification = await verifier.verifyIdentity(
    childPubkey,
    childMetadataEvent,
    identityControlEvent
  );

  if (verification.isValid) {
    console.log("✅ Identity Verified Successfully!\n");
    console.log("   • Child has valid master link");
    console.log("   • Master declares child as active");
    console.log("   • All signatures verified\n");
  }

  // Step 4: Simulate key compromise and rotation
  console.log("🚨 STEP 4: Simulating Key Compromise & Rotation");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Scenario: Child key has been compromised!\n");

  const oldChildKey = childPubkey;
  const { newIdentity, revocationEvent, newChildMetadata } =
    await manager.rotateKey("Simulated compromise");
  const { publicKey: newChildPubkey } = manager.getActiveChildKeys();

  console.log("✅ Key Rotation Complete!\n");
  console.log(`   Old Key (REVOKED): ${oldChildKey}`);
  console.log(`   New Key (ACTIVE):  ${newChildPubkey}\n`);

  console.log("Revocation Event (kind: 10003):");
  console.log(`   ID: ${revocationEvent.id}`);
  console.log(
    `   Created: ${new Date(revocationEvent.created_at * 1000).toISOString()}`
  );
  console.log(`   Content: ${revocationEvent.content}\n`);

  // Step 5: Verify old key is revoked
  console.log("🔒 STEP 5: Verifying Revocation");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const isRevoked = verifier.isRevoked(oldChildKey, revocationEvent);
  console.log(`Is old key revoked? ${isRevoked ? "✅ YES" : "❌ NO"}\n`);

  const latestEvent = verifier.getLatestControlEvent(
    identityControlEvent,
    revocationEvent
  );
  const parsed = parseIdentityControlEvent(latestEvent);
  console.log("Latest Active Key from Control Event:");
  console.log(`   ${parsed?.activePubkey}\n`);

  // Summary
  console.log(
    "╔═══════════════════════════════════════════════════════════════╗"
  );
  console.log(
    "║                        DEMO COMPLETE                         ║"
  );
  console.log(
    "╠═══════════════════════════════════════════════════════════════╣"
  );
  console.log(
    "║ What we demonstrated:                                        ║"
  );
  console.log(
    "║                                                              ║"
  );
  console.log(
    "║ 1. ✅ Created hierarchical identity with master/child keys   ║"
  );
  console.log(
    "║ 2. ✅ Generated protocol events for network publication      ║"
  );
  console.log(
    "║ 3. ✅ Verified cryptographic relationship                    ║"
  );
  console.log(
    "║ 4. ✅ Rotated compromised key without losing identity        ║"
  );
  console.log(
    "║ 5. ✅ Confirmed old key revocation                          ║"
  );
  console.log(
    "║                                                              ║"
  );
  console.log(
    "║ Key Benefits:                                                ║"
  );
  console.log(
    "║ • Identity survives key compromise                          ║"
  );
  console.log(
    "║ • Master key stays offline (cold storage)                   ║"
  );
  console.log(
    "║ • Instant revocation through replaceable events             ║"
  );
  console.log(
    "║ • No changes required to existing Nostr relays              ║"
  );
  console.log(
    "╚═══════════════════════════════════════════════════════════════╝\n"
  );

  // Cleanup sensitive data
  manager.destroy();
  verifier.clearCache();
}

// Run the demo
runDemo().catch(console.error);
