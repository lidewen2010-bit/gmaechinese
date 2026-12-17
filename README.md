# BIRD CHINESE CLASS AI THAILAND

แพลตฟอร์มการเรียนภาษาจีนสำหรับผู้เรียนชาวไทย (Warm Cream / Sage Green · Mobile First)

- **Repository:** `lidewen2010-bit/gmaechinese` (`main`)
- **Production URL:** https://bird-chinese-class-ai-th.pages.dev
- **Hosting:** Cloudflare Pages (Project: `bird-chinese-class-ai-th`)
- **Backend / DB:** Supabase (PostgreSQL, Auth, Storage, RLS)

## Tech Stack
- Frontend: HTML5, CSS3, Vanilla JavaScript (ES Modules) + Supabase JS Client v2 (`esm.sh`)
- Database & Storage: Supabase PostgreSQL พร้อม Row Level Security (RLS) และ Private bucket `homework-samples`
- Audio: รวมระบบเสียงอ่านทั้งหมดผ่าน `chinese-audio.js` และลำดับเสียงพยางค์จาก `pinyin-audio-sequences.js` (อ้างอิง `hugolpz/audio-cmn` commit `3b48e380c5eb5d23c1d3d815d52c182a812c81c8`, CC BY-SA 4.0 — ดูมาตรฐานใน `PINYIN-PRONUNCIATION-STANDARD.md`)

## ลำดับการรัน SQL ใน Supabase
รันใน **Supabase Dashboard → SQL Editor** ตามลำดับนี้:
1. `supabase-schema.sql` — ตาราง `profiles`, `learning_progress`, trigger สร้างสมาชิก และ RLS พื้นฐาน
2. `course-lessons-schema.sql` — ตารางหลักสูตรกลาง `course_lessons` และ RLS
3. `student-activity-schema.sql` — ตารางบันทึกกิจกรรม `student_activity_records`
4. `zoom-attendance-schema.sql` — เพิ่ม role `admin`, email ใน `profiles`, ตาราง Zoom / ทะเบียนนักเรียน / การบ้าน และ Storage bucket `homework-samples` (Private)

> **หมายเหตุสำหรับระบบที่ติดตั้งแล้ว:** หากต้องการอัปเดตเฉพาะสิทธิ์แก้ชื่อตัวเองของครู/Admin ใน `profiles` โดยไม่รันสคริปต์ทั้งหมด ให้รันเฉพาะฟังก์ชัน `public.current_gmae_role()` และ policy `"Profiles: user can update own name"` จาก `supabase-schema.sql`

## วิธี Deploy บน Cloudflare Pages
1. ตั้งค่า Supabase URL และ Publishable/Anon Key ใน `supabase-config.js` (**ห้ามใส่ `service_role` key**)
2. Push โค้ดขึ้น GitHub branch `main`
3. Cloudflare Pages จะ deploy อัตโนมัติแบบ Static Site (ไม่ต้องใช้ Build command, Output directory: `/`)
4. ไฟล์ `_headers` จะตั้งค่า `Cache-Control` สำหรับหน้า Dashboard/Zoom และ Security Headers พื้นฐานให้โดยอัตโนมัติ

## เอกสารเพิ่มเติมในโปรเจกต์
- `MEMBER-SETUP.md` — คู่มือตั้งค่าระบบสมาชิกและกำหนด role ครู/Admin
- `ZOOM-ATTENDANCE-SETUP.md` — คู่มือตั้งค่าระบบนำเข้า Zoom CSV และการบ้าน
- `PINYIN-PRONUNCIATION-STANDARD.md` — มาตรฐานการแสดงผลและเสียงพินอิน
- `templates/README.md` — คู่มือแม่แบบบทเรียน

## กฎความปลอดภัยสำคัญ
- เปิดใช้งาน RLS ทุกตารางเสมอ
- ห้ามนำ `service_role key` หรือ Database Password ไว้ใน Frontend หรือเอกสารสาธารณะ
- ห้ามให้ผู้สมัครเลือก `role` เป็น `teacher` หรือ `admin` เอง
- ไม่ใช้ `alert()`, `confirm()`, `prompt()` ของเบราว์เซอร์ (ใช้ UI inline status / modal / toast แทน)
