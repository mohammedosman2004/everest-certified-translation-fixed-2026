# EVEREST security remediation — current package

The existing React design and operational screens are preserved. This update tightens authentication, Firestore rules, client data projection, uploads, payments, and Android release signing.

## Included changes

- Production startup requires a stable 64-character `SESSION_SECRET`; development retains an ephemeral fallback.
- Staff password creation and changes require at least 12 characters (retained from the previous remediation).
- Gemini AI remains protected by staff-session authentication and the existing AI permission.
- Client portal email access requires a verified Firebase ID token matching the submitted email. Client-code access requires the full registered phone number and client code.
- Client orders are matched by exact client code and returned with a client-safe field projection; internal CRM fields are not returned.
- Uploads remain compatible with public/customer flows but are rate-limited, base64-validated, size-limited, and checked against basic file signatures.
- Attendance check-in/check-out safeguards are retained; Firestore self-updates cannot change the owner and are restricted to check-out fields.
- Client-provided payment references never mark a payment as paid. References create pending admin review requests. Only the Super Admin can approve settlement after independently verifying the bank/provider record.
- Stripe checkout requires a public HTTPS `APP_URL`, and its session ID is carried back to the payment page for review. Fawry/Instapay/Vodafone transfers use manual reference review; unconfigured Stripe/Paymob sessions fail closed.
- Android workflow builds a signed Release APK rather than an unsigned Debug APK.

## Required before deployment

1. Rotate all secrets from the uploaded `.env`, including admin credentials, Paymob, Stripe, Fawry, and Gemini keys. Do not reuse them.
2. Configure `SESSION_SECRET` (64+ random characters), `APP_URL`, and replacement provider credentials in the hosting secret manager.
3. Deploy Firestore rules and test them in the Firebase Emulator.
4. Configure and test signed provider webhooks before enabling automatic settlement. Until then, Super Admin review is required.
5. Add malware scanning and private object storage for highly sensitive customer documents.
6. Configure the four Android signing secrets in GitHub Actions before building a Release APK.

## Validation

TypeScript syntax parsing, JSON parsing, and GitHub Actions YAML parsing were checked. A full dependency install, TypeScript typecheck, Vite production build, Firebase rules emulator test, live payment test, and signed APK build could not be completed in this environment because dependencies/provider credentials/Android signing material were not available.
