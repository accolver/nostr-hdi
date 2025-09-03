
# **Hierarchical Deterministic Identities on Nostr: A Feasibility Analysis and Implementation Proposal**

## **I. Introduction: The Fragility of Monolithic Identity in Nostr**

### **The Core Problem**

The Nostr protocol, an acronym for "Notes and Other Stuff Transmitted by Relays," has gained significant traction for its elegant simplicity and its promise of a decentralized, censorship-resistant global communication network.1 Its architecture is fundamentally based on public-key cryptography, where each user's identity is defined by a single secp256k1 keypair.2 The public key (

npub) serves as a user's identifier, while the private key (nsec) grants the authority to sign and publish data packets called "Events".4 This model is powerful, as it allows for account portability across a multitude of clients and ensures that all content is tamperproof without relying on a central authority.2

However, this architectural simplicity conceals a critical vulnerability: the monolithic nature of its identity management. The nsec functions as an absolute, unchangeable master key.7 If this single private key is lost, the user's account and its associated social graph are irrecoverably gone. There is no password reset mechanism, no recovery process, and no central administrator to appeal to.7 More critically, if the

nsec is compromised—whether through a malicious client, a phishing attack, or a compromised device—an attacker gains complete and permanent control over the user's identity.3 They can impersonate the user, publish malicious content, and effectively destroy the reputation and social connections built over time. This single point of failure represents a significant barrier to long-term user trust and the protocol's suitability for high-stakes applications. The requirement to enter the

nsec into various clients inherently increases the attack surface, making compromise a persistent threat.9

### **The User's Proposition**

This report addresses a proposal to fundamentally re-architect Nostr identity management, moving from the current monolithic model to a hierarchical structure. The inspiration for this solution is drawn directly from the battle-tested security standards of Bitcoin's Hierarchical Deterministic (HD) wallets, as specified in Bitcoin Improvement Proposal 32 (BIP-32).11 The core concept involves a paradigm shift in how identity is secured and managed:

1. **A "Cold" Master Key:** A root, or master, private key is generated once from a mnemonic seed phrase. This key is kept in secure, offline "cold storage" and is never used for daily operations.
2. **"Hot" Operational Keys:** The master key is used to cryptographically derive a series of sub-keys. A single sub-key is designated as the active, or "hot," key for day-to-day use, such as publishing events and interacting with the network.
3. **On-Protocol Revocation and Rotation:** In the event the active sub-key is compromised, the user can retrieve their master key from cold storage to sign and publish a special, authoritative "revocation event." This event publicly invalidates the compromised sub-key and designates a newly derived sub-key as the new, canonical identity.

This model transforms a catastrophic failure (key compromise) into a recoverable incident, thereby providing a level of resilience currently absent in the Nostr ecosystem.

### **Report Objectives and Structure**

This report has two primary objectives. First, it will conduct a rigorous analysis of the technical feasibility of implementing this hierarchical identity system within the existing Nostr protocol. This involves a deep examination of the cryptographic primitives shared by Nostr and Bitcoin, the structure of Nostr events, and the capabilities of the relay network. Second, it will synthesize the findings of this analysis, along with a review of existing Nostr Implementation Possibilities (NIPs), to formulate a new, concrete NIP. This proposed standard will provide a formal specification for a hierarchical identity system, complete with event structures, client verification logic, and a clear lifecycle for key rotation and recovery.

The report is structured to guide the reader from foundational principles to a practical implementation plan. It begins with a comparative analysis of the cryptographic models of Nostr and Bitcoin, transitions to an evaluation of existing key management NIPs, presents the detailed specification for the new protocol, and concludes with an assessment of its impact on the Nostr ecosystem.

## **II. Foundational Cryptographic Primitives: A Tale of Two Protocols**

To understand the feasibility of the proposed system, it is essential to first establish the cryptographic common ground and the architectural divergences between Nostr and Bitcoin. Both protocols leverage the same elliptic curve, secp256k1, for key generation and signing, but they apply it within vastly different state management models.

### **Nostr's Single-Key Identity Model**

Nostr's design prioritizes simplicity and statelessness. An identity is nothing more than a public key.3 Authority is asserted by cryptographically signing a standardized JSON object, known as an

Event, with the corresponding private key.4 An

Event is the only object type on the network and contains fields such as the author's pubkey, a created\_at timestamp, an event kind, content, and tags.15

Relays, which are simple WebSocket servers, are primarily responsible for receiving, storing, and distributing these signed Event objects.1 Crucially, relays are not required to validate the content of events; their main function is storage and propagation.18 The burden of signature verification falls entirely on the client software.20 When a client receives an event, it must verify that the signature on the event is valid for the

