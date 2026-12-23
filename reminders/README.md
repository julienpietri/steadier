# Stedel reminders

Optional reminders for Stedel Routine: "Don't forget your routine" at 12:00 and 20:00, in the phone's own time zone.
Off unless the person turns them on in Routine > Settings.

**What the server keeps:** the push address the phone's browser gives us, the phone's time zone, and when the next
reminder is due. No habits, no names, no IP addresses, no request logs. Turning reminders off deletes the row.
The push is empty: the phone writes the text itself.

- `src/index.js`: the Cloudflare Worker (`GET /key`, `POST /on`, `POST /off`, `GET /stats`, and a job every minute that sends what's due)
- `schema.sql`: the D1 tables
- `keys.mjs`: makes the push key pair once, straight into a Cloudflare secret
- Deployed by `.github/workflows/reminders.yml`, using the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
