# Closet — home outfit planner

A free, private outfit planner for the family. Phone-first web app (add to Home Screen).

- **Closet** — photograph clothes; background is cut out on-device (@imgly/background-removal).
- **Studio** — build outfits on a flat-lay board, save looks, log what you wore.
- **Today** — weather-aware outfit ideas (Open-Meteo, no key) by dressiness.
- **Plans** — outfits for upcoming events, with date forecast and a location (name/address/indoor-outdoor) ready for the Phase 2 Street View scene check.
- **More** — family closets, wear stats, backup export/restore.

Data lives in the phone's IndexedDB. Export a backup from More.

## Roadmap
- Phase 2: Claude-powered ideas + "Rate my look", Google Street View scene view for plan locations, "fit for the space" check.

## Deploy (5 minutes)
1. Create a new **private** GitHub repo called `home-closet` and upload these files (drag the folder contents onto the repo page → Commit).
2. In Vercel: **Add New → Project → Import** `home-closet`. Framework is detected as Vite; click **Deploy**.
3. Open the URL on your iPhone in Safari → Share → **Add to Home Screen**.

Local dev: `npm install && npm run dev`.
