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
  auto: store.get('auto',true), instant: store.get('instant',true),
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
    const r=await fetch(url);
    if(!r.ok)throw new Error('net');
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
let rec=null,recOwner=null;
function listen(langName,{onPartial,onFinal,onEnd}){
  if(!SR)return false;
  stopListening();
  rec=new SR();rec.lang=byName(langName).loc;rec.interimResults=true;rec.continuous=true;rec.maxAlternatives=1;
  let finalText='';
  rec.onresult=e=>{
    let interim='';
    for(let i=e.resultIndex;i<e.results.length;i++){
      const r=e.results[i];
      if(r.isFinal)finalText+=(finalText?' ':'')+r[0].transcript.trim();else interim+=r[0].transcript;
    }
    onPartial(finalText,interim);
  };
  rec.onerror=e=>{
    if(e.error==='not-allowed'||e.error==='service-not-allowed')toast('Microphone blocked — allow it in your browser settings');
    else if(e.error==='no-speech')toast('Didn’t catch that — try again');
    else if(e.error==='network')toast('Voice recognition needs an internet connection');
  };
  rec.onend=()=>{const r=rec;rec=null;onEnd&&onEnd();if(r)onFinal(finalText)};
  try{rec.start()}catch{rec=null;return false}
  return true;
}
function stopListening(){if(rec){try{rec.stop()}catch{}}}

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
  if(!current){said.innerHTML='<span class="ph">Tap the orb and start talking…</span>';$('clearBtn').hidden=true;return}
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
    const out=await translate(text,S.from,S.to);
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

orb.addEventListener('click',()=>{
  buzz();
  if(rec&&recOwner==='solo'){stopListening();return}
  if(typing)toggleTyping(false);
  speechSynthesis&&speechSynthesis.cancel();
  recOwner='solo';
  const ok=listen(S.from,{
    onPartial:(f,i)=>showSaid(f,i),
    onFinal:f=>{showSaid(f);if(S.instant&&f.trim())runTranslate(f);else if(f.trim())hint.textContent='Tap Translate… or just tap the orb again'},
    onEnd:()=>{document.body.classList.remove('listening');orb.setAttribute('aria-label','Start talking');hint.textContent='Tap to talk'}
  });
  if(!ok){toggleTyping(true);toast('Voice input isn’t supported here — use your keyboard’s mic key');return}
  showSaid('');document.body.classList.add('listening');orb.setAttribute('aria-label','Stop talking');
  hint.textContent=`Listening in ${S.from}… tap to finish`;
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
document.querySelectorAll('.duo-mic').forEach(btn=>btn.addEventListener('click',()=>{
  buzz();
  const who=btn.dataset.mic,other=who==='me'?'them':'me';
  if(rec&&recOwner===who){stopListening();return}
  speechSynthesis&&speechSynthesis.cancel();
  recOwner=who;
  const sub=document.querySelector(`[data-in="${who}"]`);
  const ok=listen(S[who],{
    onPartial:(f,i)=>{sub.textContent=(f+' '+i).trim()},
    onFinal:async f=>{
      if(!f.trim())return;
      sub.textContent=f;
      const out=document.querySelector(`[data-out="${other}"]`);
      out.classList.remove('idle');out.textContent='…';
      try{
        const t=await translate(f,S[who],S[other]);
        out.textContent=t;
        const mine=document.querySelector(`[data-out="${who}"]`);mine.classList.remove('idle');mine.textContent=f;
        say(t,S[other]);
        S.hist=[{id:Date.now(),src:f,out:t,from:S[who],to:S[other],saved:false},...S.hist].slice(0,100);store.set('hist',S.hist);renderHist();
      }catch(e){out.textContent='Couldn’t translate — try again';toast(e.message==='quota'?'Daily free limit reached':'Translation failed')}
    },
    onEnd:()=>btn.classList.remove('on')
  });
  if(!ok){toast('Voice input isn’t supported in this browser — try Chrome or Safari');return}
  btn.classList.add('on');sub.textContent='Listening…';
}));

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
  $('setAuto').checked=S.auto;$('setInstant').checked=S.instant;$('setRate').value=S.rate;$('rateVal').textContent=(+S.rate).toFixed(1)+'×';$('setEmail').value=S.email;
  $('support').textContent=[SR?'✓ Voice input works in this browser':'✗ Voice input isn’t supported in this browser — typing still works','speechSynthesis' in window?'✓ Read-aloud works':'✗ Read-aloud isn’t supported'].join('  ·  ');
  $('setSheet').hidden=false;
};
$('setAuto').onchange=e=>{S.auto=e.target.checked;store.set('auto',S.auto)};
$('setInstant').onchange=e=>{S.instant=e.target.checked;store.set('instant',S.instant)};
$('setRate').oninput=e=>{S.rate=+e.target.value;$('rateVal').textContent=S.rate.toFixed(1)+'×';store.set('rate',S.rate)};
$('setEmail').onchange=e=>{S.email=e.target.value.trim();store.set('email',S.email)};

function closeSheets(){$('langSheet').hidden=true;$('setSheet').hidden=true}
document.querySelectorAll('[data-close]').forEach(s=>s.onclick=closeSheets);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheets()});

/* ---------------- boot ---------------- */
paintPills();renderHist();
if(store.get('mode','solo')==='duo')setMode(true);
if(!SR)hint.textContent='Tap to type — voice input needs Chrome or Safari';
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
