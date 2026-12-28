# Closet — home outfit planner

A free, private outfit planner for the family. Phone-first web app (add to Home Screen).

- **Closet** — photograph clothes; background is cut out on-device (@imgly/background-removal).
- **Studio** — build outfits on a flat-lay board, save looks, log what you wore.
- **Today** — weather-aware outfit ideas (Open-Meteo, no key) by dressiness.
- **Plans** — outfits for upcoming events, with date forecast and a location (name/address/indoor-outdoor) ready for the Phase 2 Street View scene check.
- **More** — family closets with a style per person (Man / boy, Woman / girl, Gender-neutral), wear stats, backup export/restore.
- **Categories** — everyone: tops, bottoms, outerwear, shoes, accessories. Man / boy adds suits, blazers, ties and hats. Woman / girl adds dresses. Gender-neutral shows all of them.

Data lives in the phone's IndexedDB. Export a backup from More.

## Phase 2 (AI + maps)
- **Today → ✨ Ask Claude** — 3 outfits from your closet with a reason each; 👍/👎 is remembered and fed back so ideas improve.
- **Today → 📸 Rate my look** — selfie → overall, style, colour, texture, fit scores + 3 tips (photo isn't stored).
- **Plans → See it there** — Street View of the address (or your own photo of the place) with the look laid over it, then **✨ Check fit for the space** (Great fit / Works / Rethink + notes).

## Calendar import
**Plans → 📅 Import** reads your Google Calendar's *Secret address in iCal format* (Settings → your calendar → Integrate calendar). Shows the next 3 weeks (repeating events included); **Add** turns an event into a plan with title, date, time and location — so Street View works straight away. Each time you open Import, plans that came from the calendar update if the event moved. The link is stored only on the phone and can only point at Google / iCloud / Outlook calendars. No extra keys needed.

Server functions in `/api` keep the keys off the phone:
| Vercel env var | What | Where to get it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude | console.anthropic.com → API Keys (add a few dollars of credit) |
| `GOOGLE_MAPS_KEY` | Street View | console.cloud.google.com → enable **Street View Static API** → Credentials → API key; restrict it to that API |
| `APP_PASSCODE` | Any word; stops strangers using your credits | you pick it, then enter it in the app under More |
| `CLAUDE_MODEL` (optional) | Defaults to `claude-haiku-5-5`; set `claude-sonnet-5-6` for sharper ratings | |

After adding them: Vercel → Deployments → ⋯ → **Redeploy**. More → AI & maps shows On/Off for each.

## Deploy (5 minutes)
1. Create a new **private** GitHub repo called `home-closet` and upload these files (drag the folder contents onto the repo page → Commit).
2. In Vercel: **Add New → Project → Import** `home-closet`. Framework is detected as Vite; click **Deploy**.
3. Open the URL on your iPhone in Safari → Share → **Add to Home Screen**.

Local dev: `npm install && npm run dev`.
