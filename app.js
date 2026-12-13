"use strict";
const SB_URL="https://bunltihhbbljpfmxiprn.supabase.co";
const SB_KEY="sb_publishable_aH8NerYmBtQv71laa3s6cA_brEMUT9E";
const AREAS=window.PP_AREAS;
const all={
  c:PP_CARDS.map((x,i)=>({id:"c"+i,a:x[0],t:x[1],d:x[2],r:x[3],label:x[1]})),
  q:PP_QUIZ.map((x,i)=>({id:"q"+i,a:x[0],q:x[1],o:x[2],e:x[3],label:x[1]})),
  f:PP_CASES.map((x,i)=>({id:"f"+i,a:x[0],s:x[1],o:x[2],e:x[3],label:x[1]})),
  t:PP_TF.map((x,i)=>({id:"t"+i,a:x[0],s:x[1],v:!!x[2],e:x[3],label:x[1]}))
};
const everything=[].concat(all.c,all.q,all.f,all.t);
const byId=Object.fromEntries(everything.map(x=>[x.id,x]));

/* ---------- state ---------- */
const KEY="polisplugg.v2";
function newCode(){
  const abc="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",b=new Uint8Array(20);crypto.getRandomValues(b);
  let s="";b.forEach((v,i)=>{s+=abc[v%32];if(i%4===3&&i<19)s+="-"});return "PLUGG-"+s;
}
let store={res:{},log:[],areas:Object.keys(AREAS),code:"",name:"",welcomed:false},fresh=true;
try{const s=JSON.parse(localStorage.getItem(KEY)||"null");if(s){store=Object.assign(store,s);fresh=false}}catch(e){}
if(!store.code)store.code=newCode();
if(!fresh&&store.welcomed===false&&(store.log.length||Object.keys(store.res).length))store.welcomed=true;
/* inbjudningslänk: ?inbjudan=Namn. Länken bär aldrig någon synkkod. */
let invitedBy="";
try{const u=new URL(location.href),v=(u.searchParams.get("inbjudan")||"").trim().slice(0,40);
  if(v)invitedBy=v;if(u.searchParams.has("inbjudan")){u.searchParams.delete("inbjudan");history.replaceState(null,"",u.pathname+u.search+u.hash)}}catch(e){}
/* nya områden slås på automatiskt en gång, sedan bestämmer användaren */
{const kn=fresh?Object.keys(AREAS):(store.known||["g","s","p"]);Object.keys(AREAS).forEach(k=>{if(!kn.includes(k)&&!store.areas.includes(k))store.areas.push(k)});store.known=Object.keys(AREAS);store.areas=store.areas.filter(k=>AREAS[k])}
function save(){try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}}
save();

