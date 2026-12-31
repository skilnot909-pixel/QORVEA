# QORVEX

QORVEX is being built as a subscription-based trading analysis platform, starting with XAUUSD (gold).

## Current repository status

- `index.html`: initial Arabic RTL landing/dashboard shell.
- `supabase/schema.sql`: initial database schema for profiles, subscriptions, signals, and Telegram account links, with Row Level Security (RLS).

This is an early functional MVP: Supabase Auth and database are connected, the owner account has admin access, and the browser dashboard supports manual signal publishing and manual subscription activation. It is not yet a fully automated trading service: there is no live market feed, verified signal engine, payment processor, or Telegram delivery service.

## Planned build sequence

1. Connect a Supabase project and apply `supabase/schema.sql`.
2. Add secure sign-up/sign-in and session handling.
3. Add server-side subscription activation and expiry checks.
4. Build the admin dashboard and manual signal publishing workflow.
5. Implement and test the XAUUSD analysis engine against historical data before publishing automated signals.
6. Connect Telegram through a server-side bot service.
7. Add payment integration, monitoring, and production deployment.

## Security

- Never commit Supabase service-role keys, Telegram bot tokens, payment secrets, or passwords.
- Public browser code may use only the Supabase anon/publishable key with RLS enabled.
- Subscription status and Telegram verification must be changed by trusted server-side code, not by the browser.
- Do not publish simulated prices or sample signals as real market data.

## Branding

Product: **QORVEX**  
Repository: `skilnot909-pixel/QORVEA`  
Project credit: **Kamal programmer**


## Security hardening added
- Row Level Security remains enabled on every application table.
- Members can read only their own profile/subscription; paid members can read published signals only while their subscription is valid.
- Admin-only database policies now cover member profiles, subscription records, signals, and Telegram-link visibility.
- Admin status must be granted manually in the Supabase SQL Editor after the owner's first signup. It is not selectable during registration.
- Do not put the Supabase service-role key, Telegram bot token, payment secrets, or database password in GitHub or browser code.

## Required before real account activation
GitHub Pages is static hosting. Real authentication requires a Supabase project URL and public anon/publishable key configured in the browser, plus the SQL schema applied to that project. The public key is designed for browser use only when RLS is correctly configured; the service-role key must remain server-side.


## Current functional MVP (2026-12-31)
- Supabase project connected; public publishable key is used in the browser, never the service-role key.
- Owner account is bootstrapped as admin in the database.
- Admin dashboard supports publishing manual XAUUSD signals and manually activating member subscriptions.
- Password recovery now requests a reset email directly from the login screen after the user enters their email.
- Email delivery to all users still requires custom SMTP in Supabase Auth; the built-in sender is restricted to organization team addresses and low hourly limits.
- Before public launch: configure SMTP and Auth redirect allow-list, enable leaked-password protection, add verified Telegram delivery and a payment provider, and build/backtest the real signal engine.
