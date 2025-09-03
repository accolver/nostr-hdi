#!/usr/bin/env tsx
/**
 * Example: Verifying a hierarchical identity
 */

import { NostrHDIClient } from "../src/client/NostrHDIClient";

async function verifyHierarchicalIdentity() {
  console.log("===========================================");
  console.log("NIP-HDI: Identity Verification Demo");
  console.log("===========================================\n");

  const client = new NostrHDIClient({
    urls: ["wss://relay.damus.io", "wss://relay.nostr.band", "wss://nos.lol"],
  });

  // Example pubkey to verify (would come from user input or contact list)
  const childPubkeyToVerify = process.argv[2];

  if (!childPubkeyToVerify) {
    console.log("Usage: tsx verify-identity.ts <child-pubkey>");
    console.log("\nExample:");
    console.log(
      "tsx verify-identity.ts 17162c921dc4d2518f9a101db33695df1afb56ab82f5ff3e5da6eec3ca5cd917\n"
    );

    console.log("For demo purposes, attempting to verify a test identity...\n");
  }

  try {
    const pubkeyToCheck =
      childPubkeyToVerify ||
      "17162c921dc4d2518f9a101db33695df1afb56ab82f5ff3e5da6eec3ca5cd917";

    console.log(`🔍 Verifying identity for pubkey:`);
    console.log(`   ${pubkeyToCheck}\n`);

    console.log("Step 1: Fetching child metadata (kind:0)...");
    const verification = await client.verifyIdentity(pubkeyToCheck);

    if (verification.isValid) {
      console.log("✅ Identity verification successful!\n");
      console.log("📊 Verification Results:");
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      console.log(`  Status: VALID HIERARCHICAL IDENTITY`);
      console.log(`  Master Public Key: ${verification.masterPubkey}`);
      console.log(`  Active Child Key: ${verification.activePubkey}`);
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

      console.log("✓ Child metadata contains valid master link");
      console.log("✓ Identity control event is properly signed");
      console.log("✓ Child is declared as active by master");
      console.log("✓ All cryptographic signatures verified\n");

      // Subscribe to rotation updates
      console.log("📡 Subscribing to identity updates...");
      const subId = client.subscribeToIdentityUpdates(
        verification.masterPubkey!,
        (event) => {
          console.log("\n🔄 Identity Update Detected!");
          console.log(`  New control event: ${event.id}`);
          console.log(
            `  Timestamp: ${new Date(event.created_at * 1000).toISOString()}`
          );

          try {
            const content = JSON.parse(event.content);
            console.log(`  New active key: ${content.active_pubkey}`);

            if (content.active_pubkey !== pubkeyToCheck) {
              console.log("  ⚠️ This identity has been ROTATED!");
              console.log("  The verified key is no longer active.");
            }
          } catch (e) {
            console.log("  Error parsing update:", e);
          }
        }
      );

      console.log(`  Subscription ID: ${subId}`);
      console.log("  (Listening for 30 seconds...)\n");

      // Listen for updates for 30 seconds
      await new Promise((resolve) => setTimeout(resolve, 30000));

      client.unsubscribe(subId);
      console.log("\n📡 Unsubscribed from updates");
    } else {
      console.log("❌ Identity verification failed!\n");
      console.log("📊 Verification Results:");
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      console.log(`  Status: INVALID OR NON-HIERARCHICAL`);
      console.log(`  Error: ${verification.error}`);
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

      console.log("Possible reasons:");
      console.log("• Identity is not using NIP-HDI");
      console.log("• Child metadata missing master link");
      console.log("• Identity control event not found");
      console.log("• Child key has been revoked");
      console.log("• Cryptographic signatures invalid");
    }

    console.log("\n===========================================");
    console.log("Verification Process Complete");
    console.log("===========================================");
  } catch (error) {
    console.error("❌ Verification error:", error);
  } finally {
    await client.disconnect();
  }
}

// Run the example
verifyHierarchicalIdentity().catch(console.error);
