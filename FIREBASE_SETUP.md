# Firebase backend

The site now selects its data service at build time with `VITE_DATA_BACKEND`. Firebase remains supported and is the current selection in `.env.local`.

1. Install the project dependencies with `npm install`.
2. Set `VITE_DATA_BACKEND=firebase` in `.env.local`.
3. Keep the Firebase Web App values under `VITE_FIREBASE_*`. The existing project configuration has been moved out of JavaScript and into the ignored local env file.
4. In Firebase Console, enable **Authentication → Email/Password**, create Firestore, and publish the existing `firestore.rules`.
5. Run `npm run dev`. Use `npm run build` before deployment.
6. For Vercel, add the same `VITE_*` values under Project Settings → Environment Variables and redeploy. Never add a Firebase Admin SDK service-account key to frontend environment variables.

The Firebase Web App API key is used by browser code; it is not an Admin SDK credential. Restrict its API usage in Google Cloud where practical.
