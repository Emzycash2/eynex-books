# EYNEX BOOKS

Digital bookshelf, page-curl reader and publishing studio. Plain HTML, CSS and JavaScript; no build step.

## Run it on your computer
    python -m http.server 8000      # then open http://localhost:8000
Without Supabase keys it runs in **local mode**: books are saved in that browser (IndexedDB).
Books you made with the old EMZY LIBRARY version on the same address still appear.

Browser storage belongs to one web address. To bring books from another address (for example
from localhost to your Netlify site), use **Admin → Export library** on the old one and
**Import library** on the new one.

## Go online (Supabase + Netlify)
1. **Export a backup** from your current library.
2. Create a project at supabase.com. Open **SQL Editor**, paste `supabase/schema.sql`, Run.
3. **Project Settings → API**: copy the Project URL and the anon / publishable key into `js/config.js`.
   Never use the service_role / secret key.
4. Deploy on Netlify. Use a Git repository or `npx netlify-cli deploy --prod` so the AI function is
   included (drag-and-drop publishes the pages but may skip the function).
5. Supabase **Authentication → URL Configuration**: set Site URL to your Netlify address and add
   `https://YOUR-SITE.netlify.app/account.html` to Redirect URLs.
6. Open `/account.html`, create your account, confirm the email, then run in SQL Editor:
   `update public.profiles set role = 'admin' where email = 'eynexventures@gmail.com';`
7. Open `/admin.html` → **Import library** and pick your backup.

For real visitors, set up your own email sender (Authentication → SMTP); Supabase's built-in one is
only for testing and sends very few emails.

## AI (optional)
Netlify → Environment variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `GEMINI_API_KEY`
(or `ANTHROPIC_API_KEY`, paid). Redeploy. Then tick "Let AI clean up" when importing.
Check the provider's current prices and data terms first: free tiers may use what you send to
improve their models, so avoid unpublished work there.

## Imports
- PDF: "Keep as it is" makes each page a picture. "Make editable" rebuilds the text; complex layouts,
  columns and fonts will not be exact. Scanned pages stay pictures unless AI is on.
- DOCX, TXT, MD, HTML, EPUB: split into pages you can edit. Word files have no fixed pages, so page
  breaks will differ from Word. DRM-protected files cannot be read. Old `.doc` is not supported.
- Images / ZIP of images: one page each, in file-name order.

## Good to know
- Pictures are public to anyone who has the exact file link, including pictures in drafts.
- "Readers must sign in" is enforced by the database for book contents; picture links stay as above.
- A backup made online holds links to pictures, not the pictures themselves.
- Legal pages are starting templates, not legal advice. Have a lawyer check them. Under the Nigeria
  Data Protection Act you may also need to register with the NDPC if you grow.
- Third-party library licences: `js/vendor/LICENSES.txt`.

## Later: audiobooks
"Read aloud" already uses the browser's voice on typed pages. A recorded or AI-voice audiobook would
add an audio file per chapter.
