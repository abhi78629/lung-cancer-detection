# Supabase Backend Setup

This project is now wired to Supabase for authentication, private X-ray storage, and user-specific report history.

## 1. Create Supabase Project

1. Open Supabase and create a new project.
2. Copy your project URL and anon key.

## 2. Configure Frontend Keys

Edit [supabase-config.js](supabase-config.js):

```javascript
window.DIAGNO_SUPABASE_URL = "https://YOUR_PROJECT_ID.supabase.co";
window.DIAGNO_SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
window.DIAGNO_ML_API_URL = "https://your-model-api.example.com/predict";
```

If your model endpoint is local to the same host, keep:

```javascript
window.DIAGNO_ML_API_URL = "/api/predict";
```

## 3. Enable Auth Providers

In Supabase Dashboard:

1. Go to `Authentication > Providers`.
2. Enable `Email` provider.
3. Enable `Google` provider and set client credentials.
   - Client ID: `557457747096-96qqehlm6i50gjkhhudts3fstiumd3ho.apps.googleusercontent.com`
   - Client Secret: paste this only in Supabase Provider settings (do not store it in frontend files)
4. In Google Cloud Console OAuth client, set this Authorized redirect URI:
   - `https://iqjjopquhxhwrfjsitqz.supabase.co/auth/v1/callback`
5. In `Authentication > URL Configuration` (Supabase), set:
   - Site URL: `http://localhost:5500`
   - Additional Redirect URLs:
     - `http://localhost:5500/start-detection.html`
     - `http://127.0.0.1:5500/start-detection.html`
     - `http://localhost:5500/index.html`
     - `http://127.0.0.1:5500/index.html`

## 4. Apply Database and Storage SQL

Open Supabase SQL Editor and run [supabase-setup.sql](supabase-setup.sql).

This creates:

1. `public.reports` table
2. RLS policy restricting records to `auth.uid()` owner
3. Private `xray-images` storage bucket
4. Storage object policies that enforce user-folder ownership

## 5. Backend Flow in App

In [start-detection.js](start-detection.js):

1. User must be authenticated.
2. X-ray is uploaded to `xray-images` at path `<user_id>/<timestamp>-<filename>`.
3. Model API is called.
4. Report is inserted into `reports`:
   - `user_id`
   - `image_url` (storage path)
   - `disease` (`Pneumonia`)
   - `level` (`Low | Medium | High`)
   - `confidence`

## 6. User Report History

[dashboard.js](dashboard.js) fetches only current user's reports (via RLS), then renders:

1. Latest report summary
2. Recent report list
3. Signed URL links for secure image preview

## 7. Security Notes

1. Never expose Supabase `service_role` key in frontend.
2. Never expose Google OAuth client secret in frontend or git.
3. Keep bucket private.
4. Use signed URLs for image access.
5. Keep RLS enabled on `reports`.

## 8. Optional Next Upgrades

1. Add backend API route to call model with service-level controls.
2. Add retry queue for failed model requests.
3. Add PDF generation per report.
4. Add multi-disease schema (`findings` jsonb).