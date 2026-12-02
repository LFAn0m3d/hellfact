'use strict';
{
const SB_URL="https://wexfavcarfugsnvnesjn.supabase.co";
const SB_KEY="sb_publishable_FUPxZDOg-mfY_AKVm5dkug_VzJPwU0n";
const VAPID="BElHHh_R0QJUfuLoPJ5kwn5lq_YK6h5zUPTQLV65nxK2C3KS0czVXmVVky4oAMO-1rf7-05dEQbVpQACA3Sqw-U";
const LINE_HOOK=SB_URL+"/functions/v1/line-webhook";
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DAYF=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
const DAYS=['อา','จ','อ','พ','พฤ','ศ','ส'];
const MON=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const MONS=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const pad=n=>String(n).padStart(2,'0');
const isD=s=>/^\d{4}-\d\d-\d\d$/.test(s||'');
const isT=s=>/^\d\d:\d\d$/.test(s||'');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const [y,m,d]=(isD(s)?s:'2000-01-01').split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>ymd(new Date());
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const diffD=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const t2m=t=>{if(!isT(t))return 0;const [h,m]=t.split(':').map(Number);return h*60+m};
const fmtD=s=>isD(s)?pd(s).getDate()+' '+MONS[pd(s).getMonth()]:'—';
const fmtFull=s=>{const d=pd(s);return 'วัน'+DAYF[d.getDay()]+'ที่ '+d.getDate()+' '+MON[d.getMonth()]+' '+(d.getFullYear()+543)};
const weekStart=s=>{const d=pd(s);d.setDate(d.getDate()-(d.getDay()+6)%7);return ymd(d)};
const nowM=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()};
const ov=(a1,a2,b1,b2)=>a1<b2&&b1<a2;

const TABLES=['members','tasks','missions','gear','gear_log','profiles'];
const S={members:[],tasks:[],missions:[],gear:[],gear_log:[],profiles:[]};
let sb=null,session=null,prof=null,me=null,isAdm=false,loaded=false,recovery=false,ch=null,gmode='login';
const ui={view:'today',day:today(),month:today().slice(0,7),sel:today(),tf:'all',q:'',gc:'all'};
const busy=new Set();

const PRI={urgent:['ด่วนมาก','bad'],high:['สำคัญ','warn'],normal:['ปกติ','']};
const PW={urgent:3,high:2,normal:1};
const GCAT=['เสียง','เวที/ไฟ','ถ่ายทำวิดีโอ','ถ่ายภาพ'];
const GST={ready:['พร้อมใช้','ok','#4fd18b'],borrowed:['ถูกยืม','warn','#ffc542'],repair:['ส่งซ่อม','info','#7fa8ff'],broken:['ชำรุด','bad','#ff5a4e']};
const COND=['สมบูรณ์','มีรอย/สึกหรอเล็กน้อย','ชำรุด'];
const nowDT=()=>{const n=new Date();return ymd(n)+'T'+pad(n.getHours())+':'+pad(n.getMinutes())};
const fmtDT=s=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s||'')?fmtD(s.slice(0,10))+' '+s.slice(11):'—';
const openLog=gid=>S.gear_log.filter(l=>l.gear_id===gid&&!l.back_at).sort((a,b)=>b.out_at.localeCompare(a.out_at))[0];
const AVC=['#ff7a1a','#ffa857','#f2c14e','#ff8f6b','#e9a06b','#ffcf99','#f0b35a','#ff9f43'];

const mem=id=>S.members.find(m=>m.id===id);
const mname=id=>mem(id)?.name||'ไม่ระบุ';
const short=m=>(m?.name||'').replace(/^นนร\.\s*/,'')||'?';
const grp=m=>m.year||'ไม่ระบุชั้น';
const av=(m,s)=>{if(!m)return `<span class="av ${s?'s':''}" style="background:#3a3430;color:#ccc">?</span>`;let h=0;for(const c of m.id)h=(h*31+c.charCodeAt(0))>>>0;return `<span class="av ${s?'s':''}" style="background:${AVC[h%AVC.length]}" title="${esc(m.name)}">${esc([...short(m)][0])}</span>`};
const avs=ids=>`<span class="avs">${(ids||[]).map(i=>av(mem(i),1)).join('')}</span>`;
const isDone=t=>(+t.progress||0)>=100;
const dl=t=>isD(t.due)?diffD(today(),t.due):999;
const dueTxt=n=>n===999?'ไม่มีกำหนด':n<0?`เลยกำหนด ${-n} วัน`:n===0?'ส่งวันนี้':n===1?'ส่งพรุ่งนี้':`อีก ${n} วัน`;
const dueCls=n=>n<=2?'bad':n<=6?'warn':'ok';
const inTeam=(t,id)=>t.owner===id||(t.team||[]).includes(id);
const rk=t=>isD(t.due)?dl(t):({urgent:.5,high:7.5}[t.pri]??30.5);
const ranked=()=>S.tasks.filter(t=>!isDone(t)).sort((a,b)=>rk(a)-rk(b)||(PW[b.pri]||1)-(PW[a.pri]||1)||(+a.progress||0)-(+b.progress||0));
const hot=()=>ranked().filter(t=>t.pri==='urgent'||dl(t)<=1);
const byS=(a,b)=>(a.date||'').localeCompare(b.date||'')||t2m(a.s)-t2m(b.s);
const msOn=d=>S.missions.filter(x=>x.date===d).sort(byS);
const clsOn=(m,wd)=>(m.classes||[]).filter(c=>+c.d===wd).sort((a,b)=>t2m(a.s)-t2m(b.s));
const load=m=>{let s=0,own=0,help=0;for(const t of S.tasks){if(isDone(t))continue;const r=(100-(+t.progress||0))/100;if(t.owner===m.id){s+=r;own++}else if((t.team||[]).includes(m.id)){s+=r*.5;help++}}return {s,own,help}};
const lvl=s=>s===0?['ว่าง','#4fd18b']:s<1.2?['ปกติ','#ffa857']:s<2.2?['ค่อนข้างหนัก','#ff7a1a']:['หนักมาก','#ff5a4e'];
const empty=t=>`<p class="empty">${esc(t)}</p>`;
const bar=(p,c)=>`<div class="bar"><i style="width:${Math.max(0,Math.min(100,+p||0))}%${c?';background:'+c:''}"></i></div>`;
const hasSample=()=>false;

function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.append(e);setTimeout(()=>e.remove(),3200)}
const strip=o=>{const {id,...r}=o;return r};
const newId=()=>crypto.randomUUID();
const COLS={members:['name','role','year','ord','classes'],tasks:['title','owner','team','start','due','pri','progress','note'],missions:['title','date','s','e','team','place','note'],gear:['name','code','cat','status','holder','back','note'],gear_log:['gear_id','who','out_at','due','cond_out','back_at','cond_back']};
const errMsg=e=>e&&e.code==='P0001'?e.message:e&&e.code==='42501'?'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้':e&&e.code==='23505'?'ข้อมูลซ้ำกับที่มีอยู่แล้ว':'บันทึกไม่สำเร็จ'+(e&&e.message?' ('+e.message+')':'');
async function put(c,id,data){if(busy.has(c+id))return false;busy.add(c+id);try{const row={id};for(const k of COLS[c])if(data[k]!==undefined)row[k]=data[k];const {error}=await sb.from(c).upsert(row);if(error)throw error;await reload(c);return true}catch(e){toast(errMsg(e));return false}finally{busy.delete(c+id)}}
async function del(c,id){const {data,error}=await sb.from(c).delete().eq('id',id).select('id');if(error){toast(errMsg(error));return false}if(!data||!data.length){toast('เฉพาะแอดมินเท่านั้นที่ลบได้');return false}await reload(c);return true}
async function reload(t){const q=sb.from(t).select('*');const {data,error}=await q;if(error){toast('โหลดข้อมูลไม่สำเร็จ');return}S[t]=data||[];if(t==='profiles')prof=S.profiles.find(p=>p.user_id===session?.user?.id)||prof;refresh()}
async function loadProf(){const {data}=await sb.from('profiles').select('*').eq('user_id',session.user.id).maybeSingle();prof=data||null}
const qd={};
function queue(t){clearTimeout(qd[t]);qd[t]=setTimeout(async()=>{if(t==='profiles'){const was=prof?.status;await loadProf();if((prof?.status)!==was){start();return}}if(prof?.status==='approved')await reload(t);if(t==='profiles'&&isAdm)loadEmails()},300)}
function subscribe(){if(ch)sb.removeChannel(ch);ch=sb.channel('hf-'+Date.now());for(const t of TABLES)ch.on('postgres_changes',{event:'*',schema:'public',table:t},()=>queue(t));ch.subscribe()}

