#!/usr/bin/env tsx
/**
 * Example: Rotating a compromised key
 */

import * as readline from "readline";
import { NostrHDIClient } from "../src/client/NostrHDIClient";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function rotateCompromisedKey() {
  console.log("===========================================");
  console.log("NIP-HDI: Emergency Key Rotation Demo");
  console.log("===========================================\n");
  console.log("⚠️  This demo simulates key rotation after compromise\n");

  const client = new NostrHDIClient({
    urls: ["wss://relay.damus.io", "wss://relay.nostr.band", "wss://nos.lol"],
  });

  try {
    // Step 1: Get mnemonic from user
    console.log("🔐 Enter your 24-word recovery phrase");
    console.log("   (or press Enter to use demo phrase):\n");

    let mnemonic = await question("Mnemonic: ");

    if (!mnemonic.trim()) {
      // Use demo mnemonic for testing
      mnemonic =
        "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art";
      console.log("\n📝 Using demo mnemonic for testing...\n");
    }

    // Step 2: Restore identity
    console.log("🔄 Restoring identity from seed phrase...");
    const identity = await client.restoreIdentity(mnemonic);

    const currentKeys = client.getCurrentKeys();
    console.log("✅ Identity restored!");
    console.log(`  Master Key: ${currentKeys.masterPubkey}`);
    console.log(`  Current Child: ${currentKeys.childPubkey}\n`);

    // Step 3: Confirm rotation
    console.log("⚠️  KEY ROTATION WARNING");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("You are about to revoke the current child key");
    console.log("and rotate to a new one. This action will:");
    console.log("• Immediately invalidate the old key");
    console.log("• Generate and activate a new child key");
    console.log("• Publish revocation to all relays");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    const confirm = await question('Type "ROTATE" to confirm: ');

    if (confirm !== "ROTATE") {
      console.log("❌ Rotation cancelled");
      return;
    }

    // Step 4: Get rotation reason
    const reason =
      (await question("\nReason for rotation (optional): ")) ||
      "Precautionary security rotation";

    // Step 5: Perform rotation
    console.log("\n🔄 Performing key rotation...");
    const { success, newChildPubkey, revocationEvent } = await client.rotateKey(
      reason
    );

    if (success) {
      console.log("✅ Key rotation successful!");
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      console.log(`  Old Key: ${currentKeys.childPubkey} [REVOKED]`);
      console.log(`  New Key: ${newChildPubkey} [ACTIVE]`);
      console.log(`  Revocation Event: ${revocationEvent.id}`);
      console.log(`  Reason: ${reason}`);
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

      // Step 6: Verify new identity
      console.log("🔍 Verifying new identity configuration...");
      const verification = await client.verifyIdentity(newChildPubkey);

      if (verification.isValid) {
        console.log("✅ New identity verified successfully!\n");
      } else {
        console.log(`⚠️ Verification pending: ${verification.error}\n`);
      }

      // Step 7: Test new key
      console.log("📝 Testing new child key...");
      const testEvent = await client.publishEvent(
        1,
        "🔐 Key successfully rotated using NIP-HDI. Old key has been revoked.",
        [
          ["t", "nip-hid"],
          ["t", "key-rotation"],
        ]
      );
      console.log(`✅ Test event published: ${testEvent.id}\n`);

      // Display next steps
      console.log("===========================================");
      console.log("🎉 Rotation Complete!");
      console.log("===========================================");
      console.log("\nNEXT STEPS:");
      console.log("1. Update all Nostr clients with new child key");
      console.log("2. Verify clients recognize the rotation");
      console.log("3. Secure your seed phrase again");
      console.log("4. Monitor for any unauthorized activity");
      console.log("\nYour identity and followers remain intact!");
      console.log("The old key can no longer publish events.");
    } else {
      console.log("❌ Rotation failed! Your current key remains active.");
    }
  } catch (error) {
    console.error("❌ Error during rotation:", error);
  } finally {
    rl.close();
    await client.disconnect();
  }
}

// Run the example
rotateCompromisedKey().catch(console.error);
