# QORVEX

QORVEX is being built as a subscription-based trading analysis platform, starting with XAUUSD (gold).

## Current repository status

- `index.html`: initial Arabic RTL landing/dashboard shell.
- `supabase/schema.sql`: initial database schema for profiles, subscriptions, signals, and Telegram account links, with Row Level Security (RLS).

This is a foundation, not a live trading service. There is no live market feed, verified signal engine, payment processor, Telegram delivery service, or deployed backend yet.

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
