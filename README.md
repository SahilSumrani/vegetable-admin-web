# Vegetable Admin

Live site: https://vegetable-admin-web.vercel.app/

## Vercel environment variables

Add these six variables under Project Settings > Environment Variables.
Select Production (and Preview if needed). Vite embeds VITE_ values at build
time, so redeploy after saving.

```dotenv
VITE_FIREBASE_API_KEY=<Firebase Web SDK apiKey>
VITE_FIREBASE_AUTH_DOMAIN=blinkiitapp.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=blinkiitapp
VITE_FIREBASE_APP_ID=<Firebase Web SDK appId>
VITE_SUPABASE_URL=https://vmvdeolhpmizrwsngbkz.supabase.co
VITE_SUPABASE_ANON_KEY=<Supabase anon or publishable key>
```

Get the Firebase values from Firebase Console > Project settings > General >
Your apps > Web app > SDK setup and configuration. Register a Web app if none
exists. Use the Web app ID containing :web:, not the Android app ID.

Get the Supabase URL and anon/publishable key from the project's Connect dialog
or Settings > API Keys. Never use the service-role key, secret key, Firebase
service account or private key in a VITE_ variable or a public repository.

In Firebase Authentication enable Google sign-in and add
vegetable-admin-web.vercel.app under Settings > Authorized domains.
Use an existing Firebase user linked to a public.users record with role admin.
Supabase checks the role for each admin RPC.

## Local development

Copy .env.example to .env.local, fill in the values and run npm install followed
by npm run dev. Build with npm run build. Deploy the repository root on Vercel
using Vite and output directory dist.

## Troubleshooting

The Configuration required screen means at least one variable is missing from
the build. Check the environment selection and redeploy. If Google login fails,
check authorized domains and the Google provider. If access is denied, verify
the linked Supabase admin role.