function dayKey(t){const d=new Date(t);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function xpTotal(){return store.log.reduce((s,l)=>s+(l.x||0),0)}
function xpByDay(){const m={};store.log.forEach(l=>{const k=dayKey(l.t);m[k]=(m[k]||0)+(l.x||0)});return m}
function streak(){
  const days=xpByDay();let d=new Date(),n=0;
  if(!(dayKey(d) in days))d.setDate(d.getDate()-1);
  while(dayKey(d) in days){n++;d.setDate(d.getDate()-1)}
  return n;
}
function mark(id,ok){const r=store.res[id]||{r:0,w:0};if(ok)r.r++;else r.w++;r.l=ok?1:0;r.t=Date.now();store.res[id]=r}
function last(id){const r=store.res[id];return r?r.l:undefined}
function merge(a,b){
  const out={res:Object.assign({},a.res),log:[],areas:a.areas,known:a.known,code:a.code,migrated:a.migrated,name:a.name||b.name||"",welcomed:a.welcomed||(b.log||[]).length>0};
  for(const id in (b.res||{})){const x=out.res[id],y=b.res[id];if(!x||(y.t||0)>(x.t||0))out.res[id]=y}
  const seen=new Set();
  [].concat(a.log||[],b.log||[]).forEach(l=>{const k=l.t+"|"+l.m;if(!seen.has(k)){seen.add(k);out.log.push(l)}});
  out.log.sort((x,y)=>x.t-y.t);if(out.log.length>2000)out.log=out.log.slice(-2000);
  return out;
}

/* ---------- konto och synk ---------- */
const AUTH_KEY="polisplugg.auth";
let sess=null;try{sess=JSON.parse(localStorage.getItem(AUTH_KEY)||"null")}catch(e){}
function saveSess(x){sess=x;try{if(x)localStorage.setItem(AUTH_KEY,JSON.stringify(x));else localStorage.removeItem(AUTH_KEY)}catch(e){}}
function sessFrom(r){return {access_token:r.access_token,refresh_token:r.refresh_token,expires_at:r.expires_at||Math.floor(Date.now()/1000)+(r.expires_in||3600),email:(r.user&&r.user.email)||r.email||(sess&&sess.email)||""}}
function jwtEmail(t){try{return JSON.parse(atob(t.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).email||""}catch(e){return ""}}
const authErr={"Invalid login credentials":"Fel e-post eller lösenord.","Email not confirmed":"Bekräfta din e-post först. Kolla inkorgen och skräpposten.","User already registered":"Det finns redan ett konto med den e-posten. Logga in i stället.","Signups not allowed":"Det går inte att skapa konton just nu.","Email rate limit exceeded":"För många mejl på kort tid. Vänta en stund och försök igen.","New password should be different":"Det nya lösenordet måste skilja sig från det gamla."};
function svErr(m){if(!m)return "Något gick fel. Försök igen.";for(const k in authErr)if(m.indexOf(k)===0)return authErr[k];if(/at least \d+ characters/i.test(m))return "Lösenordet är för kort.";if(/weak|pwned|leaked/i.test(m))return "Lösenordet är för svagt eller har läckt i ett dataintrång. Välj ett annat.";if(/invalid.*email|email.*invalid/i.test(m))return "E-postadressen ser inte rätt ut.";if(/Failed to fetch|NetworkError|Load failed/i.test(m))return "Ingen kontakt med servern. Kolla uppkopplingen.";return m}
async function authCall(path,body,method,tok){
  const r=await fetch(SB_URL+"/auth/v1/"+path,{method:method||"POST",headers:{"apikey":SB_KEY,"Content-Type":"application/json","Authorization":"Bearer "+(tok||SB_KEY)},body:body?JSON.stringify(body):undefined});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.msg||j.error_description||j.message||("HTTP "+r.status));
  return j;
}
async function token(){
  if(!sess)return null;
  if(sess.expires_at-60>Date.now()/1000)return sess.access_token;
  try{saveSess(sessFrom(await authCall("token?grant_type=refresh_token",{refresh_token:sess.refresh_token})));return sess.access_token}
  catch(e){if(!/fetch|Network|Load failed/i.test(e.message)){saveSess(null);updateAccountBtn()}return null}
}
const redirectTo=()=>location.origin+"/";
async function signUp(email,password){const j=await authCall("signup?redirect_to="+encodeURIComponent(redirectTo()),{email,password});if(j.access_token){saveSess(sessFrom(j));return "in"}return "confirm"}
async function signIn(email,password){saveSess(sessFrom(await authCall("token?grant_type=password",{email,password})))}
async function recover(email){await authCall("recover?redirect_to="+encodeURIComponent(redirectTo()),{email})}
async function signOut(){const t=sess&&sess.access_token;try{if(t)await authCall("logout",null,"POST",t)}catch(e){}saveSess(null)}

let syncState={cls:"",msg:"Inte inloggad"};
function updateAccountBtn(){const sb=document.getElementById("sync-btn");if(!sb)return;sb.textContent=sess?"Konto":"Logga in";sb.className="meter sync-btn "+(sess?syncState.cls:"")}
function setSync(cls,msg){syncState={cls,msg};updateAccountBtn();const el=document.getElementById("sync-status");if(el){el.className="status "+cls;el.textContent=msg}}
async function rpc(fn,body,tok){
  const r=await fetch(SB_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:{"apikey":SB_KEY,"Authorization":"Bearer "+(tok||SB_KEY),"Content-Type":"application/json"},body:JSON.stringify(body||{})});
  if(!r.ok)throw new Error("HTTP "+r.status);
  const t=await r.text();return t?JSON.parse(t):null;
}
let syncing=null;
function sync(){
  if(!sess){setSync("","Inte inloggad. Framstegen finns bara på den här enheten.");return Promise.resolve(false)}
  if(syncing)return syncing;
  setSync("","Synkar…");
  syncing=(async()=>{
    try{
      const tok=await token();if(!tok){setSync("err",sess?"Ingen kontakt med servern. Framstegen ligger kvar på enheten.":"Du har loggats ut. Logga in igen.");return false}
      /* engångsflytt från den gamla synkkoden till kontot */
      if(store.code&&!store.migrated){try{const old=await rpc("polisplugg_load",{p_code:store.code});if(old&&typeof old==="object")store=merge(store,old)}catch(e){}store.migrated=true}
      const remote=await rpc("polisplugg_me_load",{},tok);
      if(remote&&typeof remote==="object"){store=merge(store,remote)}
      save();
      await rpc("polisplugg_me_save",{p_data:{res:store.res,log:store.log,name:store.name}},tok);
      const d=new Date();setSync("ok","Synkad "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"));
      meters();return true;
    }catch(e){setSync("err","Ingen kontakt med servern. Framstegen ligger kvar på enheten.");return false}
    finally{syncing=null}
  })();
  return syncing;
}
/* länkar från mejl (bekräftelse, nytt lösenord) kommer tillbaka med #access_token=… */
let authLanding=null;
(function(){
  if(!location.hash||location.hash.length<2)return;
  const h=new URLSearchParams(location.hash.slice(1));
  if(h.get("access_token")){const at=h.get("access_token");saveSess(sessFrom({access_token:at,refresh_token:h.get("refresh_token"),expires_at:+h.get("expires_at")||0,expires_in:+h.get("expires_in")||3600,email:jwtEmail(at)}));authLanding=h.get("type")||"login";history.replaceState(null,"",location.pathname+location.search)}
  else if(h.get("error_description")||h.get("error")){authLanding="error:"+(h.get("error_description")||h.get("error")).replace(/\+/g," ");history.replaceState(null,"",location.pathname+location.search)}
})();

/* ---------- helpers ---------- */
const app=document.getElementById("app");
let timers=[],keyh=null,view="home";
function clear(){timers.forEach(clearInterval);timers=[];keyh=null}
document.addEventListener("keydown",e=>{if(keyh&&!e.metaKey&&!e.ctrlKey&&e.target.tagName!=="INPUT")keyh(e)});
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function inScope(x){return store.areas.includes(x.a)}
function pick(list,n){
  const pr=x=>last(x.id)===0?0:(last(x.id)===undefined?1:2);
  return shuffle(list.filter(inScope)).sort((a,b)=>pr(a)-pr(b)).slice(0,n);
}
function meters(){
  const s=streak();
  document.getElementById("m-streak").textContent=s+(s===1?" dag":" dagar")+" i rad";
  document.getElementById("m-xp").textContent=xpTotal()+" p";
}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
function refsFor(x){
  const k=x.id[0],base=k==="c"?x.r+" "+x.d:k==="q"?x.q+" "+x.o[0]+" "+x.e:k==="f"?x.o[0]+" "+x.e:x.s+" "+x.e;
  return PP_REF.find(((window.PP_REFS||{})[x.id]||"")+" "+base);
}
function refLinks(x,lead){
  const r=refsFor(x);if(!r.length)return "";
  return `<div class="refs">${lead?`<span class="refs-lead">${lead}</span>`:""}${r.map(q=>`<a class="ref-link" href="${PP_REF.url(q)}" target="_blank" rel="noopener">§ ${esc(PP_REF.label(q))}</a>`).join("")}</div>`;
}
function topbar(i,n){return `<div class="bar-top"><button class="back" type="button" data-act="home">← Avsluta</button><span class="count">${i} / ${n}</span></div><div class="track"><div style="width:${Math.round(100*(i-1)/n)}%"></div></div>`}

/* ---------- home ---------- */
function home(){
  clear();view="home";meters();
  const chips=Object.keys(AREAS).map(k=>`<button class="chip" type="button" data-area="${k}" aria-pressed="${store.areas.includes(k)}">${AREAS[k].n}<small>${AREAS[k].t} · ${AREAS[k].hp}</small></button>`).join("");
  const cnt=l=>l.filter(inScope).length;
  const rows=Object.keys(AREAS).map(k=>{
    const items=everything.filter(x=>x.a===k),done=items.filter(x=>last(x.id)===1).length;
    return `<div class="row"><span><b>${AREAS[k].n}</b> <span class="muted">· ${AREAS[k].t.toLowerCase()}</span></span><span class="n">${done} av ${items.length}</span><div class="bar"><div style="width:${100*done/items.length}%"></div></div></div>`}).join("");
  app.innerHTML=`
  <section class="intro">
    <span class="eyebrow">Termin 1 · Grunder i polisiärt arbete · 30 hp</span>
    <h1>Vad vill du nöta idag${store.name?", "+esc(store.name):""}?</h1>
    <p class="muted">Välj vilka delar du övar på. Det du svarar fel på kommer tillbaka först nästa runda.</p>
    <div class="chips" role="group" aria-label="Områden">${chips}</div>
  </section>
  <section class="synccard" aria-label="Terminen">
    <p><b>${termHead()}</b> <span class="muted">Delkurser, tentor, VG-krav, litteratur och veckoplanen fram till start.</span></p>
    <button class="btn" type="button" data-act="term">Öppna terminsöversikten</button>
  </section>
  <section class="synccard" aria-label="Dela och installera">
    <p><b>Plugga ihop med kursen?</b> <span class="muted">Skicka en länk till kurskamraterna. Alla får en egen app med egna framsteg.</span></p>
    <div class="btnpair"><button class="btn primary" type="button" data-act="invite">Bjud in</button>${standalone()?"":`<button class="btn" type="button" data-act="install">Lägg på hemskärmen</button>`}</div>
  </section>
  ${sess?"":`<section class="synccard" aria-label="Konto">
    <p><b>Skapa ett konto</b> <span class="muted">Då sparas framstegen och följer med mellan mobilen och datorn.</span></p>
    <button class="btn primary" type="button" data-act="account">Logga in eller skapa konto</button>
  </section>`}
  <section class="modes" aria-label="Övningar">
    <button class="mode" type="button" data-act="cards"><i>10 kort</i><b>Begreppskort</b><span>Vänd kortet och säg ärligt om du kunde det. ${cnt(all.c)} begrepp.</span></button>
    <button class="mode" type="button" data-act="quiz"><i>8 frågor</i><b>Quiz</b><span>Fyra alternativ och en kort förklaring efter varje svar. ${cnt(all.q)} frågor.</span></button>
    <button class="mode" type="button" data-act="cases"><i>6 fall</i><b>Typfall</b><span>Läs händelsen och välj rätt brott eller rätt lagstöd. ${cnt(all.f)} fall.</span></button>
    <button class="mode" type="button" data-act="match"><i>6 par</i><b>Para ihop</b><span>Koppla begrepp till förklaring på tid.</span></button>
    <button class="mode" type="button" data-act="tf"><i>60 sek</i><b>Sant eller falskt</b><span>Så många påståenden du hinner på en minut.</span></button>
  </section>
  <section class="prog" aria-label="Framsteg">
    <div class="sec-head"><h2>Så långt har du kommit</h2><button class="link" type="button" data-act="stats">Historik och synk</button></div>${rows}</section>
  <p class="note">Innehållet bygger på lärandemålen i kursplanen för PO111B. Juridiken i delkurs 2 stämdes av mot lagtext den 11 oktober 2026. Delkurs 1, 3 och 4 lades till den 13 december 2026 utifrån kursplanen och är inte avstämda mot kurslitteraturen, så lita på böckerna och lärarna om något skiljer sig. Paragraflänkarna öppnar lagen på lagen.nu. Lagar ändras, så läs själva paragrafen om något verkar fel.</p>`;
}

/* ---------- flashcards ---------- */
function cards(){
  clear();view="cards";
  const queue=pick(all.c,10),total=queue.length;let i=0,known=0,flipped=false;const missed=[];
  if(!total)return empty();
  function draw(){
    const c=queue[i];flipped=false;
    app.innerHTML=`<div class="stage">${topbar(i+1,total)}
      <button class="flip" type="button" id="flip" aria-label="Vänd kortet"><div class="in">
        <div class="face a"><span class="eyebrow">${AREAS[c.a].n}</span><span class="term">${esc(c.t)}</span><span class="muted">Tryck för att vända</span></div>
        <div class="face b"><span class="eyebrow">${esc(c.t)}</span><span class="def">${esc(c.d)}</span>${c.r?`<span class="ref">${esc(c.r)}</span>`:""}</div>
      </div></button>
      <div id="card-refs"></div>
      <div class="btnrow one" id="acts"><button class="btn primary" type="button" id="turn">Vänd kortet</button></div></div>`;
    document.getElementById("flip").onclick=flip;document.getElementById("turn").onclick=flip;
  }
  function flip(){
    if(flipped)return;flipped=true;document.getElementById("flip").classList.add("on");
    document.getElementById("card-refs").innerHTML=refLinks(queue[i],"Läs i lagen");
    const a=document.getElementById("acts");a.className="btnrow";
    a.innerHTML=`<button class="btn no" type="button" id="no">Kunde inte</button><button class="btn ok" type="button" id="ok">Kunde</button>`;
    document.getElementById("no").onclick=()=>ans(false);document.getElementById("ok").onclick=()=>ans(true);
  }
  function ans(ok){
    const c=queue[i];mark(c.id,ok);
    if(ok)known++;else missed.push({h:c.t,e:c.d+(c.r?" ("+c.r+")":""),x:c});
    save();i++;
    if(i>=total)result({title:"Begreppskort",score:known,of:total,xp:known*5,missed,again:cards});else draw();
  }
  keyh=e=>{if(e.key===" "||e.key==="Enter"){if(!flipped){e.preventDefault();flip()}}else if(flipped&&e.key==="1")ans(false);else if(flipped&&e.key==="2")ans(true)};
  draw();
}

/* ---------- quiz + typfall ---------- */
function choice(list,n,title,isCase,again){
  clear();view=isCase?"cases":"quiz";
  const qs=pick(list,n),total=qs.length;let i=0,right=0,xp=0,answered=false,hinted=false;const missed=[];
  if(!total)return empty();
  function draw(){
    const q=qs[i];answered=false;hinted=false;
    const order=shuffle(q.o.map((t,k)=>({t,ok:k===0})));
    app.innerHTML=`<div class="stage">${topbar(i+1,total)}
      <span class="eyebrow">${AREAS[q.a].n}</span>
      ${isCase?`<div class="case">${esc(q.s)}</div><p class="q">Vad är rätt bedömning?</p>`:`<p class="q">${esc(q.q)}</p>`}
      <div class="opts">${order.map((o,k)=>`<button class="opt" type="button"><kbd>${k+1}</kbd><span>${esc(o.t)}</span></button>`).join("")}</div>
      ${refsFor(q).length&&!/§|lagen\b|LOB/.test(q.o[0])?`<div id="hint"><button class="link" type="button" id="hint-btn">Ledtråd: visa lagrum</button></div>`:""}
      <div id="fb"></div></div>`;
    const hb=document.getElementById("hint-btn");
    if(hb)hb.onclick=()=>{hinted=true;document.getElementById("hint").innerHTML=refLinks(q,"Ledtråd, ger halva poängen:")};
    const btns=[...app.querySelectorAll(".opt")];
    function choose(k){
      if(answered)return;answered=true;const ok=order[k].ok;
      btns.forEach((b,j)=>{b.disabled=true;if(order[j].ok)b.classList.add("right");else if(j===k)b.classList.add("wrong")});
      mark(q.id,ok);if(ok){right++;xp+=hinted?5:10}else missed.push({h:isCase?q.s:q.q,e:"Rätt svar: "+q.o[0]+". "+q.e,x:q});
      const h=document.getElementById("hint");if(h)h.remove();
      save();
      document.getElementById("fb").innerHTML=`<div class="fb ${ok?"right":"wrong"}"><b>${ok?"Rätt":"Fel"}</b>${esc(q.e)}${refLinks(q,"Läs i lagen")}</div><div class="btnrow one" style="margin-top:12px"><button class="btn primary" type="button" id="next">${i+1<total?"Nästa":"Se resultat"}</button></div>`;
      const nx=document.getElementById("next");nx.onclick=next;nx.focus();
    }
    btns.forEach((b,k)=>b.onclick=()=>choose(k));
    keyh=e=>{const k=parseInt(e.key,10);if(k>=1&&k<=order.length)choose(k-1)};
  }
  function next(){i++;if(i>=total)result({title,score:right,of:total,xp,missed,again});else draw()}
  draw();
}
const quiz=()=>choice(all.q,8,"Quiz",false,quiz);
const cases=()=>choice(all.f,6,"Typfall",true,cases);

/* ---------- sant/falskt ---------- */
function tf(){
  clear();view="tf";
  let pool=pick(all.t,999),i=0,right=0,left=60,busy=false;const missed=[];
  if(!pool.length)return empty();
  app.innerHTML=`<div class="stage"><div class="bar-top"><button class="back" type="button" data-act="home">← Avsluta</button><span class="count" id="tfn">0 rätt</span></div>
    <div class="timer" id="tm">60</div><div class="track"><div id="tb" style="width:100%"></div></div>
    <div class="state" id="st"></div>
    <div class="btnrow big"><button class="btn no" type="button" id="bf">Falskt</button><button class="btn ok" type="button" id="bs">Sant</button></div>
    <p class="muted mono">Tangenter: F och S</p></div>`;
  const st=document.getElementById("st");
  function show(){st.className="state";st.textContent=pool[i].s}
  function ans(v){
    if(busy||left<=0)return;const q=pool[i],ok=q.v===v;busy=true;
    mark(q.id,ok);if(ok)right++;else missed.push({h:q.s,e:(q.v?"Sant. ":"Falskt. ")+q.e,x:q});
    st.classList.add(ok?"right":"wrong");document.getElementById("tfn").textContent=right+" rätt";
    setTimeout(()=>{busy=false;i++;if(i>=pool.length){pool=shuffle(pool);i=0}if(left>0&&view==="tf")show()},ok?220:520);
  }
  document.getElementById("bf").onclick=()=>ans(false);document.getElementById("bs").onclick=()=>ans(true);
  keyh=e=>{const k=e.key.toLowerCase();if(k==="f"||e.key==="ArrowLeft")ans(false);else if(k==="s"||e.key==="ArrowRight")ans(true)};
  timers.push(setInterval(()=>{left--;document.getElementById("tm").textContent=left;document.getElementById("tb").style.width=(100*left/60)+"%";
    if(left<=0){save();result({title:"Sant eller falskt",score:right,of:null,unit:"rätt på 60 sekunder",xp:right*5,missed,again:tf})}},1000));
  show();
}

/* ---------- para ihop ---------- */
function match(){
  clear();view="match";
  const set=shuffle(all.c.filter(inScope)).slice(0,6);
  if(set.length<2)return empty();
  const defs=shuffle(set);let sel=null,done=0,errs=0,sec=0;const bad=new Set();
  app.innerHTML=`<div class="stage"><div class="bar-top"><button class="back" type="button" data-act="home">← Avsluta</button><span class="count" id="mt">0 s · 0 fel</span></div>
    <p class="muted">Välj ett begrepp och sedan förklaringen som hör till.</p>
    <div class="match"><div class="col">${set.map(c=>`<button class="tile t" type="button" data-t="${c.id}">${esc(c.t)}</button>`).join("")}</div>
    <div class="col">${defs.map(c=>`<button class="tile d" type="button" data-d="${c.id}">${esc(c.d)}</button>`).join("")}</div></div></div>`;
  const stat=()=>document.getElementById("mt").textContent=sec+" s · "+errs+" fel";
  timers.push(setInterval(()=>{sec++;stat()},1000));
  app.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{if(b.classList.contains("done"))return;app.querySelectorAll(".tile.sel").forEach(x=>x.classList.remove("sel"));b.classList.add("sel");sel=b.dataset.t});
  app.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{
    if(!sel||b.classList.contains("done"))return;
    if(b.dataset.d===sel){const t=app.querySelector(`[data-t="${sel}"]`);[t,b].forEach(x=>{x.classList.remove("sel");x.classList.add("done");x.disabled=true});sel=null;done++;
      if(done===set.length){set.forEach(c=>mark(c.id,!bad.has(c.id)));save();
        result({title:"Para ihop",score:sec,of:null,unit:"sekunder, "+errs+" fel",xp:Math.max(10,60-errs*5),missed:set.filter(c=>bad.has(c.id)).map(c=>({h:c.t,e:c.d,x:c})),again:match})}}
    else{errs++;bad.add(sel);stat();b.classList.remove("shake");void b.offsetWidth;b.classList.add("shake")}
  });
}