pubkey listed in the event's author field. This client-side verification is what makes the protocol tamperproof, as no relay can modify an event without invalidating its signature.2

While this model is elegantly simple, its security implications are stark. The nsec is the "key to the kingdom" and must be available to any client from which the user wishes to publish.8 This leads to a proliferation of the private key across multiple devices and applications, significantly widening the attack surface. The protocol itself offers no native mechanism for key rotation (changing the key associated with an identity) or revocation (invalidating a compromised key), a critical design limitation that leaves users permanently vulnerable after a single security breach.22

### **Bitcoin's Hierarchical Deterministic Model (BIP-32)**

In contrast, the Bitcoin ecosystem long ago solved the problem of managing a multitude of keys through the introduction of Hierarchical Deterministic (HD) wallets, standardized in BIP-32.11 This standard allows for the creation of a vast, tree-like structure of key pairs, all derived from a single master seed.12 This innovation means that a user only needs to back up one piece of information—the master seed—to be able to recover their entire history of keys and addresses.13

#### **Technical Deep-Dive**

The process begins with the generation of the master key, typically guided by BIP-39. This standard specifies how a mnemonic sentence (usually 12 or 24 words) can be used to generate a binary seed.29 This human-readable phrase is far easier to back up securely than a long string of random characters. The binary seed is then passed through a Key Derivation Function, specifically HMAC-SHA512, with the static key "Bitcoin seed". The resulting 512-bit hash is split into two 256-bit halves: the master private key (

kpar​) and the master chain code (cpar​).26 Together, these form the master

*extended* private key.

From this master key, child keys are derived using a Child Key Derivation (CKD) function. The process depends on a critical distinction: whether the derivation is hardened or non-hardened.33

* **Non-Hardened (Normal) Derivation:** To derive a non-hardened child key, the CKD function takes the *parent public key* (Kpar​), the parent chain code (cpar​), and a 32-bit index number (i) as input. The data to be hashed is $ser\_P(K\_{par}) |

| ser\_{32}(i)$. The HMAC-SHA512 of this data with the parent chain code as the key produces a 512-bit result. The left 256 bits (IL​) are added to the parent private key to produce the child private key (ki​=parse256​(IL​)+kpar​(modn)), and the right 256 bits (IR​) become the child chain code (ci​).32 The crucial property here is that one can also derive the child

*public key* using only the parent *public key* and parent chain code. This allows a third party, such as a web server, holding an extended public key (xpub) to generate new receiving addresses on behalf of a user without having access to any private keys.32 However, this flexibility comes with a security risk: if an attacker compromises a single non-hardened child private key

*and* the parent chain code, they can calculate the parent private key, compromising the entire branch of the wallet.30

* **Hardened Derivation:** To address this vulnerability, hardened derivation modifies the input to the CKD function. Instead of using the parent public key, it uses the *parent private key* (kpar​). The data to be hashed becomes $0x00 |

| ser\_{256}(k\_{par}) |
| ser\_{32}(i\_H)$, where iH​ is an index in the hardened range (i≥231).32 Because the parent private key is required for this process, it is impossible to derive hardened child keys from an extended public key (
xpub). This breaks the mathematical link between the parent public key and the child key, providing a cryptographic firewall.33 If a hardened child private key is compromised, it reveals no information about its parent private key, even if the chain code is also known.

This security property of hardened derivation is not merely an enhancement; it is the absolute cornerstone of secure hierarchical account management. Standards like BIP-44, which define derivation paths for different cryptocurrencies, mandate that the top levels of the hierarchy (purpose, coin type, account) use hardened derivation (e.g., m/44′/0′/0′) to isolate accounts from one another.25 For the Nostr identity proposal to be viable, the derivation of the primary "hot" key from the "cold" master key

*must* use hardened derivation. This ensures that a compromise of the active, online key cannot be leveraged to discover the master key, preserving the integrity of the recovery mechanism. This is a non-negotiable architectural requirement.

## **III. Analysis of Existing Nostr Protocols for Key Management**

The Nostr protocol is not static; it evolves through Nostr Implementation Possibilities (NIPs), which document standards for clients and relays.36 Several NIPs already address aspects of key management, generation, and usage. An analysis of these existing standards reveals that while the foundational cryptographic components for the proposed hierarchical system are present, they are not yet integrated into a cohesive, on-protocol identity management framework.

### **NIP-06: The Foundation for Key Derivation**

NIP-06, "Basic key derivation from mnemonic seed phrase," explicitly incorporates the Bitcoin standards BIP-39 and BIP-32 into the Nostr ecosystem.31 It standardizes the process of generating a Nostr

nsec from a mnemonic seed phrase, making key management more user-friendly.40 The NIP specifies the official derivation path for Nostr as

