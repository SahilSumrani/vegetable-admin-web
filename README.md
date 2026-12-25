# Vegetable Admin
Deploy the admin-web directory as a Vercel project. Select Vite, build
command npm run build and output directory dist. Use Node 22.12 or newer.

Copy .env.example to .env.local for local development and fill in the Firebase
Web SDK configuration and Supabase publishable/anon key. Set the same VITE_
variables in Vercel project settings. Never use service-role keys here.

Run npm install and npm run dev locally. Add the Vercel hostname to Firebase
Authentication authorized domains and enable Google sign-in. Sign in with an
existing Firebase account linked to a Supabase public.users row with role admin.
The database enforces access for each admin RPC. Google sign-in requires an
existing linked account. Verify the login and permissions after deployment.

The customer Flutter profile no longer exposes the admin workspace. The old
unused Flutter widget remains in source for reference. The web dashboard uses
the existing Supabase admin RPCs. Production order flow still requires verified
stores and the checkout feature flag. Push notifications and live admin map
are pending web integration.
