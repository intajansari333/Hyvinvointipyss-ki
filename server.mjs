import http from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const DB_DIR=path.join(ROOT,'data');
const DB_FILE=path.join(DB_DIR,'store.json');
const PORT=Number(process.env.PORT||3000);
const HOST=process.env.HOST||'127.0.0.1';
const SESSION_MS=1000*60*60*8;
const sessions=new Map();
const baseServices=[
  ['hemoglobin',500],['glucose',500],['hba1c',1400],['cholesterol',800],['lipids',2000],['urine',400],['crp',800],['checkup',2600],['pressure',0],['stitches',600],['vision',600],['hearing',600],['ear',600],['body',1500],['outdoor',600]
].map(([key,priceCents])=>({id:key,key,priceCents,active:true}));
const demoUsers=[
  {email:'admin@demo.local',password:'AdminDemo!2026',role:'admin',name:'Demo Administrator'},
  {email:'intern@demo.local',password:'InternDemo!2026',role:'intern',name:'Demo Internship Student'},
  {email:'client@demo.local',password:'ClientDemo!2026',role:'client',name:'Demo Client'}
];
let state;
function hashPassword(password,salt=randomBytes(16).toString('hex')){return `${salt}:${scryptSync(password,salt,64).toString('hex')}`}
function verifyPassword(password,encoded){try{const [salt,hex]=encoded.split(':');const a=scryptSync(password,salt,64),b=Buffer.from(hex,'hex');return a.length===b.length&&timingSafeEqual(a,b)}catch{return false}}
async function save(){await writeFile(DB_FILE,JSON.stringify(state,null,2),'utf8')}
async function init(){await mkdir(DB_DIR,{recursive:true});if(existsSync(DB_FILE)){state=JSON.parse(await readFile(DB_FILE,'utf8'));state.users||=[];state.bookings||=[];state.histories||=[];state.events||=[];state.services||=baseServices;}
  else{const seedUsers=process.env.NODE_ENV==='production'?(process.env.INITIAL_ADMIN_EMAIL&&process.env.INITIAL_ADMIN_PASSWORD&&process.env.INITIAL_ADMIN_PASSWORD.length>=16?[{email:process.env.INITIAL_ADMIN_EMAIL,password:process.env.INITIAL_ADMIN_PASSWORD,role:'admin',name:'Administrator'}]:[]):demoUsers;state={users:seedUsers.map(u=>({id:randomBytes(12).toString('hex'),email:u.email,passwordHash:hashPassword(u.password),role:u.role,name:u.name,active:true,createdAt:new Date().toISOString()})),services:[...baseServices,{id:'video',key:'video',priceCents:500,active:false,durationMinutes:45}],bookings:[],histories:[],events:[]};await save()}}
