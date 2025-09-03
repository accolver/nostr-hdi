# NIP-HDI: Hierarchical Deterministic Identity for Nostr

A complete implementation of the proposed NIP-HDI (Hierarchical Identity and Deterministic keys) specification for Nostr, enabling recoverable and rotatable identities through hierarchical key management.

## 🎯 Problem Solved

Nostr's current single-key identity model creates catastrophic failure scenarios:

- **Lost keys = Lost identity forever**
- **Compromised keys = Identity permanently stolen**
- **No recovery mechanism exists**

NIP-HDI solves this by implementing Bitcoin's proven HD wallet architecture (BIP-32) for Nostr identities.

## 🔐 How It Works

```
Master Key (Cold Storage)
    │
    ├─── Child Key 0 (Active) ← Used for daily operations
    ├─── Child Key 1 (Next)   ← Ready for rotation
    └─── Child Key 2 (Future) ← Future rotations
```

1. **Master key** stays offline in cold storage
2. **Child keys** are used for daily Nostr activities
3. **Compromised child?** Use master to revoke and rotate
4. **Identity preserved** through key rotations

## 🚀 Quick Start

### Installation

```bash
npm install
npm run build
```

### Example: Setup New Identity

```typescript
import { NostrHDIClient } from 'nostr-hdi';

const client = new NostrHDIClient({
  urls: ['wss://relay.damus.io', 'wss://nos.lol']
});

// Generate new hierarchical identity
const { identity, mnemonic, masterPubkey, childPubkey } =
  await client.initializeIdentity();

// CRITICAL: Save mnemonic offline!
console.log('Save this offline:', mnemonic);

// Establish identity on network
await client.establishIdentity({
  name: 'My Secure Identity',
  about: 'Using NIP-HDI for recoverable identity'
});
```

### Example: Rotate Compromised Key

```typescript
// Restore from mnemonic
await client.restoreIdentity(mnemonic);

// Rotate to new child key
const { newChildPubkey } = await client.rotateKey('Security rotation');

// Old key is now revoked, new key is active
```

### Example: Verify Identity

```typescript
// Verify any pubkey is part of hierarchical identity
const verification = await client.verifyIdentity(somePubkey);

if (verification.isValid) {
  console.log('Master:', verification.masterPubkey);
  console.log('Active:', verification.activePubkey);
}
```

## 📁 Project Structure

```
src/
├── core/              # Core cryptographic and protocol logic
│   ├── crypto.ts      # BIP-32/39 key derivation
│   ├── events.ts      # Nostr event creation/parsing
│   ├── identity.ts    # Identity management
│   └── verification.ts # Identity verification
├── client/            # Reference client implementation
│   ├── NostrHDIClient.ts # Full-featured client
│   └── UXFlow.ts      # User experience flows
├── types/             # TypeScript definitions
└── index.ts           # Main exports

examples/
├── setup-identity.ts   # New identity creation
├── rotate-key.ts      # Key rotation demo
└── verify-identity.ts # Verification demo
```

## 🔑 Key Components

### 1. Cryptographic Layer (`src/core/crypto.ts`)

- BIP-39 mnemonic generation
- BIP-32 hardened key derivation
- Nostr-compatible key formatting
- Secure derivation path: `m/44'/1237'/account'/0/0`

### 2. Event Protocol (`src/core/events.ts`)

- **Identity Control Event** (kind: 10003): Master declares active child
- **Child Metadata Event** (kind: 0): Child links back to master
- Replaceable event semantics for revocation

### 3. Identity Manager (`src/core/identity.ts`)

- Complete lifecycle management
- Key generation and rotation
- Event creation and publishing
- Secure memory cleanup

### 4. Verification System (`src/core/verification.ts`)

- Cryptographic verification of relationships
- Caching for performance (12-hour TTL)
- Revocation detection

### 5. Reference Client (`src/client/NostrHDIClient.ts`)

- WebSocket relay management
- Event publishing and subscription
- Full identity lifecycle support

### 6. UX Flows (`src/client/UXFlow.ts`)

- Step-by-step establishment flow
- Emergency recovery procedures
- Security-focused user guidance

## 🛡️ Security Considerations

### Critical Security Requirements

1. **Master Key Storage**
   - MUST be kept offline (cold storage)
   - NEVER enter online except for rotation
   - Store mnemonic on paper, not digitally

2. **Hardened Derivation**
   - Uses hardened BIP-32 derivation
   - Child compromise cannot reveal master
   - Mathematical firewall between keys

3. **Immediate Revocation**
   - Replaceable events ensure instant revocation
   - No delay in invalidating compromised keys
   - Network-wide propagation

### Best Practices

- ✅ Generate master key on air-gapped device
- ✅ Use hardware wallets for master key operations
- ✅ Regular key rotation for enhanced security
- ✅ Monitor for unauthorized identity updates
- ❌ Never paste mnemonic into web forms
- ❌ Never store mnemonic in password managers
- ❌ Never share master key operations

## 📊 Protocol Specification

### Identity Control Event

```json
{
  "kind": 10003,
  "pubkey": "<master_pubkey>",
  "content": "{\"active_pubkey\": \"<child_pubkey>\"}",
  "tags": [["d", "nostr-hdi-identity"]],
  "sig": "<master_signature>"
}
```

### Child Metadata Event

```json
{
  "kind": 0,
  "pubkey": "<child_pubkey>",
  "content": "{\"name\": \"...\", \"about\": \"...\"}",
  "tags": [["p", "<master_pubkey>", "", "master"]],
  "sig": "<child_signature>"
}
```

## 🧪 Testing

```bash
# Run tests
npm test

# Run examples
npm run example:setup
npm run example:rotate
npm run example:verify
```

## 🚦 Implementation Status

- ✅ BIP-32/39 key derivation
- ✅ Identity establishment protocol
- ✅ Key rotation mechanism
- ✅ Verification system
- ✅ Reference client
- ✅ UX flow templates
- ✅ Example implementations
- ⏳ NIP specification submission
- ⏳ Relay implementation guides
- ⏳ Hardware wallet integration

## 📖 References

- [Original NIP-HDI Specification](./SPEC.md)
- [BIP-32: HD Wallets](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki)
- [BIP-39: Mnemonic Phrases](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki)
- [NIP-06: Key Derivation](https://github.com/nostr-protocol/nips/blob/master/06.md)
- [Nostr Protocol](https://github.com/nostr-protocol/nostr)

## 🤝 Contributing

This is a reference implementation for the proposed NIP-HDI specification. Contributions welcome:

1. Review the specification
2. Test the implementation
3. Provide feedback on the protocol
4. Help with relay integration
5. Improve security analysis

## ⚖️ License

MIT - See LICENSE file

## ⚠️ Disclaimer

This is experimental software implementing a proposed protocol enhancement. While based on proven cryptographic standards (BIP-32/39), it has not yet been widely reviewed or adopted by the Nostr community. Use at your own risk and always maintain secure backups of your mnemonic phrases.