m/44′/1237′/⟨account⟩′/0/0, where 1237 is the unique number assigned to Nostr in the SLIP-44 registry of coin types.38

NIP-06 successfully solves the problem of key backup and portability. A user can securely store a single mnemonic phrase and use it to restore their Nostr private key on any client that supports the standard.31 This is a significant improvement over managing raw private key strings. However, NIP-06 is fundamentally a

*wallet standard*, not an *identity protocol*. It provides a deterministic method for generating keys on the client side, but it does not specify any on-protocol mechanism for managing the relationship between these keys. If the key derived at account 0 is compromised, NIP-06 provides no way to signal to the rest of the network that the user's canonical identity has now moved to the key derived at account 1\. It establishes the cryptographic *means* to create a master key and sub-keys, but it lacks the *protocol layer* required to make this hierarchy meaningful for identity succession and recovery on the network itself.

### **NIP-26: A Framework for Delegation**

NIP-26, "Delegated Event Signing," introduces a mechanism for one keypair (the "delegator") to authorize another keypair (the "delegatee") to sign and publish events on its behalf.43 The delegator creates a signed "delegation token" that specifies the delegatee's public key and a set of conditions, such as which event

kinds are permitted and a time window (created\_at) during which the delegation is valid.45 When the delegatee publishes an event, it includes a special

delegation tag containing this token. Clients that support NIP-26 can then verify this tag and attribute the event to the delegator, not the delegatee.44

This NIP is conceptually similar to the hierarchical proposal in that one key vouches for the actions of another. It is a valuable tool for enhancing security, as a user can grant a temporary, limited-use key to a less-trusted web client while keeping their main "root" key in safer storage.43 However, NIP-26 is a system for granting temporary permission, not for transferring ownership of an identity. The identity always remains with the delegator. The user's proposal is fundamentally different: the derived child key is intended to

*become* the user's primary, public-facing identity, while the master key acts as a hidden controller. NIP-26 is for temporary access control; the hierarchical proposal is for permanent, recoverable identity succession.

Furthermore, the implementation of NIP-26 has highlighted potential performance challenges. The announcement that Nostream, a prominent relay implementation, removed support for NIP-26 due to performance degradation serves as a critical warning.48 Any protocol feature that requires additional, complex cryptographic verification for every single event can impose a significant load on clients and relays. This suggests that a successful hierarchical identity system must be designed to minimize this verification overhead. The link between a master key and its active child should be verifiable through an infrequent lookup, not a per-event check.

### **NIP-46: Remote Signing ("Bunkers")**

NIP-46, also known as "Nostr Connect," defines a secure communication protocol between a Nostr client and a remote signing application, often called a "bunker".49 Instead of pasting a private key into a client, the client sends an unsigned event to the bunker. The bunker, which securely holds the

nsec, signs the event and returns the signature to the client for publication.49 This model effectively isolates the private key from potentially insecure or malicious clients, greatly reducing the risk of key exposure.50

NIP-46 is an orthogonal and highly complementary solution to the problem of key management. It mitigates the risk of key theft from clients but does not solve the core problem of key compromise or loss. If the bunker itself is compromised, the identity is still lost. However, NIP-46 provides the ideal architecture for implementing the proposed hierarchical system. A user could store their "hot" child key in a day-to-day NIP-46 signer, such as a browser extension, for convenient use. Simultaneously, their "cold" master key could be stored in a highly secure, air-gapped NIP-46 hardware signer. This creates a multi-layered, defense-in-depth security posture that leverages the strengths of both protocols.

## **IV. A Proposed Protocol for Hierarchical Identity Management (NIP-HDI)**

Synthesizing the preceding analysis, it is clear that a new protocol is required to bridge the gap between the cryptographic capabilities provided by NIP-06 and the on-protocol identity management needs of the network. This section presents a detailed, actionable specification for a new Nostr Implementation Possibility, tentatively named NIP-HDI (Hierarchical Identity and Deterministic keys).

### **Abstract & Motivation**

This NIP defines a protocol for establishing a formal, verifiable, and persistent link between a master ("cold") public key and an active child ("hot") public key. The primary motivation is to enable secure key rotation and identity recovery in the event of a compromise of the active key. By leveraging existing Nostr primitives, specifically replaceable events, this protocol introduces a robust identity lifecycle management system that significantly increases the resilience and long-term security of a Nostr identity without requiring changes to relay software.

### **The Identity Control Event**

The core of NIP-HDI is a single, authoritative event published by the master key that declares which child key is currently active. To allow for revocation and rotation, this event must be updatable.

* **Event Kind:** The protocol will utilize a **replaceable event** of kind: 10003\. Replaceable events, defined in NIP-16, are a class of events (kinds 10000-19999) where only the most recent version, as determined by the created\_at timestamp, is considered valid by relays and clients.15 Any older event of the same kind from the same
  pubkey (and with the same d tag, if present) is superseded. This mechanism is the foundation for the revocation process.