/* ---------- timeline ---------- */
const R0=510,R1=1320,RS=R1-R0;
const pct=m=>Math.max(0,Math.min(100,(m-R0)/RS*100));
function timeline(d){
 const wd=pd(d).getDay(),nm=nowM();
 const ticks=[];for(let h=9;h<=22;h++)ticks.push(`<span style="left:${pct(h*60)}%">${pad(h)}:00</span>`);
 const nowL=d===today()&&nm>=R0&&nm<=R1?`<i class="now" style="left:${pct(nm)}%"></i>`:'';
 let pg=null;
 const rows=S.members.map(m=>{
  const gh=grp(m)!==pg?`<div class="tl-g">${esc(pg=grp(m))}</div>`:'';
  const bl=[];
  for(const c of clsOn(m,wd)){const a=t2m(c.s),b=t2m(c.e);if(b<=a)continue;bl.push(`<div class="blk cls" style="left:${pct(a)}%;width:${pct(b)-pct(a)}%" title="${esc(c.s+'–'+c.e+' '+(c.subj||''))}">${esc(c.subj||'เรียน')}</div>`)}
  for(const x of msOn(d).filter(x=>(x.team||[]).includes(m.id))){const a=t2m(x.s),b=t2m(x.e);if(b<=a||b<=R0||a>=R1)continue;bl.push(`<button class="blk ms" data-act="editMission" data-id="${esc(x.id)}" style="left:${pct(a)}%;width:${pct(b)-pct(a)}%" title="${esc(x.s+'–'+x.e+' '+x.title)}">${esc(x.title)}</button>`)}
  return gh+`<div class="tl-row"><div class="tl-n" title="${esc(m.name)}">${av(m,1)}<span>${esc(short(m))}</span></div><div class="tl-t">${bl.join('')}${nowL}</div></div>`;
 }).join('');
 return `<div class="tlw"><div class="tl"><div class="tl-row tl-h"><div class="tl-n"></div><div class="tl-t"><div class="bands"><b style="width:55.56%">เรียน 08:30–16:00</b><b style="width:22.22%">ภารกิจ 16:00–19:00</b><b style="width:22.22%">ช่วงค่ำ 19:00–22:00</b></div><div class="ticks">${ticks.join('')}</div></div></div>${rows||empty('ยังไม่มีสมาชิก')}</div></div>
 <div class="legend"><span><i style="background:#383330;box-shadow:inset 3px 0 #e2d8cc"></i>มีเรียน</span><span><i style="background:var(--or)"></i>ภารกิจ (แตะเพื่อดู)</span>${nowL?'<span><i style="background:var(--bad);width:3px"></i>ตอนนี้</span>':''}</div>`;
}
function statusAt(m,d,min){
 const c=clsOn(m,pd(d).getDay()).find(c=>t2m(c.s)<=min&&min<t2m(c.e));if(c)return ['c','เรียน '+(c.subj||'')];
 const x=msOn(d).find(x=>(x.team||[]).includes(m.id)&&t2m(x.s)<=min&&min<t2m(x.e));if(x)return ['m',x.title];
 return ['f','ว่าง'];
}

/* ---------- views ---------- */
const stat=(v,l,c,h)=>`<a class="st ${c}" href="${h}"><b>${esc(v)}</b><span>${l}</span></a>`;
const sampleNote=()=>hasSample()?`<p class="smp">ตอนนี้มีข้อมูลตัวอย่างอยู่ แก้ไขหรือลบทีละรายการได้ทุกหน้า <button data-act="clearSample">ล้างข้อมูลตัวอย่างทั้งหมด</button></p>`:'';
const rankItem=(t,i)=>{const n=dl(t);return `<li><button class="rk" data-act="editTask" data-id="${esc(t.id)}"><span class="rn">${i+1}</span><span><span class="rt">${esc(t.title)}</span><span class="rm">${av(mem(t.owner),1)}<span>${esc(mname(t.owner))}</span>${bar(t.progress)}<span>${+t.progress||0}%</span></span></span><span class="chip ${dueCls(n)}">${dueTxt(n)}</span></button></li>`};
const missionItem=x=>`<button class="it" data-act="editMission" data-id="${esc(x.id)}"><span class="itm">${esc(x.s)}–${esc(x.e)}</span><span><span class="itt">${esc(x.title)}</span><span class="its">${avs(x.team)}${x.place?`<span>${esc(x.place)}</span>`:''}</span></span></button>`;

function vToday(){
 const d=today(),ms=msOn(d),r=ranked(),h=hot(),over=r.filter(t=>dl(t)<0).length;
 const gR=S.gear.filter(g=>g.status==='ready').length,nm=nowM();
 const nowList=nm<R0||nm>R1?empty('ตอนนี้อยู่นอกช่วง 08:30–22:00'):`<div class="nowl">${S.members.map(m=>{const [k,w]=statusAt(m,d,nm);return `<div class="nw">${av(m,1)}<span>${esc(short(m))}</span><span class="w"><span class="tag ${k}">${esc(w)}</span></span></div>`}).join('')}</div>`;
 return `${pushOn===false&&!pushHidden()?pushBox(true):''}<section class="hero"><div><p class="hello">สวัสดี ${esc(me.name)}</p><h1>${fmtFull(d)}</h1></div>
 <div class="stats">${stat(h.length,'งานด่วนวันนี้','bad','#tasks')}${stat(over,'เลยกำหนด',over?'bad':'ok','#tasks')}${stat(ms.length,'ภารกิจวันนี้','or','#time')}${stat(gR+'/'+S.gear.length,'อุปกรณ์พร้อมใช้','ok','#gear')}</div></section>
 
 ${h.length?`<section class="card" style="border-color:rgba(255,90,78,.5)"><div class="ch"><h2>งานด่วนฉุกเฉินวันนี้</h2><span class="mute small">ด่วนมาก หรือส่งภายในพรุ่งนี้</span></div><ol class="rank">${h.map(rankItem).join('')}</ol></section>`:''}
 <div class="g2"><section class="card"><div class="ch"><h2>ลำดับงานที่ต้องเร่งส่ง</h2><a href="#tasks" class="lnk">ดูงานทั้งหมด</a></div>${r.length?`<ol class="rank">${r.slice(0,7).map(rankItem).join('')}</ol>`:empty('ไม่มีงานค้าง')}</section>
 <section class="card"><div class="ch"><h2>ภารกิจวันนี้</h2><button class="btn sm" data-act="newMission" data-date="${d}">+ เพิ่มภารกิจ</button></div>${ms.length?ms.map(missionItem).join(''):empty('วันนี้ไม่มีภารกิจ')}<h3 class="sub">ตอนนี้ใครทำอะไร</h3>${nowList}</section></div>
 <section class="card"><div class="ch"><h2>ตารางวันนี้</h2><a class="lnk" href="#time">ดูทั้งสัปดาห์</a></div>${timeline(d)}</section>`;
}

function vTime(){
 const ws=weekStart(ui.day),days=[...Array(7)].map((_,i)=>addD(ws,i)),d=ui.day,ms=msOn(d),wd=pd(d).getDay();
 const free=S.members.filter(m=>!clsOn(m,wd).some(c=>ov(t2m(c.s),t2m(c.e),960,1140))&&!ms.some(x=>(x.team||[]).includes(m.id)&&ov(t2m(x.s),t2m(x.e),960,1140)));
 const night=S.members.map(m=>{
  const nc=clsOn(m,wd).filter(c=>ov(t2m(c.s),t2m(c.e),1140,1320)),nx=ms.filter(x=>(x.team||[]).includes(m.id)&&ov(t2m(x.s),t2m(x.e),1140,1320));
  const tk=ranked().filter(t=>inTeam(t,m.id));
  const l1=[...nc.map(c=>`<span class="tag c">เรียน ${esc(c.subj||'')}</span> <span class="mute">${esc(c.s)}–${esc(c.e)}</span>`),...nx.map(x=>`<span class="tag m">ภารกิจ ${esc(x.title)}</span> <span class="mute">${esc(x.s)}–${esc(x.e)}</span>`)];
  return `<div class="nr">${av(m,1)}<div><div class="l1"><b>${esc(m.name)}</b> · ${l1.length?l1.join(' · '):'<span class="tag f">ว่าง</span>'}</div><div class="l2">${tk.length?'งานที่ถือ: '+tk.map(t=>esc(t.title)).join(', '):'ไม่มีงานค้าง'}</div></div></div>`;
 }).join('');
 return `<div class="ph"><h1>ตารางเวลา</h1><div class="wk"><button data-act="wk" data-n="-7" aria-label="สัปดาห์ก่อน">‹</button><span>${fmtD(days[0])} – ${fmtD(days[6])}</span><button data-act="wk" data-n="7" aria-label="สัปดาห์ถัดไป">›</button>${ws!==weekStart(today())?'<button class="btn sm ghost" data-act="day" data-d="'+today()+'" style="width:auto">วันนี้</button>':''}</div></div>
 <div class="days">${days.map(x=>`<button class="dchip ${x===d?'on':''} ${x===today()?'td':''}" data-act="day" data-d="${x}"><small>${DAYS[pd(x).getDay()]}</small><b>${pd(x).getDate()}</b>${msOn(x).length?'<em></em>':''}</button>`).join('')}</div>
 <section class="card"><div class="ch"><h2>${fmtFull(d)}</h2><button class="btn sm" data-act="newMission" data-date="${d}">+ เพิ่มภารกิจ</button></div>${timeline(d)}</section>
 <div class="g2"><section class="card"><div class="ch"><h2>ภารกิจของวัน</h2>${wd===0||wd===6?'<span class="chip or">เสาร์–อาทิตย์</span>':''}</div>${ms.length?ms.map(missionItem).join(''):empty('ไม่มีภารกิจ')}
  <h3 class="sub">ว่างช่วง 16:00–19:00</h3><p class="mute small" style="margin:0">${free.length?free.map(m=>esc(m.name)).join(', '):'ไม่มีใครว่าง'}</p></section>
 <section class="card"><div class="ch"><h2>ช่วงค่ำ 19:00–22:00</h2></div>${night||empty('ยังไม่มีสมาชิก')}</section></div>`;
}

