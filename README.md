# EVEREST Certified Translation

## Local development

Prerequisite: Node.js 22 or later.

1. Install dependencies with `bun install --frozen-lockfile` or `npm install`.
2. Copy `.env.example` to `.env` and add server-side secrets.
3. Set a stable `SESSION_SECRET` of at least 64 random characters. Set `APP_URL` to the public HTTPS origin before enabling Stripe.
4. Start with `npm run dev`.

## Validation

- `npm run typecheck` — TypeScript type checking.
- `npm run lint` — type checking plus Firebase rules linting.
- `npm run build` — production web build.

## Android release

The GitHub Actions workflow now builds a signed Release APK. Configure these repository secrets first: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.

## Security

Payment references are not treated as proof of payment. The Super Admin must independently verify the provider/bank transaction and approve the payment review request. Rotate all credentials previously included in any shared `.env` archive.
