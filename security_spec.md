# EVEREST Security Specification

## Core security invariants

1. **Default deny:** unmatched Firestore paths deny reads and writes.
2. **Verified identity:** Firebase-protected operations require a verified Firebase identity; staff APIs require a signed staff session.
3. **Role protection:** role grants are writable only by the Super Admin. User profiles cannot contain privileged role fields.
4. **Client isolation:** client portal email lookup requires a verified Firebase ID token; code lookup requires the client code and full registered phone. Orders are selected by exact client code and returned as a client-safe projection.
5. **Payment integrity:** customers cannot mark payment links paid. A supplied reference is never proof of settlement. Public payment submissions create a pending admin review request; only the Super Admin can settle the link after independently checking the provider/bank record.
6. **Attendance integrity:** staff cannot change the original attendance owner or ID, and self-service updates are restricted to check-out fields.
7. **Upload controls:** uploads are rate-limited, size-limited, base64-validated, and checked against basic file signatures. Malware scanning and private object storage remain deployment requirements for sensitive documents.
8. **Session integrity:** production requires a stable `SESSION_SECRET` of at least 64 characters.
9. **Audit integrity:** audit logs cannot be updated or deleted through Firestore rules.

## Deployment requirements

- Rotate all credentials that were present in the shared `.env` archive.
- Set `SESSION_SECRET` and `APP_URL` in the hosting provider's secret manager. `APP_URL` must be the public HTTPS origin for Stripe checkout.
- Deploy the updated `firestore.rules` and test with the Firebase Emulator before production.
- Configure signed Stripe/Paymob webhooks and a trusted server-side settlement service before enabling automatic payment settlement. The current code deliberately requires Super Admin review.
- Configure GitHub Actions secrets for signed Android Release APK generation.
- Use persistent server storage for operational JSON data and uploaded files, or migrate these records to managed database/object storage.