* **Event Author:** The pubkey field of this event **MUST** be the public key of the master identity. The event **MUST** be signed by the corresponding master private key. This is the cryptographic proof of authority that underpins the entire system.
* **Event Content:** The content field of the event **SHOULD** be a JSON-formatted string. This object must contain a single key, active\_pubkey, whose value is the 32-byte hex-encoded public key of the currently authorized child identity.
  * Example: {"active\_pubkey": "17162c921dc4d2518f9a101db33695df1afb56ab82f5ff3e5da6eec3ca5cd917"}
* **Event Tags:** To ensure the event is uniquely replaceable per NIP-33, the event **MUST** contain a d tag with a static, well-known identifier. This allows clients to efficiently query for this specific control document.
  * Example: \["d", "nostr-hdi-identity"\]

### **The Child Key Metadata Link**

To create a verifiable, bidirectional link between the master and child identities, the active child key must publicly acknowledge its controller. This is achieved by modifying the child key's own metadata event.

* **Event Kind:** The child key's standard metadata event, kind: 0\.
* **Tag Structure:** The tags array of the child's kind: 0 event **SHOULD** contain a p tag that points to the master public key. To distinguish this from a standard "follow" tag as defined in NIP-02 52, a fourth element, the string "master", is used as a marker.
  * Example: \["p", "\<master\_pubkey\_hex\>", "\<optional\_relay\_url\>", "master"\]

### **The Revocation and Rotation Process (Lifecycle)**

The combination of these two event types enables a complete identity lifecycle:

1. **Establishment:**
   * A user generates a master seed phrase (BIP-39) and stores it securely offline.
   * Using the NIP-06 derivation path (m/44′/1237′/0′/0/0), the user derives their first hardened child keypair, child\_1.
   * Using the master private key, the user signs and publishes the initial kind: 10003 Identity Control Event, declaring the public key of child\_1 in the content field.
   * The user then configures their primary Nostr client with the nsec of child\_1. They publish a kind: 0 metadata event for child\_1 that includes the "master" p tag pointing back to the master pubkey. The identity is now established and verifiable.
2. **Verification (Client Logic):**
   * When a client encounters a pubkey (e.g., child\_1), it should fetch its kind: 0 event.
   * If a "master" p tag is present, the client knows this is a hierarchical identity. It extracts the master pubkey from the tag.
   * The client then queries relays for the kind: 10003 event authored by the master pubkey and containing the \["d", "nostr-hdi-identity"\] tag.
   * Upon receiving the Identity Control Event, the client performs two checks:
     a. It verifies the signature on the kind: 10003 event to confirm it was signed by the master key.
     b. It parses the content and confirms that the active\_pubkey value matches the pubkey of child\_1.
   * If both checks pass, the client can confidently treat child\_1 as the user's valid, current identity.
3. **Revocation & Rotation:**
   * Assume the private key for child\_1 is compromised.
   * The user retrieves their master seed phrase from cold storage.
   * They derive a new hardened child keypair, child\_2, by incrementing the account index in the derivation path (e.g., m/44′/1237′/1′/0/0).
   * Using the master private key, the user signs and publishes a *new* kind: 10003 Identity Control Event. This new event **MUST** have a created\_at timestamp that is later than the previous one. Its content now declares the public key of child\_2 as active.
   * Because this is a replaceable event, relays will automatically treat this new event as the canonical one, effectively revoking child\_1. Any client performing the verification flow will now see that child\_1 is no longer the active\_pubkey and will reject it as the user's identity.
   * The user configures a new client with the private key for child\_2 and publishes its corresponding kind: 0 event, completing the rotation.

## **V. Implementation and Ecosystem Impact**

The adoption of NIP-HDI would have significant practical consequences for client developers, relay operators, and end-users, fundamentally altering the security and usability landscape of the Nostr protocol.

### **Client Implementation Logic**

The primary burden of implementing NIP-HDI falls on client software. Clients would need to incorporate the verification logic described in the previous section into their core functionality. This logic would ideally be triggered at several points:

* When a user adds a new contact or follows a new pubkey.
* When loading a user's profile page.
* Periodically, to check for identity rotation updates for existing contacts.

A critical consideration is performance. Constantly querying for kind: 0 and kind: 10003 events for every contact could lead to excessive network traffic and slow user interfaces. This directly relates to the performance concerns that led to the removal of NIP-26 support in some software.48 To mitigate this, the result of a successful master-child verification

**MUST** be cached locally by the client. A reasonable caching duration, such as 12 to 24 hours, would ensure that the verification process is treated as an infrequent, session-based lookup rather than a burdensome per-interaction check.