/* ---------- result ---------- */
function result(r){
  clear();view="result";
  store.log.push({t:Date.now(),m:r.title,s:r.score,o:r.of,x:r.xp});save();meters();sync();
  const rev=r.missed.length?`<h2>Det här kommer tillbaka</h2><div class="review">${r.missed.map(m=>`<article><b>${esc(m.h)}</b>${esc(m.e)}${m.x?refLinks(m.x):""}</article>`).join("")}</div>`:`<p class="muted">Inga fel den här rundan.</p>`;
  app.innerHTML=`<div class="stage"><span class="eyebrow">${r.title} · klart</span>
    <div class="score">${r.score}${r.of!==null?`<small> / ${r.of}</small>`:""}</div>
    <p class="muted">${r.unit?r.unit+" · ":""}+${r.xp} poäng</p>
    <div class="btnrow"><button class="btn" type="button" data-act="home">Till start</button><button class="btn primary" type="button" id="again">En runda till</button></div>
    ${rev}</div>`;
  document.getElementById("again").onclick=r.again;
  window.scrollTo(0,0);
}
function empty(){app.innerHTML=`<div class="stage"><h2>Välj minst ett område</h2><p class="muted">Inget område är valt, så det finns inget att öva på.</p><div class="btnrow one"><button class="btn primary" type="button" data-act="home">Till start</button></div></div>`}

