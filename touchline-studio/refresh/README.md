# Daily refresh runbook

Refreshes the public channel numbers shown in Touchline Studio
(artifact https://claude.ai/artifact/BEWshqUn2J8Bz7Qv3nDE1r). One run = one snapshot document. Never republish the page for a refresh.

1. Fetch YouTube and TikTok in ONE `alexandria_library_read` call (the result is large and is saved to a file; note its path):
   - `youtube-com` `videos/channel_videos` `{channel: "UCBe65TuamXOd7sB9VVMnrig"}`
   - `youtube-com` `videos/channel_shorts` `{channel: "UCBe65TuamXOd7sB9VVMnrig"}`
   - `scrapecreators` `tiktok/user-videos` `{handle: "miguel.ebrahimi", sort_by: "latest", trim: true, region: "LU"}`
   - `scrapecreators` `tiktok/user-videos` `{handle: "miguel.ebrahimi", sort_by: "popular", trim: true, region: "LU"}`
2. Fetch Instagram with `firecrawl_scrape` on `https://www.instagram.com/miguel.ebrahimi/` (markdown, `maxAge: 0`).
   Write a file `.r/ig.md` holding the "N followers · N following" line and one line per post, exactly as returned:
   `- [title](https://instagram.com/p/CODE) · YYYY-MM-DD · N likes · N comments · N views`
3. Read the current state: `ArtifactData` `get` `meta`/`refresh` with `out_dir` `.r/db` (note its version).
4. Run `node touchline-studio/refresh/run.mjs --alex <file from step 1> --ig .r/ig.md --known .r/db/meta/refresh.json --out /home/user/content-ops-starter/.r`
5. Apply the printed WRITES with one `ArtifactData` `batch`, adding `if_version` to the `meta`/`refresh` entry.
   If today's snapshot already exists, `get` it first and add its version too.
6. If the script printed warnings (a platform failed or a list looks short), say so plainly; do not invent numbers.

The app reads the newest snapshot for current views and compares it with the oldest snapshot from the last 7 days for growth.
User-edited fields in `videos` are never overwritten: the refresh only writes snapshots, `meta/refresh` and brand-new videos.
