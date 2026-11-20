# Backend API

## Newsletter double opt-in

The newsletter uses double opt-in. The backend normalizes and validates each
email address, saves new subscribers as `pending`, stores only a SHA-256 hash of
a cryptographically random confirmation token, and sends a confirmation link.
Clicking the link changes the status to `confirmed`, records `confirmed_at`,
and clears the token. Tokens expire after 24 hours. Historical `active` rows
are preserved and treated as already confirmed.

`POST /api/v1/newsletter/subscribe` accepts an email address and optional
language (`EN` or `PL`):

```json
{
  "email": "user@example.com",
  "language": "EN"
}
```

Addresses are trimmed and lowercased. New and pending addresses receive a
confirmation email; resends to a pending address are limited to one every five
minutes. Confirmed and historical `active` addresses do not receive another
message. Re-subscribing an unsubscribed address resets it to `pending`. The
response is intentionally the same for all valid addresses to avoid account
enumeration. If SMTP delivery fails, the pending record remains retryable and
the send cooldown is cleared; the user-facing response advises retrying if no
message arrives. Each IP is limited to five subscribe requests per 15 minutes
in each backend process.

`GET /api/v1/newsletter/confirm?token=...` confirms a valid pending
subscription. It returns a result code (`confirmed`, `already_confirmed`,
`expired`, `invalid`, or `error`) for the localized frontend confirmation page.
The email link opens `NEWSLETTER_SITE_URL/newsletter/confirm?token=...`.

### SMTP and website configuration

Copy `backend/.env.example` to `backend/.env` for local development and provide
values through environment variables in deployed environments. Required
newsletter variables:

| Variable | Description |
| --- | --- |
| `SMTP_HOST` | SMTP server hostname |
| `SMTP_PORT` | SMTP server port |
| `SMTP_SECURE` | Set to `true` for implicit TLS (commonly port 465); otherwise `false` (commonly port 587 with STARTTLS) |
| `SMTP_USER` | SMTP authentication username |
| `SMTP_PASSWORD` | SMTP authentication password |
| `NEWSLETTER_FROM_EMAIL` | Sender address configured/verified with the SMTP provider |
| `NEWSLETTER_SITE_URL` | Public site origin; must be `https://deerontour.com` or `https://www.deerontour.com` |

Database connection variables are `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`,
and `DB_PASSWORD`. `PORT` controls the backend HTTP port.

### Applying migrations

Run the existing migration runner from the repository root against the intended
local/development PostgreSQL database:

```powershell
npm run migrate --workspace=blog_bc
```

Migration `004-newsletter-double-opt-in.sql` adds expiry and resend timestamps,
expands the allowed statuses without changing existing statuses, and indexes
non-null token hashes. It is idempotent and preserves all subscriber records.
The runner verifies prior migration checksums. Do not point it at production as
part of this change; deploy the migration using the project's approved
production migration procedure separately.

Run backend tests, which use stubs and do not send real mail or connect to a
database:

```powershell
npm test --workspace=blog_bc
```

The IP rate limiter is process-local and is not shared across backend
instances.
