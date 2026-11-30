# HELLFACT

Club dashboard for the HELLFACT photography club: member timetables (08:30–22:00), missions, workload, task progress, monthly/weekly plans and equipment status.

- Frontend: static `index.html` served by GitHub Pages
- Backend: Supabase (auth: email + password, Postgres with row-level security, realtime)

Only approved members can read or edit data; only admins can delete. The first account to sign up becomes admin.
