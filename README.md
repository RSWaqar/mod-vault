# MOD VAULT

A public catalogue for organizing PC game mods. The site stores mod metadata and links to original Nexus Mods pages. It does not download, mirror, or rehost mod files.

## Preview locally

Open `index.html` in a browser. Without Supabase credentials, the site runs in demo mode with sample entries. Demo entries are illustrative and are not verified endorsements or specific mod listings.

## Enable the shared public website

1. Create a project at https://supabase.com/.
2. Open the project's SQL Editor.
3. Run the complete contents of `supabase-schema.sql`.
4. In Supabase Authentication, create your administrator user with email and password.
5. Open Authentication > Users and copy your user's UUID.
6. In the SQL Editor, run:
   `insert into public.admin_users (user_id) values ('YOUR_AUTH_USER_UUID');`
   Replace the placeholder with your actual UUID.
7. Open Project Settings > API. Copy the Project URL and anon/public key.
8. In `app.js`, replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_ANON_KEY`.
9. Deploy the folder to a static host such as GitHub Pages, Netlify or Cloudflare Pages.

The anon key is designed to be public in a browser app. Do not put a service-role key or database password in `app.js`. Row-level security controls access. Only UUIDs added to `admin_users` can create, edit or delete catalogue entries. Everyone can read published entries.

## Admin workflow

Open the deployed site, choose Admin access, and sign in with the allow-listed account. Add entries with a Nexus Mods page URL and the author handle. Each listing displays the attribution line “A personal mod by @author” using the handle you enter. Uncheck “Publish this entry publicly” to save a draft. The admin list lets you edit or delete entries.

## Current scope

- Public mod catalogue with search, game/category filters and sorting.
- Mod detail view with version, tags, compatibility notes and personal-author attribution.
- Admin sign-in and protected mod CRUD.
- Published/draft visibility.
- Collections section with sample display cards.

## Important limitations / next steps

- Collections currently display data from the database, but collection editing is not yet included in the admin interface.
- Mod images must use direct image URLs. Use images you have permission to display.
- Nexus Mods API integration is not included yet. The current workflow saves the original page URL manually.
- The demo content is local preview content. It does not become shared public content until you configure Supabase and add real entries.
- Keep creator permissions and Nexus Mods terms in mind. Link to original pages and let the original platform handle downloads.