function taskCard(t){
 const n=dl(t),done=isDone(t),p=+t.progress||0,hotT=!done&&(t.pri==='urgent'||n<=1);
 return `<article class="tk ${done?'done':''} ${hotT?'hot':''}"><div class="tkh"><span class="chip ${PRI[t.pri]?.[1]||''}">${PRI[t.pri]?.[0]||'ปกติ'}</span>${done?'<span class="chip ok">เสร็จแล้ว</span>':`<span class="chip ${dueCls(n)}">${dueTxt(n)}</span>`}</div>
 <h3>${esc(t.title)}</h3>
 <div class="tkm"><span>ผู้ควบคุม</span>${av(mem(t.owner),1)}<b>${esc(mname(t.owner))}</b></div>
 <div class="tkm"><span>ทีม</span>${(t.team||[]).length?avs(t.team)+'<span class="mute small">'+(t.team||[]).map(i=>esc(mname(i))).join(', ')+'</span>':'<span class="mute small">—</span>'}</div>
 <div class="tkm"><span>ช่วงเวลา</span><span>${isD(t.start)?fmtD(t.start)+' → ':''}${isD(t.due)?fmtD(t.due):'ยังไม่กำหนดเดดไลน์'}</span></div>
 <div class="pg">${bar(p)}<b>${p}%</b></div>
 ${t.note?`<p class="note">${esc(t.note)}</p>`:''}
 <div class="tka"><button data-act="prog" data-id="${esc(t.id)}" data-n="-10" aria-label="ลด 10%">−10%</button><button data-act="prog" data-id="${esc(t.id)}" data-n="10" aria-label="เพิ่ม 10%">+10%</button>${done?'':`<button class="go" data-act="prog" data-id="${esc(t.id)}" data-n="100">เสร็จ</button>`}<button data-act="editTask" data-id="${esc(t.id)}">แก้ไข</button></div></article>`;
}
function taskList(){
 let L=[...ranked(),...S.tasks.filter(isDone).sort((a,b)=>(b.due||'').localeCompare(a.due||''))];
 if(ui.tf==='mine')L=L.filter(t=>inTeam(t,me.id));
 if(ui.tf==='hot'){const h=new Set(hot());L=L.filter(t=>h.has(t))}
 if(ui.tf==='done')L=L.filter(isDone);
 if(ui.tf==='all')L=L.filter(t=>!isDone(t));
 const q=ui.q.trim().toLowerCase();if(q)L=L.filter(t=>(t.title+' '+(t.note||'')+' '+mname(t.owner)).toLowerCase().includes(q));
 return L.length?L.map(taskCard).join(''):empty('ไม่พบงาน');
}
function vTasks(){
 const loads=S.members.map(m=>({m,...load(m)})).sort((a,b)=>b.s-a.s),mx=Math.max(3,...loads.map(x=>x.s));
 const F=[['all','กำลังทำ'],['mine','งานของฉัน'],['hot','ด่วน'],['done','เสร็จแล้ว']];
 return `<div class="ph"><h1>งานของชมรม</h1><button class="btn" data-act="newTask">+ เพิ่มงาน</button></div>
 <section class="card"><div class="ch"><h2>โหลดงานรายคน</h2><span class="mute small">คิดจากงานที่ยังไม่เสร็จ · คนคุมนับเต็ม คนช่วยนับครึ่ง</span></div>
 <div class="loads">${loads.map(x=>{const [l,c]=lvl(x.s);return `<div class="ld">${av(x.m)}<div><div class="ldt"><b>${esc(x.m.name)}</b><span>คุม ${x.own} · ช่วย ${x.help}</span></div>${bar(x.s/mx*100,c)}</div><span class="lv" style="color:${c}">${l}</span></div>`}).join('')||empty('ยังไม่มีสมาชิก')}</div></section>
 <div class="filters">${F.map(([k,l])=>`<button class="fc ${ui.tf===k?'on':''}" data-act="tf" data-n="${k}">${l}</button>`).join('')}<input class="srch" id="q" type="search" placeholder="ค้นหางาน" value="${esc(ui.q)}" aria-label="ค้นหางาน"></div>
 <div class="tasks" id="tlist">${taskList()}</div>`;
}

function dayItems(x){
 const it=[];
 for(const t of S.tasks.filter(t=>t.due===x))it.push({k:isDone(t)?'dn':'due',t:'ส่ง: '+t.title,id:t.id,a:'editTask'});
 for(const m of msOn(x))it.push({k:'ms',t:m.s+' '+m.title,id:m.id,a:'editMission'});
 return it;
}
function vPlan(){
 const [y,mo]=ui.month.split('-').map(Number),first=ymd(new Date(y,mo-1,1)),dim=new Date(y,mo,0).getDate();
 const off=(pd(first).getDay()+6)%7,g0=addD(first,-off),weeks=Math.ceil((off+dim)/7);
 const inM=x=>x.slice(0,7)===ui.month;
 const mT=S.tasks.filter(t=>inM(t.due||'')),mX=S.missions.filter(x=>inM(x.date||''));
 let cells='';
 for(let i=0;i<weeks*7;i++){const x=addD(g0,i),it=dayItems(x);
  cells+=`<button class="cd ${inM(x)?'':'out'} ${x===today()?'td':''} ${x===ui.sel?'on':''}" data-act="sel" data-d="${x}" aria-label="${fmtFull(x)} ${it.length} รายการ"><span class="cn">${pd(x).getDate()}</span><span class="ci">${it.slice(0,3).map(o=>`<i class="${o.k}">${esc(o.t)}</i>`).join('')}${it.length>3?`<i class="more">+${it.length-3} รายการ</i>`:''}</span><span class="cdots">${it.slice(0,4).map(o=>`<i class="${o.k}"></i>`).join('')}</span></button>`}
 const sel=dayItems(ui.sel),act=S.tasks.filter(t=>!isDone(t)&&isD(t.start)&&t.start<=ui.sel&&(t.due||'')>=ui.sel&&t.due!==ui.sel);
 let wk='';
 for(let w=0;w<weeks;w++){const a=addD(g0,w*7),b=addD(a,6);
  const T=S.tasks.filter(t=>(t.start||t.due||'')<=b&&(t.due||'')>=a).sort((p,q)=>(p.due||'').localeCompare(q.due||''));
  const X=S.missions.filter(x=>x.date>=a&&x.date<=b).sort(byS);
  const cur=today()>=a&&today()<=b;
  wk+=`<details class="wkd" ${cur?'open':''}><summary>สัปดาห์ ${fmtD(a)} – ${fmtD(b)}${cur?' <span class="chip or">สัปดาห์นี้</span>':''}<span>งาน ${T.length} · ภารกิจ ${X.length}</span></summary><div class="wb">
  ${T.map(t=>`<div class="wr"><span><b>${esc(t.title)}</b> <span class="mute small">· ${esc(mname(t.owner))} · ส่ง ${fmtD(t.due)}</span></span>${bar(t.progress,isDone(t)?'var(--ok)':'')}<span class="chip ${isDone(t)?'ok':dueCls(dl(t))}">${isDone(t)?'เสร็จ':(+t.progress||0)+'%'}</span></div>`).join('')}
  ${X.map(x=>`<div class="wr"><span><span class="tag m">${fmtD(x.date)} ${esc(x.s)}</span> ${esc(x.title)}</span><span></span><span class="chip or">ภารกิจ</span></div>`).join('')}
  ${T.length||X.length?'':empty('ไม่มีงานหรือภารกิจ')}</div></details>`}
 return `<div class="ph"><h1>แผนงาน ${MON[mo-1]} ${y+543}</h1><div class="wk"><button data-act="mon" data-n="-1" aria-label="เดือนก่อน">‹</button><button data-act="mon" data-n="1" aria-label="เดือนถัดไป">›</button><button class="btn sm" data-act="newTask">+ งาน</button></div></div>
 <div class="msum"><span><b>${mT.length}</b>งานครบกำหนดเดือนนี้</span><span><b>${mT.filter(isDone).length}</b>เสร็จแล้ว</span><span><b>${mX.length}</b>ภารกิจ</span></div>
 <div class="g2"><section class="card"><div class="cal">${['จ','อ','พ','พฤ','ศ','ส','อา'].map(x=>`<div class="cw">${x}</div>`).join('')}${cells}</div>
 <div class="legend"><span><i style="background:rgba(255,90,78,.5)"></i>เดดไลน์</span><span><i style="background:var(--or)"></i>ภารกิจ</span><span><i style="background:var(--ok)"></i>ส่งแล้ว</span></div></section>
 <section class="card"><div class="ch"><h2>${fmtFull(ui.sel)}</h2><button class="btn sm" data-act="newMission" data-date="${ui.sel}">+ ภารกิจ</button></div>
 ${sel.length?sel.map(o=>`<button class="it" data-act="${o.a}" data-id="${esc(o.id)}"><span class="itm">${o.k==='ms'?'ภารกิจ':'เดดไลน์'}</span><span class="itt">${esc(o.t)}</span></button>`).join(''):empty('ไม่มีเดดไลน์หรือภารกิจวันนี้')}
 ${act.length?`<h3 class="sub">งานที่กำลังดำเนินอยู่</h3>${act.map(t=>`<div class="wr"><span>${esc(t.title)} <span class="mute small">· ${esc(mname(t.owner))}</span></span>${bar(t.progress)}<span class="chip ${dueCls(dl(t))}">${dueTxt(dl(t))}</span></div>`).join('')}`:''}</section></div>
 <section class="card"><div class="ch"><h2>แผนรายสัปดาห์</h2></div>${wk}</section>`;
}

