# Screenshot Perfect

Implement exactly the screenshot and nothing else.

## Development

```sh
npm install
npm run dev
```

This repository currently runs a Node.js Next.js application. Its server route handlers under `app/api` provide the backend; there is no Express server in the checked-in application.

## Server configuration

Configure these values only in the server runtime or an ignored local `.env.local` file. Do not expose them through `NEXT_PUBLIC_*` variables or browser code.

- `MONGODB_URI` — MongoDB Atlas connection string. The application uses the `leadmarket` database unless `MONGODB_DB_NAME` is set.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET` — server-only administrator credentials and signing secret. The password must be at least 16 characters, and the session secret must be at least 32 characters.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` — account verification and password-reset email delivery. `SMTP_SECURE=true` is optional; port 465 is secure by default.
- `APP_BASE_URL` — public application URL used in email links. HTTPS is required in production.
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` — Razorpay test-mode credentials. Live keys are rejected.

Open `/admin/login` and sign in with the configured administrator credentials. Admin passwords are checked with bcrypt; buyer passwords are bcrypt-hashed before storage, with support for existing MongoDB scrypt hashes. Both admin and buyer sessions use secure, HttpOnly, SameSite=Lax cookies backed by durable MongoDB session records. In production, cookies are Secure. Admin sessions expire after eight hours and buyer sessions after 30 days. Mutating requests are same-origin checked.

New buyer accounts must verify their email. Password reset links expire after 30 minutes and can be used once. MongoDB wallet transactions require an Atlas replica set.

Product file uploads, metadata, and protected downloads are stored in MongoDB Atlas GridFS. No hosted database, auth, or storage provider is used by application routes.

## Existing hosted data

The application does not migrate hosted user accounts or copy/delete hosted records or files. Existing MongoDB collections and records are left in place; new sessions and newly uploaded files use MongoDB. Data that exists only in the previous hosted provider remains untouched there and is not served by this application. Back up and plan any required catalog/file transfer separately before removing that provider.
