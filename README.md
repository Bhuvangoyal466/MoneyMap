# Money Map
A responsive React and Vite expense tracker for phones and laptops. Create an account using a unique name and password. Your personal ledger and reports are private. Friends sign in with their own accounts to view the groups you share.

## Run on Windows, Linux or macOS
Install Node.js 22.13 or later. Run npm ci, then npm run dev. Use npm test for the ledger and PostgreSQL policy checks, and npm run build for the deployable dist folder. Deploy dist to an HTTPS static host. No Mac or Xcode is needed.

## Supabase setup
The hosted site uses project `opuqwlyauhdzdjaqgzrh`. To deploy elsewhere, run the three migrations in numeric order, deploy `supabase/functions/money-map-auth` with JWT verification disabled for this login endpoint, and set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for your project. Keep the email/password provider enabled. Supabase Auth handles passwords through internally generated login identifiers. New users supply only their chosen name and password. Keep your password somewhere safe. Money Map does not offer password recovery. Existing sessions without a username must set and confirm a password before claiming a name.

## GitHub and Vercel
Upload the contents of this folder to your GitHub repository, keeping package.json at its root. When ready, import the repository into Vercel and select Vite. Use npm run build and the dist output directory. For a different Supabase project, set both variables listed in .env.example in Vercel before building. For local development, copy .env.example to .env.local and enter both values. Without overrides the app uses the original Money Map backend. Registration requires the three migrations and the money-map-auth function on the selected backend.

## Daily tracking
Overview offers a prefilled ₹250 Food / UPI entry and a Salary credit shortcut. Select Monthly or Yearly, navigate periods or tap a spending category. Open a transaction to edit its category, amount, method, direction or date, or delete it. Data offers CSV export and a JSON merge backup for transactions, groups, shares and settlements. Backups include participant names and read-only roles. Store exports privately.

Tick Repeat every month on a transaction, or use the Monthly rent shortcut. When the next one falls due, Overview lists it for you to review and add; nothing is added automatically. Stop it from that list, or untick the box on the latest entry.

New transactions reuse the type, category and method of the last entry with the same merchant or note. The Ledger filters by date range, category and method, and shows totals for the matching rows.

## Splitting a bill
Choose Splits → Create group and include all names, including yours. Add a shared bill or copy a personal expense; choose the payer and equal or exact shares among the participating members. Copies are snapshots and do not change your personal totals. Equal splits distribute leftover paise in member order. Record partial or full repayments under Who owes whom. Undoing a settlement recalculates balances.

Use registered account names. The group owner manages participants and read-only access under Manage sharing. Use Statement → Share member link for the same website URL with a group identifier. Only signed-in participants can open it. Print/PDF and Share details export a separate copy of the statement.

## Imports and offline use
Process screenshots and receipts locally with Tesseract.js, text and scanned PDFs with PDF.js, and bank CSVs with Amount or Debit/Credit columns. Inspect the source text and confirm each row before committing. Complex PDF layouts or uncertain OCR can require manual correction. Today is suggested when a date cannot be read. Imports are independent drafts, so skip previously recorded rows.

After a successful online sign-in and sync, the service worker caches the application. Offline personal edits are queued for Supabase. Group access, shared edits, sign-in and restore need connectivity. On a conflict, back up pending edits before discarding the queue and reapplying changes. Capture libraries are cached after first use.

## Verification
Run npm test and npm run build to check the application.
