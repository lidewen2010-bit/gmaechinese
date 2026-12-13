# GMAE CHINESE — ตั้งค่าระบบสมาชิก (Hybrid)

## รูปแบบที่เลือก
- บุคคลทั่วไป: เปิดดูบทเรียนและเกมทดลองได้โดยไม่สมัครสมาชิก
- สมาชิก: สมัคร/เข้าสู่ระบบเพื่อบันทึกผลการเรียนไว้กับบัญชี
- ครู: บทบาท teacher ต้องได้รับการกำหนดโดยผู้ดูแลผ่าน Supabase เท่านั้น

## ไฟล์
- `member.html` — หน้าสมัครสมาชิกและเข้าสู่ระบบ
- `supabase-config.js` — ใส่ Project URL และ anon/publishable key
- `supabase-schema.sql` — ตาราง โปรไฟล์ ความก้าวหน้า และ Row Level Security

## ขั้นตอนเปิดใช้ Supabase
1. สร้าง Project ใน Supabase และเก็บรหัสผ่านฐานข้อมูลไว้เป็นความลับ
2. เปิด SQL Editor แล้วรันเนื้อหาใน `supabase-schema.sql`
3. ไปที่ Project Settings > API คัดลอก Project URL และ anon/publishable key
4. เปิด `supabase-config.js` แล้วใส่ค่า url และ anonKey
5. ใน Supabase Authentication > URL Configuration เพิ่ม Site URL:
   `https://lidewen2010-bit.github.io`
   และ Redirect URL:
   `https://lidewen2010-bit.github.io/gmaechinese/member.html`
6. ทดสอบสมัครสมาชิกด้วยอีเมลของตนเอง แล้วตรวจว่ามีแถวใน Authentication > Users และ public.profiles

## ความปลอดภัย
- ใช้ได้เฉพาะ anon/publishable key ใน browser
- ห้ามใส่ service_role key, database password หรือ secret key ใน GitHub
- เปิด RLS ตาม SQL ที่ให้ไว้
- role เริ่มต้นเป็น student; อย่าเพิ่มตัวเลือกให้ผู้สมัครกำหนด role เอง
- ก่อนเปิดให้คนทั่วไปสมัคร ควรตั้งค่าอีเมลยืนยันและนโยบายรหัสผ่านใน Supabase Auth

## สถานะปัจจุบัน
หน้าเว็บเตรียมการเชื่อม Supabase แล้ว แต่การสมัคร/เข้าสู่ระบบจริงจะเริ่มทำงานหลังใส่ URL และ anon/publishable key และรัน SQL ใน Project ของเจ้าของเว็บไซต์
