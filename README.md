# QORVEX

QORVEX is being built as a subscription-based trading analysis platform, starting with XAUUSD (gold).

## Current repository status

- `index.html`: Arabic RTL member login/dashboard shell.
- `engine.js`: initial deterministic XAUUSD analysis core. It evaluates closed H4 and M30 candles, H4 EMA trend, M30 ATR and swing pivots, reversal candles, strong/false breakouts, optional manual key levels, and candidate entry/stop/target calculations.
- `supabase/schema.sql`: database schema for profiles, subscriptions, signals, and Telegram account links.

## Important engine limitations

- The engine does not fetch market prices. A trusted live or historical OHLC data adapter still needs to be connected.
- It requires at least 60 valid, CLOSED candles for both H4 and M30.
- It returns `NO_TRADE` when confirmation rules do not align. It must not be forced to publish a signal.
- Elliott-wave labeling is not automated. Manual key levels can be passed in; a separate wave-context module and clear validation rules are still required.
- The engine output is a candidate for research/backtesting, not a verified trading signal. No performance or profit is guaranteed.

## Current functional MVP

- Supabase Auth and database connection are configured.
- Owner account is assigned the admin role in the database.
- Admin dashboard supports manual signal publishing and manual subscription activation.
- Password recovery requests a reset email from the login screen.

## Remaining work

1. Connect a reliable XAUUSD candle feed and normalize broker timestamps/prices.
2. Build a backtesting harness and test the engine across different market regimes, spreads, and slippage.
3. Review and refine breakout/reversal/stop/target rules; add Elliott context only after a testable specification is agreed.
4. Add server-side scheduled analysis and store candidate signals for admin review.
5. Connect Telegram delivery through a server-side bot service.
6. Add payment integration, subscription expiry automation, SMTP/redirect configuration, leaked-password protection, monitoring, and production security review.

## Security

- Never commit Supabase service-role keys, Telegram bot tokens, payment secrets, or passwords.
- Public browser code may use only the Supabase publishable/anon key with correctly configured RLS.
- Subscription status, Telegram verification, and automated signal publishing must be changed by trusted server-side code, not directly by the browser.

## Branding

Product: **QORVEX**  
Repository: `skilnot909-pixel/QORVEA`  
Project credit: **Kamal programmer**
