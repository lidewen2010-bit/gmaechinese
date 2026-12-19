# BIRD CHINESE AI — Backup checkpoint

**Snapshot date:** 2026-12-19 (Asia/Bangkok)  
**Purpose:** Preserve the code state before further Phase 4 and Phase 5 changes.

## Code checkpoint

- Repository: `lidewen2010-bit/gmaechinese`
- Backup branch: `backup/pre-next-updates-20261219`
- Source branch: `fix/home-hd-logo-20261218`
- Source commit: `97274a165f8e2209e5d524bb8bae81a31f9f64b7`
- This repository is **public**. This branch contains code and migrations only; do not put student records, member codes, personal data, database dumps, or secrets in this repository.

## Database checkpoint — inventory only, not a data export

Supabase project: `jfbmapdocnxdxrbhvcjx`  
Organization plan at snapshot time: **Free**  
PostgreSQL: 17.12  
Approximate database size: 15 MB

Current application-table row counts (snapshot inventory):

| Table | Rows |
|---|---:|
| public.profiles | 4 |
| public.course_lessons | 20 |
| public.membership_codes | 50 |
| public.membership_subscriptions | 1 |
| public.membership_events | 1 |
| public.membership_redemption_attempts | 0 |
| public.learning_progress | 1 |
| public.student_activity_records | 185 |
| public.zoom_attendance_imports | 2 |
| public.zoom_attendance_records | 236 |
| public.zoom_attendance_homework | 0 |
| public.zoom_attendance_student_roster | 131 |
| public.zoom_homework_assignments | 1 |
| public.zoom_homework_submissions | 127 |
| public.lesson_replay_videos | 4 |
| public.zoom_class_sessions | 2 |
| private.assessment_answer_keys | 415 |

Storage inventory:
- `homework-samples`: private bucket, 1 object, approximately 132,363 bytes.
- `lesson-replay-covers`: public bucket, 2 objects, approximately 5,492,379 bytes.
- These Storage objects are **not** included in a Postgres database dump; copy them separately.

## Important backup limitations found

1. Supabase organization is on the Free plan. Supabase does not provide automatic daily database backups or downloadable managed backups for Free projects.
2. Cloudflare R2 is not enabled on the connected Cloudflare account, so an off-site R2 upload could not be made in this session.
3. Supabase records **20 applied migration versions**, but this repository branch currently contains **12 migration SQL files**. Eight applied versions do not have matching files in `supabase/migrations`; do not rely on this repository alone to recreate the exact live database schema.
4. No database dump, Auth user export, or Storage object export has yet been created by this checkpoint. Use the accompanying local backup procedure before making further database changes.

## Required next backup actions

Run the supplied Windows PowerShell backup script on a trusted computer with Docker Desktop and Supabase CLI installed. It will export:
- database roles, schema, and table data;
- the two Storage buckets and their files;
- a local manifest with file sizes and completion checks.

Keep the generated backup directory and ZIP in a private location (external drive or private cloud storage), not in this public GitHub repository. Protect it as sensitive personal data. Test restores into a separate project before relying on the backup.
