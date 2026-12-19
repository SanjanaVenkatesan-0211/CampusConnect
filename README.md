# CampusConnect

A Vite + React classroom reservation and campus maintenance application.

## Run locally

```powershell
npm install
npm run dev
```

Open the local URL shown by Vite. Without Supabase credentials the app runs in demo mode. With `.env.local` configured, it uses Supabase Auth and reads/writes campus data in Supabase.

## Supabase and Cloudinary setup

1. Copy `.env.example` to `.env.local`.
2. Add your Supabase URL and anonymous key.
3. Apply `supabase/schema.sql` in the Supabase SQL Editor. The script is designed to be re-run safely; re-run it after code updates to install new database functions such as slot availability.
4. Add your Cloudinary cloud name and unsigned upload preset for image uploads.

The included schema provides role separation, row-level security, booking constraints, maintenance history, and a database-level exclusion constraint for overlapping confirmed bookings.

When Supabase variables are configured, the login page uses Supabase Auth instead of demo role selection. Create a user in Supabase Authentication, then set its role in `profiles`:

```sql
update profiles
set role = 'admin'
where id = '<auth-user-uuid>';
```

The schema seed also creates sample buildings, floors, classrooms, and maintenance staff.

Administrators can open a maintenance ticket with **View details** to inspect its description, priority, status, and attached photograph. Classroom registration captures its building, floor, capacity, facilities, and other-facility notes.

The classroom finder includes **SmartMatch**, which ranks available rooms by class size and required facilities, then suggests nearby time slots when no matching room is available.

The SmartMatch voice assistant accepts spoken room requests (for example, “find a room with capacity 40 in Engineering Block tomorrow at 10 AM”), searches every floor in the requested building, and reads the recommendation aloud. It recognizes common date, time, building, capacity, and facility phrases; if a date or time is omitted, it uses the current selections. Voice input uses the browser Speech Recognition API and requires microphone permission; Chrome or Edge is recommended. No extra backend service or database migration is needed.

The classroom finder also has an optional interactive **Three.js 3D building view** that shows room availability across all floors of the selected building. Drag to rotate, scroll or pinch to zoom, and click a room to open its details. The original classroom card view remains the default; switch views with the display toggle.

## Backend location

There is no separate Node/Express backend folder. Supabase is the hosted backend: `supabase/schema.sql` defines its database, constraints, triggers, and RLS policies; `src/lib/supabase.js` initializes the frontend client; and `src/lib/campusService.js` contains database operations. Never put a Supabase service-role key in the frontend.

## Basic integration test

1. Apply `supabase/schema.sql` in the Supabase SQL Editor.
2. Create two email/password users under **Authentication → Users**.
3. Promote one test account to admin in the SQL Editor using its Auth user UUID:

   ```sql
   update public.profiles set role = 'admin' where id = '<auth-user-uuid>';
   ```

4. Sign in as each account in the app. Verify a normal user cannot open admin routes, and the admin can manage classrooms and issues.
5. As a normal user, submit bookings for the same seeded classroom/date with overlapping times. The second booking must fail; a different classroom or non-overlapping interval must succeed. A cancelled booking must release its slot.
   The booking form also collects the representative's name, registration number, department, year, and faculty, and saves these details with the booking.
6. Submit an issue and verify it appears in `maintenance_issues`; as admin assign it and change status, then verify `maintenance_status_history` receives a row.
7. Verify a valid complaint image in Cloudinary and its URL/public ID in `maintenance_issues`.

The UI currently has some demo-oriented gaps; see the project status in the handoff rather than assuming every screen is production complete.
