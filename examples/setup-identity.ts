#!/usr/bin/env tsx
/**
 * Example: Setting up a new hierarchical identity
 */

import { NostrHDIClient } from "../src/client/NostrHDIClient";
import { HierarchicalIdentityUXFlow } from "../src/client/UXFlow";

async function setupNewIdentity() {
  console.log("===========================================");
  console.log("NIP-HDI: Hierarchical Identity Setup Demo");
  console.log("===========================================\n");

  // Initialize client with test relays
  const client = new NostrHDIClient({
    urls: ["wss://relay.damus.io", "wss://relay.nostr.band", "wss://nos.lol"],
  });

  // Initialize UX flow
  const uxFlow = new HierarchicalIdentityUXFlow();
  const steps = uxFlow.getEstablishmentFlow();

  console.log("Starting identity establishment flow...\n");

  try {
    // Step 1: Initialize new identity
    console.log("📝 Generating new hierarchical identity...");
    const { identity, mnemonic, masterPubkey, childPubkey } =
      await client.initializeIdentity();

    console.log("✅ Identity generated successfully!");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("🔐 MASTER SEED PHRASE (KEEP OFFLINE):");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(mnemonic);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    console.log("📊 Identity Structure:");
    console.log(`  Master Public Key: ${masterPubkey}`);
    console.log(`  Active Child Key:  ${childPubkey}`);
    console.log(`  Derivation Path:   ${identity.derivationPath}\n`);

    // Step 2: Establish identity on network
    console.log("📡 Publishing identity to Nostr network...");
    const { identityControlEvent, childMetadataEvent, success } =
      await client.establishIdentity({
        name: "NIP-HDI Demo User",
        about: "Testing hierarchical deterministic identity on Nostr",
        picture: "https://robohash.org/niphid.png",
      });

    if (success) {
      console.log("✅ Identity established on network!");
      console.log(`  Control Event ID: ${identityControlEvent.id}`);
      console.log(`  Metadata Event ID: ${childMetadataEvent.id}\n`);
    } else {
      console.log("⚠️ Failed to publish to all relays\n");
    }

    // Step 3: Verify the identity
    console.log("🔍 Verifying hierarchical identity...");
    const verification = await client.verifyIdentity(childPubkey);

    if (verification.isValid) {
      console.log("✅ Identity verification successful!");
      console.log(`  Master verified: ${verification.masterPubkey}`);
      console.log(`  Active child verified: ${verification.activePubkey}\n`);
    } else {
      console.log(`❌ Verification failed: ${verification.error}\n`);
    }

    // Step 4: Demonstrate publishing with child key
    console.log("📝 Publishing a test note with child key...");
    const testNote = await client.publishEvent(
      1, // kind: 1 (text note)
      "Hello Nostr! This is my first post with hierarchical identity (NIP-HDI) 🔐",
      []
    );
    console.log(`✅ Note published! Event ID: ${testNote.id}\n`);

    // Display summary
    console.log("===========================================");
    console.log("🎉 Setup Complete!");
    console.log("===========================================");
    console.log("Your hierarchical identity is now active.");
    console.log("\nIMPORTANT REMINDERS:");
    console.log("1. Store seed phrase offline in secure location");
    console.log("2. Never enter seed phrase in any online service");
    console.log("3. Use child key for daily Nostr activities");
    console.log("4. Master key remains in cold storage");
    console.log("\nYou can now:");
    console.log("• Use child key in any Nostr client");
    console.log("• Rotate keys if ever compromised");
    console.log("• Recover identity with seed phrase");
  } catch (error) {
    console.error("❌ Setup failed:", error);
  } finally {
    await client.disconnect();
  }
}

// Run the example
setupNewIdentity().catch(console.error);