function vGear(){
 const sum=GCAT.map(c=>{const L=S.gear.filter(g=>g.cat===c),n=L.length,r=L.filter(g=>g.status==='ready').length;
  return `<div class="gs"><div class="mute small">${esc(c)}</div><div class="big">${n?Math.round(r/n*100):0}%<small> พร้อม (${r}/${n})</small></div><div class="seg">${Object.entries(GST).map(([k,v])=>{const k2=L.filter(g=>g.status===k).length;return k2?`<i style="width:${k2/n*100}%;background:${v[2]}" title="${v[0]} ${k2}"></i>`:''}).join('')}</div><div class="gl">${Object.entries(GST).map(([k,v])=>{const k2=L.filter(g=>g.status===k).length;return k2?`<span style="color:${v[2]}">${v[0]} ${k2}</span>`:''}).join('')}</div></div>`}).join('');
 let L=S.gear.slice().sort((a,b)=>Object.keys(GST).indexOf(b.status)-Object.keys(GST).indexOf(a.status)||(a.code||'').localeCompare(b.code||''));
 if(ui.gc!=='all')L=ui.gc in GST?L.filter(g=>g.status===ui.gc):L.filter(g=>g.cat===ui.gc);
 const F=[['all','ทั้งหมด'],...GCAT.map(c=>[c,c]),['borrowed','ถูกยืม'],['broken','ชำรุด'],['repair','ส่งซ่อม']];
 return `<div class="ph"><h1>สถานะอุปกรณ์</h1><button class="btn" data-act="newGear">+ เพิ่มอุปกรณ์</button></div>
 <section class="card"><div class="gsum">${sum}</div></section>
 <div class="filters">${F.map(([k,l])=>`<button class="fc ${ui.gc===k?'on':''}" data-act="gc" data-n="${esc(k)}">${esc(l)}</button>`).join('')}</div>
 <div class="gear">${L.map(g=>{const st=GST[g.status]||GST.ready,late=g.status==='borrowed'&&isD(g.back)&&g.back<today();
  return `<div class="gi"><div class="gh"><div><b>${esc(g.name)}</b><div class="gcode">${esc(g.code||'')} · ${esc(g.cat||'')}</div></div><span class="chip ${st[1]}">${st[0]}</span></div>
  ${g.status==='borrowed'?`<div class="small">${av(mem(g.holder),1)} ${esc(mname(g.holder))} · ยืม ${fmtDT(openLog(g.id)?.out_at)} · คืน ${fmtD(g.back)} ${late?'<span class="chip bad">เลยกำหนดคืน</span>':''}</div>`:''}
  ${g.note?`<p class="note">${esc(g.note)}</p>`:''}
  <div class="grow"><select data-gst="${esc(g.id)}" aria-label="เปลี่ยนสถานะ ${esc(g.name)}">${Object.entries(GST).map(([k,v])=>`<option value="${k}" ${k===g.status?'selected':''}>${v[0]}</option>`).join('')}</select>${g.status==='borrowed'?`<button class="go" data-act="returnGear" data-id="${esc(g.id)}">รับคืน</button>`:g.status==='ready'?`<button class="go" data-act="borrowGear" data-id="${esc(g.id)}">เบิกยืม</button>`:''}<button data-act="editGear" data-id="${esc(g.id)}">แก้ไข</button></div></div>`}).join('')||empty('ไม่มีอุปกรณ์ในหมวดนี้')}</div>
 ${gearLog()}`;
}

function vTeam(){
 const ws=weekStart(today()),we=addD(ws,6);
 return `<div class="ph"><h1>สมาชิก ${S.members.length} คน</h1><button class="btn" data-act="newMember">+ เพิ่มสมาชิก</button></div>${isAdm?adminPanel():''}
 ${[...new Set(S.members.map(grp))].map(G=>`<h2 class="sub" style="color:var(--or2)">${esc(G)} · ${S.members.filter(m=>grp(m)===G).length} คน</h2><div class="team">${S.members.filter(m=>grp(m)===G).map(m=>{const cl=(m.classes||[]).reduce((s,c)=>s+Math.max(0,t2m(c.e)-t2m(c.s)),0)/60;
  const mh=S.missions.filter(x=>x.date>=ws&&x.date<=we&&(x.team||[]).includes(m.id)).reduce((s,x)=>s+Math.max(0,t2m(x.e)-t2m(x.s)),0)/60;
  const l=load(m),[lv,c]=lvl(l.s);
  return `<div class="tm"><div class="tmh">${av(m)}<div><b>${esc(m.name)}${m.id===me.id?' <span class="chip or">คุณ</span>':''}</b><span class="mute small">${esc(m.role||'')}${m.year?' · '+esc(m.year):''}</span></div></div>
  <div class="kv"><span>ชั่วโมงเรียน/สัปดาห์</span><b>${cl.toFixed(1)} ชม.</b></div>
  <div class="kv"><span>ภารกิจสัปดาห์นี้</span><b>${mh.toFixed(1)} ชม.</b></div>
  <div class="kv"><span>งาน (คุม/ช่วย)</span><b>${l.own} / ${l.help} · <span style="color:${c}">${lv}</span></b></div>
  <div class="kv"><span>บัญชี</span><b>${(()=>{const p=S.profiles.find(p=>p.member_id===m.id&&p.status==='approved');return p?(p.is_admin?'แอดมิน':'เชื่อมแล้ว'):'ยังไม่สมัคร'})()}</b></div>
  <button class="btn ghost sm" data-act="editMember" data-id="${esc(m.id)}">แก้ไขข้อมูลและตารางเรียน</button></div>`}).join('')}</div>`).join('')}`;
}

function adminPanel(){
 if(lineSt===null)setTimeout(loadLineSt,0);
 if(emails===null){emails=new Map();setTimeout(loadEmails,0)}
 const pend=S.profiles.filter(p=>p.status==='pending'),appr=S.profiles.filter(p=>p.status==='approved'),rej=S.profiles.filter(p=>p.status==='rejected');
 return `<section class="card" style="border-color:var(--or)"><div class="ch"><h2>แอดมิน · คำขอเข้าร่วม ${pend.length}</h2><span class="mute small">อนุมัติแล้วบัญชีจะผูกกับชื่อในรายชื่อทันที</span></div>
 ${pend.length?pend.map(p=>`<div class="nr"><span class="av s" style="background:#3a3430;color:#ddd">?</span><div><div class="l1"><b>${esc(emailOf(p.user_id))}</b> ขอเป็น <b>${esc(p.member_id?mname(p.member_id):(p.requested_name||'—'))}</b>${p.member_id?'':' <span class="chip warn">เพิ่มชื่อใหม่</span>'}</div><div class="tka" style="margin-top:6px;max-width:380px"><button class="go" data-act="approve" data-id="${esc(p.user_id)}">อนุมัติ</button><button data-act="reject" data-id="${esc(p.user_id)}" data-confirm="1">ปฏิเสธ</button></div></div></div>`).join(''):empty('ไม่มีคำขอใหม่')}
 <details class="wkd"><summary>บัญชีที่ใช้งานอยู่ ${appr.length} บัญชี${rej.length?` · ถูกปฏิเสธ ${rej.length}`:''}<span>จัดการสิทธิ์</span></summary><div class="wb">
 ${appr.map(p=>`<div class="wr"><span>${esc(mname(p.member_id))} <span class="mute small">· ${esc(emailOf(p.user_id))}</span></span><span>${p.is_admin?'<span class="chip or">แอดมิน</span>':''}</span><span class="tka">${p.user_id===session.user.id?'<span class="mute small">บัญชีของคุณ</span>':`<button data-act="toggleAdmin" data-id="${esc(p.user_id)}" data-confirm="1">${p.is_admin?'ถอดแอดมิน':'ตั้งเป็นแอดมิน'}</button><button data-act="kick" data-id="${esc(p.user_id)}" data-confirm="1">ถอดบัญชี</button>`}</span></div>`).join('')}
 ${rej.map(p=>`<div class="wr"><span class="mute">${esc(emailOf(p.user_id))} · ถูกปฏิเสธ</span><span></span><span class="tka"><button data-act="kick" data-id="${esc(p.user_id)}" data-confirm="1">ลบคำขอ</button></span></div>`).join('')}</div></details>${lineCard()}</section>`;
}
async function setProf(id,patch){const {data,error}=await sb.from('profiles').update(patch).eq('user_id',id).select('user_id');if(error){toast(errMsg(error));return false}if(!data||!data.length){toast('บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้');return false}await reload('profiles');return true}

/* ---------- modal & forms ---------- */
let mSave=null,mDel=null;
function modal(title,body,save,delFn){
 mSave=save;mDel=delFn||null;
 $('#mdl').innerHTML=`<div class="mbk"><form class="mbox" id="mf" novalidate><div class="mh"><h2>${esc(title)}</h2><button type="button" class="x" data-close aria-label="ปิด">×</button></div><div class="mb">${body}</div><div class="mf">${delFn?'<button type="button" class="btn ghost danger" id="mdel">ลบ</button>':''}<span style="flex:1"></span><button type="button" class="btn ghost" data-close>ยกเลิก</button><button class="btn" type="submit">บันทึก</button></div></form></div>`;
 const f=$('#mf');f.querySelector('input,select')?.focus();
 f.addEventListener('submit',async e=>{e.preventDefault();const ok=await mSave(new FormData(f),f);if(ok)closeModal()});
 const d=$('#mdel');if(d)d.addEventListener('click',async()=>{if(d.dataset.c){if(await mDel())closeModal()}else{d.dataset.c=1;d.textContent='กดอีกครั้งเพื่อยืนยันการลบ'}});
}
function closeModal(){$('#mdl').innerHTML='';render()}
function closeModalQuiet(){$('#mdl').innerHTML=''}
const memOpts=(sel,blank)=>(blank?'<option value="">— ไม่ระบุ —</option>':'')+S.members.map(m=>`<option value="${esc(m.id)}" ${m.id===sel?'selected':''}>${esc(m.name)}</option>`).join('');
const memPick=(sel)=>S.members.map(m=>`<label class="pk"><input type="checkbox" name="team" value="${esc(m.id)}" ${(sel||[]).includes(m.id)?'checked':''}><span>${esc(m.name)}</span></label>`).join('');
const opts=(o,sel)=>Object.entries(o).map(([k,v])=>`<option value="${k}" ${k===sel?'selected':''}>${v[0]}</option>`).join('');
const g=(f,k)=>String(f.get(k)||'').trim();

