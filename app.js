'use strict';
(() => {
/* ---------------- languages ----------------
   [English name, native name, MyMemory code, speech/voice locale, badge] */
const LANGS = [
  ['Arabic','العربية','ar','ar-SA','AR'],['Bengali','বাংলা','bn','bn-IN','BN'],
  ['Chinese (Simplified)','中文','zh-CN','zh-CN','中'],['Chinese (Traditional)','繁體中文','zh-TW','zh-TW','繁'],
  ['Czech','Čeština','cs','cs-CZ','CS'],['Danish','Dansk','da','da-DK','DA'],['Dutch','Nederlands','nl','nl-NL','NL'],
  ['English','English','en','en-US','EN'],['Filipino','Filipino','tl','fil-PH','FIL'],['Finnish','Suomi','fi','fi-FI','FI'],
  ['French','Français','fr','fr-FR','FR'],['German','Deutsch','de','de-DE','DE'],['Greek','Ελληνικά','el','el-GR','EL'],
  ['Haitian Creole','Kreyòl','ht','ht-HT','HT'],['Hebrew','עברית','he','he-IL','HE'],['Hindi','हिन्दी','hi','hi-IN','HI'],
  ['Hungarian','Magyar','hu','hu-HU','HU'],['Indonesian','Bahasa Indonesia','id','id-ID','ID'],['Italian','Italiano','it','it-IT','IT'],
  ['Japanese','日本語','ja','ja-JP','日'],['Korean','한국어','ko','ko-KR','한'],['Malay','Bahasa Melayu','ms','ms-MY','MS'],
  ['Norwegian','Norsk','no','nb-NO','NO'],['Persian','فارسی','fa','fa-IR','FA'],['Polish','Polski','pl','pl-PL','PL'],
  ['Portuguese (Brazil)','Português','pt','pt-BR','PT'],['Romanian','Română','ro','ro-RO','RO'],['Russian','Русский','ru','ru-RU','RU'],
  ['Spanish','Español','es','es-MX','ES'],['Swahili','Kiswahili','sw','sw-KE','SW'],['Swedish','Svenska','sv','sv-SE','SV'],
  ['Thai','ไทย','th','th-TH','TH'],['Turkish','Türkçe','tr','tr-TR','TR'],['Ukrainian','Українська','uk','uk-UA','UK'],
  ['Urdu','اردو','ur','ur-PK','UR'],['Vietnamese','Tiếng Việt','vi','vi-VN','VI']
].map(([name,native,mm,loc,badge]) => ({name,native,mm,loc,badge}));
const byName = n => LANGS.find(l => l.name === n) || LANGS[7];

/* ---------------- helpers ---------------- */
const $ = id => document.getElementById(id);
const store = {
  get(k,d){try{const v=localStorage.getItem('talk.'+k);return v==null?d:JSON.parse(v)}catch{return d}},
  set(k,v){try{localStorage.setItem('talk.'+k,JSON.stringify(v))}catch{}}
};
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decode = s => {const t=document.createElement('textarea');t.innerHTML=s;return t.value};
let toastT;
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),2400)}
function buzz(ms=12){try{navigator.vibrate&&navigator.vibrate(ms)}catch{}}

/* ---------------- state ---------------- */
const S = {
  from: store.get('from','English'), to: store.get('to','Spanish'),
  me: store.get('me','English'), them: store.get('them','Spanish'),
  auto: store.get('auto',true),
  rate: store.get('rate',1), email: store.get('email',''),
  hist: store.get('hist',[]), tab: 'recent', last: null
};