The user interface for account creation and management would also require significant redesign. Instead of simply presenting the user with an nsec, clients would need to guide them through a process similar to setting up a Bitcoin wallet, emphasizing the critical importance of backing up the master mnemonic seed phrase and explaining the distinction between the "cold" master identity and the "hot" active key.13

### **Relay Considerations**

One of the most powerful aspects of the NIP-HDI proposal is its compatibility with the existing relay network. The protocol is designed to function entirely on existing, widely supported Nostr primitives. Relays already understand how to store and serve events based on kind, author, and tags. Furthermore, support for replaceable events (NIP-16) is a mature and standard feature of modern relay software.

Because all verification logic is handled on the client side, the proposal requires **zero changes to existing relay software**. This is a paramount architectural advantage. In a decentralized ecosystem composed of thousands of independently operated relays, requiring a coordinated, network-wide software upgrade would be a significant, perhaps insurmountable, barrier to adoption.17 NIP-HDI avoids this entirely, allowing the standard to be adopted incrementally, client by client, without disrupting the network.

### **User Experience and Security Trade-offs**

The adoption of NIP-HDI introduces a new set of responsibilities and trade-offs for the end-user.

* **Increased Responsibility:** The user's security model shifts from protecting a single nsec string to protecting a master seed phrase. While this is a well-understood and mature security model within the cryptocurrency space, it may present a learning curve for non-technical users new to the concept of self-sovereign key management. The quality of client UX and educational materials will be critical for successful adoption.
* **Privacy vs. Recoverability:** The on-protocol, public link between a master key and its succession of child keys creates a permanent, auditable history of the identity. This makes it possible for an observer to correlate a user's activity across multiple key rotations. This is a direct trade-off: the protocol enhances security and recoverability at the cost of the linkability of the identity over time. For users who prioritize a persistent, reputable public identity, this is a desirable feature. For users seeking maximum pseudonymity and unlinkability, the traditional single-key model or other privacy-preserving techniques may remain more suitable.

### **Table: Comparison of Nostr Key Management Models**

To provide a clear overview, the following table compares the proposed NIP-HDI against existing key management solutions in the Nostr ecosystem.

| Feature | Standard Single nsec | NIP-26 Delegation | NIP-46 Remote Signing | Proposed NIP-HDI |
| :---- | :---- | :---- | :---- | :---- |
| **Primary Security Goal** | Confidentiality of a single key | Temporary permission granting | Isolation of key from client | Identity recoverability & rotation |
| **Recovery from Key Compromise** | No. Identity is permanently lost. | Limited. Delegation expires. | No. Identity is permanently lost. | Yes. Master key revokes child key. |
| **Identity Persistence** | Lost upon compromise. | Preserved with delegator. | Lost upon signer compromise. | Preserved through rotation. |
| **Requires Cold Storage** | No | Recommended for delegator key. | Recommended for signer key. | Yes. Essential for master key. |
| **Client nsec Exposure** | High (key stored in client). | Low (only delegatee key exposed). | None (key remains in signer). | Low (only child key exposed). |
| **Relay Changes Required** | No | No | No | No |
| **Client Complexity** | Low | Medium | Medium | High |
| **Verification Overhead** | Minimal (per-event signature check). | High (per-event delegation check). | Medium (per-signature network roundtrip). | Low (infrequent, cached lookup). |

## **VI. Conclusion: Towards a More Resilient Nostr Identity**

This analysis confirms that the implementation of a hierarchical deterministic identity system on the Nostr protocol is not only technically feasible but represents a natural and necessary evolution for the ecosystem. The foundational cryptographic building blocks, specifically the BIP-32 key derivation scheme standardized in NIP-06, and the necessary protocol mechanics, such as the replaceable events of NIP-16, are already in place and widely supported. The current model, which relies on a single, monolithic private key, exposes users to the catastrophic and irreversible loss of their digital identity, a significant impediment to the protocol's long-term growth and adoption for more critical applications.

The proposed protocol, NIP-HDI, offers a robust and elegant solution to this fundamental problem. By establishing a verifiable on-protocol link between a secure, offline master key and a disposable, online child key, it provides a clear and reliable path for key rotation and identity recovery. This model, inspired by the proven security architecture of the Bitcoin ecosystem, transforms a potential catastrophe into a manageable incident. Its design thoughtfully considers the performance limitations of a decentralized network by shifting verification logic to clients and leveraging caching, and most importantly, it requires no modifications to the existing global network of relays, dramatically lowering the barrier to adoption.

