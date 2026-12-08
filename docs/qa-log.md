# QA log

| Date | Device / OS | Setup | Result | Notes |
| --- | --- | --- | --- | --- |
| Dec 7 2026 | Luke's iPhone (iOS version not recorded) | First test version on Vercel (`first-preview`, memory store, `DEMO_MODE=1`), Home Screen app | **O7 pass**: Add to Home Screen | |
| Dec 7 2026 | same | same | **Pass**: sign in with the code (read from Vercel → Logs) | Test versions now also show the code on screen (example.com addresses only) |
| Dec 7 2026 | same | same | **Pass**: opening a workout shows "Saved on this device" | |
| Dec 7 2026 | same | Airplane mode | **Pass**: the saved workout runs offline | |
| Dec 7 2026 | same | same | **Pass**: switching people (sign out, sign in as someone else) shows nothing of the first person's | |
| Dec 7 2026 | same | Leaving the app mid-workout | **As designed**: the timer pauses | Annie's call whether it should keep counting instead: `docs/open-decisions.md` A9 |
| Dec 7 2026 | same | A second test version deployed while the app was open | **Open**: the "A new version of the app is ready · Reload" banner after a finished workout isn't confirmed yet | Retry: open the app, start a workout, deploy a change, finish the workout, look for the banner |
| Dec 7 2026 | — | Production, `https://app.annieeatsandexercises.com/api/health` (after PR #1 merged; Upstash, Resend, Blob connected) | **Pass**: `{"ok":true,"store":"upstash","version":"27d1fb6"}` | Checked by Luke. Paul signed in to the Studio and published a test workout (remove before the reveal) |
