# Firebase backend

The site now selects its data service at build time with `VITE_DATA_BACKEND`. Firebase remains supported and is the current selection in `.env.local`.

1. Install the project dependencies with `npm install`.
2. Set `VITE_DATA_BACKEND=firebase` in `.env.local`.
3. Keep the Firebase Web App values under `VITE_FIREBASE_*`. The existing project configuration has been moved out of JavaScript and into the ignored local env file.
4. In Firebase Console, enable **Authentication → Email/Password**, create Firestore, and publish the existing `firestore.rules`. New accounts can register as customers or sellers; sellers must provide their WhatsApp number.
5. Enable Firebase Storage and publish `storage.rules` from this project. Product and ad images are public to view; authenticated sellers and the owner can upload image files up to 5 MB into their own folder.
6. The owner dashboard can view registered users, publish marketplace advertisements, and remove products or ads. Ads appear on the home, collection, and seller pages, where visitors can dismiss them.
7. Run `npm run dev`. Use `npm run build` before deployment.
8. For Vercel, add the same `VITE_*` values under Project Settings → Environment Variables and redeploy. Never add a Firebase Admin SDK service-account key to frontend environment variables.

The Firebase Web App API key is used by browser code; it is not an Admin SDK credential. Restrict its API usage in Google Cloud where practical.
