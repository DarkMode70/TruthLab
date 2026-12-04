/* =========================================================
   MUSEUM 2046 — api-config.js
   Where is the museum server (mcp-server/)?

   ""                  -> no server: the site works alone, as before
                          (ideas stay in this browser, no leaderboard).
   "https://xxxx.onrender.com"
                       -> the site is hosted elsewhere (GitHub Pages...)
                          and uses this server. Add the site's address to
                          ALLOWED_ORIGINS on the server.

   When the museum server serves the site itself (npm start in
   mcp-server/), it replaces this file automatically: nothing to change.
   ========================================================= */
window.MUSEUM_API_URL = "";