/* ---------------- translation (MyMemory) ---------------- */
function chunks(text){
  const out=[];let cur='';
  for(const part of text.match(/[^.!?。！？\n]+[.!?。！？\n]*/g)||[text]){
    if((cur+part).length>450&&cur){out.push(cur);cur=''}
    cur+=part;
    while(cur.length>450){out.push(cur.slice(0,450));cur=cur.slice(450)}
  }
  if(cur.trim())out.push(cur);
  return out;
}
async function translate(text,from,to){
  const f=byName(from).mm,t=byName(to).mm;
  if(f===t)return text;
  const parts=[];
  for(const c of chunks(text)){
    let url=`https://api.mymemory.translated.net/get?q=${encodeURIComponent(c.trim())}&langpair=${encodeURIComponent(f)}|${encodeURIComponent(t)}`;
    if(S.email)url+='&de='+encodeURIComponent(S.email);
    let r;
    for(let attempt=0;attempt<2;attempt++){
      const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),6000);
      try{r=await fetch(url,{signal:ac.signal});clearTimeout(tm);if(r.ok)break}catch{clearTimeout(tm)}
      r=null;
    }
    if(!r)throw new Error('net');
    const d=await r.json();
    const out=d&&d.responseData&&d.responseData.translatedText;
    if(d.responseStatus==429||/MYMEMORY WARNING/i.test(out||''))throw new Error('quota');
    if(!out||d.responseStatus>=400)throw new Error('bad');
    parts.push(decode(out));
  }
  return parts.join(' ');
}

/* ---------------- speech output ---------------- */
let voices=[];
function loadVoices(){try{voices=speechSynthesis.getVoices()}catch{}}
if('speechSynthesis' in window){loadVoices();speechSynthesis.onvoiceschanged=loadVoices}
function pickVoice(loc){
  const base=loc.split('-')[0].toLowerCase();
  return voices.find(v=>v.lang.toLowerCase()===loc.toLowerCase()&&/google|natural|premium|enhanced/i.test(v.name))
      || voices.find(v=>v.lang.toLowerCase()===loc.toLowerCase())
      || voices.find(v=>v.lang.toLowerCase().startsWith(base));
}
function say(text,langName,{slow=false,btn=null}={}){
  if(!('speechSynthesis' in window)){toast('Your browser can’t speak out loud');return}
  if(ptt)return; // never talk over someone who is holding the mic
  speechSynthesis.cancel();
  const lang=byName(langName),u=new SpeechSynthesisUtterance(text);
  u.lang=lang.loc;const v=pickVoice(lang.loc);if(v)u.voice=v;
  u.rate=S.rate*(slow?0.65:1);
  document.querySelectorAll('.act.playing').forEach(b=>b.classList.remove('playing'));
  if(btn){btn.classList.add('playing');u.onend=u.onerror=()=>btn.classList.remove('playing')}
  speechSynthesis.speak(u);
  if(!v&&voices.length)toast(`No ${lang.name} voice on this device — check your phone’s text-to-speech settings`);
}

/* ---------------- speech input ---------------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let ptt=null; // the one active push-to-talk session
const GRACE_MS=400; // keep listening this long after the button is released

/* Push-to-talk session. start() on press, release() on let-go.
   release() hands back the text heard so far IMMEDIATELY (final + in-progress words),
   so translation starts the instant the button comes up. */
