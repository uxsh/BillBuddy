# Bill Buddy — Cloudflare Pages + Workers Deployment Guide

Bill Buddy is split into two edge-ready parts so it runs for free and loads fast worldwide on Cloudflare:

1. **Frontend (Cloudflare Pages)**: Static Vite + React SPA built into `dist/`, with Firebase Auth + Firestore for saved cards and live payment updates.
2. **Backend (Cloudflare Workers)**: Pure Web Fetch handler in `worker/index.ts` exposing `POST /api/parse-bill` (and `/api/read-bill` alias) + `GET /api/health`, keeping `GEMINI_API_KEY` strictly server-side with CORS/origin checks and request size caps.

---

## 1. Local Development

- **Full-stack local preview (Express/Vite adapter on port 3000)**:
  ```bash
  npm install
  npm run dev
  ```
- **Test the Cloudflare Worker locally with Wrangler**:
  Create `.dev.vars` (git-ignored) with your secret for Wrangler:
  ```ini
  GEMINI_API_KEY="your-gemini-api-key"
  ALLOWED_ORIGINS="http://localhost:3000,http://localhost:5173"
  ```
  Then run:
  ```bash
  npm run worker:dev
  ```

---

## 2. Deploy the Cloudflare Worker (`bill-buddy-api`)

1. Authenticate Wrangler with your Cloudflare account:
   ```bash
   npx wrangler login
   ```
2. Set your required **Worker Secrets** (stored encrypted on Cloudflare—never put secrets in `wrangler.toml` or `VITE_*` variables):
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```
   *(Optional free backup reader)*:
   ```bash
   npx wrangler secret put OPENROUTER_API_KEY
   ```
3. Update `ALLOWED_ORIGINS` in `wrangler.toml` to match your Pages URL and custom domain:
   ```toml
   [vars]
   ALLOWED_ORIGINS = "https://bill-buddy.pages.dev,https://yourdomain.com"
   ```
4. Deploy the Worker:
   ```bash
   npm run worker:deploy
   ```
   Note your Worker URL (e.g. `https://bill-buddy-api.<your-subdomain>.workers.dev`).

---

## 3. Deploy the Frontend to Cloudflare Pages

1. Connect your GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Configure the build settings:
   - **Framework preset**: `Vite` (or `None`)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Add **Pages Environment Variables** (`VITE_*` — safe public client settings):
   - `VITE_API_BASE_URL` = `https://bill-buddy-api.<your-subdomain>.workers.dev`
     *(Leave empty if you map `yourdomain.com/api/*` directly to your Worker via Cloudflare Workers Routes!)*
   - `VITE_PUBLIC_APP_URL` = `https://yourdomain.com` *(optional; defaults to `window.location.origin`)*
   - `VITE_ADSENSE_CLIENT_ID` = `ca-pub-XXXXXXXXXXXXXXXX` *(optional)*
   - `VITE_ADSENSE_SLOT_ID` = `1234567890` *(optional)*
   - `VITE_ADSENSE_BANNER_SLOT_ID` = `0987654321` *(optional)*
   - `VITE_SUPPORT_PAY_URL` = your checkout/tip link *(optional)*

---

## 4. Custom Domain, Firebase & AdSense Checklist

1. **Same-domain routing (fastest — zero CORS preflight)**:
   - Attach your custom domain (`yourdomain.com`) to Cloudflare Pages.
   - In **Workers & Pages → `bill-buddy-api` → Settings → Domains & Routes**, add route `yourdomain.com/api/*`.
   - Leave `VITE_API_BASE_URL` blank so frontend calls `/api/parse-bill` on the same domain.
2. **Firebase Authorized Domains**:
   - Open **Firebase Console → Authentication → Settings → Authorized domains** and add `bill-buddy.pages.dev` and `yourdomain.com` so Google Sign-In works.
3. **Google AdSense**:
   - Add `yourdomain.com` under **AdSense → Sites** and set `VITE_ADSENSE_CLIENT_ID` + `VITE_ADSENSE_SLOT_ID` in Cloudflare Pages build variables, then trigger a redeploy.