/* ---------- historik och synk ---------- */
function stats(){
  clear();view="stats";meters();
  let r=0,w=0;for(const id in store.res){if(!byId[id])continue;r+=store.res[id].r||0;w+=store.res[id].w||0}
  const acc=r+w?Math.round(100*r/(r+w)):0;
  const days=xpByDay(),cells=[];
  for(let k=13;k>=0;k--){const d=new Date();d.setDate(d.getDate()-k);const x=days[dayKey(d)]||0;
    cells.push(`<div class="${x>=150?"l3":x>=60?"l2":x>0?"l1":""}${k===0?" today":""}" title="${dayKey(d)}: ${x} p"></div>`)}
  const fmt=t=>{const d=new Date(t);return d.getDate()+"/"+(d.getMonth()+1)+" "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
  const recent=store.log.slice(-8).reverse().map(l=>`<article><span><b>${esc(l.m)}</b> · ${l.s}${l.o!=null?" / "+l.o:l.m==="Para ihop"?" s":" rätt"}</span><span>${fmt(l.t)}</span></article>`).join("");
  const hard=Object.keys(store.res).filter(id=>byId[id]&&store.res[id].w>0&&store.res[id].l===0).sort((a,b)=>store.res[b].w-store.res[a].w).slice(0,6)
    .map(id=>`<article class="hard"><div class="hard-row"><span>${esc(byId[id].label)}</span><span>${store.res[id].w} fel</span></div>${refLinks(byId[id])}</article>`).join("");
  app.innerHTML=`<div class="stage">
    <div class="bar-top"><button class="back" type="button" data-act="home">← Till start</button></div>
    <h1>Historik</h1>
    <div class="nums"><div><b>${store.log.length}</b><span>rundor</span></div><div><b>${r+w}</b><span>svar</span></div><div><b>${acc}%</b><span>rätt</span></div></div>
    <div><p class="eyebrow" style="margin-bottom:8px">Senaste 14 dagarna</p><div class="strip">${cells.join("")}</div></div>
    <h2>Senaste rundorna</h2>
    <div class="list">${recent||`<p class="muted">Inga rundor än. Spela en så dyker den upp här.</p>`}</div>
    <h2>Svårast just nu</h2>
    <div class="list">${hard||`<p class="muted">Inget du senast svarade fel på.</p>`}</div>
    <h2>Konto</h2>
    ${sess?`<p class="muted">Inloggad som <b>${esc(sess.email||"")}</b>. Framstegen sparas på kontot.</p><p class="status ${syncState.cls}" id="sync-status">${esc(syncState.msg)}</p><div class="btnrow"><button class="btn" type="button" data-act="account">Hantera konto</button><button class="btn primary" type="button" id="sync-now">Synka nu</button></div>`:`<p class="muted">Du är inte inloggad, så framstegen finns bara på den här enheten.</p><div class="btnrow one"><button class="btn primary" type="button" data-act="account">Logga in eller skapa konto</button></div>`}
  </div>`;
  const sn=document.getElementById("sync-now");if(sn)sn.onclick=()=>sync().then(()=>{if(view==="stats")stats()});
}

function syncpage(){account()}

/* ---------- konto ---------- */
function account(mode,msg,bad){
  clear();view="account";meters();window.scrollTo(0,0);
  const back=`<div class="bar-top"><button class="back" type="button" data-act="home">← Till start</button></div>`;
  const box=msg?`<div class="fb ${bad?"wrong":"right"}"><b>${bad?"Obs":"Klart"}</b>${esc(msg)}</div>`:"";
  if(sess&&mode!=="reset"){
    app.innerHTML=`<div class="stage">${back}<h1>Ditt konto</h1>${box}
      <p class="muted">Inloggad som <b>${esc(sess.email||"")}</b>. Logga in med samma konto på mobilen och datorn så följer framstegen med.</p>
      <p class="status ${syncState.cls}" id="sync-status">${esc(syncState.msg)}</p>
      <div class="btnrow"><button class="btn primary" type="button" id="a-sync">Synka nu</button><button class="btn" type="button" id="a-out">Logga ut</button></div>
      <h2>Byt lösenord</h2>
      <form class="authform" id="a-pw"><input type="password" id="a-pw1" autocomplete="new-password" minlength="8" required placeholder="Nytt lösenord, minst 8 tecken" aria-label="Nytt lösenord"><button class="btn" type="submit">Spara lösenord</button></form>
      <p class="status" id="a-st"></p>
      <details class="more"><summary>Har du en gammal synkkod?</summary><p class="muted">Före kontona sparades framstegen under en synkkod. Skriv in den så flyttas framstegen till kontot.</p><form class="codebox" id="a-code"><input id="a-code-in" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="PLUGG-XXXX-XXXX-XXXX-XXXX-XXXX" aria-label="Gammal synkkod"><button class="btn" type="submit">Flytta</button></form></details>
      <p class="note">När du loggar ut rensas framstegen från den här enheten. De finns kvar på kontot.</p></div>`;
    const st=document.getElementById("a-st");
    document.getElementById("a-sync").onclick=()=>sync();
    document.getElementById("a-out").onclick=async()=>{await sync();await signOut();store={res:{},log:[],areas:store.areas,known:store.known,code:"",migrated:true,name:"",welcomed:true};save();setSync("","Inte inloggad");home()};
    document.getElementById("a-pw").onsubmit=async e=>{e.preventDefault();st.className="status";st.textContent="Sparar…";
      try{const t=await token();await authCall("user",{password:document.getElementById("a-pw1").value},"PUT",t);st.className="status ok";st.textContent="Lösenordet är bytt.";e.target.reset()}catch(er){st.className="status err";st.textContent=svErr(er.message)}};
    document.getElementById("a-code").onsubmit=async e=>{e.preventDefault();const v=document.getElementById("a-code-in").value.trim().toUpperCase();
      if(!/^PLUGG(-[A-Z2-9]{4}){5}$/.test(v)){st.className="status err";st.textContent="Koden ska se ut som PLUGG-XXXX-XXXX-XXXX-XXXX-XXXX.";return}
      try{const old=await rpc("polisplugg_load",{p_code:v});if(!old){st.className="status err";st.textContent="Hittade inga framsteg under den koden.";return}store=merge(store,old);save();await sync();st.className="status ok";st.textContent="Framstegen är flyttade till kontot."}catch(er){st.className="status err";st.textContent="Det gick inte att nå servern."}};
    return;
  }
  mode=mode||"in";
  const title={in:"Logga in",up:"Skapa konto",forgot:"Glömt lösenord",reset:"Välj nytt lösenord"}[mode];
  app.innerHTML=`<div class="stage">${back}<h1>${title}</h1>${box}
    ${mode==="in"||mode==="up"?`<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="${mode==="in"}" data-mode="in">Logga in</button><button type="button" role="tab" aria-selected="${mode==="up"}" data-mode="up">Skapa konto</button></div>`:""}
    <form class="authform" id="af">
      ${mode!=="reset"?`<label>E-post<input type="email" id="af-email" autocomplete="email" required inputmode="email"></label>`:""}
      ${mode!=="forgot"?`<label>${mode==="reset"?"Nytt lösenord":"Lösenord"}<input type="password" id="af-pw" autocomplete="${mode==="in"?"current-password":"new-password"}" required minlength="${mode==="in"?1:8}"></label>`:""}
      ${mode==="up"?`<label>Förnamn (frivilligt)<input id="af-name" maxlength="40" autocomplete="given-name" value="${esc(store.name)}"></label>`:""}
      <button class="btn primary" type="submit">${{in:"Logga in",up:"Skapa konto",forgot:"Skicka länk",reset:"Spara nytt lösenord"}[mode]}</button>
    </form>
    <p class="status" id="af-st"></p>
    ${mode==="in"?`<button class="link" type="button" data-mode="forgot">Glömt lösenordet?</button>`:""}
    ${mode==="forgot"?`<button class="link" type="button" data-mode="in">Tillbaka till inloggning</button>`:""}
    ${mode==="up"?`<p class="note">Du får ett mejl för att bekräfta adressen innan kontot fungerar. Lösenordet ska ha minst 8 tecken. Framstegen du redan har på enheten följer med in i kontot.</p>`:""}
    ${mode==="in"?`<p class="note">Framstegen du har på enheten slås ihop med kontot när du loggar in.</p>`:""}
  </div>`;
  app.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>account(b.dataset.mode));
  const st=document.getElementById("af-st");
  document.getElementById("af").onsubmit=async e=>{
    e.preventDefault();const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;st.className="status";st.textContent="Vänta…";
    const em=((document.getElementById("af-email")||{}).value||"").trim(),pw=(document.getElementById("af-pw")||{}).value;
    try{
      if(mode==="in"){await signIn(em,pw);store.welcomed=true;save();await sync();home();return}
      if(mode==="up"){const nm=document.getElementById("af-name").value.trim().slice(0,40);if(nm){store.name=nm;save()}
        const r=await signUp(em,pw);if(r==="in"){store.welcomed=true;save();await sync();home();return}
        account("in","Vi har skickat ett mejl till "+em+". Klicka på länken i mejlet för att bekräfta adressen, så loggas du in. Hittar du inget mejl, kolla skräpposten.");return}
      if(mode==="forgot"){await recover(em);account("forgot","Om det finns ett konto för "+em+" har vi skickat en länk där du väljer nytt lösenord.");return}
      if(mode==="reset"){const t=await token();if(!t)throw new Error("Länken har gått ut. Begär en ny via Glömt lösenordet.");await authCall("user",{password:pw},"PUT",t);store.welcomed=true;save();await sync();account(null,"Ditt nya lösenord är sparat.");return}
    }catch(er){st.className="status err";st.textContent=svErr(er.message);btn.disabled=false}
  };
}