function pushToTalk(langName,{onText,onRelease,onEnd,onReady,onFail}){
  if(!SR||voiceBroken)return null;
  if(ptt)ptt.cancel();
  let rec=null,holding=true,done=false,acc='',interim='',fatal='',restarts=0,ready=false,heardAudio=false;
  const text=()=>(acc+' '+interim).replace(/\s+/g,' ').trim();
  const finish=t=>{if(done)return;done=true;clearTimeout(watchdog);if(ptt===s)ptt=null;onEnd&&onEnd();onRelease(t)};
  const fail=reason=>{if(done)return;done=true;holding=false;clearTimeout(watchdog);try{rec&&rec.abort()}catch{};if(ptt===s)ptt=null;onEnd&&onEnd();onFail&&onFail(reason)};
  // If the mic never actually turns on, say so instead of silently doing nothing.
  const watchdog=setTimeout(()=>{if(!heardAudio&&!done)fail('no-audio')},4000);
  function begin(){
    rec=new SR();rec.lang=byName(langName).loc;rec.interimResults=true;rec.continuous=true;rec.maxAlternatives=1;
    rec.onaudiostart=()=>{heardAudio=true;if(!ready){ready=true;onReady&&onReady()}};
    rec.onresult=e=>{
      heardAudio=true;if(!ready){ready=true;onReady&&onReady()}
      let tmp='';
      for(let i=e.resultIndex;i<e.results.length;i++){
        const r=e.results[i];
        if(r.isFinal)acc+=(acc?' ':'')+r[0].transcript.trim();else tmp+=r[0].transcript;
      }
      interim=tmp.trim();
      onText(acc,interim);
    };
    rec.onerror=e=>{
      if(['not-allowed','service-not-allowed','network','audio-capture','language-not-supported'].includes(e.error))fatal=e.error;
    };
    rec.onend=()=>{
      if(done)return;
      if(fatal){fail(fatal);return}
      // Some phones end recognition on short pauses — keep going while the button is held (but never loop forever).
      if(holding&&restarts<8){restarts++;acc=text();interim='';try{begin()}catch{fail('start')}return}
      finish(text());
    };
    rec.start();
  }
  const s={
    release(){
      if(!holding)return;holding=false;
      // Grace period: keep listening a beat after let-go so the last word isn't clipped.
      setTimeout(()=>{
        if(done)return;
        const t=text();
        try{rec&&rec.stop()}catch{}
        if(t){finish(t);return}
        setTimeout(()=>{if(!done)finish(text())},1000);
      },GRACE_MS);
    },
    cancel(){holding=false;done=true;clearTimeout(watchdog);try{rec&&rec.abort()}catch{};if(ptt===s)ptt=null;onEnd&&onEnd()}
  };
  try{begin()}catch{clearTimeout(watchdog);return null}
  ptt=s;
  return s;
}

/* ---------------- "voice isn't working here" help ---------------- */
const isBrave=!!(navigator.brave&&typeof navigator.brave.isBrave==='function');
const isAndroid=/Android/i.test(navigator.userAgent);
const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent);
const inStandalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
let voiceBroken=false;
function chromeLink(){
  const u=location.href.replace(/^https?:\/\//,'');
  return isAndroid?`intent://${u}#Intent;scheme=https;package=com.android.chrome;end`:location.href;
}
function showVoiceHelp(reason){
  const b=$('banner'),msg=$('bannerMsg'),go=$('bannerGo');
  let t;
  if(reason==='brave'||(reason==='network'&&isBrave)){voiceBroken=true;t='Brave blocks voice recognition, so the mic can’t hear you here. Open Talk in Chrome — everything else is the same.'}
  else if(reason==='not-allowed'||reason==='service-not-allowed'){t=isIOS?'The mic is blocked. On iPhone: Settings → Safari → Microphone → Allow, and Settings → Privacy → Speech Recognition → Safari on.':'The mic is blocked. Tap the lock/ⓘ icon next to the address bar → Permissions → Microphone → Allow.'}
  else if(reason==='network'){t='Voice recognition couldn’t reach its server. Check your signal, or open Talk in Chrome.'}
  else if(reason==='audio-capture'){t='No microphone found — another app may be using it. Close other apps that use the mic and try again.'}
  else if(reason==='language-not-supported'){t='Your phone can’t listen in this language. Pick another “From” language or download it in your phone’s voice settings.'}
  else if(reason==='no-audio'){t=isIOS&&inStandalone?'The mic didn’t start. On iPhone, voice input works best in Safari itself — open the link in Safari instead of the home-screen icon.':isBrave?'The mic didn’t start — Brave blocks voice recognition. Open Talk in Chrome.':'The mic didn’t start. Make sure microphone access is allowed for this site, then hold the button again.'}
  else t='Voice input isn’t working in this browser. Open Talk in Chrome (Android) or Safari (iPhone), or tap Type to enter text.';
  msg.textContent=t;
  const offerChrome=(isBrave||reason==='network'||reason==='unsupported')&&!isIOS;
  go.hidden=!offerChrome;go.href=chromeLink();
  b.hidden=false;
}
$('bannerX')&&($('bannerX').onclick=()=>{$('banner').hidden=true});
function stopListening(){if(ptt)ptt.cancel()}

/* Wire a button so holding it talks and letting go translates. */
function holdToTalk(btn,{down,up}){
  let active=false;
  const start=e=>{if(active)return;if(e.button>0)return;e.preventDefault();active=true;try{btn.setPointerCapture(e.pointerId)}catch{};down()};
  const stop=e=>{if(!active)return;e&&e.preventDefault();active=false;up()};
  btn.addEventListener('pointerdown',start);
  btn.addEventListener('pointerup',stop);
  btn.addEventListener('pointercancel',stop);
  btn.addEventListener('lostpointercapture',stop);
  btn.addEventListener('contextmenu',e=>e.preventDefault());
  btn.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat&&!active){e.preventDefault();active=true;down()}});
  btn.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter')stop(e)});
  btn.addEventListener('click',e=>e.preventDefault());
}

