# Security audit, December 29, 2026

Reviewed by Claude, who also wrote the code. Get an outside review before launch. Nothing here ran against live Square, Render or a real phone.

## Found and fixed

| Severity | Problem | Fix |
| --- | --- | --- |
| Critical | The web build copied `.env.local`, with every secret in it, into the public files folder. It was caught before any deploy, and held only throwaway test values. | The file is no longer referenced in a way the bundler copies. Every build now fails if a private file or secret value is in the public files. |
| Medium | A staging server with a plain `http://` address would have sent sign-in cookies without the Secure flag. | The server refuses to work on staging without `https://`. |
| Medium | Request limits trusted an address the caller can fake. | They use the address set by Cloudflare, which fronts Render. Sign-in is also limited per account. |

## Checked

| Area | Result | How |
| --- | --- | --- |
| One business reaching another | Blocked twice: by the API, and by PostgreSQL row-level security | Automated tests: another owner gets "not found" for services, staff, invites and bookings |
| Signed-out access | Every private API route answers 401 | A test calls every route, including ones added later |
| Staff acting as owner | Refused on every owner route. Staff see only their own bookings | Automated tests |
| Square OAuth tokens | AES-256-GCM, tied to one business and one purpose. Never sent to a browser or the app | Automated tests and code review |
| Double booking | Locks plus a database constraint | 20 people booking one slot at once: one succeeds |
| Webhooks | Signature checked, repeats ignored, and subscription status re-read from Square rather than trusted | Tests with a stand-in for Square |
| Phone sign-in | Codes last 10 minutes, work once and stop after 5 wrong tries. Only a keyed hash is stored. Phone accounts can never be an owner or staff account, which the database enforces. **While texts are off, the test site shows the code on screen, so anyone can sign in as any phone number there. Never put real customers on it.** A live server refuses instead | Tests |
| Passwords | scrypt. A password change signs out every device | Tests |
| Other websites using a signed-in cookie | Refused | Tests |
| Script injection | Strict content security policy with a new nonce per page | Response headers inspected in Chrome |
| Secrets in Git history or app bundles | None found | Pattern search of all commits and of both bundles |
| Billing text in the phone app | None found | Search of the source and one Owner Mode screen |
| Dependencies | 3 moderate notices in Expo's build tools, which do not ship. No safe update exists yet | `npm audit --omit=dev` |

## Known limits to settle before production

1. **Admin accounts have no second factor.** Add one before launch, because an admin can view every business.
2. **Request limits are kept in memory,** so they fit one server. Move them to a shared store before running several.
3. **Signing out does not cancel a stolen token.** It lasts 30 days unless the password changes.
4. **Email addresses are not verified at sign-up.** Accounts are never matched by email, so this does not expose bookings.
5. **Webhook records are kept forever.** Decide how long to keep them.
6. **Changing `TOKEN_ENCRYPTION_KEY` disconnects every business from Square.** Add key rotation before launch.
7. **The privacy page is a draft.** It needs a lawyer.
