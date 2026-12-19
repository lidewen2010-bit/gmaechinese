/* BIRD CHINESE — Zoom attendance administration */
(function () {
  "use strict";
  const PASS_SECONDS = 30 * 60, ZONE = "Asia/Bangkok";
  let root = null, db = null, user = null, profile = null;
  let state = {tab:"overview",students:[],profiles:[],roster:[],profileRosterSyncCount:0,profileRosterSyncError:"",rosterFile:null,rosterPreview:[],rosterPreviewError:"",rosterBusy:false,imports:[],sessions:[],records:[],homework:[],homeworkAssignments:[],homeworkSubmissions:[],homeworkDeleteId:"",homeworkDeleteBusy:false,selectedHomeworkAssignment:"",homeworkLessonNumber:1,homeworkLessonTitle:"你好 · สวัสดี · How do you do?",homeworkInstructions:"",homeworkSampleFile:null,homeworkSamplePreviewUrl:"",homeworkSearch:"",homeworkBusy:false,homeworkMode:"check",homeworkDraft:{},homeworkHistoryStudent:"",homeworkHistoryLesson:"all",selectedDate:localDateString(),importLessonNumber:"",selectedStudent:"",homeworkTitle:"คัด 你 好",selectedFile:null,preview:[],previewFile:"",previewError:"",message:"",messageError:false,loading:false,busy:false,filterRaw:"today"};
  const $=(selector,root)=>root?.querySelector(selector)||null;
  const TABS=[["overview","ภาพรวมเข้าเรียน"],["import","นำเข้า Zoom"],["daily","สรุปรายวัน"],["individual","รายงานรายบุคคล"],["members","ประวัติผู้สมัครเรียน"],["raw","รายการดิบ"],["homework","ตรวจการส่งการบ้าน"]];
  const HOMEWORK_LESSON_TITLES={
    1:"你好 · สวัสดี · How do you do?",
    2:"你身体好吗？ · สบายดีไหม · How are you?"
  };
  // Match the exact central catalogue used by the main Lessons menu.
  function homeworkCourseLesson(n){
    const catalogue=window.BirdCourseStore?.list?.({includeDrafts:true})||[];
    return catalogue.find(row=>Number(row.lesson_number)===Number(n))||null;
  }
  function homeworkLessonTitle(n){
    const row=homeworkCourseLesson(n);
    if(row){
      const chinese=String(row.title_zh||"").trim();
      const thai=String(row.title_th||row.description||"").trim();
      const labels=[chinese,thai].filter((value,index,array)=>value&&array.indexOf(value)===index);
      if(labels.length)return labels.join(" · ");
    }
    return HOMEWORK_LESSON_TITLES[Number(n)]||"";
  }
  const homeworkLessonLabel=n=>{
    const title=homeworkLessonTitle(n);
    return "บทที่ "+Number(n)+(title?" · "+title:"");
  };

  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm=v=>String(v??"").normalize("NFKC").trim().toLocaleLowerCase("th-TH").replace(/\s+/g," ");
  function localDateString(date=new Date()){const a=new Intl.DateTimeFormat("en-CA",{timeZone:ZONE,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);const p=Object.fromEntries(a.map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
  const dateLabel=value=>{if(!value)return "—";const [y,m,d]=String(value).slice(0,10).split("-").map(Number);if(!y||!m||!d)return "—";return new Intl.DateTimeFormat("th-TH",{timeZone:ZONE,day:"numeric",month:"short",year:"numeric"}).format(new Date(Date.UTC(y,m-1,d,12)));};
  const dateTimeLabel=value=>{if(!value)return "—";const d=new Date(value);return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat("th-TH",{timeZone:ZONE,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(d);};
  const hhmm=value=>{if(!value)return "—";const d=new Date(value);return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat("th-TH",{timeZone:ZONE,hour:"2-digit",minute:"2-digit"}).format(d);};
  const durationLabel=seconds=>{const mins=Math.max(0,Math.floor(Number(seconds||0)/60)),hours=Math.floor(mins/60);return hours?hours+" ชม. "+(mins%60)+" นาที":mins+" นาที";};
  const studentName=p=>p?.display_name||p?.email||"ไม่ระบุชื่อ";
  const isStaff=()=>["teacher","admin"].includes(profile?.role);
  const isAdmin=()=>profile?.role==="admin";
  const adminOnlyMessage="เฉพาะ Admin เท่านั้นที่แก้ไขหรือนำเข้าข้อมูลได้";
  const flash=(message,error=false)=>{state.message=message;state.messageError=error;draw();};
  const cutoffUtc=date=>{const [y,m,d]=String(date).split("-").map(Number);return Date.UTC(y,m-1,d,12,0,0);};

  function parseCSV(text){
    const rows=[];let row=[],cell="",quoted=false;const source=String(text||"").replace(/^\uFEFF/,"");
    for(let i=0;i<source.length;i++){const ch=source[i];if(quoted){if(ch==='"'&&source[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quoted=false;else cell+=ch;}else if(ch==='"')quoted=true;else if(ch===","){row.push(cell);cell="";}else if(ch==="\n"){row.push(cell);rows.push(row);row=[];cell="";}else if(ch!=="\r")cell+=ch;}
    row.push(cell);if(row.some(x=>x!==""))rows.push(row);if(rows.length<2)throw new Error("ไฟล์ CSV ไม่มีแถวข้อมูล");
    const headers=rows.shift().map((x,i)=>String(x||"").replace(/^\uFEFF/,"").trim()||("column_"+(i+1)));
    return rows.filter(r=>r.some(x=>String(x||"").trim()!=="")).map(r=>{const obj={};headers.forEach((h,i)=>obj[h]=r[i]??"");return obj;});
  }
  function findHeader(headers,candidates){const items=headers.map(h=>({raw:h,n:norm(h).replace(/[_-]/g," ")})),keys=candidates.map(c=>norm(c).replace(/[_-]/g," "));for(const c of keys){const x=items.find(v=>v.n===c);if(x)return x.raw;}for(const c of keys){const x=items.find(v=>v.n.includes(c));if(x)return x.raw;}return null;}
  function parseRosterRows(rows){
    if(!rows?.length)throw new Error("ไฟล์ CSV ไม่มีข้อมูลนักเรียน");
    const headers=Object.keys(rows[0]);
    const keys={
      full_name:findHeader(headers,["ชื่อ-สกุล","ชื่อ-นามสกุล","ชื่อและนามสกุล","ชื่อผู้เรียน","ชื่อนักเรียน","full name","student name","name"]),
      nickname:findHeader(headers,["ชื่อเล่น","nickname","nick name"]),
      age:findHeader(headers,["อายุ","age"]),
      occupation:findHeader(headers,["อาชีพ","occupation","job"]),
      phone:findHeader(headers,["หมายเลขโทรศัพท์","เบอร์โทรศัพท์","เบอร์โทร","โทรศัพท์","phone number","mobile","phone"]),
      line_id:findHeader(headers,["line id","line","ไลน์ไอดี","ไลน์ id"]),
      email:findHeader(headers,["อีเมล","อีเมลติดต่อ","email address","email"]),
      address:findHeader(headers,["ที่อยู่","address"]),
      province:findHeader(headers,["จังหวัดที่พักอาศัย","จังหวัด","province","residential province"]),
      chinese_level:findHeader(headers,["ระดับความรู้ภาษาจีน","ระดับภาษาจีน","ความรู้ภาษาจีน","chinese level","chinese proficiency"]),
      learning_reason:findHeader(headers,["เหตุผลที่ต้องการเรียนภาษาจีน","เหตุผลที่เรียนภาษาจีน","เหตุผลที่ต้องการเรียน","เหตุผลในการเรียน","learning reason","reason for learning chinese"])
    };
    if(!keys.full_name)throw new Error("ไม่พบคอลัมน์ “ชื่อ-สกุล” กรุณาใช้หัวตารางตามแม่แบบ");
    const seen=new Set();
    return rows.map((raw,index)=>{
      const value=key=>String(keys[key]?raw[keys[key]]??"":"").trim().replace(/\s+/g," ");
      const full_name=value("full_name"),nickname=value("nickname"),ageRaw=value("age"),occupation=value("occupation");
      const phone=value("phone"),line_id=value("line_id"),email=value("email").toLowerCase();
      const address=value("address"),province=value("province"),chinese_level=value("chinese_level"),learning_reason=value("learning_reason");
      const age=ageRaw?Number(ageRaw):null;
      let error="";
      if(!full_name)error="ไม่มีชื่อ-สกุล";
      else if(ageRaw&&(!Number.isInteger(age)||age<1||age>120))error="อายุต้องเป็นตัวเลข 1–120";
      else if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))error="รูปแบบอีเมลไม่ถูกต้อง";
      const emailMatch=email?state.roster.find(x=>norm(x.email)===norm(email)):null;
      const phoneMatch=phone?state.roster.find(x=>norm(x.phone)===norm(phone)):null;
      const conflict=emailMatch&&phoneMatch&&emailMatch.id!==phoneMatch.id;
      const existing=conflict?null:(emailMatch||phoneMatch||null);
      const duplicateKey=email?"email:"+norm(email):phone?"phone:"+norm(phone):"name:"+[norm(full_name),norm(nickname),ageRaw].join("|");
      const duplicateInFile=seen.has(duplicateKey);
      seen.add(duplicateKey);
      return {row_number:index+2,full_name,nickname,age,occupation,phone,line_id,email,address,province,chinese_level,learning_reason,error,conflict:!!conflict,duplicateInFile,existing_id:existing?.id||null};
    });
  }
  async function previewRosterFile(file){
    state.rosterPreviewError="";
    state.rosterPreview=[];
    state.rosterFile=file||null;
    if(!file){draw();return;}
    if(!/\.csv$/i.test(file.name)){
      state.rosterPreviewError="ขณะนี้รองรับไฟล์ CSV เท่านั้น กรุณาบันทึก Excel เป็น CSV UTF-8 ก่อนนำเข้า";
      draw();return;
    }
    try{
      const rows=parseCSV(await file.text());
      state.rosterPreview=parseRosterRows(rows);
      if(!state.rosterPreview.length)throw new Error("ไม่พบรายชื่อนักเรียนในไฟล์");
    }catch(error){
      state.rosterPreview=[];
      state.rosterPreviewError=error.message||String(error);
    }
    draw();
  }
  function parseZoomTimestamp(value,fallbackDate){
    const raw=String(value??"").trim();if(!raw)return null;if(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)){const d=new Date(raw);return Number.isNaN(d.getTime())?null:d;}
    let y,m,day,h=0,mi=0,s=0,ampm=null,match;
    match=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
    if(match){y=+match[1];m=+match[2];day=+match[3];if(match[4]!==undefined){h=+match[4];mi=+match[5];s=+(match[6]||0);ampm=match[7];}}
    else{
      match=raw.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
      if(match){const months={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};m=months[match[1].slice(0,3).toLowerCase()];day=+match[2];y=+match[3];if(match[4]!==undefined){h=+match[4];mi=+match[5];s=+(match[6]||0);ampm=match[7];}}
      else{
        match=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
        if(match){const a=+match[1],b=+match[2];if(a>12){day=a;m=b;}else{m=a;day=b;}y=+match[3];if(match[4]!==undefined){h=+match[4];mi=+match[5];s=+(match[6]||0);ampm=match[7];}}
        else{match=raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);if(match&&fallbackDate){[y,m,day]=fallbackDate.split("-").map(Number);h=+match[1];mi=+match[2];s=+(match[3]||0);ampm=match[4];}else return null;}
      }
    }
    if(ampm)h=(h%12)+(ampm.toUpperCase()==="PM"?12:0);
    if(!y||!m||!day||m>12||day>31||h>23||mi>59||s>59)return null;
    const d=new Date(Date.UTC(y,m-1,day,h-7,mi,s));return Number.isNaN(d.getTime())?null:d;
  }
  function detectReportDates(rows,fallbackDate){
    if(!rows?.length)return [];
    const headers=Object.keys(rows[0]);
    const joinKey=findHeader(headers,["first join","join time","join"]);
    const leaveKey=findHeader(headers,["last leave","leave time","leave"]);
    const explicitDate=/(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/;
    const found=new Set();
    rows.forEach(raw=>{
      [joinKey,leaveKey].forEach(key=>{
        const value=String(key ? raw[key] ?? "" : "").trim();
        if(!value||!explicitDate.test(value))return;
        const parsed=parseZoomTimestamp(value,fallbackDate);
        if(parsed)found.add(localDateString(parsed));
      });
    });
    return [...found].sort();
  }
  function parseMinutes(value){
    const raw=String(value??"").trim().replace(/,/g,"");if(!raw)return null;let m=raw.match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/);
    if(m){if(m[3]!==undefined)return +m[1]*60 + +m[2] + (+m[3]/60);return +m[1]+(+m[2]/60);}
    m=raw.match(/^\s*(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours))?\s*(?:(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes))?\s*(?:(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds))?\s*$/i);
    if(m&&(m[1]||m[2]||m[3]))return (+m[1]||0)*60+(+m[2]||0)+(+m[3]||0)/60;
    const n=Number(raw);return Number.isFinite(n)&&n>=0?n:null;
  }
  function mapZoomRows(rows,date,profiles,roster){
    if(!rows.length)throw new Error("ไม่พบข้อมูลในไฟล์ CSV");
    const headers=Object.keys(rows[0]);
    const nameKey=findHeader(headers,["name (original name)","participant name","display name","name","attendee"]);
    const emailKey=findHeader(headers,["user email","email address","email","e mail"]);
    const joinKey=findHeader(headers,["first join","join time","join"]);
    const leaveKey=findHeader(headers,["last leave","leave time","leave"]);
    const durationKey=findHeader(headers,["duration (minutes)","total duration (minutes)","duration","time in meeting"]);
    if(!nameKey&&!emailKey)throw new Error("ไม่พบคอลัมน์ชื่อหรืออีเมลในรายงาน Zoom");

    const emails=new Map(),names=new Map(),rosterNames=new Map();
    (profiles||[]).forEach(p=>{
      if(p.email){
        const k=norm(p.email);
        if(!emails.has(k))emails.set(k,[]);
        emails.get(k).push(p);
      }
      if(p.display_name){
        const k=norm(p.display_name);
        if(!names.has(k))names.set(k,[]);
        names.get(k).push(p);
      }
    });
    (roster||[]).forEach(person=>{
      if(!person.full_name)return;
      const k=norm(person.full_name);
      if(!rosterNames.has(k))rosterNames.set(k,[]);
      rosterNames.get(k).push(person);
    });

    const stripZoomAlias=value=>String(value||"").replace(/\s*\([^()]*\)\s*$/,"").trim();
    const findUniqueProfile=(matches)=>matches.length===1?matches[0]:null;
    const profileForRoster=person=>{
      if(!person?.email)return null;
      return findUniqueProfile(emails.get(norm(person.email))||[]);
    };

    return rows.map((raw,i)=>{
      const name=String(raw[nameKey]||"").trim(),email=String(raw[emailKey]||"").trim();
      let student=null,method="unmatched";
      const exactEmail=email?emails.get(norm(email))||[]:[];
      if(exactEmail.length===1){
        student=exactEmail[0];
        method="email";
      }else if(name){
        const byDisplayName=names.get(norm(name))||[];
        if(byDisplayName.length===1){
          student=byDisplayName[0];
          method="name";
        }else{
          // Match Zoom's "Name (device/English alias)" to one unique roster entry,
          // then link that roster email to one authenticated profile.
          const baseName=stripZoomAlias(name);
          const rosterMatches=rosterNames.get(norm(baseName))||[];
          if(rosterMatches.length===1){
            student=profileForRoster(rosterMatches[0]);
            if(student)method="name";
          }
        }
      }

      const join=parseZoomTimestamp(joinKey?raw[joinKey]:"",date);
      let leave=parseZoomTimestamp(leaveKey?raw[leaveKey]:"",date);
      const duration=durationKey?parseMinutes(raw[durationKey]):null;
      if(join&&!leave&&duration!==null)leave=new Date(join.getTime()+duration*60000);
      let eligible=0;
      if(join&&leave&&leave>join)eligible=Math.max(0,Math.floor((leave.getTime()-Math.max(join.getTime(),cutoffUtc(date)))/1000));
      const rawDuration=duration!==null?duration:(join&&leave&&leave>join?(leave-join)/60000:null);
      return {
        row_index:i+1,
        meeting_date:date,
        user_id:student?.id||null,
        student_name:name||studentName(student),
        student_email:email||student?.email||null,
        join_at:join?.toISOString()||null,
        leave_at:leave?.toISOString()||null,
        raw_duration_minutes:rawDuration===null?null:Number(rawDuration.toFixed(2)),
        eligible_seconds:eligible,
        match_method:method,
        raw_data:raw
      };
    });
  }
  async function autoLinkExistingAttendance(records,profiles,roster){
    if(!isAdmin()||!records?.length)return records||[];
    const emails=new Map(),displayNames=new Map(),rosterNames=new Map();
    (profiles||[]).forEach(p=>{
      if(p.email){
        const key=norm(p.email);
        if(!emails.has(key))emails.set(key,[]);
        emails.get(key).push(p);
      }
      if(p.display_name){
        const key=norm(p.display_name);
        if(!displayNames.has(key))displayNames.set(key,[]);
        displayNames.get(key).push(p);
      }
    });
    (roster||[]).forEach(person=>{
      if(!person.full_name)return;
      const key=norm(person.full_name);
      if(!rosterNames.has(key))rosterNames.set(key,[]);
      rosterNames.get(key).push(person);
    });
    const unique=items=>items?.length===1?items[0]:null;
    const stripZoomAlias=value=>String(value||"").replace(/\s*\([^()]*\)\s*$/,"").trim();
    const pending=[];
    for(const row of records){
      if(row.user_id)continue;
      let account=null,method="name";
      if(row.student_email){
        account=unique(emails.get(norm(row.student_email))||[]);
        if(account)method="email";
      }
      if(!account&&row.student_name){
        account=unique(displayNames.get(norm(row.student_name))||[]);
        if(!account){
          const rosterMatches=rosterNames.get(norm(stripZoomAlias(row.student_name)))||[];
          const rosterPerson=unique(rosterMatches);
          if(rosterPerson?.email){
            account=unique(emails.get(norm(rosterPerson.email))||[]);
          }
        }
      }
      if(account)pending.push({row,account,method});
    }
    const linked=new Map();
    for(let i=0;i<pending.length;i+=20){
      const batch=pending.slice(i,i+20);
      const results=await Promise.all(batch.map(async item=>{
        const payload={
          user_id:item.account.id,
          student_email:item.row.student_email||item.account.email||null,
          match_method:item.method
        };
        const {data,error}=await db.from("zoom_attendance_records")
          .update(payload)
          .eq("id",item.row.id)
          .is("user_id",null)
          .select("id")
          .maybeSingle();
        if(error||!data)return null;
        return {id:item.row.id,...payload};
      }));
      results.filter(Boolean).forEach(item=>linked.set(item.id,item));
    }
    return records.map(row=>{
      const update=linked.get(row.id);
      return update?{...row,...update}:row;
    });
  }

  function classifyZoomIdentity(name,email,userId,identityVerified){
    if(userId || identityVerified || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email||"").trim()))return {unidentifiable:false,identityReason:""};
    const value=String(name||"").normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g,"").trim();
    const n=value.toLocaleLowerCase("en-US").replace(/\s+/g," ");
    if(!n)return {unidentifiable:true,identityReason:"ไม่ได้ระบุชื่อ"};
    if(/^[\d\s._-]+$/.test(n))return {unidentifiable:true,identityReason:"ใช้ตัวเลขหรือรหัสแทนชื่อ"};
    const hasThai=/[\u0E00-\u0E7F]/.test(value);
    const hasLatin=/[A-Za-z]/.test(value);
    if(hasThai)return {unidentifiable:false,identityReason:""};
    if(!hasLatin)return {unidentifiable:true,identityReason:"ใช้ตัวอักษรที่ไม่ใช่ภาษาไทยหรืออังกฤษ"};
    if(/^(?:user|zoom\s*user|guest|participant|attendee|anonymous|unknown|no\s*name|samsung|oppo|vivo|realme|honor|xiaomi|redmi|huawei|oneplus|apple|iphone|ipad|android|device|phone|mobile)(?:\b|[\s._-].*)$/i.test(n)){
      return {unidentifiable:true,identityReason:"ใช้ชื่อทั่วไปหรือชื่ออุปกรณ์"};
    }
    const deviceBrand=/\b(?:samsung|oppo|vivo|realme|honor|xiaomi|redmi|huawei|oneplus|motorola|poco|infinix|tecno)\b/i.test(n);
    const modelCode=/\b(?:[a-z]{1,6}[- ]?[a-z]{0,4}\d{2,}[a-z0-9-]*|\d{2,}[a-z]{1,}[a-z0-9-]*)\b/i.test(n);
    if(deviceBrand&&modelCode)return {unidentifiable:true,identityReason:"ชื่ออุปกรณ์หรือรุ่นโทรศัพท์"};
    if(/^(?:[a-z]{1,5}[-/]?\d{1,5}|[a-z]{1,5}\s+\d{1,5})$/i.test(n))return {unidentifiable:true,identityReason:"ใช้รหัสแทนชื่อ"};
    return {unidentifiable:false,identityReason:""};
  }
  function intervalOf(row){if(!row.join_at||!row.leave_at)return null;const start=new Date(row.join_at).getTime(),end=new Date(row.leave_at).getTime();if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return null;const clipped=Math.max(start,cutoffUtc(row.meeting_date));return end>clipped?[clipped,end]:null;}
  function mergedSeconds(rows){const a=rows.map(intervalOf).filter(Boolean).sort((x,y)=>x[0]-y[0]);if(!a.length)return 0;let s=a[0][0],e=a[0][1],total=0;for(let i=1;i<a.length;i++){if(a[i][0]<=e)e=Math.max(e,a[i][1]);else{total+=e-s;s=a[i][0];e=a[i][1];}}total+=e-s;return Math.max(0,Math.floor(total/1000));}
  function summarize(date){
    const rows=state.records.filter(r=>r.meeting_date===date),groups=new Map();
    rows.forEach(r=>{const identity=norm(r.student_name)||norm(r.student_email)||r.id;const k=r.user_id||"unmatched:"+String(r.import_id||"")+":"+identity;if(!groups.has(k))groups.set(k,{key:k,user_id:r.user_id||null,student_name:r.student_name,student_email:r.student_email,identity_verified:!!r.identity_verified,rows:[]});const group=groups.get(k);group.identity_verified=group.identity_verified||!!r.identity_verified;group.rows.push(r);});
    const summaries=[...groups.values()].map(g=>{const seconds=mergedSeconds(g.rows),latest=g.rows.slice().sort((a,b)=>new Date(b.leave_at||b.join_at||0)-new Date(a.leave_at||a.join_at||0))[0],identity=classifyZoomIdentity(g.student_name,g.student_email,g.user_id,g.identity_verified);return {...g,student:state.students.find(p=>p.id===g.user_id)||null,seconds,minutes:Math.floor(seconds/60),passed:seconds>=PASS_SECONDS,latest,unmatched:!g.user_id,...identity};});
    const matched=new Set(summaries.filter(x=>x.user_id).map(x=>x.user_id));
    const unidentifiable=summaries.filter(x=>x.unidentifiable);
    const identifiable=summaries.filter(x=>!x.unidentifiable);
    return {rows,summaries,passed:identifiable.filter(x=>x.passed),notPassed:identifiable.filter(x=>!x.passed),absent:state.students.filter(x=>!matched.has(x.id)),unmatched:summaries.filter(x=>x.unmatched),unidentifiable};
  }
  async function fetchAll(table,columns,orderColumn,ascending=false){
    const out=[];let from=0;while(true){const {data,error}=await db.from(table).select(columns).order(orderColumn,{ascending}).range(from,from+999);if(error)throw error;out.push(...(data||[]));if(!data||data.length<1000)break;from+=1000;if(from>=10000)break;}return out;
  }
  async function syncStudentAccountsIntoRoster(profiles,existingRoster,assignments){
    if(!isAdmin())return {roster:existingRoster,added:0,errors:[]};
    const roster=[...(existingRoster||[])];
    const knownEmails=new Set(roster.map(x=>norm(x.email)).filter(Boolean));
    const accounts=(profiles||[]).filter(x=>x.role==="student"&&String(x.email||"").trim());
    let added=0;
    const errors=[];
    for(const account of accounts){
      const email=String(account.email||"").trim();
      const key=norm(email);
      if(!key||knownEmails.has(key))continue;
      const displayName=String(account.display_name||"").trim()||email.split("@")[0]||"ผู้เรียนใหม่";
      const payload={
        full_name:displayName,
        email,
        note:"เพิ่มจากบัญชีผู้เรียนที่สมัครสมาชิก",
        created_by:user.id
      };
      const {data,error}=await db.from("zoom_attendance_student_roster")
        .insert(payload)
        .select("id,student_code,full_name,nickname,age,occupation,phone,line_id,email,address,province,chinese_level,learning_reason,note,created_by,created_at,updated_at")
        .single();
      if(error){
        errors.push(displayName+" ("+email+"): "+error.message);
        continue;
      }
      if(data){
        roster.push(data);
        knownEmails.add(key);
        added++;
        const pending=(assignments||[]).filter(a=>a.is_published!==false).map(a=>({
          assignment_id:a.id,
          roster_id:data.id,
          user_id:account.id,
          student_name:displayName,
          student_email:email,
          status:"pending",
          note:"",
          submitted_at:null,
          checked_by:user.id,
          checked_at:new Date().toISOString()
        }));
        for(let i=0;i<pending.length;i+=100){
          const {error:homeworkError}=await db.from("zoom_homework_submissions")
            .upsert(pending.slice(i,i+100),{onConflict:"assignment_id,roster_id",ignoreDuplicates:true});
          if(homeworkError)errors.push(displayName+" เพิ่มสถานะการบ้านเริ่มต้นไม่สำเร็จ: "+homeworkError.message);
        }
      }
    }
    return {roster,added,errors};
  }

  async function load(){
    state.loading=true;draw();try{
      const [students,roster,imports,records,homework,homeworkAssignments,homeworkSubmissions,sessions]=await Promise.all([
        fetchAll("profiles","id,display_name,email,role,created_at","created_at",true),
        fetchAll("zoom_attendance_student_roster","id,student_code,full_name,nickname,age,occupation,phone,line_id,email,address,province,chinese_level,learning_reason,note,created_by,created_at,updated_at","created_at",false),
        fetchAll("zoom_attendance_imports","id,meeting_date,file_name,imported_by,row_count,cutoff_time,pass_threshold_minutes,source_timezone,created_at","created_at",false),
        fetchAll("zoom_attendance_records","id,import_id,row_index,meeting_date,user_id,student_name,student_email,join_at,leave_at,raw_duration_minutes,eligible_seconds,match_method,raw_data,identity_verified,identity_verified_by,identity_verified_at,created_at","created_at",false),
        fetchAll("zoom_attendance_homework","id,meeting_date,user_id,homework_title,status,note,checked_by,checked_at","checked_at",false),
        fetchAll("zoom_homework_assignments","id,meeting_date,lesson_number,lesson_title,homework_title,instructions,sample_file_path,sample_file_name,sample_content_type,sample_file_size,is_published,created_by,created_at,updated_at","meeting_date",false),
        fetchAll("zoom_homework_submissions","id,assignment_id,roster_id,user_id,student_name,student_email,status,note,submitted_at,checked_by,checked_at","student_name",true),
        fetchAll("zoom_class_sessions","meeting_date,pass_threshold_minutes,lesson_number,updated_at","meeting_date",true)
      ]);
      state.profiles=students;state.students=students.filter(x=>x.role==="student");const syncedRoster=await syncStudentAccountsIntoRoster(students,roster,homeworkAssignments);state.roster=syncedRoster.roster;state.profileRosterSyncCount=syncedRoster.added;state.profileRosterSyncError=syncedRoster.errors.join(" · ");state.imports=imports;state.sessions=sessions;state.records=await autoLinkExistingAttendance(records,students,state.roster);state.homework=homework;state.homeworkAssignments=await Promise.all(homeworkAssignments.map(async item=>{if(!item.sample_file_path)return {...item,sample_signed_url:null};const {data,error}=await db.storage.from("homework-samples").createSignedUrl(item.sample_file_path,3600);return {...item,sample_signed_url:error?null:data?.signedUrl||null};}));state.homeworkSubmissions=syncedRoster.added?await fetchAll("zoom_homework_submissions","id,assignment_id,roster_id,user_id,student_name,student_email,status,note,submitted_at,checked_by,checked_at","student_name",true):homeworkSubmissions;if(state.imports.length&&!state.imports.some(x=>x.meeting_date===state.selectedDate)&&!state.homeworkAssignments.some(x=>x.meeting_date===state.selectedDate))state.selectedDate=state.imports[0].meeting_date;const activeAssignment=state.homeworkAssignments.find(x=>x.meeting_date===state.selectedDate&&Number(x.lesson_number)===Number(state.homeworkLessonNumber));state.selectedHomeworkAssignment=activeAssignment?.id||"";if(activeAssignment){state.homeworkTitle=activeAssignment.homework_title||state.homeworkTitle;state.homeworkInstructions=activeAssignment.instructions||"";}state.importLessonNumber=state.sessions.find(x=>x.meeting_date===state.selectedDate)?.lesson_number||"";state.homeworkDraft={};state.message="";
    }catch(error){state.message="ยังโหลดข้อมูลไม่ได้: "+(error.message||String(error))+". ตรวจว่ารัน zoom-attendance-schema.sql ใน Supabase แล้ว";state.messageError=true;}
    finally{state.loading=false;draw();}
  }
  function hasImport(date){return state.imports.some(x=>x.meeting_date===date);}
  function metric(title,value,sub,icon,action){const body='<span>'+icon+'</span><div><small>'+title+'</small><strong>'+value+'</strong><em>'+sub+'</em></div>';return action?'<button type="button" class="za-metric za-metric-action" data-za-show-list="'+action+'" aria-label="'+esc(title+" "+value+" — กดเพื่อดูรายชื่อ")+'">'+body+'</button>':'<article class="za-metric">'+body+'</article>';}
  function tabButtons(){return '<nav class="za-tabs">'+TABS.map(([id,label])=>'<button type="button" data-za-tab="'+id+'" class="'+(state.tab===id?"active":"")+'">'+label+'</button>').join("")+'</nav>';}
  function dateControl(){return '<label class="za-date-control">วันที่เรียน<input type="date" id="za-date" value="'+esc(state.selectedDate)+'"></label>';}
  function statusPill(pass){return '<span class="za-pill '+(pass?"pass":"fail")+'">'+(pass?"ผ่าน":"ไม่ผ่าน")+'</span>';}
  function drawOverview(){
    const d=summarize(state.selectedDate),imported=hasImport(state.selectedDate),pass=d.passed.length,fail=d.notPassed.length,absent=imported?(state.students.length?d.absent.length+" คน":"—"):"—",seconds=d.summaries.reduce((n,x)=>n+x.seconds,0);
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>ภาพรวมการเข้าเรียน</h2><p>เริ่มนับเวลา 19:00 น. · เรียนตั้งแต่ 30 นาทีขึ้นไปถือว่าผ่าน</p></div>'+dateControl()+'</div><div class="za-metrics">'+metric("ผู้เข้าร่วมจาก Zoom",imported?d.summaries.length+" คน":"—",imported?"รวมชื่อที่ซ้ำกันแล้ว":"ยังไม่มีรายงาน Zoom ของวันที่เลือก","♙")+metric("ผ่านเกณฑ์เวลา",pass+" คน","กดเพื่อดูรายชื่อผู้ผ่านเกณฑ์","✓","passed")+metric("เวลาไม่ถึงเกณฑ์",fail+" คน","กดเพื่อดูรายชื่อผู้ไม่ผ่าน","◷","notPassed")+metric("ไม่แสดงตน",absent,imported?(state.students.length?"รายชื่อบัญชีนักเรียนที่ไม่พบใน Zoom":"ยังไม่มีบัญชีนักเรียนในระบบ"):"รอนำเข้ารายงาน","—")+metric("ระบุตัวตนไม่ได้",d.unidentifiable.length+" คน","เลขล้วน · ชื่ออุปกรณ์ · user · ชื่ออื่นที่ตรวจสอบไม่ได้","?","unidentifiable")+metric("เวลารวมหลัง 19:00",durationLabel(seconds),"รวมช่วงเวลาใน Zoom ทุกคนแบบไม่บวกเวลาซ้ำ","⌚")+'</div></section>'+
      '<section class="za-panel"><div class="za-panel-head"><div><h2>นำเข้าล่าสุด</h2><p>ประวัติไฟล์รายงาน Zoom ที่บันทึกไว้</p></div><button class="za-primary" data-za-goto="import">นำเข้า Zoom</button></div>'+
      (state.imports.length?'<div class="za-table-wrap"><table><thead><tr><th>วันที่เรียน</th><th>ชื่อไฟล์</th><th>จำนวนแถว</th><th>นำเข้าเมื่อ</th></tr></thead><tbody>'+state.imports.slice(0,6).map(x=>'<tr><td>'+dateLabel(x.meeting_date)+'</td><td>'+esc(x.file_name)+'</td><td>'+x.row_count+'</td><td>'+dateTimeLabel(x.created_at)+'</td></tr>').join("")+'</tbody></table></div>':'<div class="za-empty">ยังไม่มีการนำเข้า Zoom</div>')+'</section>'+drawSessionLessonMap();
  }
  function sessionLessonOptions(value){
    const options=Array.from({length:20},(_,i)=>{
      const n=i+1,title=homeworkLessonTitle(n);
      return '<option value="'+n+'" '+(Number(value)===n?"selected":"")+'>'+esc("บทที่ "+n+(title?" · "+title:""))+'</option>';
    }).join("");
    return '<option value="">— ยังไม่กำหนดบทเรียน —</option>'+options;
  }
  function drawSessionLessonMap(){
    const sessions=(state.sessions||[]).slice().sort((a,b)=>String(a.meeting_date).localeCompare(String(b.meeting_date)));
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>กำหนดบทเรียนให้วันเรียน Zoom</h2><p>เลือกว่ารายงาน Zoom ของแต่ละวันเป็นบทใด เพื่อคำนวณเปอร์เซ็นต์เวลาเรียนรายบท · เริ่มนับ 19:00 น. · อย่างน้อย 30 นาที = 100%</p></div></div>'+
      (sessions.length?'<div class="za-table-wrap"><table><thead><tr><th>วันที่เรียน Zoom</th><th>บทเรียน</th><th>เกณฑ์ผ่าน</th></tr></thead><tbody>'+sessions.map(session=>'<tr><td>'+dateLabel(session.meeting_date)+'</td><td>'+(isAdmin()?'<select class="za-session-lesson-select" data-za-session-lesson="'+esc(session.meeting_date)+'">'+sessionLessonOptions(session.lesson_number)+'</select>':esc(session.lesson_number?homeworkLessonLabel(session.lesson_number):"ยังไม่กำหนด"))+'</td><td>'+(Number(session.pass_threshold_minutes)||30)+' นาที = 100%</td></tr>').join("")+'</tbody></table></div>':'<div class="za-empty">ยังไม่มีวันเรียน Zoom ที่นำเข้า</div>')+
      '<p class="za-help">บันทึกทันทีเมื่อเลือกบทเรียน · วันเรียนที่ยังไม่กำหนดบทจะรวมในภาพรวมทุกบท แต่ยังไม่ถูกนำไปคิดเปอร์เซ็นต์รายบท</p></section>';
  }
  function drawImport(){
    const rows=state.preview,matched=rows.filter(x=>x.user_id).length,unmatched=rows.length-matched;
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>นำเข้ารายงานการเข้าเรียนจาก Zoom</h2><p>รองรับ Zoom Participant Report รูปแบบ CSV</p></div></div><div class="za-rules"><div><b>19:00 น.</b><small>เริ่มนับเวลาเรียน</small></div><div><b>30 นาที</b><small>เวลาเรียนขั้นต่ำเพื่อผ่าน</small></div><div><b>Asia/Bangkok</b><small>เขตเวลาคำนวณ</small></div></div><div class="za-import-form"><label>วันที่เรียน<input type="date" id="za-import-date" value="'+esc(state.selectedDate)+'"></label><label>ไฟล์รายงาน Zoom (CSV)<input type="file" id="za-file"></label><div class="za-import-lesson-row"><label>บทเรียนที่เรียน<select id="za-import-lesson">'+sessionLessonOptions(state.importLessonNumber||state.sessions.find(x=>x.meeting_date===state.selectedDate)?.lesson_number)+'</select></label><button type="button" class="za-secondary" data-za-save-lesson-mapping>บันทึกบทเรียน</button><small>เชื่อมวันที่เรียนนี้กับรายงานผลการเรียน · เวลาเรียน Zoom</small></div><div class="za-drop-zone" data-za-drop-zone tabindex="0" role="group" aria-label="วางไฟล์ CSV ที่นี่"><strong>หรือ ลากไฟล์ CSV มาวางที่นี่</strong><small>สามารถเลือกไฟล์จากเครื่อง หรือวางไฟล์จากโฟลเดอร์ Downloads</small></div><p class="za-file-status" id="za-file-status" aria-live="polite">'+(state.selectedFile?("เลือกไฟล์แล้ว: "+esc(state.selectedFile.name)+" ("+Math.max(1,Math.round(state.selectedFile.size/1024))+" KB)"):"ยังไม่ได้เลือกไฟล์")+'</p><p class="za-help">ไฟล์ต้องเป็น CSV จาก Zoom Participant Report และควรมี Name, User Email, Join Time และ Leave Time หรือ Duration · หากได้ไฟล์ ZIP ให้แตกไฟล์ก่อน</p><button type="button" class="za-primary" data-za-preview>อ่านไฟล์และตรวจรายชื่อ</button></div>'+
      (state.previewError?'<div class="za-error">'+esc(state.previewError)+'</div>':"")+
      (rows.length?'<div class="za-preview"><div class="za-panel-head"><div><h3>ตัวอย่างก่อนบันทึก</h3><p>'+rows.length+' แถว · จับคู่ '+matched+' · ยังไม่จับคู่ '+unmatched+'</p></div><button class="za-primary" data-za-import '+(state.busy?"disabled":"")+'>บันทึกเข้าระบบ</button></div><div class="za-table-wrap"><table><thead><tr><th>ชื่อ Zoom</th><th>อีเมล</th><th>เข้า</th><th>ออก</th><th>เวลาหลัง 19:00</th><th>บัญชี</th></tr></thead><tbody>'+rows.slice(0,40).map(x=>'<tr><td>'+esc(x.student_name)+'</td><td>'+esc(x.student_email||"—")+'</td><td>'+hhmm(x.join_at)+'</td><td>'+hhmm(x.leave_at)+'</td><td>'+durationLabel(x.eligible_seconds)+'</td><td>'+(x.user_id?'<span class="za-pill pass">จับคู่ '+esc(x.match_method)+'</span>':'<span class="za-pill fail">ไม่พบ</span>')+'</td></tr>').join("")+'</tbody></table></div>'+(rows.length>40?'<p class="za-help">แสดงตัวอย่าง 40 แถวแรก แต่จะบันทึกครบทุกแถว</p>':"")+'</div>':"")+
      '</section><section class="za-panel"><h3>ขั้นตอน</h3><ol class="za-steps"><li>ส่งออก Participant Report จาก Zoom เป็น CSV</li><li>เลือกวันที่เรียนและบทเรียน จากนั้นอ่านตัวอย่างก่อนนำเข้า</li><li>ระบบตัดช่วงก่อน 19:00 น. และรวมช่วงที่ซ้ำกัน</li><li>แถวที่จับคู่ไม่ได้เก็บไว้ให้ครูตรวจในรายการดิบ</li></ol></section>';
  }
  function drawDaily(){
    const imported=hasImport(state.selectedDate),d=summarize(state.selectedDate);
    const makeRow=x=>'<tr><td>'+esc(x.student?.display_name||x.student_name)+'</td><td>'+esc(x.student?.email||x.student_email||"—")+'</td><td>'+hhmm(x.rows.map(r=>r.join_at).filter(Boolean).sort()[0])+'</td><td>'+hhmm(x.latest?.leave_at)+'</td><td>'+durationLabel(x.seconds)+'</td><td>'+statusPill(x.passed)+'</td><td>'+(x.user_id?'<span class="za-pill pass">จับคู่แล้ว</span>':'<span class="za-pill fail">ยังไม่จับคู่</span>')+'</td></tr>';
     const makeUnidentifiedRow=x=>{const key=x.rows[0]?.id||"";return '<tr><td>'+(isAdmin()?'<input class="za-identity-name" data-za-identity-name="'+esc(key)+'" value="'+esc(x.student_name||"")+'" readonly aria-label="ชื่อผู้เข้าร่วมที่ตรวจสอบแล้ว">':esc(x.student_name||"—"))+'</td><td>'+esc(x.identityReason)+'</td><td>'+hhmm(x.rows.map(r=>r.join_at).filter(Boolean).sort()[0])+'</td><td>'+hhmm(x.latest?.leave_at)+'</td><td>'+durationLabel(x.seconds)+'</td><td>'+x.rows.length+'</td><td>'+(isAdmin()?'<button type="button" class="za-link za-identity-edit" data-za-edit-identity="'+esc(key)+'">แก้ไขชื่อ</button><button type="button" class="za-primary za-identity-verify" data-za-verify-identity="'+esc(key)+'">ยืนยันชื่อและคืนเข้ากลุ่มผ่าน/ไม่ผ่าน</button>':'<span class="za-help">อ่านอย่างเดียว · รอ Admin ตรวจสอบ</span>')+'<small class="za-help">ระบบคำนวณผลตามเวลาเรียนจริง</small></td></tr>';};
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>สรุปรายวัน · '+dateLabel(state.selectedDate)+'</h2><p>แยกผู้เรียนที่ระบุชื่อได้ ผู้ไม่ผ่าน และผู้เข้าร่วมที่ไม่สามารถระบุตัวตนได้</p></div>'+dateControl()+'</div>'+
      (!imported?'<div class="za-warning">ยังไม่ได้นำเข้ารายงาน Zoom ของวันที่เลือก <button class="za-primary" data-za-goto="import">นำเข้าไฟล์</button></div>':"")+
      (imported&&!state.students.length?'<div class="za-warning">ยังไม่มีบัญชีนักเรียน (role = student) ในระบบ รายงานจะแสดงผู้เข้าร่วมจาก Zoom ตามชื่อและเวลา แต่ยังเชื่อมบัญชีหรือสรุปผู้ขาดเรียนตามทะเบียนไม่ได้</div>':"")+
      '<div class="za-summary-counts"><span>ผ่านเกณฑ์เวลา <b>'+d.passed.length+'</b></span><span>เวลาไม่ถึงเกณฑ์ <b>'+d.notPassed.length+'</b></span><span>ไม่แสดงตน <b>'+(imported?(state.students.length?d.absent.length:"—"):"—")+'</b></span><span>ระบุตัวตนไม่ได้ <b>'+d.unidentifiable.length+'</b></span></div>'+
      '<h3 id="za-passed-list">รายชื่อผู้เข้าร่วมที่ระบุชื่อได้และมีเวลาเรียนตั้งแต่ 30 นาที</h3>'+(d.passed.length?'<div class="za-table-wrap"><table><thead><tr><th>ชื่อ</th><th>อีเมล</th><th>เข้าแรก</th><th>ออกล่าสุด</th><th>เวลาเรียน</th><th>ผลเวลา</th><th>บัญชี</th></tr></thead><tbody>'+d.passed.map(makeRow).join("")+'</tbody></table></div>':'<div class="za-empty">ยังไม่มีผู้เข้าร่วมที่ผ่านเกณฑ์เวลา</div>')+
      '<h3 id="za-not-passed-list">รายชื่อผู้เข้าร่วมที่ระบุชื่อได้แต่เวลาเรียนไม่ถึง 30 นาที</h3>'+(d.notPassed.length?'<div class="za-table-wrap"><table><thead><tr><th>ชื่อ</th><th>อีเมล</th><th>เข้าแรก</th><th>ออกล่าสุด</th><th>เวลาเรียน</th><th>ผลเวลา</th><th>บัญชี</th></tr></thead><tbody>'+d.notPassed.map(makeRow).join("")+'</tbody></table></div>':'<div class="za-empty">ไม่มีรายชื่อในกลุ่มนี้</div>')+
      '<h3 id="za-unidentifiable-list">รายชื่อผู้เข้าร่วมที่ไม่สามารถระบุตัวตนได้</h3><p class="za-help">เช่น ใช้ตัวเลข ชื่ออุปกรณ์/รุ่นโทรศัพท์ หรือชื่อทั่วไปอย่าง user ระบบแยกไว้ต่างหากและไม่นับเป็นผู้เรียนผ่านหรือไม่ผ่าน</p>'+(d.unidentifiable.length?'<div class="za-table-wrap"><table><thead><tr><th>ชื่อที่แสดงใน Zoom</th><th>เหตุผลที่จัดกลุ่ม</th><th>เข้าแรก</th><th>ออกล่าสุด</th><th>เวลาใน Zoom หลัง 19:00</th><th>จำนวนแถว</th><th>แก้ไขและยืนยัน</th></tr></thead><tbody>'+d.unidentifiable.map(makeUnidentifiedRow).join("")+'</tbody></table></div>':'<div class="za-empty">ไม่มีผู้เข้าร่วมที่ถูกจัดอยู่ในกลุ่มนี้</div>')+
      '<h3>รายชื่อนักเรียนที่ไม่แสดงตน (ตรวจจากทะเบียนนักเรียน)</h3>'+(imported&&state.students.length?(d.absent.length?'<div class="za-table-wrap"><table><thead><tr><th>ชื่อผู้สมัครเรียน</th><th>อีเมล</th><th>สถานะ</th></tr></thead><tbody>'+d.absent.map(p=>'<tr><td>'+esc(studentName(p))+'</td><td>'+esc(p.email||"—")+'</td><td><span class="za-pill fail">ไม่พบใน Zoom</span></td></tr>').join("")+'</tbody></table></div>':'<div class="za-empty">ไม่มีผู้ขาดเรียน</div>'):'<div class="za-empty">'+(imported?"ยังไม่มีบัญชีนักเรียนให้ตรวจการขาดเรียน":"รอนำเข้ารายงาน")+'</div>')+'</section>';
  }
  function drawIndividual(){
    const options=state.students.map(p=>'<option value="'+p.id+'" '+(p.id===state.selectedStudent?"selected":"")+'>'+esc(studentName(p))+' · '+esc(p.email||"")+'</option>').join("");
    const person=state.students.find(p=>p.id===state.selectedStudent),rows=state.records.filter(x=>x.user_id===state.selectedStudent),dates=[...new Set(rows.map(x=>x.meeting_date))].sort((a,b)=>b.localeCompare(a));
    const summaries=dates.map(date=>{const rec=rows.filter(x=>x.meeting_date===date),seconds=mergedSeconds(rec);return {date,records:rec,seconds,passed:seconds>=PASS_SECONDS};});
    const total=summaries.reduce((n,x)=>n+x.seconds,0),passes=summaries.filter(x=>x.passed).length;
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>รายงานเวลาเรียนรายบุคคล</h2><p>ประวัติเวลาเรียนทุกวันที่นำเข้า</p></div><label class="za-student-picker">เลือกนักเรียน<select id="za-student"><option value="">เลือกนักเรียน</option>'+options+'</select></label></div>'+
      (person?'<div class="za-metrics">'+metric("ผู้เรียน",esc(studentName(person)),esc(person.email||""),"♙")+metric("วันที่มีประวัติ",summaries.length+" วัน","วันที่มีรายงาน Zoom","▦")+metric("ผ่านเกณฑ์",passes+" วัน","เวลาเรียนอย่างน้อย 30 นาที","✓")+metric("เวลาเรียนสะสม",durationLabel(total),"หลัง 19:00 น. แบบไม่ซ้ำ","⌚")+'</div>'+
      (summaries.length?'<div class="za-table-wrap"><table><thead><tr><th>วันที่</th><th>ช่วงเข้า Zoom</th><th>เวลาเรียน</th><th>ผล</th><th>แถวรายงาน</th></tr></thead><tbody>'+summaries.map(x=>'<tr><td>'+dateLabel(x.date)+'</td><td>'+x.records.map(r=>hhmm(r.join_at)+"–"+hhmm(r.leave_at)).join("<br>")+'</td><td>'+durationLabel(x.seconds)+'</td><td>'+statusPill(x.passed)+'</td><td>'+x.records.length+'</td></tr>').join("")+'</tbody></table></div>':'<div class="za-empty">ยังไม่มีประวัติ Zoom ของนักเรียนคนนี้</div>'):'<div class="za-empty">เลือกนักเรียนเพื่อดูรายงานรายบุคคล</div>')+'</section>';
  }
  function drawMembers(){
    const query=norm($("#za-member-search",root)?.value||"");
    const accounts=state.students.filter(p=>!query||norm(p.display_name).includes(query)||norm(p.email).includes(query));
    const roster=state.roster.filter(p=>!query||[p.full_name,p.nickname,p.age,p.occupation,p.phone,p.line_id,p.email,p.address,p.province,p.chinese_level,p.learning_reason].some(v=>norm(v).includes(query)));
    const preview=state.rosterPreview;
    const valid=preview.filter(x=>!x.error&&!x.conflict&&!x.duplicateInFile);
    const toUpdate=valid.filter(x=>x.existing_id).length,toInsert=valid.length-toUpdate;
    const accountRows=accounts.map(p=>{
      const records=state.records.filter(x=>x.user_id===p.id);
      const total=[...new Set(records.map(x=>x.meeting_date))].reduce((n,date)=>n+mergedSeconds(records.filter(x=>x.meeting_date===date)),0);
      return '<tr><td>'+esc(studentName(p))+'</td><td>'+esc(p.email||"—")+'</td><td>'+dateLabel(p.created_at)+'</td><td>'+durationLabel(total)+'</td><td><button class="za-link" data-za-person="'+p.id+'">ดูรายงาน ('+new Set(records.map(x=>x.meeting_date)).size+' วัน)</button></td></tr>';
    }).join("");
    const rosterRows=roster.map(p=>'<tr>'+
      '<td>'+esc(p.full_name||"—")+'</td>'+
      '<td>'+esc(p.nickname||"—")+'</td>'+
      '<td>'+esc(p.age??"—")+'</td>'+
      '<td>'+esc(p.occupation||"—")+'</td>'+
      '<td>'+esc(p.phone||"—")+'</td>'+
      '<td>'+esc(p.line_id||"—")+'</td>'+
      '<td>'+esc(p.email||"—")+'</td>'+
      '<td>'+esc(p.address||"—")+'</td>'+
      '<td>'+esc(p.province||"—")+'</td>'+
      '<td>'+esc(p.chinese_level||"—")+'</td>'+
      '<td>'+esc(p.learning_reason||"—")+'</td>'+
      '</tr>').join("");
    const previewRows=preview.slice(0,30).map(x=>'<tr>'+
      '<td>'+x.row_number+'</td>'+
      '<td>'+esc(x.full_name||"—")+'</td>'+
      '<td>'+esc(x.nickname||"—")+'</td>'+
      '<td>'+esc(x.age??"—")+'</td>'+
      '<td>'+esc(x.occupation||"—")+'</td>'+
      '<td>'+esc(x.phone||"—")+'</td>'+
      '<td>'+esc(x.line_id||"—")+'</td>'+
      '<td>'+esc(x.email||"—")+'</td>'+
      '<td>'+esc(x.address||"—")+'</td>'+
      '<td>'+esc(x.province||"—")+'</td>'+
      '<td>'+esc(x.chinese_level||"—")+'</td>'+
      '<td>'+esc(x.learning_reason||"—")+'</td>'+
      '<td>'+(x.error?'<span class="za-pill fail">'+esc(x.error)+'</span>':x.conflict?'<span class="za-pill fail">อีเมลกับโทรศัพท์ตรงคนละราย</span>':x.duplicateInFile?'<span class="za-pill fail">ข้อมูลซ้ำในไฟล์</span>':x.existing_id?'<span class="za-pill pass">อัปเดตข้อมูลเดิม</span>':'<span class="za-pill pass">เพิ่มรายชื่อใหม่</span>')+'</td>'+
      '</tr>').join("");
    const tableHead='<tr><th>ชื่อ-สกุล</th><th>ชื่อเล่น</th><th>อายุ</th><th>อาชีพ</th><th>หมายเลขโทรศัพท์</th><th>Line ID</th><th>อีเมล</th><th>ที่อยู่</th><th>จังหวัดที่พักอาศัย</th><th>ระดับความรู้ภาษาจีน</th><th>เหตุผลที่ต้องการเรียนภาษาจีน</th></tr>';
     return '<section class="za-panel"><div class="za-panel-head"><div><h2>ประวัติผู้สมัครเรียน</h2><p>บัญชี Login '+state.students.length+' คน · ทะเบียนนักเรียนที่นำเข้า '+state.roster.length+' คน</p></div><div class="za-member-actions">'+(isAdmin()?'<button type="button" class="za-primary" data-za-roster-pick>นำเข้าข้อมูลนักเรียน</button><input type="file" id="za-roster-file" accept=".csv,text/csv" hidden><button type="button" class="za-secondary" data-za-roster-template>ดาวน์โหลดแม่แบบ CSV</button>':'<span class="za-help">สิทธิ์ดูข้อมูลเท่านั้น · การจัดการทะเบียนสงวนไว้สำหรับ Admin</span>')+'<input id="za-member-search" class="za-search" placeholder="ค้นหาชื่อเล่น ชื่อ-สกุล โทรศัพท์ อีเมล หรือจังหวัด" value="'+esc(query)+'"></div></div>'+
      '<p class="za-help">หัวข้อทะเบียนและแม่แบบนำเข้าจัดตามแบบฟอร์มสมัครเรียน 11 รายการ · รองรับ CSV UTF-8</p>'+
      (isAdmin()&&state.rosterFile?'<div class="za-file-status">ไฟล์ที่เลือก: '+esc(state.rosterFile.name)+'</div>':"")+
      (isAdmin()&&state.rosterPreviewError?'<div class="za-error">'+esc(state.rosterPreviewError)+'</div>':"")+
      (isAdmin()&&preview.length?'<section class="za-roster-preview"><div class="za-panel-head"><div><h3>ตรวจสอบข้อมูลก่อนนำเข้า</h3><p>'+preview.length+' แถว · เพิ่มใหม่ '+toInsert+' · อัปเดต '+toUpdate+' · ข้าม/ตรวจสอบ '+(preview.length-valid.length)+'</p></div><button type="button" class="za-primary" data-za-roster-save '+(state.rosterBusy||!valid.length?"disabled":"")+'>บันทึกข้อมูลนักเรียน</button></div><div class="za-table-wrap"><table><thead><tr><th>แถว</th>'+tableHead+'<th>สถานะ</th></tr></thead><tbody>'+previewRows+'</tbody></table></div>'+(preview.length>30?'<p class="za-help">แสดงตัวอย่าง 30 แถวแรก ระบบตรวจสอบครบทุกแถว</p>':"")+'</section>':"")+
      '<h3>บัญชีนักเรียนในระบบ</h3><p class="za-help">รายชื่อนี้เป็นบัญชีที่สมัครเข้าสู่ระบบ BIRD CHINESE AI แล้ว</p><div class="za-table-wrap"><table><thead><tr><th>ชื่อผู้สมัคร</th><th>อีเมล</th><th>สมัครเมื่อ</th><th>เวลาเรียนสะสม</th><th>รายงานรายบุคคล</th></tr></thead><tbody>'+accountRows+'</tbody></table></div>'+(accounts.length?"":'<div class="za-empty">ไม่พบบัญชีผู้เรียนตามคำค้น</div>')+
      '<h3>ทะเบียนนักเรียนที่นำเข้า</h3><p class="za-help">เรียงหัวข้อตามข้อมูลสมัครเรียนในภาพ</p><div class="za-table-wrap za-roster-table"><table><thead>'+tableHead+'</thead><tbody>'+rosterRows+'</tbody></table></div>'+(roster.length?"":'<div class="za-empty">ยังไม่มีทะเบียนนักเรียนที่นำเข้า</div>')+'</section>';
  }
  function drawRaw(){
    const rows=state.filterRaw==="all"?state.records:state.records.filter(x=>x.meeting_date===state.selectedDate);
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>รายการดิบจาก Zoom</h2><p>เก็บข้อมูลต้นฉบับทุกแถวเพื่อสอบทาน · '+rows.length+' แถว</p></div><div class="za-inline-controls"><select id="za-raw-filter"><option value="today" '+(state.filterRaw==="today"?"selected":"")+'>วันที่เลือก</option><option value="all" '+(state.filterRaw==="all"?"selected":"")+'>ทุกวันที่นำเข้า</option></select>'+dateControl()+'</div></div><div class="za-table-wrap"><table><thead><tr><th>วันที่</th><th>ชื่อ Zoom</th><th>อีเมล</th><th>เข้า</th><th>ออก</th><th>เวลาหลัง 19:00</th><th>ข้อมูลต้นฉบับ</th><th>จับคู่ผู้เรียน</th><th>บันทึก</th></tr></thead><tbody>'+
       rows.map(r=>'<tr><td>'+dateLabel(r.meeting_date)+'</td><td>'+esc(r.student_name)+'</td><td>'+esc(r.student_email||"—")+'</td><td>'+hhmm(r.join_at)+'</td><td>'+hhmm(r.leave_at)+'</td><td>'+durationLabel(r.eligible_seconds)+'</td><td><details class="za-raw-json"><summary>ดูข้อมูลดิบ</summary><pre>'+esc(JSON.stringify(r.raw_data,null,2))+'</pre></details></td><td>'+(isAdmin()?'<select data-za-match="'+r.id+'"><option value="">ไม่จับคู่</option>'+state.students.map(p=>'<option value="'+p.id+'" '+(p.id===r.user_id?"selected":"")+'>'+esc(studentName(p))+'</option>').join("")+'</select>':esc(state.students.find(p=>p.id===r.user_id)?studentName(state.students.find(p=>p.id===r.user_id)):"ยังไม่จับคู่"))+'</td><td>'+(isAdmin()?'<button class="za-link" data-za-rematch="'+r.id+'">บันทึก</button>':'<span class="za-help">อ่านอย่างเดียว</span>')+'</td></tr>').join("")+
      '</tbody></table></div></section>';
  }
  function drawHomeworkHistory(){
    const lessonFilter=state.homeworkHistoryLesson||"all";
    const studentId=state.homeworkHistoryStudent||"";
    const lessonOptions='<option value="all" '+(lessonFilter==="all"?"selected":"")+'>ทุกบทเรียน</option>'+Array.from({length:20},(_,i)=>'<option value="'+(i+1)+'" '+(Number(lessonFilter)===i+1?"selected":"")+'>'+esc(homeworkLessonLabel(i+1))+'</option>').join("");
    const studentOptions='<option value="">ภาพรวมรายบทเรียน</option>'+state.roster.map(p=>'<option value="'+p.id+'" '+(studentId===p.id?"selected":"")+'>'+esc(p.full_name)+(p.email?' · '+esc(p.email):p.phone?' · '+esc(p.phone):'')+'</option>').join("");
    const assignmentMap=new Map(state.homeworkAssignments.map(a=>[a.id,a]));
    let body="";
    if(studentId){
      const rows=state.homeworkSubmissions.filter(x=>x.roster_id===studentId&&assignmentMap.has(x.assignment_id)).filter(x=>lessonFilter==="all"||Number(assignmentMap.get(x.assignment_id).lesson_number)===Number(lessonFilter)).sort((a,b)=>String(assignmentMap.get(b.assignment_id).meeting_date).localeCompare(String(assignmentMap.get(a.assignment_id).meeting_date)));
      body=rows.map(x=>{
        const a=assignmentMap.get(x.assignment_id);
         return '<tr><td>'+dateLabel(a.meeting_date)+'</td><td>บทที่ '+a.lesson_number+'</td><td>'+esc(a.homework_title||"การบ้าน")+'</td><td>'+(isStaff()?'<select id="za-history-status-'+x.id+'" data-za-history-status="'+x.id+'"><option value="pending" '+(x.status==="pending"?"selected":"")+' >ยังไม่ส่ง</option><option value="submitted" '+(x.status==="submitted"?"selected":"")+' >ส่งแล้ว</option></select>':(x.status==="submitted"?"ส่งแล้ว":"ยังไม่ส่ง"))+'</td><td>'+dateTimeLabel(x.checked_at)+'</td><td>'+(isStaff()?'<button type="button" class="za-link" data-za-history-save="'+x.id+'">บันทึก</button>':'<span class="za-help">อ่านอย่างเดียว</span>')+'</td></tr>';
      }).join("");
      if(!rows.length)body='<tr><td colspan="6">ไม่พบประวัติการส่งของนักเรียนและบทเรียนที่เลือก</td></tr>';
    }else{
      const rows=state.homeworkAssignments.filter(a=>lessonFilter==="all"||Number(a.lesson_number)===Number(lessonFilter)).slice().sort((a,b)=>String(b.meeting_date).localeCompare(String(a.meeting_date))||Number(b.lesson_number)-Number(a.lesson_number));
      body=rows.map(a=>{
        const submissions=state.homeworkSubmissions.filter(x=>x.assignment_id===a.id);
        const done=submissions.filter(x=>x.status==="submitted").length;
         return '<tr><td>'+dateLabel(a.meeting_date)+'</td><td>บทที่ '+a.lesson_number+'</td><td>'+esc(a.homework_title||"การบ้าน")+'</td><td>'+done+'/'+state.roster.length+' คน</td><td>'+Math.max(0,state.roster.length-done)+' คน</td><td>'+(isStaff()?'<div class="za-homework-row-actions"><button type="button" class="za-link" data-za-homework-edit="'+a.id+'">เปิดแก้ไข</button>'+(isAdmin()?'<button type="button" class="za-homework-delete" data-za-homework-delete-open="'+a.id+'">ลบ</button>':'')+'</div>':'<span class="za-help">อ่านอย่างเดียว</span>')+'</td></tr>';
      }).join("");
      if(!rows.length)body='<tr><td colspan="6">ยังไม่มีประวัติการตรวจการบ้านในบทเรียนที่เลือก</td></tr>';
    }
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>ประวัติการส่งการบ้าน</h2><p>ตรวจสอบได้ทั้งภาพรวมรายบทเรียนและประวัติรายบุคคล พร้อมแก้ไขสถานะย้อนหลัง</p></div></div>'+
       '<div class="za-homework-mode"><button type="button" class="za-secondary" data-za-homework-mode="check">ตรวจการส่งการบ้าน</button><button type="button" class="za-primary" data-za-homework-mode="history">ประวัติการส่งการบ้าน</button></div>'+
      '<div class="za-homework-history-filters"><label>เลือกบทเรียน<select id="za-hw-history-lesson">'+lessonOptions+'</select></label><label>เลือกนักเรียน<select id="za-hw-history-student">'+studentOptions+'</select></label></div>'+
      '<div class="za-table-wrap"><table><thead><tr>'+(studentId?'<th>วันที่เรียน</th><th>บทเรียน</th><th>การบ้าน</th><th>สถานะ</th><th>ตรวจล่าสุด</th><th>แก้ไข</th>':'<th>วันที่เรียน</th><th>บทเรียน</th><th>การบ้าน</th><th>ส่งแล้ว</th><th>ยังไม่ส่ง</th><th>จัดการ</th>')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
      '<p class="za-help">รายชื่อใช้รหัสประจำตัวนักเรียนในทะเบียนเดิม ไม่รวมบุคคลจากการเปรียบเทียบชื่อ จึงยังแสดงนักเรียนที่มีชื่อซ้ำเป็นคนละรายการ</p></section>';
  }
  function drawHomeworkDeleteModal(){
    const assignment=state.homeworkAssignments.find(x=>x.id===state.homeworkDeleteId);
    if(!assignment)return "";
    const submissions=state.homeworkSubmissions.filter(x=>x.assignment_id===assignment.id);
    const submitted=submissions.filter(x=>x.status==="submitted").length;
    return '<div class="za-homework-delete-backdrop">'+
      '<section class="za-homework-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="za-homework-delete-title">'+
        '<div class="za-homework-delete-icon">!</div>'+
        '<h2 id="za-homework-delete-title">ยืนยันการลบรายการการบ้าน</h2>'+
        '<p>คุณกำลังจะลบรายการต่อไปนี้</p>'+
        '<div class="za-homework-delete-details">'+
          '<div><span>วันที่เรียน</span><b>'+esc(dateLabel(assignment.meeting_date))+'</b></div>'+
          '<div><span>บทเรียน</span><b>บทที่ '+Number(assignment.lesson_number)+'</b></div>'+
          '<div><span>การบ้าน</span><b>'+esc(assignment.homework_title||"การบ้าน")+'</b></div>'+
          '<div><span>สถานะส่งการบ้าน</span><b>'+submitted+' ส่งแล้ว · '+Math.max(0,submissions.length-submitted)+' ยังไม่ส่ง</b></div>'+
        '</div>'+
        '<p class="za-homework-delete-warning">ระบบจะลบสถานะการส่งของนักเรียนทั้งหมดที่อยู่ในงานนี้ด้วย แต่จะไม่ลบรายชื่อนักเรียนหรือการบ้านรายการอื่น การลบนี้ไม่สามารถย้อนคืนได้</p>'+
        '<div class="za-homework-delete-actions">'+
          '<button type="button" class="za-secondary" data-za-homework-delete-cancel '+(state.homeworkDeleteBusy?"disabled":"")+'>ยกเลิก</button>'+
          '<button type="button" class="za-homework-delete-confirm" data-za-homework-delete-confirm '+(state.homeworkDeleteBusy?"disabled":"")+'>'+(state.homeworkDeleteBusy?"กำลังลบ…":"ยืนยันการลบ")+'</button>'+
        '</div>'+
      '</section>'+
    '</div>';
  }
  function drawHomework(){
    if(!isStaff()){state.homeworkMode="history";return drawHomeworkHistory();}
    if(state.homeworkMode==="history")return drawHomeworkHistory();
    const assignments=state.homeworkAssignments.filter(x=>x.meeting_date===state.selectedDate);
    const selected=assignments.find(x=>x.id===state.selectedHomeworkAssignment&&Number(x.lesson_number)===Number(state.homeworkLessonNumber))||assignments.find(x=>Number(x.lesson_number)===Number(state.homeworkLessonNumber))||null;
    if(selected){
      state.selectedHomeworkAssignment=selected.id;
      if(state.homeworkTitle==="คัด 你 好"||!state.homeworkTitle)state.homeworkTitle=selected.homework_title||"การบ้านบทที่ "+selected.lesson_number;
      if(!state.homeworkInstructions)state.homeworkInstructions=selected.instructions||"";
    }else{
      state.selectedHomeworkAssignment="";
    }
    const submissions=selected?state.homeworkSubmissions.filter(x=>x.assignment_id===selected.id):[];
    const byRoster=new Map(submissions.map(x=>[x.roster_id,x]));
    const search=norm(state.homeworkSearch||"");
    const visible=state.roster.filter(x=>!search||norm(x.full_name).includes(search)||norm(x.email).includes(search)||norm(x.nickname).includes(search)||norm(x.phone).includes(search));
    const isSubmitted=person=>{
      if(Object.prototype.hasOwnProperty.call(state.homeworkDraft,person.id))return !!state.homeworkDraft[person.id];
      return byRoster.get(person.id)?.status==="submitted";
    };
    const submitted=visible.filter(isSubmitted).length;
    const lessonOptions=Array.from({length:20},(_,i)=>{
      const n=i+1;
      return '<option value="'+n+'" '+(Number(state.homeworkLessonNumber)===n?"selected":"")+'>'+esc(homeworkLessonLabel(n))+'</option>';
    }).join("");
    const assignmentRows=assignments.slice().sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number)).map(a=>{
      const rows=state.homeworkSubmissions.filter(x=>x.assignment_id===a.id),done=rows.filter(x=>x.status==="submitted").length;
      return '<tr><td>'+dateLabel(a.meeting_date)+'</td><td>บทที่ '+a.lesson_number+'</td><td>'+esc(a.homework_title||"การบ้าน")+'</td><td>'+done+'/'+state.roster.length+' คน</td><td><button type="button" class="za-link" data-za-homework-open="'+a.id+'">เปิดรายการ</button></td></tr>';
    }).join("");
    const registeredEmails=new Set(state.students.map(x=>norm(x.email)).filter(Boolean));
    const studentRows=visible.map((p,i)=>{
      const checked=isSubmitted(p);
      const isRegistered=!!(p.email&&registeredEmails.has(norm(p.email)));
      const accountBadge=isRegistered?'<span class="za-account-badge">บัญชีสมาชิก</span>':'';
      return '<tr><td>'+(i+1)+'</td><td>'+esc(p.full_name)+accountBadge+'</td><td>'+esc(p.email||p.phone||"—")+'</td><td><label class="za-check-label"><input type="checkbox" data-za-homework-student="'+p.id+'" '+(checked?"checked":"")+' > ส่งแล้ว</label></td><td><span class="za-pill '+(checked?"pass":"fail")+'">'+(checked?"ส่งแล้ว":"ยังไม่ส่ง")+'</span></td></tr>';
    }).join("");
    const selectedSample=selected?.sample_signed_url
      ?(String(selected.sample_content_type||"").startsWith("image/")?'<a href="'+esc(selected.sample_signed_url)+'" target="_blank" rel="noopener"><img class="za-homework-sample-preview" src="'+esc(selected.sample_signed_url)+'" alt="ตัวอย่างการบ้าน"></a>':'<a class="za-homework-file-link" href="'+esc(selected.sample_signed_url)+'" target="_blank" rel="noopener">เปิดไฟล์ตัวอย่าง · '+esc(selected.sample_file_name||"ดาวน์โหลดเอกสาร")+' ↗</a>')
      :(selected?.sample_file_name?'<span class="za-help">มีไฟล์ตัวอย่างบันทึกไว้ แต่ยังสร้างลิงก์เปิดไฟล์ไม่ได้</span>':'<span class="za-help">ยังไม่มีไฟล์ตัวอย่างสำหรับงานนี้</span>');
    const createPreview=state.homeworkSampleFile
      ?(state.homeworkSamplePreviewUrl?'<img class="za-homework-sample-preview" src="'+esc(state.homeworkSamplePreviewUrl)+'" alt="ตัวอย่างไฟล์ที่เลือก">':'<div class="za-file-status">ไฟล์ที่เลือก: '+esc(state.homeworkSampleFile.name)+' ('+Math.max(1,Math.round(state.homeworkSampleFile.size/1024))+' KB)</div>')
      :'<span class="za-help">รองรับภาพ JPG/PNG/WEBP/GIF และเอกสาร PDF/DOC/DOCX ขนาดไม่เกิน 10 MB</span>';
    return '<section class="za-panel"><div class="za-panel-head"><div><h2>ตรวจการส่งการบ้าน</h2><p>เลือกวันที่และบทเรียน จากนั้นทำเครื่องหมายเฉพาะผู้ที่ส่งแล้ว แล้วบันทึกพร้อมกัน</p></div>'+dateControl()+'</div>'+
      '<div class="za-homework-mode"><button type="button" class="za-primary" data-za-homework-mode="check">ตรวจการส่งการบ้าน</button><button type="button" class="za-secondary" data-za-homework-mode="history">ประวัติการส่งการบ้าน</button></div>'+
      '<div class="za-homework-form"><div class="za-homework-field"><label>บทเรียน<select id="za-hw-lesson-number">'+lessonOptions+'</select></label></div>'+
      '<div class="za-homework-field"><label>ชื่อการบ้าน<input id="za-homework-title" value="'+esc(state.homeworkTitle||"การบ้านบทที่ "+state.homeworkLessonNumber)+'" placeholder="เช่น คัด 你 好"></label></div>'+
      '<div class="za-homework-field za-homework-field-wide"><label>รายละเอียด / คำสั่งการบ้าน<textarea id="za-homework-instructions" rows="2" placeholder="รายละเอียดการบ้าน (ถ้ามี)">'+esc(state.homeworkInstructions||"")+'</textarea></label></div>'+
      '<div class="za-homework-field za-homework-field-wide"><label>ไฟล์ตัวอย่าง (ถ้ามี)<input type="file" id="za-homework-sample-file" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.doc,.docx"></label>'+createPreview+selectedSample+'</div></div>'+
      '<div class="za-homework-savebar"><div><strong>รายชื่อนักเรียน '+state.roster.length+' คน</strong><small>'+(selected?'มีประวัติของวันที่และบทเรียนนี้แล้ว':'ยังไม่มีรายการเดิม ระบบจะสร้างรายการเมื่อบันทึก')+' · ทำเครื่องหมายเฉพาะผู้ที่ส่งการบ้าน</small></div><button type="button" class="za-primary" data-za-save-homework '+(state.homeworkBusy||!state.roster.length?"disabled":"")+'>'+(state.homeworkBusy?"กำลังบันทึก…":"บันทึกผลการตรวจการบ้าน")+'</button></div>'+
      '<div class="za-panel-head"><div><h3>รายชื่อนักเรียนและสถานะการส่ง</h3><p>รวมทะเบียนนักเรียนเดิมและบัญชีนักเรียนที่สมัครสมาชิกใหม่ โดยแยกบัญชีตามอีเมล</p></div><input id="za-hw-student-search" class="za-search" placeholder="ค้นหาชื่อ อีเมล หรือโทรศัพท์" value="'+esc(search)+'"></div>'+
      '<div class="za-summary-counts"><span>ส่งแล้ว <b>'+submitted+'</b></span><span>ยังไม่ส่ง <b>'+(visible.length-submitted)+'</b></span><span>แสดง <b>'+visible.length+'/'+state.roster.length+'</b> คน</span></div>'+
      '<div class="za-table-wrap"><table><thead><tr><th>ลำดับ</th><th>ชื่อ-นามสกุล</th><th>อีเมล / โทรศัพท์</th><th>ส่งการบ้าน</th><th>สถานะ</th></tr></thead><tbody>'+studentRows+'</tbody></table></div>'+
      (visible.length?"":'<div class="za-empty">ไม่พบรายชื่อตามคำค้น</div>')+
      (assignments.length?'<h3>รายการตรวจการบ้านของวันที่ '+dateLabel(state.selectedDate)+'</h3><div class="za-table-wrap"><table><thead><tr><th>วันที่เรียน</th><th>บทเรียน</th><th>การบ้าน</th><th>ส่งแล้ว</th><th>เปิดรายการ</th></tr></thead><tbody>'+assignmentRows+'</tbody></table></div>':"")+
      '</section>';
  }
  function draw(){
    if(!root)return;
    if(!isAdmin()&&state.tab==="import")state.tab="overview";
    if(!isStaff())state.homeworkMode="history";
    const visibleTabs=isAdmin()?TABS:TABS.filter(([id])=>id!=="import");
    const panel=state.tab==="overview"?drawOverview():state.tab==="import"?drawImport():state.tab==="daily"?drawDaily():state.tab==="individual"?drawIndividual():state.tab==="members"?drawMembers():state.tab==="raw"?drawRaw():drawHomework();
    root.innerHTML='<div class="za-page"><header class="za-header"><div><span>ZOOM ATTENDANCE · 学习考勤</span><h1>ระบบจัดการเวลาเรียน</h1><p>สำหรับครูและผู้ดูแลระบบ · เริ่มนับ 19:00 น. · ผ่านเมื่อเรียนอย่างน้อย 30 นาที</p></div><div class="za-header-actions"><span class="za-role">'+esc(profile?.role||"")+'</span><button class="za-secondary" data-za-reload '+(state.loading?"disabled":"")+'>↻ รีเฟรชข้อมูล</button></div></header>'+
      '<nav class="za-tabs">'+visibleTabs.map(([id,label])=>'<button type="button" data-za-tab="'+id+'" class="'+(state.tab===id?"active":"")+'">'+label+'</button>').join("")+'</nav>'+
      (state.message?'<div class="'+(state.messageError?"za-error":"za-success")+'">'+esc(state.message)+'</div>':"")+(state.loading?'<div class="za-loading">กำลังโหลดข้อมูล…</div>':panel)+(state.homeworkDeleteId?drawHomeworkDeleteModal():"")+'</div>';
    root.querySelectorAll("[data-za-tab]").forEach(b=>b.addEventListener("click",()=>{state.tab=b.dataset.zaTab;draw();}));
     root.querySelectorAll("[data-za-session-lesson]").forEach(select=>select.addEventListener("change",async e=>{
       const element=e.currentTarget,meetingDate=element.dataset.zaSessionLesson,lessonNumber=element.value?Number(element.value):null;
       element.disabled=true;
       try{
         const {data,error}=await db.from("zoom_class_sessions").update({lesson_number:lessonNumber}).eq("meeting_date",meetingDate).select("meeting_date,pass_threshold_minutes,lesson_number").maybeSingle();
         if(error)throw error;
         if(!data)throw new Error("ไม่พบวันเรียน Zoom นี้ หรือไม่มีสิทธิ์แก้ไข");
         state.sessions=state.sessions.map(session=>session.meeting_date===meetingDate?{...session,lesson_number:data.lesson_number}:session);
         state.message="บันทึกวันเรียน "+dateLabel(meetingDate)+" เป็น "+(lessonNumber?homeworkLessonLabel(lessonNumber):"ยังไม่ระบุบทเรียน")+" แล้ว";
         state.messageError=false;
       }catch(error){state.message="บันทึกบทเรียนของวัน Zoom ไม่สำเร็จ: "+(error.message||String(error));state.messageError=true;}
       draw();
     }));
    root.querySelectorAll("[data-za-goto]").forEach(b=>b.addEventListener("click",()=>{state.tab=b.dataset.zaGoto;draw();}));root.querySelectorAll("[data-za-show-list]").forEach(b=>b.addEventListener("click",()=>{state.tab="daily";draw();const target=b.dataset.zaShowList==="passed"?"#za-passed-list":b.dataset.zaShowList==="notPassed"?"#za-not-passed-list":"#za-unidentifiable-list";$(target,root)?.scrollIntoView({behavior:"smooth",block:"start"});}));
    root.querySelectorAll("#za-date").forEach(x=>x.addEventListener("change",()=>{state.selectedDate=x.value;state.selectedHomeworkAssignment="";state.homeworkDraft={};state.homeworkTitle="คัด 你 好";state.homeworkInstructions="";draw();}));
     $("#za-import-date",root)?.addEventListener("change",e=>{state.selectedDate=e.target.value;state.importLessonNumber=state.sessions.find(x=>x.meeting_date===state.selectedDate)?.lesson_number||"";state.preview=[];state.previewFile="";state.previewError="";draw();});
     $("#za-import-lesson",root)?.addEventListener("change",e=>{state.importLessonNumber=e.target.value?Number(e.target.value):"";});
     root.querySelector("[data-za-save-lesson-mapping]")?.addEventListener("click",saveImportLessonMapping);
    $("#za-reload",root)?.addEventListener("click",load);root.querySelector("[data-za-preview]")?.addEventListener("click",previewFile);root.querySelector("[data-za-import]")?.addEventListener("click",saveImport);const fileInput=$("#za-file",root),fileStatus=$("#za-file-status",root),dropZone=root.querySelector("[data-za-drop-zone]");const setSelectedFile=file=>{if(!file)return;state.selectedFile=file;state.preview=[];state.previewError="";if(fileStatus)fileStatus.textContent="เลือกไฟล์แล้ว: "+file.name+" ("+Math.max(1,Math.round(file.size/1024))+" KB)";};fileInput?.addEventListener("change",e=>setSelectedFile(e.target.files?.[0]));dropZone?.addEventListener("dragover",e=>{e.preventDefault();dropZone.classList.add("drag-over");});dropZone?.addEventListener("dragleave",()=>dropZone.classList.remove("drag-over"));dropZone?.addEventListener("drop",e=>{e.preventDefault();dropZone.classList.remove("drag-over");const file=e.dataTransfer?.files?.[0];if(file){try{const transfer=new DataTransfer();transfer.items.add(file);fileInput.files=transfer.files;}catch{}setSelectedFile(file);}});
    $("#za-student",root)?.addEventListener("change",e=>{state.selectedStudent=e.target.value;draw();});
    $("#za-member-search",root)?.addEventListener("input",e=>{const val=e.target.value,pos=e.target.selectionStart,top=window.scrollY;draw();const n=$("#za-member-search",root);if(n){n.value=val;n.focus();n.setSelectionRange(pos,pos);window.scrollTo(0,top);}});
    root.querySelector("[data-za-roster-pick]")?.addEventListener("click",()=>$("#za-roster-file",root)?.click());
    $("#za-roster-file",root)?.addEventListener("change",e=>previewRosterFile(e.target.files?.[0]));
    root.querySelector("[data-za-roster-save]")?.addEventListener("click",saveRosterImport);
    root.querySelector("[data-za-roster-template]")?.addEventListener("click",downloadRosterTemplate);

    $("#za-raw-filter",root)?.addEventListener("change",e=>{state.filterRaw=e.target.value;draw();});
    root.querySelectorAll("[data-za-person]").forEach(b=>b.addEventListener("click",()=>{state.selectedStudent=b.dataset.zaPerson;state.tab="individual";draw();}));
    root.querySelectorAll("[data-za-rematch]").forEach(b=>b.addEventListener("click",()=>rematch(b.dataset.zaRematch)));root.querySelectorAll("[data-za-edit-identity]").forEach(b=>b.addEventListener("click",()=>editIdentityName(b.dataset.zaEditIdentity,b)));root.querySelectorAll("[data-za-verify-identity]").forEach(b=>b.addEventListener("click",()=>verifyIdentity(b.dataset.zaVerifyIdentity)));
    root.querySelectorAll("[data-za-homework-mode]").forEach(b=>b.addEventListener("click",()=>{state.homeworkMode=b.dataset.zaHomeworkMode;draw();}));
    $("#za-hw-lesson-number",root)?.addEventListener("change",e=>{state.homeworkLessonNumber=Number(e.target.value);state.selectedHomeworkAssignment="";state.homeworkDraft={};state.homeworkTitle="คัด 你 好";state.homeworkInstructions="";draw();});
    $("#za-homework-title",root)?.addEventListener("input",e=>{state.homeworkTitle=e.target.value;});
    $("#za-homework-instructions",root)?.addEventListener("input",e=>{state.homeworkInstructions=e.target.value;});
    $("#za-homework-sample-file",root)?.addEventListener("change",e=>{
      const file=e.target.files?.[0]||null;
      if(state.homeworkSamplePreviewUrl)URL.revokeObjectURL(state.homeworkSamplePreviewUrl);
      state.homeworkSampleFile=file;
      state.homeworkSamplePreviewUrl=file&&file.type.startsWith("image/")?URL.createObjectURL(file):"";
      draw();
    });
    // Homework save click is handled by the delegated listener installed once in mount().
    root.querySelectorAll("[data-za-homework-student]").forEach(x=>x.addEventListener("change",()=>{
      state.homeworkDraft[x.dataset.zaHomeworkStudent]=x.checked;
      draw();
    }));
    root.querySelectorAll("[data-za-homework-open]").forEach(b=>b.addEventListener("click",()=>{
      const a=state.homeworkAssignments.find(x=>x.id===b.dataset.zaHomeworkOpen);
      if(a){state.homeworkMode="check";state.selectedDate=a.meeting_date;state.homeworkLessonNumber=Number(a.lesson_number);state.selectedHomeworkAssignment=a.id;state.homeworkTitle=a.homework_title||"การบ้านบทที่ "+a.lesson_number;state.homeworkInstructions=a.instructions||"";state.homeworkDraft={};draw();}
    }));
    $("#za-hw-student-search",root)?.addEventListener("input",e=>{state.homeworkSearch=e.target.value;const pos=e.target.selectionStart,top=window.scrollY;draw();const n=$("#za-hw-student-search",root);if(n){n.focus();n.setSelectionRange(pos,pos);window.scrollTo(0,top);}});
    $("#za-hw-history-lesson",root)?.addEventListener("change",e=>{state.homeworkHistoryLesson=e.target.value;draw();});
    $("#za-hw-history-student",root)?.addEventListener("change",e=>{state.homeworkHistoryStudent=e.target.value;draw();});
    root.querySelectorAll("[data-za-history-save]").forEach(b=>b.addEventListener("click",()=>updateHomeworkHistorySubmission(b.dataset.zaHistorySave)));
    root.querySelectorAll("[data-za-homework-edit]").forEach(b=>b.addEventListener("click",()=>{
      const a=state.homeworkAssignments.find(x=>x.id===b.dataset.zaHomeworkEdit);
      if(a){state.homeworkMode="check";state.selectedDate=a.meeting_date;state.homeworkLessonNumber=Number(a.lesson_number);state.selectedHomeworkAssignment=a.id;state.homeworkTitle=a.homework_title||"การบ้านบทที่ "+a.lesson_number;state.homeworkInstructions=a.instructions||"";state.homeworkDraft={};draw();}
    }));
    root.querySelectorAll("[data-za-homework-delete-open]").forEach(b=>b.addEventListener("click",()=>{
      if(!isStaff())return;
      state.homeworkDeleteId=b.dataset.zaHomeworkDeleteOpen;
      state.message="";
      state.messageError=false;
      draw();
    }));
    root.querySelector("[data-za-homework-delete-cancel]")?.addEventListener("click",()=>{
      if(state.homeworkDeleteBusy)return;
      state.homeworkDeleteId="";
      draw();
    });
    root.querySelector("[data-za-homework-delete-confirm]")?.addEventListener("click",deleteHomeworkAssignment);

  }
  function downloadRosterTemplate(){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    const content="\uFEFFชื่อ-สกุล,ชื่อเล่น,อายุ,อาชีพ,หมายเลขโทรศัพท์,Line ID,อีเมล,ที่อยู่,จังหวัดที่พักอาศัย,ระดับความรู้ภาษาจีน,เหตุผลที่ต้องการเรียนภาษาจีน\r\nสมชาย ใจดี,สมชาย,43,ครู,0812345678,somchai.line,somchai@example.com,อำเภอเมือง,กรุงเทพมหานคร,มีพื้นฐานเล็กน้อย,ใช้สื่อสาร\r\n";
    const blob=new Blob([content],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="BIRD-CHINESE-Student-Template.csv";
    document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  }
  async function saveRosterImport(){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    if(!state.rosterPreview.length||state.rosterBusy)return;
    const rows=state.rosterPreview.filter(x=>!x.error&&!x.conflict&&!x.duplicateInFile);
    if(!rows.length){flash("ไม่มีแถวข้อมูลที่พร้อมนำเข้า",true);return;}
    state.rosterBusy=true;draw();
    let inserted=0,updated=0,failed=0;
    const errors=[];
    try{
      for(const item of rows){
        const existing=item.existing_id?state.roster.find(x=>x.id===item.existing_id):null;
        const payload={
          full_name:item.full_name,
          nickname:item.nickname||existing?.nickname||null,
          age:item.age??existing?.age??null,
          occupation:item.occupation||existing?.occupation||null,
          phone:item.phone||existing?.phone||null,
          line_id:item.line_id||existing?.line_id||null,
          email:item.email||existing?.email||null,
          address:item.address||existing?.address||null,
          province:item.province||existing?.province||null,
          chinese_level:item.chinese_level||existing?.chinese_level||null,
          learning_reason:item.learning_reason||existing?.learning_reason||null,
          note:existing?.note||"",
          student_code:existing?.student_code||null,
          updated_at:new Date().toISOString()
        };
        let result;
        if(existing){
          result=await db.from("zoom_attendance_student_roster").update(payload).eq("id",existing.id).select("id").maybeSingle();
          if(!result.error&&result.data)updated++;
          else{failed++;errors.push(item.full_name+": "+(result.error?.message||"ไม่พบรายการเดิม"));}
        }else{
          result=await db.from("zoom_attendance_student_roster").insert({...payload,created_by:user.id}).select("id").single();
          if(!result.error&&result.data)inserted++;
          else{failed++;errors.push(item.full_name+": "+(result.error?.message||"บันทึกไม่สำเร็จ"));}
        }
      }
      const skipped=state.rosterPreview.length-rows.length;
      state.rosterPreview=[];state.rosterFile=null;state.rosterPreviewError="";
      await load();
      state.message="นำเข้าทะเบียนนักเรียนเสร็จแล้ว · เพิ่มใหม่ "+inserted+" คน · อัปเดต "+updated+" คน · ข้าม "+skipped+" แถว · ผิดพลาด "+failed+" คน";
      if(errors.length)state.message+=" · "+errors.slice(0,2).join(" / ");
      state.messageError=failed>0;
    }catch(error){
      state.message="นำเข้าทะเบียนนักเรียนไม่สำเร็จ: "+(error.message||String(error));
      state.messageError=true;
    }
    state.rosterBusy=false;
    state.tab="members";
    draw();
  }
  async function persistImportLessonMapping(date=state.selectedDate,lessonNumber=state.importLessonNumber){
    if(!isAdmin())throw new Error(adminOnlyMessage);
    const n=Number(lessonNumber);
    if(!date)throw new Error("กรุณาเลือกวันที่เรียน");
    if(!Number.isInteger(n)||n<1||n>20)throw new Error("กรุณาเลือกบทเรียนที่ 1–20");
    const {data,error}=await db.from("zoom_class_sessions").upsert({meeting_date:date,lesson_number:n,pass_threshold_minutes:30,updated_at:new Date().toISOString()},{onConflict:"meeting_date"}).select("meeting_date,pass_threshold_minutes,lesson_number,updated_at").single();
    if(error)throw error;
    state.sessions=[...(state.sessions||[]).filter(x=>x.meeting_date!==date),data].sort((a,b)=>String(a.meeting_date).localeCompare(String(b.meeting_date)));
    state.selectedDate=date;state.importLessonNumber=n;
    return data;
  }
  async function saveImportLessonMapping(){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    const date=$("#za-import-date",root)?.value||state.selectedDate;
    const lessonNumber=$("#za-import-lesson",root)?.value||state.importLessonNumber;
    try{await persistImportLessonMapping(date,lessonNumber);state.message="บันทึก "+dateLabel(date)+" เป็น "+homeworkLessonLabel(Number(lessonNumber))+" แล้ว · เชื่อมกับรายงานผลการเรียนเวลาเรียน Zoom";state.messageError=false;}
    catch(error){state.message="บันทึกบทเรียนไม่สำเร็จ: "+(error.message||String(error));state.messageError=true;}
    draw();
  }

  async function previewFile(){
    state.previewError="";const file=state.selectedFile||$("#za-file",root)?.files?.[0];let date=$("#za-import-date",root)?.value||state.selectedDate;const chosenLesson=$("#za-import-lesson",root)?.value||state.importLessonNumber;
    if(!file){state.previewError="กรุณาเลือกไฟล์ CSV จาก Zoom";draw();return;}if(!date){state.previewError="กรุณาเลือกวันที่เรียน";draw();return;}if(!Number.isInteger(Number(chosenLesson))||Number(chosenLesson)<1||Number(chosenLesson)>20){state.previewError="กรุณาเลือกบทเรียนที่เรียนก่อนอ่านไฟล์";draw();return;}state.importLessonNumber=Number(chosenLesson);if(!/\.csv$/i.test(file.name)){state.previewError="ขณะนี้รองรับ CSV เท่านั้น กรุณาส่งออก Participant Report จาก Zoom เป็น CSV";draw();return;}
    try{
      const rows=parseCSV(await file.text()),detectedDates=detectReportDates(rows,date);
      if(detectedDates.length>1)throw new Error("ไฟล์นี้มีข้อมูลมากกว่าหนึ่งวันที่ ("+detectedDates.map(dateLabel).join(", ")+") กรุณาแยกไฟล์ตามวันที่เรียนก่อนนำเข้า");
      if(detectedDates.length===1&&detectedDates[0]!==date){date=detectedDates[0];state.selectedDate=date;const mappedSession=state.sessions.find(x=>x.meeting_date===date);if(mappedSession?.lesson_number)state.importLessonNumber=mappedSession.lesson_number;state.message="ตรวจพบวันที่จริงจากเวลาในไฟล์ Zoom ระบบปรับวันที่เรียนเป็น "+dateLabel(date)+" ให้อัตโนมัติ";state.messageError=false;}
      state.preview=mapZoomRows(rows,date,state.profiles,state.roster);state.previewFile=file.name;state.selectedDate=date;draw();
    }
    catch(error){state.preview=[];state.previewError=error.message||String(error);draw();}
  }
  async function saveImport(){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    if(!state.preview.length||state.busy)return;if(!Number.isInteger(Number(state.importLessonNumber))||Number(state.importLessonNumber)<1||Number(state.importLessonNumber)>20){state.message="กรุณาเลือกบทเรียนก่อนบันทึกรายงาน Zoom";state.messageError=true;draw();return;}state.busy=true;draw();let batchId=null;const count=state.preview.length;
    try{
      const {data:batch,error}=await db.from("zoom_attendance_imports").insert({meeting_date:state.selectedDate,file_name:state.previewFile,imported_by:user.id,row_count:count,cutoff_time:"19:00:00",pass_threshold_minutes:30,source_timezone:ZONE}).select("id").single();
      if(error)throw error;batchId=batch.id;
      for(let i=0;i<count;i+=300){const {error:e}=await db.from("zoom_attendance_records").insert(state.preview.slice(i,i+300).map(r=>({...r,import_id:batchId})));if(e)throw e;}
       await persistImportLessonMapping(state.selectedDate,state.importLessonNumber);
      state.preview=[];state.previewFile="";state.selectedFile=null;state.tab="daily";await load();state.message="นำเข้ารายงาน Zoom สำเร็จ "+count+" แถว";state.messageError=false;draw();
    }catch(error){if(batchId)try{await db.from("zoom_attendance_imports").delete().eq("id",batchId);}catch{}state.message="นำเข้าไม่สำเร็จ: "+(error.message||String(error));state.messageError=true;state.loading=false;draw();}
    finally{state.busy=false;}
  }
  function editIdentityName(recordId,button){
    if(!isAdmin())return;
    const input=root.querySelector('[data-za-identity-name="'+CSS.escape(recordId)+'"]');
    if(!input)return;
    input.readOnly=false;
    input.focus();
    input.select();
    button.disabled=true;
    button.textContent="กำลังแก้ไขชื่อ";
  }
  async function verifyIdentity(recordId){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    const record=state.records.find(x=>x.id===recordId);
    if(!record){flash("ไม่พบรายการที่ต้องการแก้ไข กรุณารีเฟรชข้อมูล",true);return;}
    const input=root.querySelector('[data-za-identity-name="'+CSS.escape(recordId)+'"]');
    const correctedName=String(input?.value||"").trim();
    if(!correctedName){flash("กรุณากรอกชื่อผู้เรียนที่ตรวจสอบได้ก่อนยืนยัน",true);return;}
    const related=state.records.filter(x=>x.import_id===record.import_id&&x.meeting_date===record.meeting_date&&norm(x.student_name)===norm(record.student_name));
    const ids=related.map(x=>x.id);
    if(!ids.length){flash("ไม่พบแถวข้อมูล Zoom ที่เกี่ยวข้อง",true);return;}
    const verifiedAt=new Date().toISOString();
    const {data,error}=await db.from("zoom_attendance_records").update({
      student_name:correctedName,
      identity_verified:true,
      identity_verified_by:user.id,
      identity_verified_at:verifiedAt
    }).in("id",ids).select("id");
    if(error){flash("บันทึกชื่อและยืนยันตัวตนไม่สำเร็จ: "+error.message,true);return;}
    if(!data||data.length!==ids.length){flash("บันทึกได้ไม่ครบทุกแถว กรุณารีเฟรชและตรวจสิทธิ์ครู/admin",true);return;}
    const idSet=new Set(ids);
    state.records=state.records.map(x=>idSet.has(x.id)?{...x,student_name:correctedName,identity_verified:true,identity_verified_by:user.id,identity_verified_at:verifiedAt}:x);
    const seconds=mergedSeconds(related),passed=seconds>=PASS_SECONDS;
    state.tab="daily";
    state.message="ยืนยันชื่อ “"+correctedName+"” แล้ว และนำกลับเข้ากลุ่ม "+(passed?"ผ่านเกณฑ์":"ไม่ผ่านเกณฑ์")+" ("+durationLabel(seconds)+")";
    state.messageError=false;
    draw();
    const target=passed?"#za-passed-list":"#za-not-passed-list";
    $(target,root)?.scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function rematch(id){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    const select=root.querySelector('[data-za-match="'+CSS.escape(id)+'"]'),uid=select?.value||null,record=state.records.find(x=>x.id===id);if(!record)return;
    const person=state.students.find(x=>x.id===uid);
    const {error}=await db.from("zoom_attendance_records").update({user_id:uid,match_method:uid?"manual":"unmatched",student_email:person?.email||record.student_email}).eq("id",id);
    if(error){flash("จับคู่ไม่สำเร็จ: "+error.message,true);return;}
    await load();state.tab="raw";state.message="บันทึกการจับคู่รายชื่อแล้ว";draw();
  }
  async function saveLessonHomework(){
    if(!isStaff()){flash(adminOnlyMessage,true);return;}
    if(state.homeworkBusy)return;

    // Date input.value is ISO YYYY-MM-DD even when the browser displays a localized date.
    const dateInputValue=$("#za-date",root)?.value||"";
    const meetingDate=dateInputValue||state.selectedDate||"";
    const lessonNumber=Number($("#za-hw-lesson-number",root)?.value||state.homeworkLessonNumber);
    const homeworkTitle=String($("#za-homework-title",root)?.value||state.homeworkTitle||"").trim()||"การบ้านบทที่ "+lessonNumber;
    const instructions=String($("#za-homework-instructions",root)?.value||state.homeworkInstructions||"").trim();
    const file=state.homeworkSampleFile;

    if(!meetingDate){flash("กรุณาเลือกวันที่เรียนก่อนบันทึก",true);return;}
    const parsedMeetingDate=new Date(meetingDate+"T00:00:00.000Z");
    if(!Number.isFinite(parsedMeetingDate.getTime())||parsedMeetingDate.toISOString().slice(0,10)!==meetingDate){
      flash("วันที่เรียนไม่ถูกต้อง กรุณาเลือกวันที่ใหม่",true);
      return;
    }
    if(!Number.isInteger(lessonNumber)||lessonNumber<1||lessonNumber>20){flash("กรุณาเลือกบทเรียนที่ 1–20",true);return;}
    if(!state.roster.length){flash("ไม่พบรายชื่อนักเรียนในทะเบียนเดิม",true);return;}
    if(file){
      const allowed=["image/jpeg","image/png","image/webp","image/gif","application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
      if(file.size>10*1024*1024){flash("ไฟล์ตัวอย่างต้องมีขนาดไม่เกิน 10 MB",true);return;}
      if(!allowed.includes(file.type)){flash("รองรับเฉพาะไฟล์ภาพ JPG/PNG/WEBP/GIF และเอกสาร PDF/DOC/DOCX",true);return;}
    }

    state.homeworkBusy=true;
    state.message="กำลังบันทึกผลตรวจการบ้าน…";
    state.messageError=false;
    draw();

    let assignmentId=null;
    let sampleFileWarning="";
    try{
      const assignment=state.homeworkAssignments.find(x=>x.meeting_date===meetingDate&&Number(x.lesson_number)===lessonNumber)||null;
      const assignmentPayload={
        meeting_date:meetingDate,
        lesson_number:lessonNumber,
        lesson_title:homeworkLessonTitle(lessonNumber)||"บทที่ "+lessonNumber,
        homework_title:homeworkTitle,
        instructions,
        is_published:true,
        updated_at:new Date().toISOString()
      };

      if(assignment){
        assignmentId=assignment.id;
        const {error}=await db.from("zoom_homework_assignments").update(assignmentPayload).eq("id",assignmentId);
        if(error)throw new Error("อัปเดตหัวข้องานไม่สำเร็จ: "+error.message);
      }else{
        const {data,error}=await db.from("zoom_homework_assignments").insert({...assignmentPayload,created_by:user.id}).select("id").single();
        if(error){
          if(error.code==="23505"){
            const retry=await db.from("zoom_homework_assignments").select("id").eq("meeting_date",meetingDate).eq("lesson_number",lessonNumber).maybeSingle();
            if(retry.error||!retry.data?.id)throw new Error("พบรายการวันที่และบทเรียนซ้ำ แต่เปิดรายการเดิมไม่สำเร็จ: "+(retry.error?.message||error.message));
            assignmentId=retry.data.id;
            const update=await db.from("zoom_homework_assignments").update(assignmentPayload).eq("id",assignmentId);
            if(update.error)throw new Error("อัปเดตรายการเดิมไม่สำเร็จ: "+update.error.message);
          }else{
            throw new Error("สร้างหัวข้องานไม่สำเร็จ: "+error.message);
          }
        }else assignmentId=data.id;
      }

      // Persist every roster student first. File uploads must never block saving the checklist.
      const profileByEmail=new Map(state.students.filter(x=>x.email).map(x=>[norm(x.email),x]));
      const previousByRoster=new Map(state.homeworkSubmissions.filter(x=>x.assignment_id===assignmentId).map(x=>[x.roster_id,x]));
      const now=new Date().toISOString();
      const submissionRows=state.roster.map(person=>{
        const previous=previousByRoster.get(person.id);
        const submitted=Object.prototype.hasOwnProperty.call(state.homeworkDraft,person.id)
          ?!!state.homeworkDraft[person.id]
          :previous?.status==="submitted";
        return {
          assignment_id:assignmentId,
          roster_id:person.id,
          user_id:previous?.user_id||(person.email?profileByEmail.get(norm(person.email))?.id||null:null),
          student_name:person.full_name,
          student_email:person.email||null,
          status:submitted?"submitted":"pending",
          note:previous?.note||"",
          submitted_at:submitted?(previous?.status==="submitted"&&previous?.submitted_at?previous.submitted_at:now):null,
          checked_by:user.id,
          checked_at:now
        };
      });

      let savedCount=0;
      for(let i=0;i<submissionRows.length;i+=100){
        const batch=submissionRows.slice(i,i+100);
        const {data,error}=await db.from("zoom_homework_submissions")
          .upsert(batch,{onConflict:"assignment_id,roster_id"})
          .select("id,roster_id");
        if(error)throw new Error("บันทึกผลรายชื่อนักเรียนไม่สำเร็จ: "+error.message);
        savedCount+=(data||[]).length;
        if((data||[]).length!==batch.length){
          throw new Error("ฐานข้อมูลตอบกลับว่าบันทึกได้ "+(data||[]).length+" จาก "+batch.length+" รายการในชุดนี้");
        }
      }

      // Read the rows back from Supabase and verify all 124 roster IDs exist exactly once.
      const {data:verifiedRows,error:verifyError}=await db.from("zoom_homework_submissions")
        .select("id,roster_id,status")
        .eq("assignment_id",assignmentId);
      if(verifyError)throw new Error("บันทึกแล้วแต่ตรวจอ่านกลับไม่สำเร็จ: "+verifyError.message);
      const verifiedIds=new Set((verifiedRows||[]).map(x=>x.roster_id));
      const missing=state.roster.filter(x=>!verifiedIds.has(x.id));
      if(verifiedIds.size!==state.roster.length||missing.length){
        throw new Error("ตรวจสอบหลังบันทึกพบข้อมูลไม่ครบ: มี "+verifiedIds.size+" จาก "+state.roster.length+" คน");
      }
      savedCount=verifiedIds.size;

      // Upload the optional sample file only after the student statuses are safely stored.
      if(file){
        const extensionByType={
          "image/jpeg":"jpg",
          "image/png":"png",
          "image/webp":"webp",
          "image/gif":"gif",
          "application/pdf":"pdf",
          "application/msword":"doc",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx"
        };
        const fileDot=file.name.lastIndexOf(".");
        const originalExtension=fileDot>=0?file.name.slice(fileDot+1).toLowerCase():"";
        const safeExtension=extensionByType[file.type]||(["jpg","jpeg","png","webp","gif","pdf","doc","docx"].includes(originalExtension)?originalExtension:"bin");
        const randomSuffix=window.crypto?.randomUUID?.()||Math.random().toString(36).slice(2,12);
        const filePath=meetingDate+"/lesson-"+String(lessonNumber).padStart(2,"0")+"/"+assignmentId+"/sample-"+Date.now()+"-"+randomSuffix+"."+safeExtension;
        let uploaded=false;
        try{
          const {error:uploadError}=await db.storage.from("homework-samples").upload(filePath,file,{cacheControl:"3600",upsert:false,contentType:file.type});
          if(uploadError)throw uploadError;
          uploaded=true;
          const {error:updateFileError}=await db.from("zoom_homework_assignments").update({
            sample_file_path:filePath,
            sample_file_name:file.name,
            sample_content_type:file.type||null,
            sample_file_size:file.size,
            updated_at:new Date().toISOString()
          }).eq("id",assignmentId);
          if(updateFileError)throw updateFileError;
        }catch(fileError){
          if(uploaded){try{await db.storage.from("homework-samples").remove([filePath]);}catch{}}
          sampleFileWarning="ผลตรวจนักเรียนบันทึกครบแล้ว แต่ไฟล์ตัวอย่างอัปโหลดไม่สำเร็จ: "+(fileError.message||String(fileError));
        }
      }

      state.selectedHomeworkAssignment=assignmentId;
      state.selectedDate=meetingDate;
      state.homeworkLessonNumber=lessonNumber;
      state.homeworkTitle=homeworkTitle;
      state.homeworkInstructions=instructions;
      state.homeworkSampleFile=null;
      if(state.homeworkSamplePreviewUrl)URL.revokeObjectURL(state.homeworkSamplePreviewUrl);
      state.homeworkSamplePreviewUrl="";
      state.homeworkDraft={};
      await load();
      state.selectedHomeworkAssignment=assignmentId;
      state.selectedDate=meetingDate;
      state.homeworkLessonNumber=lessonNumber;
      state.homeworkMode="check";
      state.tab="homework";
      state.message="บันทึกและตรวจอ่านข้อมูลกลับจากฐานข้อมูลสำเร็จ "+savedCount+" คน · บทที่ "+lessonNumber+" · "+dateLabel(meetingDate)+(sampleFileWarning?" · "+sampleFileWarning:"");
      state.messageError=!!sampleFileWarning;
      window.dispatchEvent(new Event("bird-homework-updated"));
    }catch(error){
      state.message="บันทึกไม่สำเร็จ: "+(error.message||String(error));
      state.messageError=true;
    }finally{
      // Always unlock and redraw after the final async operation. Otherwise the rendered button stays disabled.
      state.homeworkBusy=false;
      draw();
    }
  }
  async function updateHomeworkHistorySubmission(id){
    if(!isStaff()){flash(adminOnlyMessage,true);return;}
    const row=state.homeworkSubmissions.find(x=>x.id===id);
    const select=$("#za-history-status-"+CSS.escape(id),root);
    if(!row||!select)return;
    const status=select.value==="submitted"?"submitted":"pending",now=new Date().toISOString();
    const {data,error}=await db.from("zoom_homework_submissions").update({
      status,
      submitted_at:status==="submitted"?(row.status==="submitted"&&row.submitted_at?row.submitted_at:now):null,
      checked_by:user.id,
      checked_at:now
    }).eq("id",id).select("id").maybeSingle();
    if(error||!data){flash("แก้ไขประวัติไม่สำเร็จ: "+(error?.message||"ไม่พบรายการ"),true);return;}
    state.homeworkSubmissions=state.homeworkSubmissions.map(x=>x.id===id?{...x,status,submitted_at:status==="submitted"?(row.status==="submitted"&&row.submitted_at?row.submitted_at:now):null,checked_by:user.id,checked_at:now}:x);
    state.message="แก้ไขสถานะย้อนหลังของ "+row.student_name+" แล้ว";
    state.messageError=false;
    window.dispatchEvent(new Event("bird-homework-updated"));
    draw();
  }
  async function deleteHomeworkAssignment(){
    if(!isAdmin()){flash(adminOnlyMessage,true);return;}
    const id=state.homeworkDeleteId;
    const assignment=state.homeworkAssignments.find(x=>x.id===id);
    if(!assignment||state.homeworkDeleteBusy||!isStaff())return;
    const affected=state.homeworkSubmissions.filter(x=>x.assignment_id===id).length;
    state.homeworkDeleteBusy=true;
    draw();
    try{
      const {data,error}=await db.from("zoom_homework_assignments")
        .delete().eq("id",id).select("id").maybeSingle();
      if(error)throw error;
      if(!data)throw new Error("ไม่พบรายการนี้ หรือบัญชีไม่มีสิทธิ์ลบ");
      state.homeworkAssignments=state.homeworkAssignments.filter(x=>x.id!==id);
      state.homeworkSubmissions=state.homeworkSubmissions.filter(x=>x.assignment_id!==id);
      if(state.selectedHomeworkAssignment===id){
        state.selectedHomeworkAssignment="";
        state.homeworkDraft={};
        state.homeworkInstructions="";
      }
      let storageWarning="";
      if(assignment.sample_file_path){
        try{
          const {error:fileError}=await db.storage.from("homework-samples").remove([assignment.sample_file_path]);
          if(fileError)storageWarning=" · ลบรายการแล้ว แต่ไฟล์ตัวอย่างยังลบไม่สำเร็จ กรุณาตรวจ Storage";
        }catch(_){
          storageWarning=" · ลบรายการแล้ว แต่ไฟล์ตัวอย่างยังลบไม่สำเร็จ กรุณาตรวจ Storage";
        }
      }
      state.homeworkDeleteId="";
      state.homeworkDeleteBusy=false;
      state.message="ลบการบ้านวันที่ "+dateLabel(assignment.meeting_date)+" · บทที่ "+assignment.lesson_number+" สำเร็จ และลบสถานะส่งการบ้าน "+affected+" รายการแล้ว"+storageWarning;
      state.messageError=!!storageWarning;
      window.dispatchEvent(new Event("bird-homework-updated"));
    }catch(error){
      state.homeworkDeleteId="";
      state.homeworkDeleteBusy=false;
      state.message="ลบรายการการบ้านไม่สำเร็จ: "+(error.message||String(error));
      state.messageError=true;
    }
    draw();
  }
  function installStyle(){if(document.getElementById("zoom-attendance-style"))return;const link=document.createElement("link");link.id="zoom-attendance-style";link.rel="stylesheet";link.href="zoom-attendance.css?v=20261218-import-lesson-select-1";document.head.appendChild(link);}
  function mount(target,client,currentUser,currentProfile){
    root=target;db=client;user=currentUser;profile=currentProfile;
    if(!root.dataset.zaHomeworkSaveDelegated){
      root.addEventListener("click",event=>{
        const button=event.target?.closest?.("[data-za-save-homework]");
        if(button&&root.contains(button)){
          event.preventDefault();
          if(!button.disabled)saveLessonHomework();
        }
      });
      root.dataset.zaHomeworkSaveDelegated="1";
    }
    if(!isStaff()){root.innerHTML='<section class="za-panel"><h2>ไม่มีสิทธิ์เข้าถึง</h2><p>เมนูนี้สำหรับบัญชีครูและผู้ดูแลระบบเท่านั้น</p></section>';return;}
    if(!isAdmin()){state.tab=state.tab==="import"?"overview":state.tab;state.homeworkMode="history";}
    installStyle();load();
  }
  window.BirdZoomAttendance={mount};
})();