/* Translate ahead while the person is still talking, so the result is ready on release. */
const tcache=new Map();
function cachedTranslate(text,from,to){
  const k=from+'|'+to+'|'+text.toLowerCase();
  if(!tcache.has(k)){const p=translate(text,from,to);tcache.set(k,p);p.catch(()=>tcache.delete(k));if(tcache.size>200)tcache.delete(tcache.keys().next().value)}
  return tcache.get(k);
}
let preT=null;
function pretranslate(text,from,to){
  clearTimeout(preT);
  if(!text||text.length<2)return;
  preT=setTimeout(()=>cachedTranslate(text,from,to).catch(()=>{}),350);
}

/* ---------------- solo mode UI ---------------- */
const said=$('said'),typed=$('typed'),result=$('result'),orb=$('orb'),hint=$('hint');
let current='',typing=false;

function paintPills(){
  for(const [id,name] of [['fromBtn',S.from],['toBtn',S.to]]){
    const b=$(id),l=byName(name);b.querySelector('.code').textContent=l.badge;b.querySelector('.name').textContent=l.name;
    b.setAttribute('aria-label',(id==='fromBtn'?'Translate from ':'Translate to ')+l.name);
  }
  document.querySelectorAll('#duo .lang-pill').forEach(b=>{const l=byName(S[b.dataset.side]);b.querySelector('.code').textContent=l.badge;b.querySelector('.name').textContent=l.name});
  $('inLabel').textContent='You say · '+S.from;$('outLabel').textContent=S.to;
}
function showSaid(finalText,interim=''){
  current=(finalText+' '+interim).trim();
  if(!current){said.innerHTML='<span class="ph">Hold the orb and talk…</span>';$('clearBtn').hidden=true;return}
  said.innerHTML=finalText.split(/\s+/).filter(Boolean).map(w=>`<span class="w">${esc(w)}</span>`).join(' ')+(interim?` <span class="live">${esc(interim)}</span>`:'');
  $('clearBtn').hidden=false;
}
function setResult(item){
  S.last=item;
  result.classList.remove('empty','reveal');void result.offsetWidth;result.classList.add('reveal');
  result.textContent=item.out;result.lang=byName(item.to).mm;
  for(const id of ['playBtn','slowBtn','copyBtn','shareBtn','starBtn'])$(id).disabled=false;
  $('starBtn').setAttribute('aria-pressed',String(!!item.saved));
}
async function runTranslate(text){
  text=(text||'').trim();if(!text)return;
  document.body.classList.add('busy');$('spin').hidden=false;
  try{
    const out=await cachedTranslate(text,S.from,S.to);
    const item={id:Date.now(),src:text,out,from:S.from,to:S.to,saved:false};
    const dupe=S.hist.find(h=>h.src===text&&h.to===S.to&&h.from===S.from);
    if(dupe)item.saved=dupe.saved;
    S.hist=[item,...S.hist.filter(h=>h!==dupe)].slice(0,100);store.set('hist',S.hist);
    setResult(item);renderHist();
    if(S.auto)say(out,S.to,{btn:$('playBtn')});
  }catch(e){
    toast(e.message==='quota'?'Daily free limit reached — add your email in Settings for more':
          !navigator.onLine?'You’re offline — translating needs internet':'Couldn’t translate that, try again');
  }finally{document.body.classList.remove('busy');$('spin').hidden=true}
}

