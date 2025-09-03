# User Flow

```mermaid
flowchart TD
    Start([Start: Need Nostr Identity])
    GenSeed[Generate 12-word<br/>BIP-39 Seed Phrase]
    DeriveKeys[Derive Keys via BIP-32<br/>Path: m/44'/1237'/0'/0/0]
    MasterKey[Master Key Generated<br/>npub1... / nsec1...<br/>Store in Cold Storage]
    ChildKey0[Child Key 0 Generated<br/>npub1... / nsec1...<br/>For Daily Use]
    CreateControl[Create Identity Control<br/>Event kind: 10003<br/>Signed by Master]
    CreateMeta[Create Child Metadata<br/>Event kind: 0<br/>Links to Master]
    Publish1[Publish to<br/>Nostr Relays]
    Active{Identity Active<br/>Child 0 Publishing}
    Publishing[Publishing Events<br/>Social Posts, DMs, etc.]
    Compromised[Child Key 0<br/>COMPROMISED]
    UseMaster[Access Master Key<br/>from Cold Storage]
    RotateKey[Generate New<br/>Child Key 1]
    UpdateControl[Update Control Event<br/>Revoke 0, Activate 1<br/>Signed by Master]
    Publish2[Publish Revocation<br/>to Relays]
    Recovered{Identity Recovered<br/>Child 1 Now Active}
    Publishing2[Publishing with<br/>New Child Key 1]

    Start --> GenSeed
    GenSeed --> DeriveKeys
    DeriveKeys --> MasterKey
    DeriveKeys --> ChildKey0
    MasterKey --> CreateControl
    ChildKey0 --> CreateMeta
    CreateControl --> Publish1
    CreateMeta --> Publish1
    Publish1 --> Active
    Active -->|Normal Use| Publishing
    Publishing --> Active
    Active -->|Key Compromise| Compromised
    Compromised --> UseMaster
    UseMaster --> RotateKey
    RotateKey --> UpdateControl
    UpdateControl --> Publish2
    Publish2 --> Recovered
    Recovered -->|Continue Using| Publishing2
    Publishing2 --> Recovered
    Recovered -->|If Compromised Again| Compromised

    style Start fill:#e8f5e9,stroke:#4caf50,stroke-width:2px
    style MasterKey fill:#fff3cd,stroke:#ffc107,stroke-width:2px
    style ChildKey0 fill:#d4edda,stroke:#28a745,stroke-width:2px
    style Active fill:#d4edda,stroke:#28a745,stroke-width:3px
    style Compromised fill:#f8d7da,stroke:#dc3545,stroke-width:3px
    style Recovered fill:#d4edda,stroke:#28a745,stroke-width:3px
    style UseMaster fill:#fff3cd,stroke:#ffc107,stroke-width:2px
  ```
