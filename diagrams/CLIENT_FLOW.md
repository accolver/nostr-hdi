# Client Validation Flow

This diagram shows the complete client-side validation process for verifying NIP-HDI hierarchical identities when encountering a new user or checking an existing contact.

```mermaid
flowchart TD
    Start([Client Encounters Pubkey])
    FetchMeta[Fetch kind:0 Metadata Event<br/>for this pubkey]
    CheckMaster{Has 'master'<br/>p-tag?}
    StandardUser[Standard Nostr User<br/>No HDI validation needed]
    ExtractMaster[Extract Master Pubkey<br/>from p-tag]
    FetchControl[Query Relays for kind:10003<br/>Identity Control Event<br/>from Master pubkey]
    FoundControl{Found Control<br/>Event?}
    InvalidHDI[Invalid HDI Identity<br/>Mark as Untrusted]
    VerifySig{Verify Signature<br/>on Control Event<br/>by Master?}
    ExtractActive[Extract active_pubkey<br/>from Control Event content]
    MatchChild{Does active_pubkey<br/>match current<br/>child pubkey?}
    ValidHDI[Valid HDI Identity<br/>Child Key Verified]
    RevokedKey[Revoked/Inactive Key<br/>Mark as Invalid]
    CacheResult[Cache Validation Result<br/>12-24 hours TTL]
    CheckCache{Check Local<br/>Cache First}
    CacheHit[Use Cached<br/>Validation Result]
    CacheMiss[Proceed with<br/>Full Validation]

    %% Main Flow
    Start --> CheckCache
    CheckCache -->|Cache Hit| CacheHit
    CheckCache -->|Cache Miss| FetchMeta
    CacheHit --> End([Display User])

    FetchMeta --> CheckMaster
    CheckMaster -->|No| StandardUser
    CheckMaster -->|Yes| ExtractMaster

    StandardUser --> CacheResult
    ExtractMaster --> FetchControl

    FetchControl --> FoundControl
    FoundControl -->|No| InvalidHDI
    FoundControl -->|Yes| VerifySig

    VerifySig -->|Invalid| InvalidHDI
    VerifySig -->|Valid| ExtractActive

    ExtractActive --> MatchChild
    MatchChild -->|No Match| RevokedKey
    MatchChild -->|Match| ValidHDI

    ValidHDI --> CacheResult
    InvalidHDI --> CacheResult
    RevokedKey --> CacheResult

    CacheResult --> End

    %% Periodic Re-validation Branch
    PeriodicCheck([Periodic Re-validation<br/>Every 12-24 hours])
    PeriodicCheck --> CheckRotation
    CheckRotation[Fetch Latest kind:10003<br/>from Master pubkey]
    CompareTimestamp{Newer Event<br/>Available?}
    CheckRotation --> CompareTimestamp
    CompareTimestamp -->|No| KeepCached[Keep Current Status]
    CompareTimestamp -->|Yes| UpdateValidation[Re-run Full Validation]
    UpdateValidation --> FetchMeta
    KeepCached --> End

    %% Error Handling
    NetworkError([Network Error])
    RetryLogic{Retry Count<br/>< 3?}
    NetworkError --> RetryLogic
    RetryLogic -->|Yes| FetchMeta
    RetryLogic -->|No| InvalidHDI

    %% Styling
    style Start fill:#e8f5e9,stroke:#4caf50,stroke-width:2px
    style ValidHDI fill:#d4edda,stroke:#28a745,stroke-width:3px
    style InvalidHDI fill:#f8d7da,stroke:#dc3545,stroke-width:2px
    style RevokedKey fill:#fff3cd,stroke:#ffc107,stroke-width:2px
    style StandardUser fill:#e3f2fd,stroke:#2196f3,stroke-width:2px
    style CacheHit fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px
    style PeriodicCheck fill:#fff9c4,stroke:#f57f17,stroke-width:2px
    style NetworkError fill:#ffebee,stroke:#c62828,stroke-width:2px
```

## Validation Steps Explained

### 1. Cache Check (Performance Optimization)