const HOLD_HINT='Hold to talk · let go to translate';
let soloPTT=null;
holdToTalk(orb,{
  down(){
    buzz(15);
    try{speechSynthesis.cancel()}catch{}
    document.querySelectorAll('.act.playing').forEach(b=>b.classList.remove('playing'));
    if(typing)toggleTyping(false);
    soloPTT=pushToTalk(S.from,{
      onText:(f,i)=>{showSaid(f,i);pretranslate((f+' '+i).trim(),S.from,S.to)},
      onRelease:t=>{showSaid(t);if(t)runTranslate(t);else toast('Didn’t catch that — hold and talk')},
      onEnd:()=>{document.body.classList.remove('listening','ready');hint.textContent=HOLD_HINT},
      onReady:()=>{document.body.classList.add('ready');buzz(25);hint.textContent=`Go ahead — listening in ${S.from}`},
      onFail:r=>{showSaid('');showVoiceHelp(r)}
    });
    if(!soloPTT){showVoiceHelp(voiceBroken?'brave':'unsupported');return}
    showSaid('');document.body.classList.add('listening');
    hint.textContent='Starting mic… wait for the buzz';
  },
  up(){buzz(8);if(soloPTT){soloPTT.release();soloPTT=null}}
});

function toggleTyping(on){
  typing=on;typed.hidden=!on;said.hidden=on;$('typeBtn').textContent=on?'Done':'Type';
  if(on){typed.value=current;typed.focus()}else{showSaid(typed.value.trim())}
}
$('typeBtn').onclick=()=>{if(typing){const v=typed.value.trim();toggleTyping(false);if(v)runTranslate(v)}else toggleTyping(true)};
typed.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const v=typed.value.trim();toggleTyping(false);if(v)runTranslate(v)}});
typed.addEventListener('input',()=>{typed.style.height='auto';typed.style.height=typed.scrollHeight+'px'});
$('clearBtn').onclick=()=>{typed.value='';showSaid('');result.classList.add('empty');result.textContent='Your translation lands here.';for(const id of ['playBtn','slowBtn','copyBtn','shareBtn','starBtn'])$(id).disabled=true;S.last=null};

$('swap').onclick=()=>{
  buzz();$('swap').classList.toggle('spin');
  [S.from,S.to]=[S.to,S.from];store.set('from',S.from);store.set('to',S.to);paintPills();
  if(S.last){const o=S.last.out;showSaid(o);runTranslate(o)}
};
$('playBtn').onclick=()=>S.last&&say(S.last.out,S.last.to,{btn:$('playBtn')});
$('slowBtn').onclick=()=>S.last&&say(S.last.out,S.last.to,{slow:true,btn:$('slowBtn')});
$('copyBtn').onclick=async()=>{try{await navigator.clipboard.writeText(S.last.out);toast('Copied')}catch{toast('Press and hold the text to copy it')}};
$('shareBtn').onclick=async()=>{
  const text=`${S.last.src}\n→ ${S.last.out}`;
  if(navigator.share){try{await navigator.share({text})}catch{}}
  else{try{await navigator.clipboard.writeText(text);toast('Copied to share')}catch{}}
};
$('starBtn').onclick=()=>{
  const h=S.hist.find(x=>x.id===S.last.id);if(!h)return;
  h.saved=!h.saved;S.last.saved=h.saved;store.set('hist',S.hist);
  $('starBtn').setAttribute('aria-pressed',String(h.saved));buzz();toast(h.saved?'Saved to your phrasebook':'Removed from saved');renderHist();
};