/* ---------- terminsöversikt ---------- */
function daysLeft(){const s=new Date(PP_TERM.start+"T00:00:00"),n=new Date();n.setHours(0,0,0,0);return Math.round((s-n)/864e5)}
function termHead(){const d=daysLeft();return d>1?d+" dagar kvar till kursstart.":d===1?"Kursstart i morgon.":d===0?"Kursstart idag.":"Terminen är igång."}
function term(){
  clear();view="term";meters();
  const wk=PP_TERM.weeks.map(w=>{const on=last(w.id)===1;return `<article class="wk${on?" on":""}"><label><input type="checkbox" data-week="${w.id}"${on?" checked":""}><span><span class="eyebrow">${esc(w.d)}</span><b>${esc(w.n)}</b></span></label><ul>${w.todo.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></article>`}).join("");
  const parts=PP_TERM.parts.map(p=>{
    const items=everything.filter(x=>p.a.includes(x.a)),done=items.filter(x=>last(x.id)===1).length;
    return `<article class="part"><div class="hard-row"><b>${esc(p.n)}</b><span class="count">${p.hp} · ${p.g}</span></div>
      <div class="bar"><div style="width:${items.length?100*done/items.length:0}%"></div></div><span class="count">${done} av ${items.length} rätt i appen</span>
      <p class="eyebrow">Lärandemål i korthet</p><ul>${p.goals.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>
      <p class="eyebrow">Examination</p><ul>${p.exam.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>
      <p class="eyebrow">Litteratur att börja med</p><ul>${p.lit.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>
      <div class="btnrow one"><button class="btn" type="button" data-only="${p.a.join(",")}">Öva bara på den här delkursen</button></div></article>`}).join("");
  app.innerHTML=`<div class="stage term">
    <div class="bar-top"><button class="back" type="button" data-act="home">← Till start</button></div>
    <span class="eyebrow">PO111B · Malmö universitet · start 18 januari 2027</span>
    <h1>Termin 1</h1><p class="muted">${termHead()}</p>
    <div class="fb right"><b>VG-krav</b>${esc(PP_TERM.vg)}</div>
    <h2>Veckoplan fram till start</h2>
    <p class="muted">Bocka av när veckan är klar. Avbockningarna synkas mellan dina enheter.</p>
    <div class="list">${wk}</div>
    <h2>Delkurserna</h2>
    <p class="muted">Ordningen följer kursplanens numrering. Schemat på lärplattformen visar i vilken ordning de faktiskt går.</p>
    <div class="list">${parts}</div>
    <p class="note">Lagtexten är gratis på lagen.nu. Kontrollera upplagan innan du köper begagnade böcker.</p></div>`;
  app.querySelectorAll("[data-week]").forEach(c=>c.onchange=()=>{mark(c.dataset.week,c.checked);save();sync();c.closest(".wk").classList.toggle("on",c.checked)});
  app.querySelectorAll("[data-only]").forEach(b=>b.onclick=()=>{store.areas=b.dataset.only.split(",");save();window.scrollTo(0,0);home()});
}
/* ---------- välkommen, inbjudan, installera ---------- */
function standalone(){return (window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true}
function platform(){const u=navigator.userAgent;if(/iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1))return "ios";if(/Android/.test(u))return "android";return "desktop"}
let installEvt=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e;const b=document.getElementById("native-install");if(b)b.hidden=false});
function installSteps(){
  const ios=`<article class="howto"><b>iPhone och iPad</b><ol><li>Öppna sidan i <b>Safari</b>. I andra appar, till exempel Messenger eller Instagram, finns inte valet. Tryck där på menyn och välj att öppna i Safari.</li><li>Tryck på <b>Dela-knappen</b>, rutan med en pil uppåt. Den sitter längst ner eller uppe i adressfältet.</li><li>Scrolla ner och välj <b>Lägg till på hemskärmen</b>.</li><li>Tryck <b>Lägg till</b>. Polisplugg ligger nu bland dina appar.</li></ol></article>`;
  const and=`<article class="howto"><b>Android</b><ol><li>Öppna sidan i <b>Chrome</b>.</li><li>Tryck på <b>de tre prickarna</b> uppe till höger.</li><li>Välj <b>Lägg till på startskärmen</b> eller <b>Installera app</b>.</li><li>Bekräfta. Ikonen dyker upp bland dina appar.</li></ol></article>`;
  const pc=`<article class="howto"><b>Dator</b><ol><li>I Chrome eller Edge: klicka på installera-ikonen längst till höger i adressfältet.</li><li>I Safari på Mac: Arkiv, sedan Lägg till i Dock.</li><li>Eller spara sidan som bokmärke.</li></ol></article>`;
  const p=platform(),order=p==="ios"?[ios,and,pc]:p==="android"?[and,ios,pc]:[pc,ios,and];
  return `<div class="list">${order[0]}</div><details class="more"><summary>Visa för andra enheter</summary><div class="list">${order.slice(1).join("")}</div></details>`;
}
function install(){
  clear();view="install";meters();
  app.innerHTML=`<div class="stage">
    <div class="bar-top"><button class="back" type="button" data-act="home">← Till start</button></div>
    <h1>Lägg Polisplugg på hemskärmen</h1>
    <p class="muted">Då öppnas den som en vanlig app, i helskärm och utan adressfält. Det kostar inget och du behöver inte gå via App Store eller Google Play.</p>
    ${standalone()?`<div class="fb right"><b>Klart</b>Du kör redan Polisplugg från hemskärmen.</div>`:""}
    <div class="btnrow one"><button class="btn primary" type="button" id="native-install" ${installEvt?"":"hidden"}>Installera nu</button></div>
    ${installSteps()}
    <p class="note">På iPhone är appen på hemskärmen skild från Safari, så du behöver logga in en gång till i appen. Framstegen hämtas från kontot.</p></div>`;
  const b=document.getElementById("native-install");
  b.onclick=async()=>{if(!installEvt)return;installEvt.prompt();try{await installEvt.userChoice}catch(e){}installEvt=null;b.hidden=true};
}
function inviteUrl(){const u=new URL("/",location.origin);if(store.name)u.searchParams.set("inbjudan",store.name);return u.toString()}
function inviteText(){return (store.name?store.name+" bjuder in dig till":"Häng med och plugga i")+" Polisplugg, en gratis pluggapp för första terminen på polisprogrammet. Öppna länken och lägg appen på hemskärmen:"}
function invite(){
  clear();view="invite";meters();
  const url=inviteUrl();
  app.innerHTML=`<div class="stage">
    <div class="bar-top"><button class="back" type="button" data-act="home">← Till start</button></div>
    <h1>Bjud in kurskamrater</h1>
    <p class="muted">Alla som öppnar länken skapar ett eget konto med egna framsteg. Ingen ser vad någon annan har gjort.</p>
    <form class="codebox" id="name-form"><input id="name-in" maxlength="40" autocomplete="given-name" placeholder="Ditt förnamn (syns i inbjudan)" aria-label="Ditt förnamn" value="${esc(store.name)}"><button class="btn" type="submit">Spara</button></form>
    <div class="codebox"><code id="inv-url">${esc(url)}</code></div>
    <div class="btnrow">${navigator.share?`<button class="btn primary" type="button" id="share">Dela länken</button>`:""}<button class="btn${navigator.share?"":" primary"}" type="button" id="copy-inv">Kopiera länken</button></div>
    <p class="status" id="inv-status"></p>
    <p class="muted">Länken loggar inte in någon på ditt konto. Den öppnar bara appen och visar att det är du som bjudit in.</p>
    <h2>Så kommer kompisen igång</h2>
    <ol class="steps"><li>Öppnar länken.</li><li>Skapar ett konto med e-post och lösenord och bekräftar via mejlet.</li><li>Lägger appen på hemskärmen. Instruktionerna visas direkt i appen.</li></ol></div>`;
  const st=document.getElementById("inv-status");
  document.getElementById("name-form").onsubmit=e=>{e.preventDefault();store.name=document.getElementById("name-in").value.trim().slice(0,40);save();sync();invite();document.getElementById("inv-status").textContent="Sparat. Länken visar nu ditt namn."};
  const sh=document.getElementById("share");
  if(sh)sh.onclick=async()=>{try{await navigator.share({title:"Polisplugg",text:inviteText(),url})}catch(e){}};
  document.getElementById("copy-inv").onclick=async()=>{
    try{await navigator.clipboard.writeText(inviteText()+" "+url);st.className="status ok";st.textContent="Kopierad. Klistra in i gruppchatten."}
    catch(_){const r=document.createRange();r.selectNodeContents(document.getElementById("inv-url"));const s=getSelection();s.removeAllRanges();s.addRange(r);st.textContent="Markerad. Kopiera med Ctrl+C eller håll in."}
  };
}
function welcome(){
  clear();view="welcome";meters();
  app.innerHTML=`<div class="stage welcome">
    ${invitedBy?`<span class="eyebrow">${esc(invitedBy)} har bjudit in dig</span>`:`<span class="eyebrow">Polisprogrammet · Malmö universitet · termin 1</span>`}
    <h1>Välkommen till Polisplugg</h1>
    <p class="muted">Gratis pluggapp för första terminen: begreppskort, quiz, typfall och snabbspel för alla fyra delkurserna. Det du svarar fel på kommer tillbaka tills det sitter.</p>
    <div class="btnrow"><button class="btn primary" type="button" id="w-up">Skapa konto</button><button class="btn" type="button" id="w-in">Logga in</button></div>
    <button class="link" type="button" id="w-go">Testa först utan konto</button>
    ${standalone()?"":`<h2>Lägg den på hemskärmen</h2><p class="muted">Då fungerar den som en vanlig app.</p><div class="btnrow one"><button class="btn" type="button" id="native-install" ${installEvt?"":"hidden"}>Installera nu</button></div>${installSteps()}`}
    <p class="note">Med ett konto sparas framstegen och du kan plugga på både mobilen och datorn. Utan konto sparas de bara på den här enheten, och du kan skapa konto senare utan att tappa något.</p></div>`;
  const done=()=>{store.welcomed=true;save()};
  document.getElementById("w-go").onclick=()=>{done();window.scrollTo(0,0);home()};
  document.getElementById("w-up").onclick=()=>{done();account("up")};
  document.getElementById("w-in").onclick=()=>{done();account("in")};
  const b=document.getElementById("native-install");
  if(b)b.onclick=async()=>{if(!installEvt)return;installEvt.prompt();try{await installEvt.userChoice}catch(e){}installEvt=null;b.hidden=true};
}
const routes={home,cards,quiz,cases,match,tf,stats,syncpage,term,invite,install,welcome,account};
app.addEventListener("click",e=>{
  const a=e.target.closest("[data-act]");if(a){if(a.dataset.act!=="syncpage")window.scrollTo(0,0);routes[a.dataset.act]();return}
  const c=e.target.closest("[data-area]");if(c){const k=c.dataset.area,i=store.areas.indexOf(k);if(i>=0)store.areas.splice(i,1);else store.areas.push(k);save();home()}
});
document.getElementById("home-btn").onclick=home;
document.getElementById("sync-btn").onclick=()=>account();updateAccountBtn();
if(authLanding==="recovery")account("reset");
else if(authLanding&&authLanding.indexOf("error:")===0){store.welcomed=true;save();account(sess?null:"in",/expired|invalid/i.test(authLanding)?"Länken har gått ut eller redan använts. Logga in, eller begär en ny länk via Glömt lösenordet.":"Inloggningen via länken misslyckades: "+authLanding.slice(6),true)}
else if(authLanding){store.welcomed=true;save();home()}
else if(store.welcomed)home();else welcome();
sync().then(()=>{if(view==="home")home();else if(view==="stats")stats()});
if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("/sw.js").catch(()=>{});
