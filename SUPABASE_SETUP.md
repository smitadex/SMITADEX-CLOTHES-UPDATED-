# Supabase backend

The site keeps Firebase support and can use Supabase instead. Set `VITE_DATA_BACKEND=supabase` to choose Supabase; only the selected backend's URL and public client key are required at runtime.

1. Create a Supabase project.
2. In `.env.local`, set:

   ```text
   VITE_DATA_BACKEND=supabase
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
   ```

3. Open Supabase Dashboard → SQL Editor, paste and run the complete contents of `supabase-schema.sql`. It creates the marketplace tables, new-seller profile trigger, and row-level security policies.
4. In Authentication → Providers, enable Email. Configure the site URL and redirect allowlist for local development and your deployed domain.
5. Create the owner account in Authentication. Then run the owner-promotion statement at the bottom of `supabase-schema.sql`, replacing the email if needed.
6. Run `npm install` and `npm run dev`. On Vercel, set the same `VITE_*` values in Project Settings → Environment Variables and redeploy.

The `anon`/publishable key is intended for browser use with these row-level security policies. Do not put a Supabase `service_role` key in `.env.local`, Vercel frontend variables, or any website code.

To switch back, set `VITE_DATA_BACKEND=firebase` and use the `VITE_FIREBASE_*` values documented in `FIREBASE_SETUP.md`.