/* ---------------- history ---------------- */
function renderHist(){
  const list=S.tab==='saved'?S.hist.filter(h=>h.saved):S.hist;
  $('histList').innerHTML=list.map(h=>`<li data-id="${h.id}" tabindex="0">
    <div><p class="h-a">${esc(h.src)}</p><p class="h-b">${esc(h.out)}</p>
    <div class="h-l"><b>${esc(byName(h.from).badge)}</b><b>${esc(byName(h.to).badge)}</b></div></div>
    <button class="h-del" data-del="${h.id}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button></li>`).join('');
  $('histEmpty').hidden=list.length>0;
  $('histEmpty').textContent=S.tab==='saved'?'Tap Save on any translation to keep it in your phrasebook.':'Nothing here yet. Your translations will stack up here so you can replay them.';
  $('wipeBtn').hidden=S.tab!=='recent'||!S.hist.length;
}
$('histList').addEventListener('click',e=>{
  const del=e.target.closest('[data-del]');
  if(del){S.hist=S.hist.filter(h=>h.id!=del.dataset.del);store.set('hist',S.hist);renderHist();return}
  const li=e.target.closest('li');if(!li)return;
  const h=S.hist.find(x=>x.id==li.dataset.id);if(!h)return;
  showSaid(h.src);setResult(h);say(h.out,h.to,{btn:$('playBtn')});window.scrollTo({top:0,behavior:'smooth'});
});
$('histList').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='LI')e.target.click()});
for(const [id,tab] of [['hRecent','recent'],['hSaved','saved']])$(id).onclick=()=>{S.tab=tab;$('hRecent').setAttribute('aria-selected',tab==='recent');$('hSaved').setAttribute('aria-selected',tab==='saved');renderHist()};
let wipeArmed=false;
$('wipeBtn').onclick=()=>{
  if(!wipeArmed){wipeArmed=true;$('wipeBtn').textContent='Tap again to clear';setTimeout(()=>{wipeArmed=false;$('wipeBtn').textContent='Clear'},2500);return}
  S.hist=S.hist.filter(h=>h.saved);store.set('hist',S.hist);wipeArmed=false;$('wipeBtn').textContent='Clear';renderHist();toast('Recent cleared (saved phrases kept)');
};

/* ---------------- mode tabs ---------------- */
function setMode(duo){
  stopListening();
  $('solo').hidden=duo;$('duo').hidden=!duo;
  $('tabSolo').setAttribute('aria-selected',!duo);$('tabDuo').setAttribute('aria-selected',duo);
  store.set('mode',duo?'duo':'solo');
}
$('tabSolo').onclick=()=>setMode(false);$('tabDuo').onclick=()=>setMode(true);

/* ---------------- conversation mode ---------------- */
document.querySelectorAll('.duo-text').forEach(p=>p.classList.add('idle'));
document.querySelectorAll('.duo-mic').forEach(btn=>{
  const who=btn.dataset.mic,other=who==='me'?'them':'me';
  const sub=document.querySelector(`[data-in="${who}"]`);
  let session=null;
  holdToTalk(btn,{
    down(){
      buzz(15);
      try{speechSynthesis.cancel()}catch{}
      session=pushToTalk(S[who],{
        onText:(f,i)=>{const t=(f+' '+i).trim();sub.textContent=t;pretranslate(t,S[who],S[other])},
        onRelease:async f=>{
          if(!f){sub.textContent='Didn’t catch that — hold and talk';return}
          sub.textContent=f;
          const out=document.querySelector(`[data-out="${other}"]`);
          out.classList.remove('idle');out.textContent='…';
          try{
            const t=await cachedTranslate(f,S[who],S[other]);
            out.textContent=t;
            const mine=document.querySelector(`[data-out="${who}"]`);mine.classList.remove('idle');mine.textContent=f;
            say(t,S[other]);
            S.hist=[{id:Date.now(),src:f,out:t,from:S[who],to:S[other],saved:false},...S.hist].slice(0,100);store.set('hist',S.hist);renderHist();
          }catch(e){out.textContent='Couldn’t translate — try again';toast(e.message==='quota'?'Daily free limit reached':'Translation failed')}
        },
        onEnd:()=>btn.classList.remove('on','ready'),
        onReady:()=>{btn.classList.add('ready');buzz(25);sub.textContent='Go ahead — talk now'},
        onFail:r=>{sub.textContent='';showVoiceHelp(r)}
      });
      if(!session){showVoiceHelp(voiceBroken?'brave':'unsupported');return}
      btn.classList.add('on');sub.textContent='Starting mic…';
    },
    up(){buzz(8);if(session){session.release();session=null}}
  });
});

