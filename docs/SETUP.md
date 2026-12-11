# LearningOS setup and first use

This guide takes the implemented first release from a local workspace to an authenticated app you can open on a laptop and phone. No paid service is required for initial personal use. Provider free plans have quotas and can change; see [the comparison](FREE_OPTIONS.md). Complete the steps in order.

## 1 Open and try the local app

In Terminal:

```sh
cd /Users/theankit/Documents/AK/Projects/LearningOS
node --version
npm ci
npm run dev
```

Node must be at least 22.19.0; Node 24 LTS is the CI choice. Open the URL Vite prints. The development server binds to this computer only. This URL is not your future phone deployment URL.

If the Node release is unsupported by your macOS version, use a supported development machine or a cloud development environment; do not assume this build validates an older Intel MacBook. The production app is static and does not require the laptop to remain running once deployed.

Without `.env.local`, you get **Local workspace**. Its records live in this browser. You may explore, configure preferences, import questions, and record real work. Use Settings → Portable JSON backup before changing browsers, origins, or deployment URLs. Localhost and the hosted site have separate browser storage.

**Free choice:** Node/npm, the application, and local browser storage. No alternative service is necessary for this step.

## 2 Create the Supabase project

1. Create a free account at [Supabase](https://supabase.com/).
2. Create a project in a free organization; choose a region near your normal location.
3. Save the database password in your password manager. Do not paste it into chat or commit it.
4. Wait until the project is ready.
5. Open SQL Editor, create a query, paste the complete contents of `supabase/migrations/202612110001_core.sql`, and run it **once against a new project**.
6. Confirm tables such as `profiles`, `problems`, `attempts`, and `review_schedules` exist and RLS is enabled. The migration is transactional; an error rolls it back. Fix the reported problem before proceeding; do not repeatedly run a successful migration.
7. From the project Connect/API settings, obtain the project URL and **publishable** client key. A legacy `anon` key is also compatible. Do not use the secret/service-role key.

The versioned SQL is exercised by the automated PostgreSQL tests. Running it on your hosted project is a separate required verification.

**Free choice:** Supabase Free is a sensible starting point for one person's structured records and provides Auth and PostgreSQL together. Free projects can pause after low activity. Restoring a paused project requires the dashboard; the PWA and pending local input remain useful, but server access cannot be guaranteed during the pause. Keep independent backups.

## 3 Set up GitHub sign-in

GitHub OAuth is recommended for this personal release because it avoids dependence on Supabase's restricted default email sender.

1. In Supabase, open Authentication → Sign In / Providers → GitHub. Copy the callback URL shown, normally `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
2. In GitHub, open Settings → Developer settings → OAuth Apps → New OAuth App.
3. Name it `LearningOS Personal`. Set the Homepage URL to the local URL for now, usually `http://127.0.0.1:5173`.
4. Set Authorization callback URL to the **Supabase callback**, not the Vite URL.
5. Register the app. Copy its client ID; generate a client secret.
6. Enable GitHub in Supabase and save the ID and secret **there only**. Neither belongs in frontend environment variables or Git.
7. In Supabase Authentication → URL Configuration, set Site URL to `http://127.0.0.1:5173` and add that exact URL as an allowed redirect URL. If Vite uses another port, use the actual URL.
8. Use minimal sign-in permissions. This application does not need access to private GitHub repositories for authentication.

Email-link sign-in is also present. Supabase's default SMTP is intended for limited exploration, restricts recipients to project team addresses, and has a low sending limit. For general email delivery, configure an SMTP service in Supabase. Do not pay for SMTP merely to use this personal release; GitHub sign-in is adequate.

## 4 Connect the local app

Create a local environment file:

```sh
cp .env.example .env.local
```

Edit `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
```

Stop Vite with Control-C, then run `npm run dev` again. Select Continue with GitHub and complete the sign-in in the same browser. You should enter a connected workspace; Settings → Sync now should finish successfully. A public client key is designed to be in the browser; RLS and the authenticated API enforce access.

If you see a migration or permission error, fix the project setup. Do not weaken RLS or put a privileged key in the frontend.

## 5 Move any local records into your account

Do this only if you used local mode before connecting:

1. Before connecting, download a Portable JSON backup from the local workspace.
2. Sign in to your connected account, which must be empty apart from its default profile.
3. Open Settings → Preview a portable backup for restoration and select that file.
4. After integrity verification, inspect the record count and choose Restore into empty workspace.
5. Select Sync now and verify the records appear on another signed-in browser.

Restoration refuses to overwrite existing learning history. A local workspace backup can be adopted by your account. A backup from a different cloud account is rejected. Keep the original backup until you have checked the imported records.

## 6 Deploy to Cloudflare for phone and laptop access

Cloudflare currently recommends Workers Static Assets for new sites; the repository includes `wrangler.jsonc`. Static assets do not require a continuously running Worker backend.

1. Create a [Cloudflare](https://dash.cloudflare.com/) free account.
2. From the project directory, run:

```sh
npm run check
npm run security:scan
npm run deploy:check
npx wrangler login
npm run deploy
```

The deployment command now refuses to publish when the public database configuration is missing, malformed, or contains a privileged key. `npm run deploy:ready` checks configuration format without publishing; it does not prove authentication or database connectivity.

3. Complete Cloudflare login yourself in the browser. The publish command uses your local `.env.local` at build time. Keep the values public-client-only.
4. Save the HTTPS `workers.dev` URL returned by deployment. You do not need a paid custom domain.
5. In Supabase URL Configuration, change Site URL to that deployed URL and add it as an exact allowed redirect URL. Keep the local URL if you still develop locally.
6. Update the GitHub OAuth App Homepage URL to the deployed URL. Its authorization callback remains the Supabase callback.
7. Open the deployed URL and sign in. Confirm sync succeeds before entering substantial data.

For automatic Git-based deployment, connect the GitHub repository through Cloudflare Workers & Pages → Create → Import repository. Use build command `npm run build`, deployment command `npx wrangler deploy`, and set the two public `VITE_SUPABASE_*` build variables. Build from the branch containing the implementation; after review, use `main`. Do not mix a Pages output-directory setup with the Worker deploy command.

Cloudflare Pages is also compatible: use build command `npm run build` and output directory `dist`. Set the same public variables. It is a valid alternative; changing hosts does not change the database or learning engine. A deployment is not considered verified just because the URL opens.

## 7 Verify your real deployment

1. Sign in on your laptop. Configure name, timezone, capacity, and contingency reserve in Settings.
2. Add a real goal. Leave the deadline blank unless it is confirmed.
3. Add fixed calendar commitments that overlap the learning window. Generate a plan and verify those intervals are protected.
4. Import a small set of real questions using the [documented format](RESOURCE_INGESTION.md), preview it, then confirm. Import it again and check there are no duplicate questions.
5. Create a practice task, plan your day, start/pause/resume/finish a session, and record the assistance you actually used.
6. Check that the attempt and its next revision appear, then search the insight in Library.
7. Download a portable backup and a Markdown export.
8. Sign in on another browser or your phone. Confirm the same synchronized records appear.
9. After the app has loaded online, turn off connectivity. Reload, capture an idea, then reconnect and sync. Verify one copy of the idea exists on both devices.
10. With a second test account, verify it cannot see the first account's records. Automated RLS tests already cover this in a test engine; hosted configuration must still be checked.

These are the remaining live-service acceptance checks. Browser emulation does not establish actual iPhone reliability.

## 8 Install on iPhone

Open the final HTTPS URL in Safari, sign in, then use Share → Add to Home Screen. Launch the installed app, confirm it has the expected records, and test online/offline behavior. Safari and the installed web app may have separate storage or sign-in behavior; sign in again if needed.

Background execution and browser storage retention are controlled by iOS. Reopen the app online to synchronize and keep independent exports. Do not assume an unsynchronized offline record has a cloud backup.

## 9 Use the daily loop

Set direction in Goals; protect your time in Calendar; import questions in Learning. Choose Plan my day, work on the next task, and record the essential result. Use Quick capture for ideas without committing to them. Return to due revisions and inspect actual evidence in Analytics. An early independent review stays recorded, but it does not advance a delayed review that is not due yet.

Development, Core CS, and additional skills can use generic tasks and private notes. Notion synchronization, playlist metadata import, and full project/domain workflows remain later releases, so no tokens or accounts for those integrations are needed now.

## 10 Keep an independent copy

Export JSON regularly, particularly after significant work and before migrations. Save it to a private folder plus another device or a storage service you already use. The JSON is checksummed but unencrypted. Use device encryption or an encrypted archive if needed; keep its password in your password manager.

Test recovery using a fresh local browser profile and the empty-workspace restore flow. Cloud account deletion, automatic encrypted backups, and full database-dump restoration require the operational work described in [security and recovery](SECURITY_AND_RECOVERY.md).