By embracing a hierarchical identity model, Nostr can transition from a protocol characterized by ephemeral, high-risk identities to a platform capable of supporting secure, persistent, and recoverable digital personas. This advancement would represent a major step in the maturation of the Nostr ecosystem, fostering greater user trust, enhancing security, and paving the way for a new generation of high-stakes, identity-dependent applications to be built upon its simple and powerful foundation. The path forward is clear: for Nostr to realize its full potential as a resilient, censorship-resistant communication layer for the internet, it must first provide its users with a resilient identity.

#### **Works cited**

1. nostr-protocol/nostr: a truly censorship-resistant alternative to Twitter that has a chance of working \- GitHub, accessed September 2, 2025, [https://github.com/nostr-protocol/nostr](https://github.com/nostr-protocol/nostr)
2. Nostr \- Wikipedia, accessed September 2, 2025, [https://en.wikipedia.org/wiki/Nostr](https://en.wikipedia.org/wiki/Nostr)
3. Nostr \- Frank Seesink, accessed September 2, 2025, [https://frank.seesink.com/blog/nostr/](https://frank.seesink.com/blog/nostr/)
4. Nostr for Beginners: A Complete Guide \- Cointribune, accessed September 2, 2025, [https://www.cointribune.com/en/nostr-pour-les-debutants-tout-ce-que-vous-devez-savoir-sur-le-protocole-2/](https://www.cointribune.com/en/nostr-pour-les-debutants-tout-ce-que-vous-devez-savoir-sur-le-protocole-2/)
5. Nostr, love at first sight | Dries Buytaert, accessed September 2, 2025, [https://dri.es/nostr-love-at-first-sight](https://dri.es/nostr-love-at-first-sight)
6. The Nostr Privacy Paradox \- Bitcoin Magazine, accessed September 2, 2025, [https://bitcoinmagazine.com/technical/how-nostr-can-improve-bitcoin-privacy](https://bitcoinmagazine.com/technical/how-nostr-can-improve-bitcoin-privacy)
7. Get started with Nostr, accessed September 2, 2025, [https://nostr.how/en/get-started](https://nostr.how/en/get-started)
8. What Are Nostr Key Management Tools? \- The Bitcoin Manual, accessed September 2, 2025, [https://thebitcoinmanual.com/articles/nostr-key-management-tools/](https://thebitcoinmanual.com/articles/nostr-key-management-tools/)
9. Yubikey and nostr nsec \- Reddit, accessed September 2, 2025, [https://www.reddit.com/r/yubikey/comments/12cti1p/yubikey\_and\_nostr\_nsec/](https://www.reddit.com/r/yubikey/comments/12cti1p/yubikey_and_nostr_nsec/)
10. What is Nostr, and how to start using Nostr · vishalxl nostr\_console · Discussion \#31 \- GitHub, accessed September 2, 2025, [https://github.com/vishalxl/nostr\_console/discussions/31](https://github.com/vishalxl/nostr_console/discussions/31)
11. BIP 32 (Hierarchical Deterministic Wallets) \- River, accessed September 2, 2025, [https://river.com/learn/terms/b/bip-32/](https://river.com/learn/terms/b/bip-32/)
12. <www.gemini.com>, accessed September 2, 2025, [https://www.gemini.com/cryptopedia/hd-crypto-wallets-hierachichal-deterministic\#:\~:text=A%20hierarchical%2Ddeterministic%20(HD),follow%20it%20in%20the%20hierarchy.](https://www.gemini.com/cryptopedia/hd-crypto-wallets-hierachichal-deterministic#:~:text=A%20hierarchical%2Ddeterministic%20\(HD\),follow%20it%20in%20the%20hierarchy.)
13. HD Crypto Wallets: What Are They? \- Gemini, accessed September 2, 2025, [https://www.gemini.com/cryptopedia/hd-crypto-wallets-hierachichal-deterministic](https://www.gemini.com/cryptopedia/hd-crypto-wallets-hierachichal-deterministic)
14. Understanding Event-Based Nostr and NostrBazar | by @brc20punk | Medium, accessed September 2, 2025, [https://medium.com/@wiard.vasen/event-based-economies-22b2b592d108](https://medium.com/@wiard.vasen/event-based-economies-22b2b592d108)
15. The Nostr Protocol, accessed September 2, 2025, [https://nostr.how/en/the-protocol](https://nostr.how/en/the-protocol)
16. Nostr.Event — Nostr Lib v0.1.1 \- HexDocs, accessed September 2, 2025, [https://hexdocs.pm/nostr\_lib/Nostr.Event.html](https://hexdocs.pm/nostr_lib/Nostr.Event.html)
17. Understanding NOSTR: Data Storage, Relays, and Decentralization \- Voltage Cloud, accessed September 2, 2025, [https://www.voltage.cloud/blog/understanding-nostr-data-storage-relays-and-decentralization](https://www.voltage.cloud/blog/understanding-nostr-data-storage-relays-and-decentralization)
18. Exploring the Nostr Ecosystem: A Study of Decentralization and Resilience \- arXiv, accessed September 2, 2025, [https://arxiv.org/html/2402.05709v1](https://arxiv.org/html/2402.05709v1)
19. How does nostr store history of one's posts? \- Reddit, accessed September 2, 2025, [https://www.reddit.com/r/nostr/comments/10pts13/how\_does\_nostr\_store\_history\_of\_ones\_posts/](https://www.reddit.com/r/nostr/comments/10pts13/how_does_nostr_store_history_of_ones_posts/)
20. Built for speed | NDK \- GitHub Pages, accessed September 2, 2025, [https://nostr-dev-kit.github.io/ndk/tutorial/speed.html](https://nostr-dev-kit.github.io/ndk/tutorial/speed.html)
21. Nostr Binding Protocol brings new possibilities based on on-chain mechanisms \- Binance, accessed September 2, 2025, [https://www.binance.com/en/square/post/8452238401602](https://www.binance.com/en/square/post/8452238401602)
22. Nostr private messages, accessed September 2, 2025, [https://0x46.net/thoughts/2023/03/27/nostr-private-messages/](https://0x46.net/thoughts/2023/03/27/nostr-private-messages/)
23. Here's a good write-up comparing SSB and Nostr. <https://mattlorentz.com/weblog/2>... | Hacker News, accessed September 2, 2025, [https://news.ycombinator.com/item?id=35692460](https://news.ycombinator.com/item?id=35692460)
24. Working Towards Interoperability: Decentralized Identifiers, Decentralized Web Nodes, Verifiable Credentials, NOSTR & Web5 | Medium, accessed September 2, 2025, [https://medium.com/@itsliran/working-towards-interoperability-decentralized-identifiers-decentralized-web-nodes-verifiable-91839cb98f16](https://medium.com/@itsliran/working-towards-interoperability-decentralized-identifiers-decentralized-web-nodes-verifiable-91839cb98f16)
25. Address path: What is BIP32? \- Trezor, accessed September 2, 2025, [https://trezor.io/learn/advanced/standards-proposals/what-is-bip32](https://trezor.io/learn/advanced/standards-proposals/what-is-bip32)
26. HD Wallets | Hierarchical Deterministic Wallets \- Learn Me A Bitcoin, accessed September 2, 2025, [https://learnmeabitcoin.com/technical/keys/hd-wallets/](https://learnmeabitcoin.com/technical/keys/hd-wallets/)
27. Hierarchical Deterministic (HD) Wallet: Meaning in Cryptocurrency \- Investopedia, accessed September 2, 2025, [https://www.investopedia.com/terms/h/hd-wallet-hierarchical-deterministic-wallet.asp](https://www.investopedia.com/terms/h/hd-wallet-hierarchical-deterministic-wallet.asp)
28. What are HD wallets? Benefits, structure and security \- Blog \- 1inch, accessed September 2, 2025, [https://blog.1inch.io/hd-wallets/](https://blog.1inch.io/hd-wallets/)
29. What are BIP39, BIP32, and BIP44? \- Vault12, accessed September 2, 2025, [https://vault12.com/learn/crypto-security-basics/what-is-bip39/](https://vault12.com/learn/crypto-security-basics/what-is-bip39/)
30. BIP 32, 39, and 44: Hierarchical Deterministic Wallets and Mnemonic Phrases. | by Omoyemi Arigbanla, accessed September 2, 2025, [https://yemmyharry.medium.com/bip-32-39-and-44-hierarchical-deterministic-wallets-and-mnemonic-phrases-e6938ed1a4de](https://yemmyharry.medium.com/bip-32-39-and-44-hierarchical-deterministic-wallets-and-mnemonic-phrases-e6938ed1a4de)
31. Nostr Identification Protocol-06 (NIP-06) \- ASecuritySite.com, accessed September 2, 2025, [https://asecuritysite.com/golang/go\_no03](https://asecuritysite.com/golang/go_no03)
32. BIP 0032 \- Bitcoin Wiki, accessed September 2, 2025, [https://en.bitcoin.it/wiki/BIP\_0032](https://en.bitcoin.it/wiki/BIP_0032)
33. BIP32 Key Derivation with HD Wallets \- BSV Skills Center, accessed September 2, 2025, [https://docs.bsvblockchain.org/guides/sdks/ts/examples/example\_hd\_wallets](https://docs.bsvblockchain.org/guides/sdks/ts/examples/example_hd_wallets)
34. rwot1-sf/topics-and-advance-readings/hierarchical-deterministic-keys--bip32-and-beyond.md at master \- GitHub, accessed September 2, 2025, [https://github.com/WebOfTrustInfo/rwot1-sf/blob/master/topics-and-advance-readings/hierarchical-deterministic-keys--bip32-and-beyond.md](https://github.com/WebOfTrustInfo/rwot1-sf/blob/master/topics-and-advance-readings/hierarchical-deterministic-keys--bip32-and-beyond.md)
35. Hierarchical Deterministic Keys for Bootstrapping a Self-Sovereign Identity \- GitHub, accessed September 2, 2025, [https://github.com/WebOfTrustInfo/rwot2-id2020/blob/master/draft-documents/hierarchical-deterministic-keys-for-bootstrapping-a-self-sovereign-identity.md](https://github.com/WebOfTrustInfo/rwot2-id2020/blob/master/draft-documents/hierarchical-deterministic-keys-for-bootstrapping-a-self-sovereign-identity.md)
36. What Is A NIP (Nostr Implementation Possibilities)? \- The Bitcoin Manual, accessed September 2, 2025, [https://thebitcoinmanual.com/articles/nostr-implementation-possibilities/](https://thebitcoinmanual.com/articles/nostr-implementation-possibilities/)
37. Nostr Implementation Possibilities \- NIP Standards \- MCP Market, accessed September 2, 2025, [https://mcpmarket.com/server/nostr-implementation-possibilities](https://mcpmarket.com/server/nostr-implementation-possibilities)
38. NIP-06 \- Basic key derivation from mnemonic seed phrase, accessed September 2, 2025, [https://nips.nostr.com/6](https://nips.nostr.com/6)
39. What is NIP-06? \- Hive.blog, accessed September 2, 2025, [https://hive.blog/nostr/@patrickulrich/what-is-nip-06](https://hive.blog/nostr/@patrickulrich/what-is-nip-06)
40. NIP-06: Key derivation from seed phrase \- Rust Nostr Book, accessed September 2, 2025, [https://rust-nostr.org/sdk/nips/06.html](https://rust-nostr.org/sdk/nips/06.html)
41. secp256k1 \- nostr, accessed September 2, 2025, [https://scrapbox.io/nostr/secp256k1](https://scrapbox.io/nostr/secp256k1)
42. nostr-nsec-seedphrase \- Yarn Classic, accessed September 2, 2025, [https://classic.yarnpkg.com/en/package/nostr-nsec-seedphrase](https://classic.yarnpkg.com/en/package/nostr-nsec-seedphrase)
43. What is NIP-26? \- Hive, accessed September 2, 2025, [https://hive.blog/nostr/@patrickulrich/what-is-nip-26](https://hive.blog/nostr/@patrickulrich/what-is-nip-26)
44. nips/26.md at master · nostr-protocol/nips \- GitHub, accessed September 2, 2025, [https://github.com/nostr-protocol/nips/blob/master/26.md](https://github.com/nostr-protocol/nips/blob/master/26.md)
45. NIP26 \- NIP-26 \- Delegated Event Signing, accessed September 2, 2025, [https://nips.nostr.com/26](https://nips.nostr.com/26)
46. NIP-26 \- nostr, accessed September 2, 2025, [https://scrapbox.io/nostr/NIP-26](https://scrapbox.io/nostr/NIP-26)
47. Nostr Delegations NIP-26 \- HackMD, accessed September 2, 2025, [https://hackmd.io/@optout/Syk1M1CAs](https://hackmd.io/@optout/Syk1M1CAs)
48. Nostream v2.0.0: Removed NIP-26 Support \- No Bullshit Bitcoin, accessed September 2, 2025, [https://www.nobsbitcoin.com/nostream-v2-0-0/](https://www.nobsbitcoin.com/nostream-v2-0-0/)
49. NIP46 \- NIP-46 \- Nostr Remote Signing, accessed September 2, 2025, [https://nips.nostr.com/46](https://nips.nostr.com/46)
50. Private key management for nostr accounts \- Bitwarden Community Forums, accessed September 2, 2025, [https://community.bitwarden.com/t/private-key-management-for-nostr-accounts/51768](https://community.bitwarden.com/t/private-key-management-for-nostr-accounts/51768)
51. kinds \- nostr, accessed September 2, 2025, [https://nostrdata.github.io/kinds/](https://nostrdata.github.io/kinds/)
52. nips/02.md at master · nostr-protocol/nips \- GitHub, accessed September 2, 2025, [https://github.com/nostr-protocol/nips/blob/master/02.md](https://github.com/nostr-protocol/nips/blob/master/02.md)
53. Run a Nostr relay with your own policies \- Sebastix, accessed September 2, 2025, [https://sebastix.nl/blog/run-a-nostr-relay-with-your-own-policies/](https://sebastix.nl/blog/run-a-nostr-relay-with-your-own-policies/)