/* ---------------- language sheet ---------------- */
let pickSide=null;
function openLangs(side){
  pickSide=side;$('langSheet').hidden=false;$('langSearch').value='';drawLangs('');
  $('sheetTitle').textContent={from:'Translate from',to:'Translate to',me:'Your language',them:'Their language'}[side];
  setTimeout(()=>{const s=$('langList').querySelector('.sel');s&&s.scrollIntoView({block:'center'})},50);
}
function drawLangs(q){
  q=q.trim().toLowerCase();
  const sel=S[pickSide];
  $('langList').innerHTML=LANGS.filter(l=>!q||l.name.toLowerCase().includes(q)||l.native.toLowerCase().includes(q))
    .map(l=>`<li><button class="${l.name===sel?'sel':''}" data-l="${esc(l.name)}"><span class="code">${esc(l.badge)}</span>${esc(l.name)}<span class="nat">${esc(l.native)}</span></button></li>`).join('')
    || '<li class="empty-note">No match</li>';
}
$('langSearch').oninput=e=>drawLangs(e.target.value);
$('langList').onclick=e=>{
  const b=e.target.closest('[data-l]');if(!b)return;
  S[pickSide]=b.dataset.l;store.set(pickSide,S[pickSide]);paintPills();closeSheets();buzz();
  if(pickSide==='to'&&S.last&&current)runTranslate(current);
};
document.querySelectorAll('.lang-pill').forEach(b=>b.addEventListener('click',()=>openLangs(b.dataset.side)));

/* ---------------- settings ---------------- */
$('openSettings').onclick=()=>{
  $('setAuto').checked=S.auto;$('setRate').value=S.rate;$('rateVal').textContent=(+S.rate).toFixed(1)+'×';$('setEmail').value=S.email;
  $('support').textContent=[SR?'✓ Voice input works in this browser':'✗ Voice input isn’t supported in this browser — typing still works','speechSynthesis' in window?'✓ Read-aloud works':'✗ Read-aloud isn’t supported'].join('  ·  ');
  $('setSheet').hidden=false;
};
$('setAuto').onchange=e=>{S.auto=e.target.checked;store.set('auto',S.auto)};
$('setRate').oninput=e=>{S.rate=+e.target.value;$('rateVal').textContent=S.rate.toFixed(1)+'×';store.set('rate',S.rate)};
$('setEmail').onchange=e=>{S.email=e.target.value.trim();store.set('email',S.email)};

function closeSheets(){$('langSheet').hidden=true;$('setSheet').hidden=true}
document.querySelectorAll('[data-close]').forEach(s=>s.onclick=closeSheets);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheets()});

/* ---------------- boot ---------------- */
paintPills();renderHist();
if(store.get('mode','solo')==='duo')setMode(true);
if(isBrave)showVoiceHelp('brave');else if(!SR)showVoiceHelp('unsupported');
hint.textContent=SR&&!voiceBroken?HOLD_HINT:'Voice input needs Chrome or Safari — tap Type above';
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