function taskForm(t){
 const n=!t;t=t||{title:'',owner:me.id,team:[],start:today(),due:addD(today(),7),pri:'normal',progress:0,note:''};
 modal(n?'เพิ่มงาน':'แก้ไขงาน',`<label class="f">ชื่องาน<input name="title" maxlength="120" value="${esc(t.title)}"></label>
 <label class="f">ผู้ควบคุมงาน<select name="owner">${memOpts(t.owner,1)}</select></label>
 <div class="f">ทีมที่ช่วย<div class="pick">${memPick(t.team)}</div></div>
 <div class="f2"><label class="f">วันเริ่ม<input type="date" name="start" value="${esc(t.start)}"></label><label class="f">เดดไลน์ (ถ้ามี)<input type="date" name="due" value="${esc(t.due)}"></label></div>
 <div class="f2"><label class="f">ความสำคัญ<select name="pri">${opts(PRI,t.pri)}</select></label><label class="f">ความคืบหน้า <output>${+t.progress||0}%</output><input type="range" name="progress" min="0" max="100" step="5" value="${+t.progress||0}"></label></div>
 <label class="f">รายละเอียด<textarea name="note" rows="3" maxlength="600">${esc(t.note)}</textarea></label>`,
 async f=>{const o=g(f,'owner'),d={title:g(f,'title'),owner:o,team:f.getAll('team').filter(x=>x!==o),start:g(f,'start'),due:g(f,'due'),pri:g(f,'pri')||'normal',progress:+f.get('progress')||0,note:g(f,'note')};
  if(!d.title){toast('กรอกชื่องาน');return false}
  if(isD(d.start)&&isD(d.due)&&d.start>d.due){toast('วันเริ่มต้องไม่เกินเดดไลน์');return false}
  return put('tasks',n?newId():t.id,d)},n||!isAdm?null:()=>del('tasks',t.id));
}
function missionForm(x,date){
 const n=!x;x=x||{title:'',date:date||today(),s:'16:00',e:'18:00',team:[me.id],place:'',note:''};
 modal(n?'เพิ่มภารกิจ':'แก้ไขภารกิจ',`<label class="f">ภารกิจ<input name="title" maxlength="120" value="${esc(x.title)}"></label>
 <label class="f">วันที่<input type="date" name="date" value="${esc(x.date)}"></label>
 <div class="f2"><label class="f">เริ่ม<input type="time" name="s" value="${esc(x.s)}"></label><label class="f">จบ<input type="time" name="e" value="${esc(x.e)}"></label></div>
 <div class="f">ผู้รับผิดชอบ<div class="pick">${memPick(x.team)}</div></div>
 <label class="f">สถานที่<input name="place" maxlength="80" value="${esc(x.place)}"></label>
 <label class="f">หมายเหตุ<textarea name="note" rows="2" maxlength="400">${esc(x.note)}</textarea></label>`,
 async f=>{const d={title:g(f,'title'),date:g(f,'date'),s:g(f,'s'),e:g(f,'e'),team:f.getAll('team'),place:g(f,'place'),note:g(f,'note')};
  if(!d.title||!isD(d.date)||!isT(d.s)||!isT(d.e)){toast('กรอกชื่อ วันที่ และเวลาให้ครบ');return false}
  if(t2m(d.e)<=t2m(d.s)){toast('เวลาจบต้องหลังเวลาเริ่ม');return false}
  return put('missions',n?newId():x.id,d)},n||!isAdm?null:()=>del('missions',x.id));
}
function gearForm(it){
 const n=!it;it=it||{name:'',code:'',cat:GCAT[0],status:'ready',holder:'',back:'',note:''};
 modal(n?'เพิ่มอุปกรณ์':'แก้ไขอุปกรณ์',`<label class="f">ชื่ออุปกรณ์<input name="name" maxlength="100" value="${esc(it.name)}"></label>
 <div class="f2"><label class="f">รหัส<input name="code" maxlength="30" value="${esc(it.code)}"></label><label class="f">หมวด<select name="cat">${GCAT.map(c=>`<option ${c===it.cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label></div>
 <label class="f">สถานะ<select name="status">${opts(GST,it.status)}</select></label>
 <div class="f2"><label class="f">ผู้ยืม<select name="holder">${memOpts(it.holder,1)}</select></label><label class="f">กำหนดคืน<input type="date" name="back" value="${esc(it.back)}"></label></div>
 <label class="f">หมายเหตุ (อาการเสีย ร้านซ่อม ฯลฯ)<textarea name="note" rows="2" maxlength="400">${esc(it.note)}</textarea></label>`,
 async f=>{const d={name:g(f,'name'),code:g(f,'code'),cat:g(f,'cat'),status:g(f,'status')||'ready',holder:g(f,'holder'),back:g(f,'back'),note:g(f,'note')};
  if(!d.name){toast('กรอกชื่ออุปกรณ์');return false}
  if(d.status!=='borrowed'){d.holder='';d.back=''}
  return put('gear',n?newId():it.id,d)},n||!isAdm?null:()=>del('gear',it.id));
}
const gname=id=>{const x=byId(S.gear,id);return x?x.name+(x.code?' ('+x.code+')':''):'อุปกรณ์ที่ถูกลบ'};
const condBox=(p,v)=>`<div class="f2"><label class="f">สภาพอุปกรณ์<select name="${p}">${COND.map(c=>`<option ${c===v?'selected':''}>${esc(c)}</option>`).join('')}</select></label><label class="f">รายละเอียดสภาพ<input name="${p}d" maxlength="200" placeholder="เช่น เลนส์มีรอยขนแมว"></label></div>`;
const condVal=(f,p)=>[g(f,p),g(f,p+'d')].filter(Boolean).join(' · ');
function gearLog(){
 const L=S.gear_log.slice().sort((a,b)=>b.out_at.localeCompare(a.out_at)).slice(0,50);
 return `<section class="card"><div class="ch"><h2>ประวัติการเบิกยืม</h2><span class="mute small">ล่าสุด ${L.length} รายการ</span></div>
 ${L.length?`<div class="tlw"><table class="glog"><thead><tr><th>อุปกรณ์</th><th>ผู้ยืม</th><th>วันเวลายืม</th><th>สภาพตอนยืม</th><th>กำหนดคืน</th><th>วันเวลาคืน</th><th>สภาพตอนคืน</th></tr></thead><tbody>${L.map(l=>{const late=!l.back_at&&isD(l.due)&&l.due<today();
  return `<tr><td>${esc(gname(l.gear_id))}</td><td>${esc(mname(l.who))}</td><td>${fmtDT(l.out_at)}</td><td>${esc(l.cond_out||'—')}</td><td>${fmtD(l.due)}</td><td>${l.back_at?fmtDT(l.back_at):`<span class="chip ${late?'bad':'warn'}">${late?'เลยกำหนด':'ยังไม่คืน'}</span>`}</td><td>${esc(l.cond_back||'—')}</td></tr>`}).join('')}</tbody></table></div>`:empty('ยังไม่มีการเบิกยืม')}</section>`;
}
function borrowForm(it){
 modal('เบิกยืม · '+it.name,`<label class="f">ผู้ยืม<select name="who">${memOpts(me.id)}</select></label>
 <div class="f2"><label class="f">วันเวลาที่ยืม<input type="datetime-local" name="out_at" value="${nowDT()}"></label><label class="f">กำหนดคืน<input type="date" name="due" value="${addD(today(),3)}"></label></div>
 ${condBox('co','สมบูรณ์')}`,
 async f=>{const d={gear_id:it.id,who:g(f,'who'),out_at:g(f,'out_at').slice(0,16),due:g(f,'due'),cond_out:condVal(f,'co'),back_at:'',cond_back:''};
  if(!d.who||!/T\d\d:\d\d$/.test(d.out_at)){toast('เลือกผู้ยืมและวันเวลาที่ยืม');return false}
  if(isD(d.due)&&d.due<d.out_at.slice(0,10)){toast('กำหนดคืนต้องไม่ก่อนวันที่ยืม');return false}
  if(!await put('gear_log',newId(),d))return false;
  return put('gear',it.id,{...strip(it),status:'borrowed',holder:d.who,back:d.due})});
}
function returnForm(it,st){
 const l=openLog(it.id);
 modal('รับคืน · '+it.name,`<p class="small" style="margin:0">ผู้ยืม <b>${esc(mname(l?.who||it.holder))}</b> · ยืมเมื่อ ${fmtDT(l?.out_at)} · สภาพตอนยืม ${esc(l?.cond_out||'—')}</p>
 <label class="f">วันเวลาที่คืน<input type="datetime-local" name="back_at" value="${nowDT()}"></label>
 ${condBox('cb','สมบูรณ์')}
 <label class="f">สถานะหลังคืน<select name="st">${opts({ready:GST.ready,repair:GST.repair,broken:GST.broken},st&&st!=='borrowed'?st:'ready')}</select></label>`,
 async f=>{const back=g(f,'back_at').slice(0,16);
  if(!/T\d\d:\d\d$/.test(back)){toast('กรอกวันเวลาที่คืน');return false}
  if(l&&back<l.out_at){toast('เวลาคืนต้องหลังเวลายืม');return false}
  if(l&&!await put('gear_log',l.id,{...strip(l),back_at:back,cond_back:condVal(f,'cb')}))return false;
  return put('gear',it.id,{...strip(it),status:g(f,'st')||'ready',holder:'',back:''})});
}
const crow=c=>`<div class="crow"><select name="cd" aria-label="วัน">${[1,2,3,4,5,6,0].map(i=>`<option value="${i}" ${+c.d===i?'selected':''}>${DAYF[i]}</option>`).join('')}</select><input type="time" name="cs" value="${esc(c.s)}" aria-label="เริ่ม"><input type="time" name="ce" value="${esc(c.e)}" aria-label="จบ"><button type="button" class="rm" data-act="rmrow" aria-label="ลบคาบนี้">×</button><input class="cs" name="cj" maxlength="60" placeholder="วิชา" value="${esc(c.subj)}" aria-label="วิชา"></div>`;
function memberForm(m){
 const n=!m;m=m||{name:'นนร.',role:'นักถ่ายภาพ',year:'ชั้น 1',classes:[]};
 modal(n?'เพิ่มสมาชิก':'แก้ไขสมาชิก',`<label class="f">ชื่อ<input name="name" maxlength="40" value="${esc(m.name)}"></label>
 <div class="f2"><label class="f">ตำแหน่ง/ฝ่าย<input name="role" maxlength="60" value="${esc(m.role)}"></label><label class="f">ชั้น<select name="year">${[...new Set(['ชั้น 1','ชั้น 2','ชั้น 3','ชั้น 4','ชั้น 5',m.year].filter(Boolean))].map(y=>`<option ${y===m.year?'selected':''}>${esc(y)}</option>`).join('')}</select></label></div>
 <div class="f">ตารางเรียน (รวมเรียนช่วงค่ำ 19:00–22:00 และวันเสาร์–อาทิตย์)<div class="crows" id="crows">${(m.classes||[]).slice().sort((a,b)=>((+a.d+6)%7)-((+b.d+6)%7)||t2m(a.s)-t2m(b.s)).map(crow).join('')}</div><button type="button" class="btn ghost sm" data-act="addrow">+ เพิ่มคาบเรียน</button></div>
 <label class="pk"><input type="checkbox" name="all"><span>ใช้ตารางเรียนนี้กับทุกคนใน${esc(m.year||'ชั้นเดียวกัน')}</span></label>
 `,
 async (f,el)=>{const cls=[...el.querySelectorAll('.crow')].map(r=>({d:+r.querySelector('[name=cd]').value,s:r.querySelector('[name=cs]').value,e:r.querySelector('[name=ce]').value,subj:r.querySelector('[name=cj]').value.trim()})).filter(c=>isT(c.s)&&isT(c.e)&&t2m(c.e)>t2m(c.s));
  const d={name:g(f,'name'),role:g(f,'role'),year:g(f,'year'),classes:cls,ord:m.ord??99};
  if(!d.name){toast('กรอกชื่อ');return false}
  if(!await put('members',n?newId():m.id,d))return false;
  if(f.get('all')&&d.year){const L=S.members.filter(x=>x.id!==m.id&&x.year===d.year);for(const x of L)await put('members',x.id,{...strip(x),classes:cls});toast('ใช้ตารางเรียนกับ '+(L.length+1)+' คนใน'+d.year+'แล้ว')}
  return true},n||!isAdm||m.id===me.id?null:()=>del('members',m.id));
}

/* ---------- push notifications ---------- */
let pushOn=null,lineSt=null,swReg=null,emails=null;
const emailOf=id=>(emails&&emails.get(id))||'';
async function loadEmails(){const {data}=await sb.rpc('admin_emails');emails=new Map((data||[]).map(r=>[r.user_id,r.email]));if(ui.view==='team')render()}
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function pushEnv(){if(isIOS()&&!standalone())return 'ios';if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))return 'unsupported';if(Notification.permission==='denied')return 'denied';return 'ok'}
const b64u=s=>{const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
async function getReg(){if(swReg)return swReg;if(!('serviceWorker' in navigator))return null;try{swReg=await navigator.serviceWorker.register('sw.js');return swReg}catch(e){return null}}
async function savePushSub(sub){const j=sub.toJSON();const {error}=await sb.from('push_subs').upsert({endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,ua:navigator.userAgent.slice(0,290),user_id:session.user.id},{onConflict:'endpoint'});return error}
async function checkPush(){
 if(pushEnv()!=='ok'){pushOn=false;return}
 const reg=await getReg();const sub=reg&&await reg.pushManager.getSubscription();
 pushOn=!!sub&&Notification.permission==='granted';
 if(!pushOn)return;
 const {data}=await sb.from('push_subs').select('id').eq('endpoint',sub.endpoint).maybeSingle();
 if(!data)await savePushSub(sub);
}
async function enablePush(){
 const env=pushEnv();if(env!=='ok')return toast(env==='ios'?'บน iPhone ต้องเพิ่มเว็บไปยังหน้าจอโฮม แล้วเปิดจากไอคอนก่อน':env==='denied'?'การแจ้งเตือนถูกบล็อก เปิดได้ในการตั้งค่าเบราว์เซอร์':'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน');
 const perm=await Notification.requestPermission();if(perm!=='granted')return toast('ยังไม่ได้อนุญาตการแจ้งเตือน');
 const reg=await getReg();if(!reg)return toast('เปิดการแจ้งเตือนไม่สำเร็จ');
 try{const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(VAPID)});
  const error=await savePushSub(sub);
  if(error)throw error;pushOn=true;toast('เปิดการแจ้งเตือนแล้ว');render();testPush(true)}catch(e){toast('เปิดการแจ้งเตือนไม่สำเร็จ: '+(e.message||e))}
}
async function disablePush(){const reg=await getReg();const sub=reg&&await reg.pushManager.getSubscription();if(sub){await sb.from('push_subs').delete().eq('endpoint',sub.endpoint);await sub.unsubscribe()}pushOn=false;toast('ปิดการแจ้งเตือนบนเครื่องนี้แล้ว');render()}
async function testPush(quiet){const {data,error}=await sb.functions.invoke('notify',{body:{type:'test'}});if(error)return toast('ส่งทดสอบไม่สำเร็จ');if(!quiet)toast(data&&data.sent?'ส่งแจ้งเตือนทดสอบแล้ว':'ยังไม่มีเครื่องที่เปิดการแจ้งเตือน')}
function pushBox(compact){
 const env=pushEnv();
 if(pushOn)return compact?'':`<p class="mute small" style="margin:0">เครื่องนี้เปิดการแจ้งเตือนอยู่</p><div class="filters"><button type="button" class="btn ghost sm" data-act="pushTest">ส่งแจ้งเตือนทดสอบ</button><button type="button" class="btn ghost sm" data-act="pushOff">ปิดบนเครื่องนี้</button></div>`;
 const why='แจ้งเมื่อได้รับมอบหมายงานหรือภารกิจ และเตือนตอน 07:00 เมื่องานใกล้เดดไลน์';
 const body=env==='ios'?`<p class="small" style="margin:0">บน iPhone/iPad: กดปุ่ม <b>แชร์</b> (สี่เหลี่ยมมีลูกศรขึ้น) → <b>เพิ่มไปยังหน้าจอโฮม</b> แล้วเปิด HELLFACT จากไอคอนบนหน้าจอ จากนั้นกลับมากดเปิดการแจ้งเตือนที่นี่</p>`
  :env==='denied'?`<p class="small" style="margin:0">เบราว์เซอร์บล็อกการแจ้งเตือนของเว็บนี้ไว้ กดไอคอนแม่กุญแจข้างช่อง URL → การแจ้งเตือน → อนุญาต แล้วรีเฟรชหน้า</p>`
  :env==='unsupported'?`<p class="small" style="margin:0">เบราว์เซอร์นี้ไม่รองรับ ลองเปิดด้วย Chrome หรือ Safari เวอร์ชันล่าสุด</p>`
  :`<button type="button" class="btn sm" data-act="pushOn">เปิดการแจ้งเตือน</button>`;
 return compact?`<section class="card" style="border-color:var(--or);display:grid;gap:8px"><div class="ch" style="margin:0"><h3>🔔 เปิดการแจ้งเตือนบนเครื่องนี้</h3><button type="button" class="lnk" style="background:none;border:0" data-act="pushHide">ไว้ทีหลัง</button></div><p class="mute small" style="margin:0">${why}</p>${body}</section>`:`<p class="mute small" style="margin:0">${why}</p>${body}`;
}
const pushHidden=()=>{try{return localStorage.getItem('hf-push-hide')===today()}catch(e){return false}};
function lineCard(){
 if(lineSt===null)return '<p class="mute small">กำลังโหลดสถานะ LINE…</p>';
 const ok=lineSt.token&&lineSt.secret,grp=lineSt.group;
 return `<details class="wkd" ${ok&&grp?'':'open'}><summary>บอท LINE ${ok&&grp?'<span class="chip ok">เชื่อมกลุ่มแล้ว</span>':ok?'<span class="chip warn">รอเชิญบอทเข้ากลุ่ม</span>':'<span class="chip">ยังไม่ได้ตั้งค่า</span>'}<span>สรุปงานเข้ากลุ่ม</span></summary><div class="wb" style="display:grid;gap:10px">
 <p class="small mute" style="margin:0">บอทจะส่งสรุปเข้ากลุ่มตอน 07:00 เฉพาะวันที่มีงานส่งวันนี้หรือพรุ่งนี้ (ประหยัดโควตาฟรี) และตอบทันทีเมื่อมีคนพิมพ์ <b>งาน</b> ในกลุ่ม (ไม่เสียโควตา)</p>
 <div class="f">Webhook URL (นำไปใส่ใน LINE Developers)<div class="grow"><input readonly value="${esc(LINE_HOOK)}" id="lhook" aria-label="Webhook URL"><button type="button" data-act="copyHook">คัดลอก</button></div></div>
 <form id="lf" style="display:grid;gap:8px"><input name="token" autocomplete="off" placeholder="${lineSt.token?'Channel access token (ตั้งไว้แล้ว — กรอกเพื่อเปลี่ยน)':'Channel access token'}" aria-label="Channel access token"><input name="secret" autocomplete="off" placeholder="${lineSt.secret?'Channel secret (ตั้งไว้แล้ว — กรอกเพื่อเปลี่ยน)':'Channel secret'}" aria-label="Channel secret"><button class="btn sm" type="submit">บันทึกการตั้งค่า LINE</button></form></div></details>`;
}
async function loadLineSt(){const {data}=await sb.rpc('line_status');lineSt=data||{};if(ui.view==='team')render()}

/* ---------- gate ---------- */
const LOGO='<div class="logo"><svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2c1 6 8 8.5 8 17a8 8 0 0 1-16 0c0-4 2-6.5 4-8 0 3 1 5 3 5.5-1-5.5 0-10.5 1-14.5z" fill="#ff7a1a"/><path d="M16 17c2 2 4 3 4 6a4 4 0 0 1-8 0c0-2 1-3 2-4 0 1 1 2 2 2 0-1.2 0-2.8 0-4z" fill="#ffd2a8"/></svg>HELL<b>FACT</b></div>';
const out='<button class="btn ghost sm" data-act="logout" style="margin-top:10px">ออกจากระบบ</button>';
function gform(id,fn){const f=$('#'+id);if(f)f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('[type=submit]');b.disabled=true;try{await fn(new FormData(f))}finally{b.disabled=false}})}
async function gate(kind){
 const G=$('#gate');G.hidden=false;$('#mebtn').hidden=true;$('#main').innerHTML='';
 const box=h=>{G.innerHTML=`<div class="gbox">${LOGO}${h}</div>`};
 if(kind==='load')return box('<p class="mute">กำลังโหลดข้อมูลชมรม…</p>');
 if(kind==='err')return box('<h2>โหลดเว็บไม่สำเร็จ</h2><p class="mute">ตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้านี้อีกครั้ง</p>');
 if(kind==='login'){
  const L=gmode==='login',F=gmode==='forgot';
  box(`<h2>${F?'ลืมรหัสผ่าน':L?'เข้าสู่ระบบ':'สมัครสมาชิก'}</h2><p class="mute small">${F?'กรอกอีเมลที่ใช้สมัคร ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้':L?'สำหรับสมาชิกชมรม HELLFACT':'สมัครด้วยอีเมล แล้วเลือกชื่อของคุณ แอดมินจะอนุมัติให้เข้าใช้งาน'}</p>
  <form class="gform" id="af" style="border:0;padding-top:4px"><input name="email" type="email" autocomplete="email" placeholder="อีเมล" aria-label="อีเมล" required>
  ${F?'':`<input name="pw" type="password" autocomplete="${L?'current-password':'new-password'}" placeholder="รหัสผ่าน${L?'':' (อย่างน้อย 8 ตัว)'}" aria-label="รหัสผ่าน" required>`}
  ${!L&&!F?'<input name="pw2" type="password" autocomplete="new-password" placeholder="ยืนยันรหัสผ่าน" aria-label="ยืนยันรหัสผ่าน" required>':''}
  <button class="btn" type="submit">${F?'ส่งลิงก์ตั้งรหัสใหม่':L?'เข้าสู่ระบบ':'สมัครสมาชิก'}</button></form>
  <div class="filters" style="margin-top:14px">${L?'<button class="fc" data-act="gmode" data-n="signup">ยังไม่มีบัญชี? สมัครสมาชิก</button><button class="fc" data-act="gmode" data-n="forgot">ลืมรหัสผ่าน</button>':'<button class="fc" data-act="gmode" data-n="login">มีบัญชีแล้ว? เข้าสู่ระบบ</button>'}</div>`);
  gform('af',async f=>{const email=g(f,'email'),pw=String(f.get('pw')||'');
   if(F){const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});toast(error?'ส่งไม่สำเร็จ: '+error.message:'ส่งลิงก์ไปที่อีเมลแล้ว');return}
   if(L){const {error}=await sb.auth.signInWithPassword({email,password:pw});if(error)toast(/invalid/i.test(error.message)?'อีเมลหรือรหัสผ่านไม่ถูกต้อง':/confirm/i.test(error.message)?'ยังไม่ได้ยืนยันอีเมล ตรวจกล่องจดหมายของคุณ':error.message);return}
   if(pw.length<8)return toast('รหัสผ่านต้องมีอย่างน้อย 8 ตัว');if(pw!==f.get('pw2'))return toast('รหัสผ่านสองช่องไม่ตรงกัน');
   const {data,error}=await sb.auth.signUp({email,password:pw,options:{emailRedirectTo:location.origin+location.pathname}});
   if(error)return toast(/registered/i.test(error.message)?'อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ':error.message);
   if(!data.session){gmode='login';box('<h2>ตรวจอีเมลของคุณ</h2><p class="mute">เราส่งลิงก์ยืนยันไปที่ <b>'+esc(email)+'</b> กดลิงก์นั้นแล้วกลับมาเข้าสู่ระบบ</p><button class="btn" data-act="gmode" data-n="login">กลับไปหน้าเข้าสู่ระบบ</button>')}});
  return;
 }
 if(kind==='recover'){box('<h2>ตั้งรหัสผ่านใหม่</h2><form class="gform" id="rf" style="border:0"><input name="pw" type="password" autocomplete="new-password" placeholder="รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)" aria-label="รหัสผ่านใหม่"><button class="btn" type="submit">บันทึกรหัสผ่าน</button></form>');
  gform('rf',async f=>{const pw=String(f.get('pw')||'');if(pw.length<8)return toast('รหัสผ่านต้องมีอย่างน้อย 8 ตัว');const {error}=await sb.auth.updateUser({password:pw});if(error)return toast(error.message);recovery=false;toast('ตั้งรหัสผ่านใหม่แล้ว');start()});return}
 const email=esc(session?.user?.email||'');
 if(kind==='pick'){
  box('<p class="mute">กำลังโหลดรายชื่อ…</p>');
  const {data:L,error}=await sb.rpc('unclaimed_members');
  if(error)return box('<h2>โหลดรายชื่อไม่สำเร็จ</h2><p class="mute">'+esc(error.message)+'</p>'+out);
  let pg=null;
  box(`<h2>เลือกชื่อของคุณ</h2><p class="mute small">เข้าสู่ระบบเป็น ${email} · เลือกชื่อแล้วรอแอดมินอนุมัติ</p>
  <form id="pf"><div class="glist">${(L||[]).map(m=>(m.year!==pg?`<b class="small" style="color:var(--or2);margin-top:6px">${esc(pg=m.year)||'ไม่ระบุชั้น'}</b>`:'')+`<label class="pk" style="display:block"><input type="radio" name="mid" value="${esc(m.id)}"><span class="gm" style="border-radius:12px">${esc(m.name)}</span></label>`).join('')}</div>
  <div class="gform"><b>ไม่มีชื่อของคุณ? พิมพ์ชื่อใหม่</b><input name="nm" maxlength="60" placeholder="นนร.ชื่อ นามสกุลย่อ" aria-label="ชื่อใหม่"><button class="btn" type="submit">ส่งคำขอเข้าร่วม</button></div></form>${out}`);
  gform('pf',async f=>{const mid=f.get('mid')||null,nm=g(f,'nm');if(!mid&&!nm)return toast('เลือกชื่อ หรือพิมพ์ชื่อใหม่');
   const {error}=await sb.from('profiles').insert({user_id:session.user.id,member_id:nm?null:mid,requested_name:nm||null});
   if(error)return toast(errMsg(error));start()});
  return;
 }
 if(kind==='pending')return box(`<h2>รอแอดมินอนุมัติ</h2><p class="mute">ส่งคำขอเข้าร่วมในชื่อ <b>${esc(prof.requested_name||'')}</b> แล้ว (${email}) หน้านี้จะเปิดให้อัตโนมัติเมื่อแอดมินอนุมัติ</p><div class="filters"><button class="btn sm" data-act="recheck">ตรวจสอบอีกครั้ง</button><button class="btn ghost sm" data-act="rerequest">เปลี่ยนชื่อที่ขอ</button></div>${out}`);
 if(kind==='rejected')return box(`<h2>คำขอไม่ได้รับการอนุมัติ</h2><p class="mute">ติดต่อแอดมินของชมรม หรือส่งคำขอใหม่</p><button class="btn sm" data-act="rerequest">ส่งคำขอใหม่</button>${out}`);
 if(kind==='nomember')return box(`<h2>ไม่พบชื่อที่ผูกกับบัญชีนี้</h2><p class="mute">ชื่อของคุณอาจถูกลบออกจากรายชื่อ ติดต่อแอดมินของชมรม</p>${out}`);
}
async function start(){
 if(ch){sb.removeChannel(ch);ch=null}
 for(const k of TABLES)S[k]=[];prof=null;me=null;loaded=false;
 if(recovery)return gate('recover');
 if(!session)return gate('login');
 gate('load');
 await loadProf();
 if(prof?.status==='approved'){await Promise.all(TABLES.map(t=>sb.from(t).select('*').then(({data})=>{S[t]=data||[]})));loaded=true}
 subscribe();refresh();
 if(prof?.status==='approved')checkPush().then(()=>{if(me)render()});
}

/* ---------- render ---------- */
const V={today:vToday,time:vTime,tasks:vTasks,plan:vPlan,gear:vGear,team:vTeam};
function render(){
 if(!me||!$('#gate').hidden)return;
 const v=(location.hash||'').slice(1);ui.view=V[v]?v:'today';
 document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.dataset.v===ui.view));
 const mb=$('#mebtn');mb.hidden=false;mb.innerHTML=av(me)+`<span>${esc(me.name)}</span>`;
 const foc=document.activeElement&&document.activeElement.id==='q';
 const y=scrollY;$('#main').innerHTML=V[ui.view]();scrollTo(0,y);
 if(foc){const q=$('#q');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}}
}
function refresh(){
 S.members.sort((a,b)=>(a.ord??99)-(b.ord??99)||(a.name||'').localeCompare(b.name||'','th'));
 if(recovery)return;
 if(!session)return gate('login');
 if(!prof)return gate('pick');
 if(prof.status!=='approved')return gate(prof.status);
 if(!loaded)return gate('load');
 me=mem(prof.member_id)||null;isAdm=!!prof.is_admin;
 if(!me)return gate('nomember');
 $('#gate').hidden=true;
 if(!$('#mdl').innerHTML)render();
}

/* ---------- events ---------- */
/* ---------- actions: one handler per data-act ---------- */
const byId=(list,id)=>list.find(x=>x.id===id);
async function logout(){
 closeModalQuiet();
 try{const reg=await getReg();const sub=reg&&await reg.pushManager.getSubscription();
  if(sub){await sb.from('push_subs').delete().eq('endpoint',sub.endpoint);await sub.unsubscribe()}}catch(e){}
 pushOn=null;lineSt=null;emails=null;await sb.auth.signOut();
}
async function approve(id){
 const p=S.profiles.find(p=>p.user_id===id);if(!p)return;
 let mid=p.member_id;
 if(!mid){mid=newId();if(!await put('members',mid,{name:p.requested_name||emailOf(id)||'สมาชิกใหม่',role:'นักถ่ายภาพ',year:'',ord:99,classes:[]}))return}
 if(await setProf(id,{status:'approved',member_id:mid}))toast('อนุมัติแล้ว');
}
async function bumpProgress(id,n){
 const t=byId(S.tasks,id);if(!t)return;
 const cur=+t.progress||0,p=n==='100'?100:Math.max(0,Math.min(100,cur+(+n)));
 if(p!==cur)await put('tasks',id,{...strip(t),progress:p});
}
function shiftMonth(n){
 const [y,m]=ui.month.split('-').map(Number),d=new Date(y,m-1+n,1);
 ui.month=ymd(d).slice(0,7);ui.sel=ui.month===today().slice(0,7)?today():ymd(d);
}
function accountModal(){
 modal('บัญชีของฉัน',`<p style="margin:0"><b>${esc(me.name)}</b>${isAdm?' <span class="chip or">แอดมิน</span>':''}<br><span class="mute small">${esc(session.user.email||'')}</span></p>
 <label class="f">เปลี่ยนรหัสผ่าน (เว้นว่างถ้าไม่เปลี่ยน)<input name="pw" type="password" autocomplete="new-password" placeholder="รหัสผ่านใหม่ อย่างน้อย 8 ตัว"></label>
 <div class="f"><b style="color:var(--ink)">การแจ้งเตือน</b>${pushBox(false)}</div>
 <button type="button" class="btn ghost" data-act="logout">ออกจากระบบ</button>`,
 async f=>{const pw=String(f.get('pw')||'');if(!pw)return true;
  if(pw.length<8){toast('รหัสผ่านต้องมีอย่างน้อย 8 ตัว');return false}
  const {error}=await sb.auth.updateUser({password:pw});if(error){toast(error.message);return false}
  toast('เปลี่ยนรหัสผ่านแล้ว');return true});
}
const rerender=fn=>(a,d)=>{fn(a,d);render()};
const ACTIONS={
 newTask:()=>taskForm(),
 editTask:(a,{id})=>{const t=byId(S.tasks,id);if(t)taskForm(t)},
 prog:(a,{id,n})=>bumpProgress(id,n),
 newMission:(a,{date})=>missionForm(null,date),
 editMission:(a,{id})=>{const x=byId(S.missions,id);if(x)missionForm(x)},
 newGear:()=>gearForm(),
 editGear:(a,{id})=>{const x=byId(S.gear,id);if(x)gearForm(x)},
 borrowGear:(a,{id})=>{const x=byId(S.gear,id);if(x)borrowForm(x)},
 returnGear:(a,{id})=>{const x=byId(S.gear,id);if(x)returnForm(x)},
 newMember:()=>memberForm(),
 editMember:(a,{id})=>{const x=mem(id);if(x)memberForm(x)},
 addrow:()=>$('#crows').insertAdjacentHTML('beforeend',crow({d:1,s:'08:30',e:'12:00',subj:''})),
 rmrow:a=>a.closest('.crow').remove(),
 day:rerender((a,{d})=>{ui.day=d}),
 wk:rerender((a,{n})=>{ui.day=addD(ui.day,+n)}),
 mon:rerender((a,{n})=>shiftMonth(+n)),
 sel:rerender((a,{d})=>{ui.sel=d}),
 tf:rerender((a,{n})=>{ui.tf=n}),
 gc:rerender((a,{n})=>{ui.gc=n}),
 gmode:(a,{n})=>{gmode=n;gate('login')},
 pushOn:()=>{closeModalQuiet();return enablePush()},
 pushOff:()=>{closeModalQuiet();return disablePush()},
 pushTest:()=>testPush(),
 pushHide:rerender(()=>{try{localStorage.setItem('hf-push-hide',today())}catch(e){}}),
 copyHook:async()=>{try{await navigator.clipboard.writeText(LINE_HOOK);toast('คัดลอกแล้ว')}catch(e){$('#lhook').select()}},
 logout:()=>logout(),
 recheck:async()=>{await loadProf();start()},
 rerequest:async()=>{await sb.from('profiles').delete().eq('user_id',session.user.id);start()},
 approve:(a,{id})=>approve(id),
 reject:(a,{id})=>setProf(id,{status:'rejected'}),
 toggleAdmin:(a,{id})=>{const p=S.profiles.find(p=>p.user_id===id);if(p)return setProf(id,{is_admin:!p.is_admin})},
 kick:async(a,{id})=>{const {error}=await sb.from('profiles').delete().eq('user_id',id);if(error)toast(errMsg(error));else await reload('profiles')},
 account:()=>accountModal(),
};
document.addEventListener('click',async e=>{
 if(e.target.closest('[data-close]')){closeModal();return}
 const a=e.target.closest('[data-act]');if(!a)return;
 if(a.dataset.confirm&&!a.dataset.c){a.dataset.c=1;a.textContent='กดอีกครั้งเพื่อยืนยัน';return}
 const fn=ACTIONS[a.dataset.act];if(fn)await fn(a,a.dataset);
});
document.addEventListener('input',e=>{
 if(e.target.id==='q'){ui.q=e.target.value;const L=$('#tlist');if(L)L.innerHTML=taskList()}
 if(e.target.type==='range'){const o=e.target.parentElement.querySelector('output');if(o)o.textContent=e.target.value+'%'}
});
document.addEventListener('change',async e=>{
 const id=e.target.dataset&&e.target.dataset.gst;if(!id)return;
 const it=S.gear.find(x=>x.id===id);if(!it)return;const st=e.target.value;
 if(st==='borrowed')return borrowForm(it);
 if(it.status==='borrowed')return returnForm(it,st);
 await put('gear',id,{...strip(it),status:st,holder:'',back:''});
});
document.addEventListener('submit',async e=>{if(e.target.id!=='lf')return;e.preventDefault();const f=new FormData(e.target);const {error}=await sb.rpc('set_line_config',{token:String(f.get('token')||''),secret:String(f.get('secret')||'')});if(error)return toast(errMsg(error));toast('บันทึกการตั้งค่า LINE แล้ว');lineSt=null;loadLineSt()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#mdl').innerHTML)closeModal()});
addEventListener('hashchange',()=>{render();scrollTo(0,0)});
setInterval(()=>{if(me&&!$('#mdl').innerHTML&&(ui.view==='today'||ui.view==='time'))render()},60000);

/* ---------- boot ---------- */
if(!window.supabase){gate('err')}else{
 sb=supabase.createClient(SB_URL,SB_KEY);
 sb.auth.onAuthStateChange((ev,s2)=>{
  const was=session?.user?.id;session=s2;
  if(ev==='PASSWORD_RECOVERY'){recovery=true;setTimeout(()=>gate('recover'),0);return}
  if(ev==='INITIAL_SESSION'||ev==='SIGNED_OUT'||(ev==='SIGNED_IN'&&was!==s2?.user?.id))setTimeout(start,0);
 });
}
}
