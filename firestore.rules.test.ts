// Security rule verification matrix for Solis Vault CRM (references security_spec.md)
export const DIRTY_DOZEN_CASES = [
  { id: 1, operation: 'get /users/uid1 (unauthenticated)', expected: 'PERMISSION_DENIED' },
  { id: 2, operation: 'get /users/uidB as uidA', expected: 'PERMISSION_DENIED' },
  { id: 3, operation: 'create /users/uidA with email_verified=false', expected: 'PERMISSION_DENIED' },
  { id: 4, operation: 'create /users/uidA with shadow key isAdmin=true', expected: 'PERMISSION_DENIED' },
  { id: 5, operation: 'create /users/uidA with incomeWallet=-500', expected: 'PERMISSION_DENIED' },
  { id: 6, operation: 'update /users/uidA changing uid or createdAt', expected: 'PERMISSION_DENIED' },
  { id: 7, operation: 'update /users/uidA with non-server updatedAt', expected: 'PERMISSION_DENIED' },
  { id: 8, operation: 'create /users/uidA/transactions/t1 with ownerId=uidB', expected: 'PERMISSION_DENIED' },
  { id: 9, operation: 'create /users/uidA/transactions/bad$id', expected: 'PERMISSION_DENIED' },
  { id: 10, operation: 'list /users collection', expected: 'PERMISSION_DENIED' },
  { id: 11, operation: 'update /users/uidA/stakes/s1 after status=Completed', expected: 'PERMISSION_DENIED' },
  { id: 12, operation: 'create /users/uidA/supportTickets/k1 with 5000-char subject', expected: 'PERMISSION_DENIED' },
] as const;
