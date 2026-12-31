# Bill Buddy Security Specification

## 1. Data Invariants
1. **Saved Bills Ownership**: A saved bill (`isGuest == false`) must always have `ownerId == request.auth.uid`, verified email (`request.auth.token.email_verified == true`), and `expiresAt == null`. Only the owner can edit or delete it or list their own saved bills.
2. **Guest Bills Auto-Expiry**: A guest bill (`isGuest == true`) must have `ownerId == ""` and `expiresAt` within 25 hours of `request.time`. Once `expiresAt <= request.time`, it is unreadable and unusable by everyone.
3. **No Public Bill Listing**: `allow list` on `/bills` strictly enforces `isSignedIn() && resource.data.ownerId == request.auth.uid`. Nobody can browse or scrape other users' bills or guest bills.
4. **Immutable Creation Fields**: `createdAt` and `ownerId` cannot be altered after creation. Timestamps must match `request.time`.
5. **Payment Subcollection Safety**: Friends opening a share link can submit a payment claim (`status: 'claimed'`) for an existing, unexpired bill into `/bills/{billId}/payments/{friendId}` with bounded note/proofRef lengths. Only a signed-in bill owner (or unexpired guest bill interaction within allowed status fields) can mark `'settled'`.
6. **Bounded Payloads**: `friends.size() <= 30`, `items.size() <= 80`, all strings bounded by `.size()`, all document IDs match `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars. No base64 image blobs in Firestore.

## 2. The "Dirty Dozen" Payloads (All Must Be Rejected)
1. **Spoofed owner on saved bill create**: `{ ownerId: "other-uid", isGuest: false, expiresAt: null, ... }`
2. **Guest bill with 10-year expiry**: `{ ownerId: "", isGuest: true, expiresAt: "2036-01-01", ... }`
3. **Shadow field on bill create**: `{ title: "Lunch", isAdmin: true, ... }`
4. **Unverified email creating saved bill**: `email_verified: false` with `isGuest: false`
5. **Blanket list query on `/bills`**: `getDocs(collection(db, 'bills'))` without `where('ownerId', '==', uid)`
6. **Oversized bill title**: `title: "a".repeat(200)`
7. **Unbounded items array**: `items: Array(100).fill({...})`
8. **Malformed document ID**: `billId = "../bad$id"` or 200 chars long
9. **Client-forged createdAt timestamp**: `createdAt: "2020-01-01"` instead of `serverTimestamp()`
10. **Changing `ownerId` on update**: `{ ownerId: "attacker-uid", updatedAt: serverTimestamp() }`
11. **Oversized payment note**: `note: "x".repeat(500)`
12. **Reading expired guest bill**: `getDoc(doc(db, 'bills', expiredGuestId))` where `expiresAt <= request.time`
