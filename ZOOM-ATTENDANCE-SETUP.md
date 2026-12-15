# BIRD CHINESE AI — Zoom Attendance Setup

เอกสารนี้ใช้คู่กับ `zoom-attendance-schema.sql` และหน้า `dashboard.html`

## 1) ติดตั้งตารางใน Supabase

1. เปิด Supabase Project ของ BIRD CHINESE AI
2. ไปที่ **SQL Editor**
3. เปิดไฟล์ `zoom-attendance-schema.sql` จาก Repository นี้
4. คัดลอก SQL ทั้งไฟล์ไปวางใน SQL Editor แล้วกด **Run** หนึ่งครั้ง
5. ตรวจใน **Table Editor** ว่ามีตาราง:
   - `zoom_attendance_imports`
   - `zoom_attendance_records`
   - `zoom_attendance_homework`
6. ตรวจว่าตาราง `profiles` มีคอลัมน์ `email` และ role รองรับ `student`, `teacher`, `admin`

Migration นี้เพิ่มตารางใหม่และคอลัมน์อีเมลในโปรไฟล์เดิม ไม่ลบตาราง `learning_progress` และไม่เปลี่ยนคะแนนบทเรียนเดิม

## 2) กำหนดสิทธิ์ครู / ผู้ดูแล

บัญชีที่มีสิทธิ์เข้าเมนู **จัดการเวลาเรียน (Zoom Attendance)** ต้องมี `profiles.role` เป็น `teacher` หรือ `admin`

ให้ผู้ดูแลที่เชื่อถือได้เป็นผู้รันคำสั่งตัวอย่างใน SQL Editor โดยแทนอีเมลด้วยบัญชีจริง:

```sql
update public.profiles
set role = 'teacher'
where lower(email) = lower('teacher@example.com');

-- หากต้องการกำหนดผู้ดูแลระบบ:
update public.profiles
set role = 'admin'
where lower(email) = lower('admin@example.com');
```

อย่าเพิ่มตัวเลือก role ในหน้าสมัครสมาชิกสาธารณะ

## 3) รูปแบบไฟล์ Zoom

ใน Zoom ให้ดาวน์โหลด **Participant Report** เป็น CSV โดยควรมีคอลัมน์ชื่อ/อีเมล และเวลาเข้า–ออก เช่น:

- `Name` หรือ `Name (original name)`
- `User Email`
- `Join Time` / `First Join`
- `Leave Time` / `Last Leave`
- `Duration (minutes)` (สำรอง)

หากมี Join Time และ Leave Time ระบบคำนวณจากเวลาเหล่านั้น หากไม่มีเวลาเข้า–ออกที่ตรวจสอบได้ ระบบจะไม่เดาเวลาเรียนจาก Duration อย่างเดียว จึงไม่ให้ผ่านโดยไม่มีหลักฐานเวลา

## 4) เกณฑ์เวลาเรียน

- เขตเวลา: `Asia/Bangkok`
- เริ่มนับเวลาตั้งแต่ **19:00 น.**
- รวมช่วงเข้า Zoom ที่ไม่ซ้ำกัน เพื่อไม่บวกเวลาซ้อนเมื่อนักเรียนหลุดแล้วเข้าใหม่
- เวลาเรียนรวมตั้งแต่ **30 นาทีขึ้นไป** ถือว่าผ่าน
- หากเข้าก่อน 19:00 น. จะนับเฉพาะเวลาตั้งแต่ 19:00 น. เป็นต้นไป

## 5) รายงานและสิทธิ์ข้อมูล

- ครู/admin: นำเข้า Zoom, ดูรายชื่อ, ดูข้อมูลดิบ, จับคู่รายชื่อ, ดูรายงานรายบุคคล และตรวจการบ้าน
- นักเรียน: อ่านเฉพาะแถวเวลาเรียนที่มี `user_id` ตรงกับบัญชีที่ Login
- การแก้ข้อมูลดิบและสถานะการบ้านจำกัดไว้ใน RLS สำหรับครู/admin
- อีเมลใน `profiles` ใช้สำหรับจับคู่บัญชี จึงจำกัดการแก้ไขของสมาชิกไว้เฉพาะ `display_name`

## 6) หลังติดตั้ง

1. ออกจากระบบแล้ว Login ใหม่ด้วยบัญชีครู/admin
2. ตรวจว่ามีเมนู **จัดการเวลาเรียน**
3. เลือกวันที่เรียนและนำเข้าไฟล์ CSV ทดสอบ
4. ตรวจสรุปรายวัน รายชื่อผ่าน/ไม่ผ่าน/ไม่แสดงตน และรายการดิบ
5. Login ด้วยบัญชีนักเรียนเพื่อยืนยันว่าเวลาเรียนสะสมและเวลาเรียนวันนี้ปรากฏในหน้า **รายงานผลการเรียน**
