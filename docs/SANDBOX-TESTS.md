# What still needs a real test

Everything below is written, and the Square parts pass against a stand-in, but none of it has touched the real service.

## Square Sandbox

- [ ] `npm run square:setup` creates the $25 plan
- [ ] The card form loads on `/dashboard/billing` and `/pay/...` with nothing blocked in the browser console
- [ ] Add a card during the trial: no charge until the trial ends
- [ ] Add a card after the trial: $25 now
- [ ] A declined renewal turns online booking off, and paying the invoice turns it back on
- [ ] Replace a card, then cancel: booking stays on until the paid period ends
- [ ] Connect a second Sandbox seller account under Payments, then disconnect it
- [ ] Pay a deposit and a full price. The money lands in the seller's account, not Rivbend's
- [ ] Customer cancels in time: refunded. Owner cancels with and without a refund
- [ ] Webhooks arrive with a valid signature
- [ ] Delete an owner account: subscription ends and customers are refunded

## Everything else

- [ ] Render: first deploy, migrations with Render's database user, and the 10-minute job
- [ ] Docker: `npm run db:up` (the database steps were tested on PostgreSQL 16 without Docker)
- [ ] Twilio: a sign-in code arrives on a real phone, and the iPhone keyboard offers it
- [ ] Resend: confirmation, cancellation, reminder and password emails arrive, with the calendar file
- [ ] iPhone and Android: the app was built and clicked through only in a phone-sized browser preview
- [ ] Notifications on a real phone, for a customer and an owner
- [ ] Sign in with Apple, and deleting an account that uses it
- [ ] A `/book/...` link opens the installed app