- **First Step**: Always check local cache to avoid redundant network requests
- **Cache Duration**: 12-24 hours as recommended in spec
- **Purpose**: Minimize network traffic and improve UI responsiveness

### 2. Metadata Fetch

- **Event Type**: kind:0 (User Metadata)
- **Key Field**: Look for p-tag with 4th parameter "master"
- **Format**: `["p", "<master_pubkey>", "", "master"]`

### 3. Master Key Verification

- **Event Type**: kind:10003 (Identity Control Event)
- **Required Tag**: `["d", "nostr-hdi-identity"]`
- **Content**: JSON with `active_pubkey` field
- **Validation**: Signature MUST be from master pubkey

### 4. Child Key Validation

- **Match Check**: Extracted `active_pubkey` must match current child pubkey
- **Timestamp**: Use most recent kind:10003 event (replaceable event)
- **Result States**:
  - ✅ **Valid**: Child key matches active_pubkey
  - ❌ **Invalid**: No valid control event found
  - ⚠️ **Revoked**: Child key doesn't match current active_pubkey

### 5. Periodic Re-validation

- **Frequency**: Every 12-24 hours for existing contacts
- **Purpose**: Detect key rotations
- **Process**: Check for newer kind:10003 events from master

## Implementation Considerations

### Performance Optimizations

1. **Batch Requests**: Validate multiple pubkeys in single relay query
2. **Progressive Loading**: Validate on-demand, not all contacts at once
3. **Background Updates**: Re-validate cached entries in background
4. **Relay Selection**: Query multiple relays in parallel for reliability

### Error Handling

1. **Network Failures**: Implement exponential backoff retry logic
2. **Missing Events**: Fall back to "unverified" status, not "invalid"
3. **Partial Data**: Cache partial results to avoid repeated failures
4. **User Feedback**: Show validation status in UI (verified/unverified/checking)

### Security Considerations

1. **Always Verify Signatures**: Never trust relay-provided data without verification
2. **Timestamp Validation**: Ensure control events use valid timestamps
3. **Replay Protection**: Check that control event is most recent
4. **Cache Invalidation**: Clear cache on security events or user request

## Client UI Requirements

### Visual Indicators

- 🔐 **Verified HDI**: Green checkmark for valid hierarchical identity
- ⚠️ **Revoked Key**: Yellow warning for inactive child keys
- ❌ **Invalid HDI**: Red X for failed validation
- 🔄 **Checking**: Loading spinner during validation
- 👤 **Standard User**: Normal display for non-HDI users

### User Actions

- **Manual Refresh**: Allow users to force re-validation
- **View Master**: Option to see master pubkey for HDI users
- **Rotation History**: Show key rotation events if available
- **Trust Settings**: Configure validation strictness

## Example Implementation Pseudocode

```typescript
async function validateHDIIdentity(childPubkey: string): Promise<ValidationResult> {
  // 1. Check cache
  const cached = await cache.get(childPubkey);
  if (cached && !cached.isExpired()) {
    return cached.result;
  }

  // 2. Fetch metadata
  const metadata = await fetchEvent({
    kind: 0,
    authors: [childPubkey]
  });

  const masterTag = metadata?.tags.find(
    tag => tag[0] === 'p' && tag[3] === 'master'
  );

  if (!masterTag) {
    return { status: 'standard_user' };
  }

  // 3. Fetch control event
  const masterPubkey = masterTag[1];
  const controlEvent = await fetchEvent({
    kind: 10003,
    authors: [masterPubkey],
    '#d': ['nostr-hdi-identity']
  });

  if (!controlEvent) {
    return { status: 'invalid_hid' };
  }

  // 4. Verify signature
  if (!verifySignature(controlEvent, masterPubkey)) {
    return { status: 'invalid_signature' };
  }

  // 5. Check active pubkey
  const content = JSON.parse(controlEvent.content);
  if (content.active_pubkey !== childPubkey) {
    return { status: 'revoked_key' };
  }

  // 6. Cache and return
  const result = {
    status: 'valid_hid',
    masterPubkey,
    validatedAt: Date.now()
  };

  await cache.set(childPubkey, result, TTL_24_HOURS);
  return result;
}
```
