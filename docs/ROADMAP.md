# AgriFleet OS: product roadmap

Owner: CTO (Claude). Each milestone ships behind green CI: unit, pgTAP, API integration and
Playwright tests. Every new tenant table must pass the structural guards in
`003_tenant_isolation.test.sql`.

## Order and reasoning

Fleet owners in Haryana and Punjab need answers to four questions every day:

1. Which machine worked where, for whom, and how much: acres, hours, bales or trips?
2. Who drove it?
3. How much diesel and repair money did it eat?
4. What is still owed?

Each milestone unlocks the next one.

| #   | Milestone                                                                                                                                                                                                        | Why now                                         | Status                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------ |
| 1   | Foundation: auth, tenancy, RLS, onboarding, dashboard shell, web + mobile, CI                                                                                                                                    | Everything depends on it                        | Done                                 |
| 2   | **Team**: invite by link (shared on WhatsApp, no paid SMS), roles, suspend, remove                                                                                                                               | Operators must sign in before they can log work | Done                                 |
| 3   | **Machines**: per-org categories (baler, rake, tractor, combine, rotavator, JCB, other) and configurable billing units (acre, hour, bale, trip, day, tonne) with default rates                                   | Jobs need a machine and a unit                  | Done                                 |
| 4   | **Customers and jobs**: farmers/customers, booking → in progress → done, quantity × rate in paise, operator assignment, bale count and weight; **offline entry on mobile** with client UUIDs and idempotent sync | The core daily loop                             | Done                                 |
| 5   | **Diesel, maintenance, expenses**: fuel logs per machine and operator (litres, ₹), breakdowns and repairs, other kharcha                                                                                         | Cost side of profit                             | Done                                 |
| 6   | **Payments and reports**: payments against jobs, udhaar (receivables) per customer, per-machine profit (income − diesel − repairs), per-operator output, CSV export                                              | The "grow profit" promise                       | Done                                 |
| 7   | **Production launch**: cloud Supabase, hosting, phone OTP, error tracking, backups, Play Store / App Store builds                                                                                                | Real customers                                  | Needs owner approval (paid services) |
| 8   | **Subscriptions**: plans, trials, Indian payment gateway, GST invoices                                                                                                                                           | Revenue                                         | Needs owner approval                 |

Also done after M6: business **Settings** (owner/admin; web address fixed; changes audited by
field name) and the **Operators** overview (per-operator work, open jobs, diesel, jobs filter,
unassigned open jobs). Real-phone offline test: `docs/MOBILE_OFFLINE_TEST.md`.

## Decisions that need the owner (not made by engineering)

| Decision                                       | Why it needs approval                       |
| ---------------------------------------------- | ------------------------------------------- |
| SMS/OTP provider and DLT template registration | Paid, and a regulatory registration         |
| Web hosting and Supabase cloud plan            | Monthly cost                                |
| Error tracking (e.g. Sentry)                   | Paid beyond free tier                       |
| Payment gateway                                | Commercial contract and KYC                 |
| App Store / Play Store accounts                | Paid developer accounts in the owner's name |
| Subscription prices                            | Business decision                           |

## Engineering principles (unchanged)

- The database (RLS plus `SECURITY DEFINER` functions with audit) is the security boundary. The
  UI only hides what the user can't use.
- Money is stored in paise (`bigint`). Quantities are `numeric(12,3)` with a unit code. Times are
  stored in UTC and shown in IST.
- No mock data in product screens. Every screen has empty, loading and error states.
- Hindi and English for every string. Mobile-first, with 48px touch targets.