function safeUser(u){return{id:u.id,email:u.email,name:u.name,role:u.role}}
function send(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(data))}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return[x.slice(0,i),decodeURIComponent(x.slice(i+1))]}))}
function currentUser(req){const token=cookies(req).hp_session;const s=token&&sessions.get(token);if(!s||s.expires<Date.now()){if(token)sessions.delete(token);return null}return state.users.find(u=>u.id===s.userId&&u.active)||null}
function requireRoles(user,...roles){return user&&roles.includes(user.role)}
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',chunk=>{data+=chunk;if(data.length>15000){reject(new Error('Request too large'));req.destroy()}});req.on('end',()=>{try{resolve(data?JSON.parse(data):{})}catch{reject(new Error('Invalid JSON'))}});req.on('error',reject)})}
function mime(file){return({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream'}
const staticFiles=new Set(['index.html','styles.css','app.js']);
function validDate(date){if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;const d=new Date(`${date}T12:00:00Z`);return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===date}
function helsinkiTime(date,time){const naive=Date.parse(`${date}T${time}:00Z`),part=new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Helsinki',timeZoneName:'shortOffset'}).formatToParts(new Date(naive)).find(x=>x.type==='timeZoneName')?.value||'GMT+2',m=part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);const offset=m?(Number(m[2])*60+Number(m[3]||0))*(m[1]==='-'?-1:1):120;return new Date(naive-offset*60000)}
function helsinkiToday(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Helsinki',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`}
function slotList(date){const d=new Date(`${date}T12:00:00Z`),month=d.getUTCMonth(),weekday=d.getUTCDay();const inSeason=month>=8||month<=4;return weekday>0&&weekday<6&&inSeason?['09:00','10:00','11:00','13:00','14:00']:[]}
function bookingSummary(b){const s=state.services.find(x=>x.id===b.serviceId);return{id:b.id,serviceId:b.serviceId,serviceName:s?.key||b.serviceId,date:b.date,time:b.time,status:b.status,clientName:b.clientName,createdAt:b.createdAt}}
function isValidText(v,n=120){return typeof v==='string'&&v.trim().length>0&&v.trim().length<=n}
async function route(req,res){
  const url=new URL(req.url,'http://localhost');const user=currentUser(req);
  if(req.method==='GET'&&url.pathname==='/api/me')return user?send(res,200,{user:safeUser(user)}):send(res,401,{error:'Sign in required'});
  if(req.method==='GET'&&url.pathname==='/api/services')return send(res,200,{services:state.services.map(({id,key,priceCents,active})=>({id,key,priceCents,active}))});
  if(req.method==='GET'&&url.pathname==='/api/events')return send(res,200,{events:state.events.filter(e=>helsinkiTime(e.date,'23:59')>new Date()).sort((a,b)=>a.date.localeCompare(b.date))});
  if(req.method==='GET'&&url.pathname==='/api/slots'){const date=url.searchParams.get('date'),serviceId=url.searchParams.get('serviceId');if(!validDate(date)||!state.services.some(s=>s.id===serviceId&&s.active))return send(res,400,{error:'Choose a valid date and service'});const busy=new Set(state.bookings.filter(b=>b.date===date&&b.status!=='cancelled').map(b=>b.time));return send(res,200,{slots:slotList(date).filter(t=>!busy.has(t)&&helsinkiTime(date,t).getTime()>=Date.now()+24*60*60*1000)})}
  if(req.method==='POST'&&url.pathname==='/api/login'){const body=await readBody(req);if(!isValidText(body.email,160)||typeof body.password!=='string')return send(res,400,{error:'Enter email and password'});const account=state.users.find(u=>u.email.toLowerCase()===body.email.trim().toLowerCase()&&u.active);if(!account||!verifyPassword(body.password,account.passwordHash))return send(res,401,{error:'Invalid email or password'});const token=randomBytes(32).toString('hex');sessions.set(token,{userId:account.id,expires:Date.now()+SESSION_MS});return send(res,200,{user:safeUser(account)},{'Set-Cookie':`hp_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS/1000}`})}
  if(req.method==='POST'&&url.pathname==='/api/register'){const body=await readBody(req);if(!isValidText(body.name,100)||!isValidText(body.email,160)||!/^\S+@\S+\.\S+$/.test(body.email)||typeof body.password!=='string'||body.password.length<12)return send(res,400,{error:'Enter your name, a valid email and a password of at least 12 characters'});if(state.users.some(u=>u.email.toLowerCase()===body.email.trim().toLowerCase()))return send(res,409,{error:'An account with that email already exists'});const account={id:randomBytes(12).toString('hex'),email:body.email.trim().toLowerCase(),passwordHash:hashPassword(body.password),name:body.name.trim(),role:'client',active:true,createdAt:new Date().toISOString()};state.users.push(account);await save();const token=randomBytes(32).toString('hex');sessions.set(token,{userId:account.id,expires:Date.now()+SESSION_MS});return send(res,201,{user:safeUser(account)},{'Set-Cookie':`hp_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS/1000}`})}
  if(req.method==='POST'&&url.pathname==='/api/logout'){const token=cookies(req).hp_session;if(token)sessions.delete(token);return send(res,200,{ok:true},{'Set-Cookie':'hp_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'})}
  if(req.method==='GET'&&url.pathname==='/api/bookings'){
    if(!user)return send(res,401,{error:'Sign in required'});
    const rows=state.bookings.filter(b=>user.role==='client'?b.userId===user.id:b.status!=='cancelled').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const bookings=rows.map(b=>{const row=bookingSummary(b);if(user.role!=='client')Object.assign(row,{clientName:b.clientName,phone:b.phone,email:b.email});return row});
    return send(res,200,{bookings});
  }
  if(req.method==='POST'&&url.pathname==='/api/bookings'){
    if(!requireRoles(user,'client','intern','admin'))return send(res,401,{error:'Sign in required'});
    const body=await readBody(req),service=state.services.find(s=>s.id===body.serviceId&&s.active);
    if(!service)return send(res,400,{error:'Service is unavailable'});
    if(!validDate(body.date)||!slotList(body.date).includes(body.time))return send(res,400,{error:'Choose a valid date and time'});
    const now=new Date(),dateTime=helsinkiTime(body.date,body.time);
    if(dateTime.getTime()<now.getTime()+24*60*60*1000)return send(res,400,{error:'Appointments must be at least 24 hours ahead'});
    if(!isValidText(body.clientName,100)||!isValidText(body.phone,30))return send(res,400,{error:'Enter a name and phone number'});
    if(body.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email))return send(res,400,{error:'Enter a valid email address'});
    if(state.bookings.some(b=>b.date===body.date&&b.time===body.time&&b.status!=='cancelled'))return send(res,409,{error:'Time is no longer available'});
    const booking={id:randomBytes(12).toString('hex'),serviceId:service.id,userId:user.role==='client'?user.id:null,createdBy:user.id,clientName:body.clientName.trim(),phone:body.phone.trim(),email:(body.email||'').trim(),date:body.date,time:body.time,status:'pending',createdAt:new Date().toISOString()};
    state.bookings.push(booking);await save();return send(res,201,{booking:bookingSummary(booking)});
  }
  const cancelMatch=url.pathname.match(/^\/api\/bookings\/([a-f0-9]+)\/cancel$/);if(req.method==='POST'&&cancelMatch){if(!user)return send(res,401,{error:'Sign in required'});const booking=state.bookings.find(b=>b.id===cancelMatch[1]);if(!booking)return send(res,404,{error:'Booking not found'});if(user.role==='client'){if(booking.userId!==user.id)return send(res,404,{error:'Booking not found'});const startsAt=helsinkiTime(booking.date,booking.time);if(startsAt.getTime()-Date.now()<24*60*60*1000)return send(res,403,{error:'Online cancellation closes 24 hours before the appointment'})}else if(!requireRoles(user,'intern','admin'))return send(res,403,{error:'Not allowed'});booking.status='cancelled';booking.cancelledAt=new Date().toISOString();booking.cancelledBy=user.id;await save();return send(res,200,{ok:true})}
  if(url.pathname==='/api/admin/history'){if(!requireRoles(user,'admin'))return send(res,403,{error:'Admin access required'});if(req.method==='GET')return send(res,200,{histories:state.histories.map(h=>({clientName:h.clientName,note:h.note,createdBy:h.createdBy,createdAt:h.createdAt}))});if(req.method==='POST'){const body=await readBody(req);if(!isValidText(body.clientName,100)||!isValidText(body.note,2000))return send(res,400,{error:'Enter a client name and note'});state.histories.unshift({id:randomBytes(12).toString('hex'),clientName:body.clientName.trim(),note:body.note.trim(),createdBy:user.email,createdAt:new Date().toISOString()});await save();return send(res,201,{ok:true})}}
  if(url.pathname==='/api/admin/events'&&req.method==='POST'){if(!requireRoles(user,'admin'))return send(res,403,{error:'Admin access required'});const body=await readBody(req);if(!validDate(body.date)||!isValidText(body.location,160)||!isValidText(body.description,500))return send(res,400,{error:'Enter a valid future date, location and description'});if(body.date<helsinkiToday())return send(res,400,{error:'Choose a future date'});const event={id:randomBytes(12).toString('hex'),date:body.date,time:(body.time||'').slice(0,30),location:body.location.trim(),description:body.description.trim(),createdAt:new Date().toISOString(),createdBy:user.email};state.events.push(event);await save();return send(res,201,{event})}
  if(req.method==='POST'&&url.pathname==='/api/admin/users'){if(!requireRoles(user,'admin'))return send(res,403,{error:'Admin access required'});const body=await readBody(req);if(!isValidText(body.email,160)||!/^\S+@\S+\.\S+$/.test(body.email)||typeof body.password!=='string'||body.password.length<12||body.role!=='intern')return send(res,400,{error:'Provide a valid email and a password of at least 12 characters'});if(state.users.some(u=>u.email.toLowerCase()===body.email.trim().toLowerCase()))return send(res,409,{error:'That account already exists'});const account={id:randomBytes(12).toString('hex'),email:body.email.trim().toLowerCase(),passwordHash:hashPassword(body.password),name:'Internship Student',role:'intern',active:true,createdAt:new Date().toISOString()};state.users.push(account);await save();return send(res,201,{user:safeUser(account)})}
  const serviceMatch=url.pathname.match(/^\/api\/admin\/services\/([a-z0-9_-]+)$/);if(req.method==='PATCH'&&serviceMatch){if(!requireRoles(user,'admin'))return send(res,403,{error:'Admin access required'});const service=state.services.find(s=>s.id===serviceMatch[1]);if(!service)return send(res,404,{error:'Service not found'});const body=await readBody(req);if(!Number.isInteger(body.priceCents)||body.priceCents<0||body.priceCents>100000||typeof body.active!=='boolean')return send(res,400,{error:'Enter a valid price and availability'});service.priceCents=body.priceCents;service.active=body.active;await save();return send(res,200,{service:{id:service.id,key:service.key,priceCents:service.priceCents,active:service.active}})}
  const relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname).replace(/^\//,'');if(req.method==='GET'&&staticFiles.has(relative)){const file=path.join(ROOT,relative);return res.writeHead(200,{'Content-Type':mime(file),'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'"}).end(await readFile(file))}
  return send(res,404,{error:'Not found'});
}
await init();
http.createServer(async(req,res)=>{try{await route(req,res)}catch(error){if(!res.headersSent)send(res,500,{error:'Something went wrong'});else res.destroy();console.error(error.message)}}).listen(PORT,HOST,()=>console.log(`Hyvinvointipysäkki prototype running at http://${HOST}:${PORT}`));
