# Solis Vault CRM Security Specification

## 1. Data Invariants
1. Every member document `/users/{userId}` belongs exclusively to `request.auth.uid == userId` with a verified email (`request.auth.token.email_verified == true`).
2. All subcollection documents (`/users/{userId}/transactions/*`, `payouts/*`, `withdrawals/*`, `stakes/*`, `walletAddresses/*`, `supportTickets/*`, `referrals/*`) require the parent `/users/{userId}` document to exist and must carry `ownerId == request.auth.uid`.
3. Numeric balances (`incomeWallet`, `activationWallet`, `totalEarning`, `totalStaked`, `levelEarning`, `slvBalance`, `amount`, `principal`) must be non-negative numbers.
4. `uid`, `ownerId`, and `createdAt` are immutable once written; `createdAt` / `updatedAt` must equal `request.time`.
5. No shadow/unlisted keys are permitted on document creation or update (`keys().hasAll` + `keys().hasOnly` and `affectedKeys().hasOnly`).

## 2. The Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/users/uid1`.
2. Verified user `uidA` attempting to read `/users/uidB` (cross-user PII exposure).
3. Unverified email user attempting to create `/users/uidA`.
4. User `uidA` creating `/users/uidA` with shadow key `isAdmin: true`.
5. User `uidA` creating `/users/uidA` with negative `incomeWallet: -500`.
6. User `uidA` mutating `uid` or `createdAt` on update.
7. User `uidA` passing client-forged `updatedAt` timestamp instead of `request.time`.
8. User `uidA` creating a transaction in `/users/uidA/transactions/{id}` with `ownerId: "uidB"`.
9. User `uidA` creating a subcollection record with a 200-character invalid document ID containing `$` or spaces.
10. User `uidA` attempting to list `/users` collection globally.
11. User `uidA` attempting to update a completed stake (`status == 'Completed'`) after terminal lock.
12. User `uidA` injecting a 5,000-character string into `supportTickets.subject`.
