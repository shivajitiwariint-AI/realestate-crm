# Company subscriptions, payments & expiry

Base price: **₹75,000 per year**. Plans are managed by Super Admin in the database
(`subscription_plans` table) — defaults seeded:

| Plan | Period | Price | Grace |
|---|---|---|---|
| Monthly (`monthly`) | 1 month | ₹6,250 (75,000 / 12) | 7 days |
| 6 Months (`six_months`) | 6 months | ₹37,500 (75,000 / 2) | 7 days |
| Yearly (`yearly`) | 12 months | ₹75,000 | 7 days |

Amounts are stored as integer paise. Every purchase/renewal snapshots plan label, months
and amount into `subscriptions`, so later price edits never change existing companies.

## Super Admin (Companies page)

- **Subscription plans:** add/edit/deactivate/delete plans (label, duration months,
  price ₹, grace days, sort order, active). Deactivated plans cannot be purchased.
  Delete is blocked when a company has used the plan — deactivate instead.
- **Assign / Renew per company:** with payment reference + notes; or Suspend / Cancel /
  Reactivate. All changes are audit-logged.
- **Payment requests:** manual UPI/bank payments submitted by companies. *Approve*
  activates/extends the subscription immediately (new period stacks after the current
  period end, so no paid time is lost); *Reject* with a note. Export Excel/CSV available.
- **Payment gateway & instructions:**
  - *Razorpay:* tick **Enable**, paste Key ID, Key Secret and Webhook Secret (stored in
    `platform_settings`, never shown back — fields show only a masked hint; leave blank
    to keep the saved value). Provider select currently supports Razorpay.
    Webhook URL to register in Razorpay Dashboard → Settings → Webhooks:
    `https://<your-domain>/api/payments/webhook` with events `payment.captured` and
    `payment.failed`. Env fallbacks `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
    `RAZORPAY_WEBHOOK_SECRET` are also honoured.
  - *Manual:* UPI ID, bank name, account name/number, IFSC, instructions and support
    contact shown to companies on their Subscription page.
- **Run expiry check now:** button runs the same sweep as the daily cron.

## Company Admin (Set Master → Subscription)

- Pricing cards, current plan/period/status/days-left, grace warning when applicable.
- **Pay online** (when Super Admin enabled the gateway): Razorpay Checkout (UPI/cards/
  netbanking). The server creates the order with the DB price, verifies the payment
  signature + amount server-side, and captures → subscription activates/extends.
  The webhook confirms independently, so activation works even if the browser closes.
- **Pay by UPI / bank transfer:** see Super Admin's UPI/bank details, transfer, then
  submit plan + mode + reference/UTR number + date. Duplicate pending/approved
  references for the company are rejected. Super Admin approval activates it.
  Only company admins can submit/pay (server-enforced).

## Expiry & grace

- Status is computed from `subscription_ends_at` + the company's grace snapshot
  (default **7 days**, editable per plan): `active → expiring (≤30 days) → grace → expired`.
- During grace, access stays open with a red banner counting grace days left.
  After grace (or if suspended/cancelled/no subscription), company APIs return `403`
  except sign-in-adjacent reads (`/me`, own profile, subscription/payment pages,
  login history, password change) so the company admin can still pay. Super Admin is
  never blocked.
- **Expiry sweep** (`expireSweep`): marks companies `expired` once `ends_at + grace`
  has passed, expires their latest subscription row, ends their non-admin sessions and
  audit-logs it. Runs automatically on Super Admin's Companies page load, via the
  *Run expiry check now* button, and **daily by Vercel Cron** (`vercel.json` →
  `GET /api/cron-subscriptions`, needs env `CRON_SECRET`).
- Suspending/cancelling a subscription also ends that company's active sessions.

## Database

`database/schema.sql` creates everything for fresh installs:
`subscription_plans`, `subscriptions` (+ `plan_label`, `payment_id`),
`subscription_payments` (+ gateway columns), `platform_settings`, and
`companies.subscription_grace_days`. `npm run db:seed` backfills Demo Realty with an
active Yearly subscription and seeds the default plans.
