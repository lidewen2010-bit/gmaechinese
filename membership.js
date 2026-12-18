/* BIRD CHINESE AI — one-time membership codes and expiry UI */
(function(){
 "use strict";
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const date=value=>value?new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(value)):"—";
 const monthsLabel=value=>({3:"3 เดือน",6:"6 เดือน",12:"1 ปี"}[Number(value)]||String(value||0)+" เดือน");
 const copyText=async value=>{
  try{
   if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return true;}
   const box=document.createElement("textarea");box.value=value;box.style.position="fixed";box.style.opacity="0";document.body.appendChild(box);box.select();
   const ok=document.execCommand("copy");box.remove();return ok;
  }catch{return false;}
 };
 function renderGate(root,supabase,user,access,onActivated){
  const state=access?.status||"code_required";
  const expires=access?.expires_at?date(access.expires_at):"";
  const title=state==="expired"?"สมาชิกหมดอายุแล้ว":state==="revoked"?"สมาชิกถูกระงับ":state==="verify_error"?"ตรวจสอบสิทธิ์สมาชิกไม่ได้":"เปิดใช้งานสมาชิก";
  const detail=state==="expired"
   ?"สิทธิ์การเรียนหมดอายุเมื่อ "+expires+" กรุณากรอกรหัสใหม่เพื่อเปิดใช้งานหรือต่ออายุ"
   :state==="revoked"?"สิทธิ์สมาชิกนี้ถูกระงับ กรุณาติดต่อ Admin หรือกรอกรหัสสมาชิกใหม่"
   :state==="verify_error"?"ขณะนี้ระบบตรวจสอบสมาชิกไม่พร้อม กรุณารีเฟรชหน้าอีกครั้ง หากยังพบปัญหาโปรดติดต่อ Admin"
   :"บัญชีของคุณเข้าสู่ระบบแล้ว กรุณากรอกรหัสสมาชิก 4 หลักที่ได้รับจาก Admin เพื่อเข้าเรียน";
  root.innerHTML=
   '<section class="membership-gate-wrap"><div class="membership-gate-card">'+
    '<div class="membership-gate-emblem">🐦</div><span class="membership-eyebrow">BIRD CHINESE AI · MEMBERSHIP</span>'+
    '<h1>'+title+'</h1><p class="membership-gate-copy">'+detail+'</p>'+
    '<div class="membership-gate-form-wrap"><form id="membershipRedeemForm">'+
     '<label for="membershipCodeInput">รหัสสมาชิก 4 หลัก</label>'+
     '<input id="membershipCodeInput" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="4" pattern="[0-9]{4}" placeholder="กรอกรหัส 4 หลัก" required>'+
     '<button type="submit" id="membershipRedeemButton">ยืนยันและเปิดใช้งานสมาชิก</button>'+
    '</form><div id="membershipRedeemMessage" class="membership-message" role="status" aria-live="polite"></div></div>'+
    '<div class="membership-gate-foot"><span>บัญชี: '+esc(user?.email||"")+'</span><button type="button" id="membershipSignOut">ออกจากระบบ</button></div>'+
   '</div></section>';
  const input=root.querySelector("#membershipCodeInput"),form=root.querySelector("#membershipRedeemForm"),button=root.querySelector("#membershipRedeemButton"),message=root.querySelector("#membershipRedeemMessage");
  input?.addEventListener("input",()=>{input.value=input.value.replace(/\D/g,"").slice(0,4);});
  form?.addEventListener("submit",async event=>{
   event.preventDefault();
   const code=input.value.trim();
   if(!/^\d{4}$/.test(code)){message.textContent="กรุณากรอกรหัสตัวเลขให้ครบ 4 หลัก";message.className="membership-message error";input.focus();return;}
   button.disabled=true;button.textContent="กำลังตรวจสอบรหัส…";message.textContent="";
   try{
    const {data,error}=await supabase.rpc("membership_redeem_code",{p_code:code});
    if(error)throw error;
    if(!data?.success){message.textContent=data?.message||"รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้";message.className="membership-message error";input.select();return;}
    message.textContent="เปิดใช้งานสำเร็จ กำลังเข้าสู่ห้องเรียน…";message.className="membership-message success";
    input.value="";
    await onActivated?.();
   }catch(error){
    message.textContent=error?.message||"ตรวจสอบรหัสไม่สำเร็จ กรุณาลองอีกครั้ง";message.className="membership-message error";
   }finally{
    button.disabled=false;button.textContent="ยืนยันและเปิดใช้งานสมาชิก";
   }
  });
  root.querySelector("#membershipSignOut")?.addEventListener("click",async()=>{
   const b=root.querySelector("#membershipSignOut");b.disabled=true;b.textContent="กำลังออก…";
   const {error}=await supabase.auth.signOut();
   if(error){b.disabled=false;b.textContent="ออกจากระบบ";message.textContent=error.message;message.className="membership-message error";return;}
   window.location.replace("member.html");
  });
 }
 async function mountAdmin(root,supabase,user,profile){
  if(profile?.role!=="admin"){root.innerHTML='<section class="membership-admin-denied">หน้านี้สำหรับ Admin เท่านั้น</section>';return;}
  root.innerHTML='<div class="membership-admin"><div class="membership-admin-head"><div><span class="membership-eyebrow">ADMIN · MEMBERSHIP CONTROL</span><h1>ระบบจัดการสมาชิก</h1><p>สร้างรหัส 4 หลักแบบใช้ครั้งเดียว ตรวจสอบสมาชิก และจัดการวันหมดอายุ</p></div><button type="button" class="membership-refresh" id="membershipRefresh">↻ รีเฟรช</button></div>'+
   '<div class="membership-admin-loading">กำลังโหลดข้อมูลสมาชิก…</div></div>';
  let codeRows=[],memberRows=[],profileMap=new Map(),events=[];
  const load=async()=>{
   const [codes,members,profiles,eventRows]=await Promise.all([
    supabase.from("membership_codes").select("id,code,duration_months,status,assigned_email,created_at,redeem_by,redeemed_by,redeemed_at,created_by").order("created_at",{ascending:false}).limit(500),
    supabase.from("membership_subscriptions").select("id,user_id,status,starts_at,expires_at,plan_months,source_code_id,is_legacy,updated_at").order("updated_at",{ascending:false}).limit(500),
    supabase.from("profiles").select("id,display_name,email,role,created_at").order("created_at",{ascending:true}),
    supabase.from("membership_events").select("id,user_id,event_type,duration_months,previous_expires_at,new_expires_at,created_at").order("created_at",{ascending:false}).limit(30)
   ]);
   const error=codes.error||members.error||profiles.error||eventRows.error;
   if(error)throw error;
   codeRows=codes.data||[];memberRows=members.data||[];events=eventRows.data||[];
   profileMap=new Map((profiles.data||[]).map(p=>[p.id,p]));
   draw();
  };
  const statusFor=m=>{
   if(m.status==="revoked")return {label:"ถูกระงับ",className:"revoked"};
   if(m.is_legacy&& !m.expires_at)return {label:"สมาชิกเดิม · ไม่หมดอายุ",className:"active"};
   if(m.expires_at&&new Date(m.expires_at)<=new Date())return {label:"หมดอายุ",className:"expired"};
   return {label:"ใช้งานอยู่",className:"active"};
  };
  const draw=()=>{
   const unused=codeRows.filter(x=>x.status==="unused").length,used=codeRows.filter(x=>x.status==="redeemed").length,revoked=codeRows.filter(x=>x.status==="revoked").length;
   const active=memberRows.filter(x=>statusFor(x).className==="active").length,expired=memberRows.filter(x=>statusFor(x).className==="expired").length;
   const generated=codeRows.map(x=>{
    const redeemed=profileMap.get(x.redeemed_by);
    const binding=x.status==="unused"
     ?'<form class="membership-bind-form" data-bind-code="'+esc(x.id)+'"><input type="email" data-bind-email required maxlength="254" value="'+esc(x.assigned_email||"")+'" placeholder="อีเมลผู้รับ" aria-label="อีเมลผู้รับรหัส '+esc(x.code)+'"><input type="datetime-local" data-bind-expiry aria-label="วันหมดอายุรหัส '+esc(x.code)+'"><button type="submit" class="membership-mini">ผูก/แก้อีเมล</button></form><small>'+(x.redeem_by?'หมดอายุรหัส '+esc(date(x.redeem_by)):'ไม่กำหนดวันหมดอายุรหัส')+'</small>'
     :esc(x.assigned_email||"ไม่ผูกอีเมล");
    return '<tr><td><code class="membership-code">'+esc(x.code)+'</code></td><td>'+monthsLabel(x.duration_months)+'</td><td><span class="membership-state '+esc(x.status)+'">'+({unused:"พร้อมใช้",redeemed:"ใช้แล้ว",revoked:"ยกเลิก"}[x.status]||x.status)+'</span></td><td>'+binding+'</td><td>'+esc(redeemed?.display_name||redeemed?.email||"—")+'</td><td>'+esc(date(x.created_at))+'</td><td>'+(x.status==="unused"?'<button type="button" class="membership-mini danger" data-revoke-code="'+esc(x.id)+'">ยกเลิก</button>':"—")+'</td></tr>';
   }).join("");
   const members=memberRows.map(m=>{
    const p=profileMap.get(m.user_id)||{},status=statusFor(m);
    return '<tr><td><strong>'+esc(p.display_name||"ไม่ระบุชื่อ")+'</strong><small>'+esc(p.email||"")+'</small></td><td><span class="membership-state '+status.className+'">'+status.label+'</span></td><td>'+esc(date(m.starts_at))+'</td><td>'+(m.expires_at?esc(date(m.expires_at)):"ไม่มีกำหนด")+'</td><td>'+esc(m.is_legacy?"สมาชิกเดิม":m.plan_months+" เดือน")+'</td><td><div class="membership-row-actions">'+
     (m.is_legacy&&!m.expires_at?'<span class="membership-capacity">สิทธิ์เดิม · ไม่หมดอายุ</span>':'<select aria-label="ระยะเวลาต่ออายุ" data-extension-months="'+esc(m.user_id)+'"><option value="3">3 เดือน</option><option value="6">6 เดือน</option><option value="12">1 ปี</option></select><button type="button" class="membership-mini" data-extend-user="'+esc(m.user_id)+'">ต่ออายุ</button>')+
     (m.status==="active"?'<button type="button" class="membership-mini danger" data-revoke-user="'+esc(m.user_id)+'">ระงับ</button>':"")+
    '</div></td></tr>';
   }).join("");
   const history=events.map(e=>{
    const p=profileMap.get(e.user_id)||{};
    const label={legacy_grant:"ให้สิทธิ์สมาชิกเดิม",activated:"เปิดใช้งาน",renewed:"ต่ออายุด้วยรหัส",admin_extended:"Admin ต่ออายุ",revoked:"ระงับสมาชิก"}[e.event_type]||e.event_type;
    return '<tr><td>'+esc(p.display_name||p.email||e.user_id)+'</td><td>'+esc(label)+'</td><td>'+esc(e.duration_months?monthsLabel(e.duration_months):"—")+'</td><td>'+esc(date(e.new_expires_at))+'</td><td>'+esc(date(e.created_at))+'</td></tr>';
   }).join("");
   root.innerHTML='<div class="membership-admin"><div class="membership-admin-head"><div><span class="membership-eyebrow">ADMIN · MEMBERSHIP CONTROL</span><h1>ระบบจัดการสมาชิก</h1><p>สร้างรหัส 4 หลักแบบใช้ครั้งเดียว ตรวจสอบสมาชิก และจัดการวันหมดอายุ</p></div><button type="button" class="membership-refresh" id="membershipRefresh">↻ รีเฟรช</button></div>'+
    '<div class="membership-stats"><article><small>รหัสพร้อมใช้</small><strong>'+unused+'</strong></article><article><small>รหัสใช้แล้ว</small><strong>'+used+'</strong></article><article><small>สมาชิกใช้งานอยู่</small><strong>'+active+'</strong></article><article><small>สมาชิกหมดอายุ</small><strong>'+expired+'</strong></article></div>'+
    '<section class="membership-admin-card"><div class="membership-card-title"><div><h2>สร้างรหัสสมาชิกใหม่</h2><p>ระบบสุ่มรหัส 4 หลักและป้องกันรหัสซ้ำตลอดไป</p></div><span class="membership-capacity">รหัสทั้งหมดมี 10,000 รูปแบบ</span></div>'+
     '<form id="membershipGenerateForm" class="membership-generate-form"><label>จำนวนรหัส<select id="membershipCount"><option value="1">1 รหัส</option><option value="5">5 รหัส</option><option value="10" selected>10 รหัส</option><option value="20">20 รหัส</option><option value="50">50 รหัส</option><option value="100">100 รหัส</option></select></label>'+
      '<label>อายุสมาชิก<select id="membershipDuration"><option value="3">3 เดือน</option><option value="6">6 เดือน</option><option value="12">1 ปี</option></select></label>'+
      '<label class="membership-email-field">ผูกกับอีเมล (ไม่บังคับ)<input id="membershipAssignedEmail" type="email" placeholder="student@example.com"></label>'+
      '<button type="submit" id="membershipGenerateButton">＋ สร้างรหัส</button></form>'+
      '<div id="membershipGenerated" class="membership-generated" hidden></div><div id="membershipAdminMessage" class="membership-message" role="status" aria-live="polite"></div>'+
    '</section>'+
    '<section class="membership-admin-card"><div class="membership-card-title"><div><h2>รายชื่อสมาชิก</h2><p>ประวัติการเปิดใช้และวันหมดอายุ</p></div><span class="membership-capacity">'+memberRows.length+' บัญชี</span></div>'+
     (members?'<div class="membership-table-wrap"><table><thead><tr><th>ผู้ใช้</th><th>สถานะ</th><th>เริ่มสมาชิก</th><th>หมดอายุ</th><th>ประเภท</th><th>จัดการ</th></tr></thead><tbody>'+members+'</tbody></table></div>':'<p class="membership-empty">ยังไม่มีสมาชิกในระบบ</p>')+
    '</section>'+
    '<section class="membership-admin-card"><div class="membership-card-title"><div><h2>รหัสสมาชิกทั้งหมด</h2><p>รหัสที่ใช้แล้วจะไม่สามารถนำกลับมาใช้ซ้ำได้</p></div><span class="membership-capacity">'+codeRows.length+' / 10,000 รหัส</span></div>'+
     (generated?'<div class="membership-table-wrap"><table><thead><tr><th>รหัส</th><th>อายุ</th><th>สถานะ</th><th>ผูกกับอีเมล</th><th>ผู้ใช้รหัส</th><th>วันที่สร้าง</th><th>จัดการ</th></tr></thead><tbody>'+generated+'</tbody></table></div>':'<p class="membership-empty">ยังไม่มีรหัสสมาชิก</p>')+
    '</section>'+
    '<section class="membership-admin-card"><div class="membership-card-title"><div><h2>ประวัติสมาชิก</h2><p>การเปิดใช้ ต่ออายุ และระงับสิทธิ์ล่าสุด</p></div></div>'+
     (history?'<div class="membership-table-wrap"><table><thead><tr><th>สมาชิก</th><th>รายการ</th><th>ระยะเวลา</th><th>วันหมดอายุใหม่</th><th>วันที่ทำรายการ</th></tr></thead><tbody>'+history+'</tbody></table></div>':'<p class="membership-empty">ยังไม่มีประวัติ</p>')+
    '</section></div>';
   root.querySelector("#membershipRefresh")?.addEventListener("click",()=>load().catch(showError));
   root.querySelector("#membershipGenerateForm")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const button=root.querySelector("#membershipGenerateButton"),message=root.querySelector("#membershipAdminMessage");
    button.disabled=true;button.textContent="กำลังสร้าง…";message.textContent="";
    try{
     const {data,error}=await supabase.rpc("membership_generate_codes",{
      p_count:Number(root.querySelector("#membershipCount").value),
      p_duration_months:Number(root.querySelector("#membershipDuration").value),
      p_assigned_email:root.querySelector("#membershipAssignedEmail").value.trim()||null
     });
     if(error)throw error;
     const rows=Array.isArray(data)?data:[];
     if(!rows.length)throw new Error("ระบบไม่ส่งรหัสกลับมา กรุณารีเฟรชและตรวจสอบรายการ");
     codeRows=[...rows,...codeRows];
     draw();
     const generatedMessage=root.querySelector("#membershipAdminMessage");
     const generatedBox=root.querySelector("#membershipGenerated");
     generatedBox.hidden=false;
     generatedBox.innerHTML='<div class="membership-generated-head"><strong>รหัสที่สร้างใหม่ · '+rows.length+' รหัส</strong><button type="button" class="membership-mini" id="membershipCopyAll">คัดลอกรหัสทั้งหมด</button></div><div class="membership-generated-grid">'+rows.map(x=>'<div class="membership-generated-code"><code>'+esc(x.code)+'</code><span>'+monthsLabel(x.duration_months)+'</span><button type="button" data-copy-code="'+esc(x.code)+'">คัดลอก</button></div>').join("")+'</div><p>บันทึกรหัสเหล่านี้และส่งให้ผู้เรียน รหัสแต่ละชุดใช้ได้เพียงครั้งเดียว</p>';
     generatedBox.querySelector("#membershipCopyAll")?.addEventListener("click",async()=>{const ok=await copyText(rows.map(x=>x.code).join("\n"));generatedMessage.textContent=ok?"คัดลอกรหัสทั้งหมดแล้ว":"คัดลอกไม่ได้ กรุณาเลือกคัดลอกจากรายการ";});
     generatedBox.querySelectorAll("[data-copy-code]").forEach(b=>b.addEventListener("click",async()=>{const ok=await copyText(b.dataset.copyCode);generatedMessage.textContent=ok?"คัดลอกรหัส "+b.dataset.copyCode+" แล้ว":"คัดลอกไม่ได้";}));
     generatedMessage.textContent="สร้างรหัสเรียบร้อยแล้ว";generatedMessage.className="membership-message success";
    }catch(error){const liveMessage=root.querySelector("#membershipAdminMessage");if(liveMessage){liveMessage.textContent=error?.message||"สร้างรหัสไม่สำเร็จ";liveMessage.className="membership-message error";}}
    finally{const current=root.querySelector("#membershipGenerateButton");if(current){current.disabled=false;current.textContent="＋ สร้างรหัส";}}
   });
   root.querySelectorAll("[data-bind-code]").forEach(form=>form.addEventListener("submit",async event=>{
    event.preventDefault();
    const button=form.querySelector('button[type="submit"]'),email=form.querySelector("[data-bind-email]")?.value.trim().toLowerCase(),expiry=form.querySelector("[data-bind-expiry]")?.value||"";
    const message=root.querySelector("#membershipAdminMessage");
    if(!email){showError(new Error("กรุณากรอกอีเมลผู้รับรหัส"));return;}
    button.disabled=true;button.textContent="กำลังผูกอีเมล…";
    try{
     const redeemBy=expiry?new Date(expiry).toISOString():null;
     const {data,error}=await supabase.rpc("membership_admin_assign_code",{p_code_id:form.dataset.bindCode,p_assigned_email:email,p_redeem_by:redeemBy});
     if(error)throw error;
     if(!data?.success)throw new Error(data?.message||"ผูกอีเมลไม่สำเร็จ");
     await load();
     const liveMessage=root.querySelector("#membershipAdminMessage");
     if(liveMessage){liveMessage.textContent="ผูกอีเมล "+email+" กับรหัสเรียบร้อยแล้ว";liveMessage.className="membership-message success";}
    }catch(error){showError(error);button.disabled=false;button.textContent="ผูก/แก้อีเมล";}
   }));
   root.querySelectorAll("[data-revoke-code]").forEach(button=>button.addEventListener("click",async()=>{
    button.disabled=true;
    try{const {data,error}=await supabase.rpc("membership_admin_revoke_code",{p_code_id:button.dataset.revokeCode});if(error)throw error;if(!data?.success)throw new Error(data?.message||"ยกเลิกรหัสไม่สำเร็จ");await load();}
    catch(error){showError(error);button.disabled=false;}
   }));
   root.querySelectorAll("[data-extend-user]").forEach(button=>button.addEventListener("click",async()=>{
    const id=button.dataset.extendUser,select=root.querySelector('[data-extension-months="'+CSS.escape(id)+'"]');
    button.disabled=true;
    try{const {data,error}=await supabase.rpc("membership_admin_extend",{p_user_id:id,p_duration_months:Number(select?.value||3)});if(error)throw error;if(!data?.success)throw new Error(data?.message||"ต่ออายุไม่สำเร็จ");await load();}
    catch(error){showError(error);button.disabled=false;}
   }));
   root.querySelectorAll("[data-revoke-user]").forEach(button=>button.addEventListener("click",async()=>{
    button.disabled=true;
    try{const {data,error}=await supabase.rpc("membership_admin_revoke_user",{p_user_id:button.dataset.revokeUser});if(error)throw error;if(!data?.success)throw new Error(data?.message||"ระงับสมาชิกไม่สำเร็จ");await load();}
    catch(error){showError(error);button.disabled=false;}
   }));
  };
  function showError(error){
   const message=root.querySelector("#membershipAdminMessage");
   if(message){message.textContent=error?.message||String(error);message.className="membership-message error";}
  }
  try{await load();}catch(error){root.innerHTML='<div class="membership-admin-denied">โหลดข้อมูลสมาชิกไม่สำเร็จ: '+esc(error?.message||String(error))+'</div>';}
 }
 window.BirdMembership={renderGate};
 window.BirdMembershipAdmin={mount:mountAdmin};
})();