/* Trama: motor de lições. O conteúdo vem de chapters/*.json */
const $ = id=>document.getElementById(id);
const esc = s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const S = {beat:0, replied:{}, ropts:{}, flash:"", autoSpeak:false, view:"welcome",name:"",gender:"",courses:[],course:null,courseId:"",catalog:[],ch:null,step:0,seen:new Set(),answered:{},built:[],pool:null};
let DONE = {};
try{ DONE = JSON.parse(localStorage.getItem("trama-done")||"{}"); const p=JSON.parse(localStorage.getItem("trama-user")||"{}"); S.name=p.name||""; S.gender=p.gender||""; S.courseId=p.course||""; }catch(e){}
const save=()=>{try{localStorage.setItem("trama-done",JSON.stringify(DONE));localStorage.setItem("trama-user",JSON.stringify({name:S.name,gender:S.gender,course:S.courseId}))}catch(e){}};

/* ---------- Áudio ---------- */
function bestVoice(lg){
  const vs=speechSynthesis.getVoices(); if(!vs.length) return null;
  const n=l=>(l||"").replace("_","-").toLowerCase(), L=lg.toLowerCase();
  const cands=vs.filter(v=>n(v.lang)===L).concat(vs.filter(v=>n(v.lang).startsWith(L.slice(0,2)) && n(v.lang)!==L));
  const rank=v=>{ const nm=v.name.toLowerCase(); let r=0;
    if(nm.includes("google")) r+=100;
    if(nm.includes("natural")) r+=90;
    if(nm.includes("online")) r+=80;
    if(!v.localService) r+=20;
    if(n(v.lang)===L) r+=10;
    return r; };
  return cands.sort((a,b)=>rank(b)-rank(a))[0]||null;
}
function speak(text){
  try{
    if(!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const lg=S.course?S.course.lang:"fr-FR";
    const go=()=>{ const u=new SpeechSynthesisUtterance(text); u.lang=lg; u.rate=.9; const v=bestVoice(lg); if(v) u.voice=v; speechSynthesis.speak(u); };
    if(speechSynthesis.getVoices().length) go();
    else { let done=false; const once=()=>{ if(done) return; done=true; go(); };
      speechSynthesis.addEventListener("voiceschanged",once,{once:true}); setTimeout(once,800); }
  }catch(e){}
}
try{speechSynthesis.getVoices()}catch(e){}

/* ---------- Conteúdo: resolve gênero e nome ---------- */
const pick = x => (x && !Array.isArray(x) && typeof x==="object" && (x.m||x.f)) ? (x[S.gender]||x.m) : x;
function tokens(line){
  return line.tok.map(t=>{const [txt,k]=pick(t);return [txt.replace("{name}",S.name),k];});
}
const sayText = line => tokens(line).map(t=>t[0]).join(" ");
function lineHTML(line){
  const ws=tokens(line).map(([t,k])=>k?`<button type="button" class="w" data-k="${esc(k)}">${esc(t)}</button>`:`<span class="p">${esc(t)}</span>`).join(" ");
  return `<div class="line"><div class="who">${esc(line.who)} <button type="button" class="say" data-say="${esc(sayText(line))}" aria-label="Ouvir a frase">▶ ouvir</button>${/^(você|vous|you)$/i.test(line.who)&&tokens(line).some(t=>t[1])?` <button type="button" class="say" data-practice="${esc(sayText(line))}" aria-label="Falar esta frase">🎤 falar</button>`:""}${line.inside?` <button type="button" class="say" data-inside="${INS.push(line.inside)-1}">🔍 dentro da frase</button>`:""}</div><div class="fr">${ws}</div>${line.tr&&SHOWTR?`<div class="tr">${esc(pick(line.tr).replace("{name}",S.name))}</div>`:""}</div>`;
}
const dictHTML=`<div class="dict" id="dict"><span class="muted">Toque em qualquer palavra sublinhada para ver o significado.</span></div>`;
function showWord(k,btn){
  document.querySelectorAll(".w.sel").forEach(b=>b.classList.remove("sel"));
  btn.classList.add("sel"); S.seen.add(k);
  const [t,n]=S.ch.dict[k]||["?",""];
  if($("dict")) $("dict").innerHTML=`<span class="kicker">${esc(k)}</span><span class="t">${esc(t)}</span>${n?`<span class="note">${esc(n)}</span>`:""}`;
  speak(k);
}

/* ---------- Tipos de etapa ---------- */
const R = {
  scene:(st,i)=>sceneHTML(st,i),
  grammar:(st)=>`<span class="kicker">Gramática</span><h1>${esc(st.title)}</h1><p>${esc(st.intro)}</p>
    <div class="gtab"><table><thead><tr>${st.head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${st.rows.map(r=>`<tr>${r.map((c,j)=>j===0&&st.head[0]===""?`<th>${esc(c)}</th>`:`<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <span class="kicker">Exemplos</span><div class="gex">${st.examples.map(([x,t])=>`<div class="line"><div class="fr">${esc(x)} <button type="button" class="say" data-say="${esc(x)}">▶ ouvir</button></div>${SHOWTR?`<div class="tr">${esc(t)}</div>`:""}</div>`).join("")}</div>
    ${st.note?`<p class="tip">${esc(st.note)}</p>`:""}`,
  quiz:(st,i)=>{const a=S.answered[i];return `<span class="kicker">Exercício</span><h1>${esc(st.q)}</h1>
    <div class="opts">${st.opts.map((o,j)=>`<button type="button" class="opt ${a&&j===st.right?"right":""}" data-q="${i}" data-i="${j}">${esc(o)}</button>`).join("")}</div>
    <div id="fb">${a?'<div class="fb ok">Isso! Pode continuar.</div>':""}</div>`},
  build:(st,i)=>{
    if(S.answered[i]){S.built=[...st.target];S.pool=[];}
    else if(!S.pool){S.pool=[...st.target].sort(()=>Math.random()-.5);S.built=[];}
    const done=S.answered[i], full=S.built.length===st.target.length;
    return `<span class="kicker">Monte a frase</span><h1>${esc(st.title)}</h1>
     <div class="slot">${S.built.map((w,j)=>`<button type="button" class="chip" data-out="${j}">${esc(w)}</button>`).join("")||'<span class="muted">Toque nas palavras abaixo, na ordem certa.</span>'}</div>
     <div class="bank">${S.pool.map((w,j)=>`<button type="button" class="chip" data-in="${j}">${esc(w)}</button>`).join("")}</div>
     ${done?`<div class="fb ok">Perfeito: “${esc(st.target.join(" "))}”</div>`:full?'<div class="fb no">A ordem não está certa. Toque numa palavra da frase para devolvê-la.</div>':""}`},
  voice:(st)=>`<span class="kicker">Sua voz</span><h1>Agora é você quem fala</h1>
    <div class="scene">${lineHTML(st.line)}</div>${dictHTML}
    <p class="muted">1. Ouça o modelo. 2. Grave a sua voz. 3. Veja quais palavras eu reconheci e ouça a sua gravação.</p>
    <div class="mic"><button type="button" data-say="${esc(sayText(st.line))}">▶ Ouvir modelo</button><button type="button" data-practice="${esc(sayText(st.line))}">● Gravar e conferir</button></div><div id="vres"></div>
    <p class="tip">Primeira vez? Clique em Permitir quando o navegador pedir o microfone. Problemas? Use “Testar microfone” na lista de capítulos.</p>`
};
const needsAnswer = st => st.type==="quiz"||st.type==="build";

/* ---------- Microfone ---------- */
const SRClass = window.SpeechRecognition || window.webkitSpeechRecognition;
const MIC = {peak:0, stream:null, ctx:null, raf:0, rec:null, sr:null, timer:0, deviceId:"", url:null, tries:0, busy:false};
try{ MIC.deviceId = localStorage.getItem("trama-mic") || ""; }catch(e){}
const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

function micErr(e){
  const n = (e && (e.name || e.error || e.message)) || "";
  if(!window.isSecureContext) return "O microfone só funciona em http://localhost:8789 ou http://127.0.0.1:8789. Abra o app por um desses endereços.";
  if(/NotAllowed|not-allowed|service-not-allowed|Security|Permission/i.test(n)) return "O microfone está bloqueado. Clique no ícone à esquerda do endereço, escolha Permitir em Microfone e recarregue a página (F5).";
  if(/NotFound|audio-capture|Overconstrained/i.test(n)) return "Nenhum microfone encontrado. Confira se ele está conectado e ativo em Configurações do Windows → Som → Entrada.";
  if(/NotReadable|TrackStart/i.test(n)) return "O microfone está em uso por outro programa (Teams, Zoom, WhatsApp…). Feche esse programa e tente de novo.";
  if(/network/i.test(n)) return "A correção automática precisa de internet. Sua gravação continua disponível para você ouvir.";
  if(/no-speech/i.test(n)) return "Não ouvi nada. Fale mais perto do microfone e tente de novo.";
  return "Não foi possível usar o microfone" + (n ? " (" + n + ")" : "") + ".";
}
async function micOpen(){
  micClose();
  const ask = id => navigator.mediaDevices.getUserMedia({audio: id ? {deviceId:{exact:id}, echoCancellation:true, noiseSuppression:true} : {echoCancellation:true, noiseSuppression:true}});
  try{ MIC.stream = await ask(MIC.deviceId); }
  catch(e){
    if(MIC.deviceId && /Overconstrained|NotFound/i.test(e.name)){ MIC.deviceId=""; MIC.stream = await ask(""); }
    else throw e;
  }
  return MIC.stream;
}
function micClose(){
  cancelAnimationFrame(MIC.raf); clearTimeout(MIC.timer);
  if(MIC.sr){ try{ MIC.sr.onend=null; MIC.sr.abort(); }catch(e){} MIC.sr=null; }
  if(MIC.rec && MIC.rec.state!=="inactive"){ try{ MIC.rec.stop(); }catch(e){} }
  if(MIC.stream){ MIC.stream.getTracks().forEach(t=>t.stop()); MIC.stream=null; }
  if(MIC.ctx){ try{ MIC.ctx.close(); }catch(e){} MIC.ctx=null; }
  MIC.busy=false;
}
function meter(stream, bar){
  try{
    const C = window.AudioContext || window.webkitAudioContext;
    MIC.ctx = new C();
    if(MIC.ctx.state === "suspended") MIC.ctx.resume().catch(()=>{});
    const an = MIC.ctx.createAnalyser(); an.fftSize = 512;
    MIC.ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const loop = () => {
      an.getByteTimeDomainData(buf);
      let s = 0; for(const v of buf){ const x=(v-128)/128; s+=x*x; }
      const lvl = Math.min(1, Math.sqrt(s/buf.length)*5);
      MIC.peak = Math.max(MIC.peak, lvl);
      if(bar){ bar.style.width = Math.round(lvl*100)+"%"; bar.classList.toggle("on", lvl>.1); }
      MIC.raf = requestAnimationFrame(loop);
    };
    loop();
  }catch(e){}
}
async function fillMics(sel){
  try{
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audioinput");
    sel.innerHTML = ds.length ? ds.map((d,i)=>`<option value="${esc(d.deviceId)}" ${d.deviceId===MIC.deviceId?"selected":""}>${esc(d.label || ("Microfone "+(i+1)))}</option>`).join("") : '<option value="">Nenhum microfone encontrado</option>';
  }catch(e){}
}
const normW = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9' -]/g," ").split(/[\s-]+/).filter(Boolean);
function score(target, alts){
  const words = target.split(/\s+/).filter(w=>normW(w).length);
  let best = {pct:-1, said:"", hits:[]};
  for(const said of alts){
    const g = normW(said);
    const hits = words.map(w=>normW(w).every(x=>g.includes(x)));
    const pct = Math.round(hits.filter(Boolean).length / words.length * 100);
    if(pct > best.pct) best = {pct, said, hits};
  }
  return {t:words, ...best};
}

/* Prática de fala: grava (para ouvir de volta) e, se houver, corrige com reconhecimento de voz */
async function practice(target){
  const out = $("vres"); if(!out || MIC.busy) return;
  if(!canRecord && !SRClass){ out.innerHTML = '<div class="fb no">Este navegador não tem acesso ao microfone. Use o Chrome ou o Edge.</div>'; return; }
  MIC.busy = true; MIC.tries++; MIC.peak = 0;
  out.innerHTML = `<div class="listen"><span class="dot"></span><b>Ouvindo… fale agora</b><div class="lvl"><i id="vlvl"></i></div><button type="button" class="stop" id="vstop">■ Parar</button></div>`;
  try{ out.scrollIntoView({block:"nearest", behavior:"smooth"}); }catch(e){}
  let alts = [], interim = "", recErr = null, chunks = [], finished = false;
  try{
    if(canRecord){
      const st = await micOpen();
      meter(st, $("vlvl"));
      if(window.MediaRecorder){
        MIC.rec = new MediaRecorder(st);
        MIC.rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
        MIC.rec.start();
      }
    }
  }catch(e){ MIC.busy=false; micClose(); out.innerHTML = `<div class="fb no">${esc(micErr(e))}</div>`; return; }

  const finish = () => {
    if(finished) return; finished = true;
    const rec = MIC.rec;
    const done = () => {
      if(MIC.url){ URL.revokeObjectURL(MIC.url); MIC.url=null; }
      if(chunks.length) MIC.url = URL.createObjectURL(new Blob(chunks, {type: (rec && rec.mimeType) || "audio/webm"}));
      micClose(); MIC.rec = null;
      showResult(target, alts.length ? alts : (interim ? [interim] : []), recErr);
    };
    if(rec && rec.state !== "inactive"){ rec.onstop = done; try{ rec.stop(); }catch(e){ done(); } } else done();
  };
  $("vstop").addEventListener("click", finish);

  if(SRClass){
    try{
      const r = new SRClass(); MIC.sr = r;
      r.lang = S.course.lang; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
      r.onresult = e => {
        const res = e.results[e.results.length-1];
        if(res.isFinal){ alts = Array.from(res).map(a=>a.transcript); }
        else { interim = res[0].transcript; const b=document.querySelector(".listen b"); if(b) b.textContent = "“"+interim+"”"; }
      };
      r.onerror = e => { if(e.error !== "aborted") recErr = e; };
      r.onend = () => { MIC.sr = null; finish(); };
      r.start();
    }catch(e){ recErr = e; }
  }
  MIC.timer = setTimeout(finish, SRClass ? 10000 : 6000);
}
function showResult(target, alts, err){
  const out = $("vres"); if(!out) return;
  const play = MIC.url ? `<button type="button" id="vplay">▶ Ouvir minha voz</button>` : "";
  const again = `<button type="button" data-practice="${esc(target)}">● Tentar de novo</button><button type="button" data-say="${esc(target)}">▶ Modelo</button>`;
  const mute = MIC.url && MIC.peak < .06;
  if(!alts.length && mute){
    out.innerHTML = `<div class="fb no">A gravação ficou muda: o microfone em uso não captou sua voz. Abra <b>🎤 Testar microfone</b> e use <b>🔎 Detectar meu microfone</b>.</div><div class="mic">${play}${again}</div>`;
  } else if(!alts.length){
    const msg = err ? micErr(err) : (SRClass ? "Não ouvi nada. Fale mais perto do microfone e tente de novo." : "Este navegador não corrige a pronúncia automaticamente. Ouça sua gravação e compare com o modelo.");
    out.innerHTML = `<div class="fb ${SRClass?"no":"ok"}">${esc(msg)}</div><div class="mic">${play}${again}</div>`;
  } else {
    const r = score(target, alts), ok = r.pct >= 75;
    const cheer = {fr:"Très bien !", en:"Great job!", es:"¡Muy bien!"}[S.courseId] || "Muito bem!";
    const words = r.t.map((w,i)=>`<span class="${r.hits[i]?"hit":"miss"}">${esc(w)}</span>`).join(" ");
    out.innerHTML = `<div class="fb ${ok?"ok":"no"}"><b>${r.pct}%</b> de acerto · tentativa ${MIC.tries}. ${ok?esc(cheer):"Ouça o modelo e tente de novo."}</div>
      <div class="cmp" aria-label="Palavras reconhecidas">${words}</div>
      <p class="muted">Entendi: “${esc(r.said)}”</p>
      ${r.hits.includes(false)?'<p class="tip">Em vermelho: palavras que não reconheci. Toque nelas na frase acima para ouvir a pronúncia.</p>':""}
      <div class="mic">${play}${again}</div>`;
  }
  const p = $("vplay"); if(p) p.addEventListener("click", ()=>playMine(p));
  if(MIC.onScore && alts.length){ const f=MIC.onScore; MIC.onScore=null; f(score(target, alts).pct); }
  try{ out.scrollIntoView({block:"nearest", behavior:"smooth"}); }catch(e){}
}

/* Toca a gravação com volume reforçado (lapela grava baixo) */
function playMine(btn){
  if(!MIC.url) return;
  const a = new Audio(MIC.url);
  try{
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = new C(), g = ctx.createGain(); g.gain.value = 3;
    ctx.createMediaElementSource(a).connect(g).connect(ctx.destination);
    a.onended = () => { try{ ctx.close(); }catch(e){} btn.textContent = "▶ Ouvir minha voz"; };
  }catch(e){ a.onended = () => { btn.textContent = "▶ Ouvir minha voz"; }; }
  btn.textContent = "🔊 Tocando…";
  a.play().catch(()=>{ btn.textContent = "▶ Ouvir minha voz"; });
}

/* Tela de teste do microfone */
function micTestHTML(){
  return `<span class="kicker">Microfone</span><h1>Teste do microfone</h1>
   <p class="muted">Ative, escolha o microfone e fale. A barra deve ficar verde quando você fala.</p>
   <div class="mic"><button type="button" id="mOn">● Ativar microfone</button><button type="button" id="mDet">🔎 Detectar meu microfone</button><button type="button" id="mOff">■ Desligar</button></div>
   <p class="tip">Usa microfone de lapela? Clique em <b>🔎 Detectar meu microfone</b> e <b>fale sem parar</b> (conte 1, 2, 3…) por alguns segundos. O app testa cada microfone do computador e escolhe o que captou sua voz.</p>
   <label for="mSel"><b>Microfone em uso</b></label>
   <select id="mSel"><option value="">Padrão do Windows</option></select>
   <div class="lvl big"><i id="mLvl"></i></div>
   <div id="mMsg"></div>
   <div class="opts">
    <div class="opt"><b>Endereço seguro:</b> ${window.isSecureContext?"✅ sim":"❌ não. Abra por http://localhost:8789"}</div>
    <div class="opt"><b>Gravação:</b> ${canRecord&&window.MediaRecorder?"✅ disponível":"❌ indisponível neste navegador"}</div>
    <div class="opt"><b>Correção automática (${esc(S.course.name)}):</b> ${SRClass?"✅ disponível, precisa de internet":"❌ indisponível. Use o Chrome ou o Edge"}</div>
   </div>
   <span class="kicker">Teste completo</span>
   <p>Diga: <b>${esc(S.course.test.replace("{name}",S.name))}</b></p>
   <div class="mic"><button type="button" data-practice="${esc(S.course.test.replace("{name}",S.name))}">● Gravar e conferir</button><button type="button" data-say="${esc(S.course.test.replace("{name}",S.name))}">▶ Modelo</button></div>
   <div id="vres"></div>`;
}
async function detectMic(){
  const msg = $("mMsg"), btn = $("mDet");
  micClose();
  try{ (await navigator.mediaDevices.getUserMedia({audio:true})).getTracks().forEach(t=>t.stop()); }
  catch(err){ msg.innerHTML = `<div class="fb no">${esc(micErr(err))}</div>`; return; }
  const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audioinput" && d.deviceId!=="default" && d.deviceId!=="communications");
  if(!ds.length){ msg.innerHTML = '<div class="fb no">Nenhum microfone encontrado. Confira se a lapela está conectada.</div>'; return; }
  btn.disabled = true;
  const res = [];
  for(let i=0;i<ds.length;i++){
    const d = ds[i];
    msg.innerHTML = `<div class="listen"><span class="dot"></span><b>Fale sem parar… testando ${i+1} de ${ds.length}: ${esc(d.label||"Microfone "+(i+1))}</b><div class="lvl"><i id="dLvl"></i></div></div>`;
    let peak = 0, st = null, ctx = null;
    try{
      st = await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:d.deviceId}, echoCancellation:false, noiseSuppression:false, autoGainControl:true}});
      const C = window.AudioContext || window.webkitAudioContext; ctx = new C(); if(ctx.state==="suspended") await ctx.resume();
      const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(st).connect(an);
      const buf = new Uint8Array(an.fftSize), t0 = performance.now();
      while(performance.now()-t0 < 2000){
        an.getByteTimeDomainData(buf); let s=0; for(const v of buf){const x=(v-128)/128;s+=x*x;}
        const lvl = Math.min(1, Math.sqrt(s/buf.length)*5); peak = Math.max(peak,lvl);
        const b = $("dLvl"); if(b){ b.style.width = Math.round(lvl*100)+"%"; b.classList.toggle("on", lvl>.1); }
        await new Promise(r=>requestAnimationFrame(r));
      }
    }catch(err){ peak = -1; }
    if(st) st.getTracks().forEach(t=>t.stop()); if(ctx) try{ ctx.close(); }catch(err){}
    res.push({d, peak});
  }
  btn.disabled = false;
  res.sort((a,b)=>b.peak-a.peak);
  const best = res[0];
  const rows = res.map(r=>`<div class="opt"><b>${esc(r.d.label||"Microfone")}</b> · ${r.peak<0?"não abriu":Math.round(r.peak*100)+"%"}${r===best&&r.peak>=.06?" ✅":""}</div>`).join("");
  if(best.peak < .06){
    msg.innerHTML = `<div class="fb no">Nenhum microfone captou som. Confira: lapela bem encaixada (se o plugue tem 3 faixas pretas, use adaptador), bateria do transmissor (se for sem fio) e Configurações do Windows → Privacidade → Microfone.</div><div class="opts">${rows}</div>`;
    return;
  }
  MIC.deviceId = best.d.deviceId; try{ localStorage.setItem("trama-mic", MIC.deviceId); }catch(err){}
  await micTestOn();
  msg.insertAdjacentHTML("afterbegin", `<div class="fb ok">Escolhido: <b>${esc(best.d.label||"Microfone")}</b>. Ficou salvo para as próximas vezes.</div>
    <div class="tip">Importante: a correção automática do Chrome usa o microfone <b>padrão do Windows</b>. Defina este mesmo microfone como padrão em Configurações → Sistema → Som → Entrada.</div><div class="opts">${rows}</div>`);
}
async function micTestOn(){
  const msg = $("mMsg");
  try{
    const st = await micOpen();
    meter(st, $("mLvl"));
    const sel = $("mSel"); await fillMics(sel);
    const cur = st.getAudioTracks()[0]; const id = cur && cur.getSettings && cur.getSettings().deviceId;
    if(id) sel.value = id;
    msg.innerHTML = `<div class="fb ok">Microfone ativo: ${esc(cur ? cur.label : "padrão")}. Fale para ver a barra se mexer.</div>`;
  }catch(e){ msg.innerHTML = `<div class="fb no">${esc(micErr(e))}</div>`; }
}

/* ---------- Cena fala a fala + Sua vez + Dentro da frase ---------- */
let SHOWTR = true; try{ SHOWTR = localStorage.getItem("trama-tr") !== "0"; }catch(e){}
let AUTO = true; try{ AUTO = localStorage.getItem("trama-auto") !== "0"; }catch(e){}
let INS = [];
const GENERIC = {
 fr:["Bonne nuit !","Je ne sais pas.","Au revoir !","Il fait beau aujourd'hui.","J'ai deux chats.","Où sont les toilettes ?","Je suis en retard.","Quelle heure est-il ?"],
 en:["Good night!","I don't know.","Goodbye!","It's sunny today.","I have two cats.","Where is the bathroom?","I'm late.","What time is it?"],
 es:["¡Buenas noches!","No lo sé.","¡Adiós!","Hoy hace sol.","Tengo dos gatos.","¿Dónde está el baño?","Llego tarde.","¿Qué hora es?"]};
const isReply = l => l.who==="Você" && l.pt && tokens(l).some(t=>t[1]);
const rkey = (i,b) => i+":"+b;
function pendingReply(){
  const st=S.ch.steps[S.step]; if(!st || st.type!=="scene") return false;
  const l=st.lines[S.beat]; return isReply(l) && !S.replied[rkey(S.step,S.beat)];
}
function replyOpts(st,i,b){
  const k=rkey(i,b); if(S.ropts[k]) return S.ropts[k];
  const right=sayText(st.lines[b]);
  const d=(GENERIC[S.courseId]||[]).filter(g=>g!==right).sort(()=>Math.random()-.5).slice(0,2);
  const opts=[right,...d].sort(()=>Math.random()-.5);
  return S.ropts[k]={opts, right:opts.indexOf(right)};
}
function replyHTML(st,i,j){
  const {opts}=replyOpts(st,i,j);
  return `<div class="reply" id="reply"><div class="who">Sua vez</div>
    <p class="ask">${esc(pick(st.lines[j].pt))}</p>
    <div class="opts">${opts.map((o,k)=>`<button type="button" class="opt" data-reply="${k}">${esc(o)}</button>`).join("")}</div>
    <div class="mic"><button type="button" data-reply-mic="1">🎤 Responder falando</button></div>
    <div id="rfb"></div></div>`;
}
function sceneHTML(st,i){
  const last=st.lines.length-1, b=Math.min(S.beat,last);
  let h=`<div class="row"><span class="kicker">${esc(st.kicker)}</span><span class="tools"><button type="button" class="say" id="trb">${SHOWTR?"🇧🇷 tradução: sim":"🇧🇷 tradução: não"}</button><button type="button" class="say" id="autob">${AUTO?"🔊 voz automática":"🔇 voz desligada"}</button></span></div><div class="scene">`;
  for(let j=0;j<=b;j++){ const l=st.lines[j]; h += (isReply(l) && !S.replied[rkey(i,j)]) ? replyHTML(st,i,j) : lineHTML(l); }
  h+=`</div>`;
  if(b<last) h+=`<p class="muted small">Fala ${b+1} de ${last+1}. Toque em <b>Próxima fala</b> para continuar a cena.</p>`;
  h+=dictHTML+`<div id="vres">${S.flash||""}</div>`;
  S.flash="";
  if(b===last && st.tip) h+=`<p class="tip">${esc(pick(st.tip))}</p>`;
  return h;
}
function showInside(o){
  const d=$("dict"); if(!d) return;
  d.innerHTML=`<span class="kicker">Dentro da frase</span>
    <div class="parts">${o.parts.map(([a,b])=>`<span><b>${esc(a)}</b><i>${esc(b)}</i></span>`).join("")}</div>
    <p>Ao pé da letra: <b>“${esc(o.lit)}”</b></p>${o.note?`<span class="note">${esc(o.note)}</span>`:""}`;
  try{ d.scrollIntoView({block:"nearest",behavior:"smooth"}); }catch(e){}
}

/* ---------- Telas ---------- */
function welcomeHTML(){
  const c=S.courses.find(x=>x.id===S.courseId);
  return `<span class="kicker">Bem-vindo</span><h1>Aprenda idiomas vivendo pequenas histórias</h1>
   <p class="muted">Cenas curtas do dia a dia. Toque nas palavras, ouça, pratique e fale.</p>
   <fieldset style="border:0;padding:0;margin:0;display:grid;gap:8px"><legend><b>Qual idioma você quer aprender?</b></legend>
   <div class="gen" style="grid-template-columns:repeat(3,minmax(0,1fr))">${S.courses.map(x=>`<label for="c-${x.id}"><input type="radio" id="c-${x.id}" name="c" value="${x.id}" ${S.courseId===x.id?"checked":""}> ${esc(x.name)}</label>`).join("")}</div></fieldset>
   <label for="name"><b>Como devo te chamar?</b></label>
   <input id="name" type="text" maxlength="20" autocomplete="given-name" placeholder="seu nome" value="${esc(S.name)}">
   <fieldset id="gbox" style="border:0;padding:0;margin:0;display:${c&&!c.gender?"none":"grid"};gap:8px"><legend><b>Para ajustar a gramática</b> <span class="muted">(em francês e espanhol, adjetivos mudam com o gênero)</span></legend>
   <div class="gen"><label for="g-m"><input type="radio" id="g-m" name="g" value="m" ${S.gender==="m"?"checked":""}> Masculino</label><label for="g-f"><input type="radio" id="g-f" name="g" value="f" ${S.gender==="f"?"checked":""}> Feminino</label></div></fieldset>`;
}
function listHTML(){
  return `<span class="kicker">Seus capítulos · ${esc(S.course.name)}</span><h1>${esc(S.course.hello.replace("{name}",S.name))}</h1>
   <div class="chlist">${S.catalog.map((c,i)=>`<button type="button" class="ch" data-ch="${i}"><span class="st ${DONE[S.courseId+":"+c.id]?"done":""}">Capítulo ${i+1} · ${esc(c.level)} · ${DONE[S.courseId+":"+c.id]?"concluído ✓":"novo"}</span><h2>${esc(c.title)}</h2><span class="muted">${esc(c.subtitle)}</span></button>`).join("")}
   <button type="button" class="ch" id="goLang"><span class="st">Idioma</span><h2>🌐 Trocar idioma</h2><span class="muted">Francês, inglês ou espanhol: seu progresso em cada um fica salvo</span></button>
   <button type="button" class="ch" id="goMic"><span class="st">Ferramenta</span><h2>🎤 Testar microfone</h2><span class="muted">Confira permissão, volume e reconhecimento de voz</span></button>
   <div class="lock"><span class="kicker">Em breve</span><b>${esc(S.course.soon[0])}</b><span class="muted">${esc(S.course.soon[1])}</span></div></div>`;
}
function endHTML(){
  const list=[...S.seen].map(k=>`<span><b>${esc(k)}</b> · ${esc((S.ch.dict[k]||["?"])[0])}</span>`).join("");
  return `<span class="kicker">Capítulo concluído</span><h1>${esc(S.course.bravo.replace("{name}",S.name))}</h1>
   <div class="row"><span class="big">${S.seen.size}</span><span class="muted">palavras exploradas em “${esc(S.ch.title)}”</span></div>
   <div class="words">${list||'<span class="muted">Volte às cenas e toque nas palavras para montar seu vocabulário.</span>'}</div>
   <div class="lock"><span class="kicker">A seguir</span><span class="muted">${esc(S.ch.next||"")}</span></div>`;
}

/* ---------- Render ---------- */
function render(){
  micClose(); MIC.tries=0; MIC.onScore=null; INS=[];
  const body=$("body"), next=$("next"), back=$("back"), prog=$("prog");
  if(S.view==="welcome"){
    prog.innerHTML=""; $("tag").textContent="Trama";
    body.innerHTML=welcomeHTML(); back.style.visibility="hidden"; next.style.display="";
    const ok=()=>{const c=S.courses.find(x=>x.id===S.courseId); next.disabled=!(c&&S.name.trim()&&(!c.gender||S.gender)); $("gbox").style.display=c&&!c.gender?"none":"grid";};
    document.querySelectorAll('input[name="c"]').forEach(r=>r.addEventListener("change",ev=>{S.courseId=ev.target.value;ok()}));
    $("name").addEventListener("input",e=>{S.name=e.target.value.replace(/[<>]/g,"");ok()});
    document.querySelectorAll('input[name="g"]').forEach(r=>r.addEventListener("change",e=>{S.gender=e.target.value;ok()}));
    next.textContent="Ver capítulos"; ok(); return;
  }
  back.style.visibility="visible";
  if(S.view==="list"){
    prog.innerHTML=""; $("tag").textContent=S.course.name;
    body.innerHTML=listHTML(); next.style.display="none"; back.textContent="‹ Perfil"; return;
  }
  if(S.view==="mic"){
    prog.innerHTML=""; $("tag").textContent="Microfone";
    body.innerHTML=micTestHTML(); next.style.display="none"; back.textContent="‹ Capítulos";
    $("mOn").addEventListener("click",micTestOn);
    $("mDet").addEventListener("click",detectMic);
    $("mOff").addEventListener("click",()=>{micClose();$("mLvl").style.width="0";$("mMsg").innerHTML='<div class="tip">Microfone desligado.</div>';});
    $("mSel").addEventListener("change",ev=>{MIC.deviceId=ev.target.value;try{localStorage.setItem("trama-mic",MIC.deviceId)}catch(e){};micTestOn();});
    if(navigator.permissions&&navigator.permissions.query){navigator.permissions.query({name:"microphone"}).then(p=>{if(p.state==="granted")micTestOn();else if(p.state==="denied")$("mMsg").innerHTML=`<div class="fb no">${esc(micErr({name:"NotAllowedError"}))}</div>`;}).catch(()=>{});}
    return;
  }
  next.style.display=""; back.textContent="‹";
  const n=S.ch.steps.length;
  $("tag").textContent=`${S.course.name} · ${S.ch.title}`;
  prog.innerHTML=Array.from({length:n+1},(_,i)=>`<i class="${i<S.step?"done":i===S.step?"now":""}"></i>`).join("");
  if(S.step===n){ body.innerHTML=endHTML(); next.textContent="Voltar aos capítulos"; next.disabled=false; return; }
  const st=S.ch.steps[S.step];
  body.innerHTML=R[st.type](st,S.step);
  next.textContent="Continuar";
  next.disabled = needsAnswer(st) && !S.answered[S.step];
  if(st.type==="scene"){
    const more = S.beat < st.lines.length-1;
    next.textContent = pendingReply() ? "Responda acima ↑" : more ? "Próxima fala ›" : "Continuar";
    next.disabled = pendingReply();
    const rp=$("reply"); if(rp) try{ rp.scrollIntoView({block:"nearest",behavior:"smooth"}); }catch(e){}
    const tb=$("trb"); if(tb) tb.addEventListener("click",()=>{ SHOWTR=!SHOWTR; try{localStorage.setItem("trama-tr",SHOWTR?"1":"0")}catch(e){} render(); });
    const ab=$("autob"); if(ab) ab.addEventListener("click",()=>{ AUTO=!AUTO; try{localStorage.setItem("trama-auto",AUTO?"1":"0")}catch(e){} ab.textContent=AUTO?"🔊 voz automática":"🔇 voz desligada"; });
    if(S.autoSpeak && AUTO && !pendingReply()) speak(sayText(st.lines[S.beat]));
    const cur=document.querySelector(".scene > :last-child"); if(cur && S.beat>0) try{ cur.scrollIntoView({block:"nearest",behavior:"smooth"}); }catch(e){}
    if(S.beat===0) body.scrollTop=0;
  } else body.scrollTop=0;
  S.autoSpeak=false;
}

async function openChapter(i){
  const c=S.catalog[i];
  try{
    const r=await fetch(c.file); if(!r.ok) throw new Error(r.status);
    S.ch=await r.json(); S.step=0; S.beat=0; S.replied={}; S.ropts={}; S.autoSpeak=true; S.seen=new Set(); S.answered={}; S.pool=null; S.built=[]; S.view="lesson"; render();
  }catch(e){ $("body").insertAdjacentHTML("beforeend",`<div class="fb no">Não consegui carregar “${esc(c.title)}”. Recarregue a página e tente de novo.</div>`); }
}

/* ---------- Eventos ---------- */
$("body").addEventListener("click",e=>{
  const ch=e.target.closest("[data-ch]"); if(ch){openChapter(+ch.dataset.ch);return;}
  const w=e.target.closest(".w"); if(w){showWord(w.dataset.k,w);return;}
  const s=e.target.closest("[data-say]"); if(s){speak(s.dataset.say);return;}
  const pr=e.target.closest("[data-practice]"); if(pr){practice(pr.dataset.practice);return;}
  const ins=e.target.closest("[data-inside]"); if(ins){showInside(INS[+ins.dataset.inside]);return;}
  const rp=e.target.closest("[data-reply]");
  if(rp && S.view==="lesson"){
    const st=S.ch.steps[S.step], k=rkey(S.step,S.beat), o=replyOpts(st,S.step,S.beat);
    if(+rp.dataset.reply!==o.right){ rp.classList.add("wrong"); $("rfb").innerHTML='<div class="fb no">Não é isso. Releia o pedido em português e tente outra opção.</div>'; return; }
    S.replied[k]=true; render(); speak(sayText(st.lines[S.beat])); return;
  }
  if(e.target.closest("[data-reply-mic]") && S.view==="lesson"){
    const st=S.ch.steps[S.step], k=rkey(S.step,S.beat), target=sayText(st.lines[S.beat]);
    MIC.onScore = pct => { if(pct>=60){ S.replied[k]=true; S.flash=`<div class="fb ok">Resposta aceita pela sua fala: ${pct}% de acerto.</div>`; render(); } };
    practice(target); return;
  }
  if(e.target.closest("#goLang")){ S.view="welcome"; render(); return; }
  if(e.target.closest("#goMic")){S.view="mic";render();return;}
  if(S.view!=="lesson") return;
  const st=S.ch.steps[S.step];
  const o=e.target.closest(".opt[data-q]");
  if(o && !S.answered[S.step]){
    if(+o.dataset.i!==st.right){o.classList.add("wrong");$("fb").innerHTML='<div class="fb no">Quase. Tente outra opção.</div>';return;}
    S.answered[S.step]=true; render(); speak(o.textContent); return;
  }
  const inB=e.target.closest("[data-in]");
  if(inB && !S.answered[S.step]){const j=+inB.dataset.in;S.built.push(S.pool[j]);S.pool.splice(j,1);
    if(!S.pool.length && S.built.join(" ")===st.target.join(" ")){S.answered[S.step]=true;speak(st.target.join(" "));}
    render();return;}
  const outB=e.target.closest("[data-out]");
  if(outB && !S.answered[S.step]){const j=+outB.dataset.out;S.pool.push(S.built[j]);S.built.splice(j,1);render();}
});
$("next").addEventListener("click",()=>{
  if(S.view==="welcome"){save();loadCourse().then(()=>{S.view="list";render();});return;}
  if(S.view!=="lesson") return;
  if(S.step===S.ch.steps.length){DONE[S.courseId+":"+S.ch.id]=true;save();S.view="list";render();return;}
  const cur=S.ch.steps[S.step];
  if(cur && cur.type==="scene" && S.beat < cur.lines.length-1){ S.beat++; S.autoSpeak=true; render(); return; }
  S.step++; S.beat=0; S.autoSpeak=true; S.pool=null; S.built=[];
  if(S.step===S.ch.steps.length){DONE[S.courseId+":"+S.ch.id]=true;save();}
  render();
});
$("back").addEventListener("click",()=>{
  if(S.view==="list"){S.view="welcome";render();return;}
  if(S.view==="mic"){S.view="list";render();return;}
  if(S.view==="lesson"){
    const cur=S.ch.steps[S.step];
    if(cur && cur.type==="scene" && S.beat>0){ S.beat--; render(); return; }
    if(S.step>0){ S.step--; const p=S.ch.steps[S.step]; S.beat = p.type==="scene" ? p.lines.length-1 : 0; S.pool=null; S.built=[]; render(); }
    else { S.view="list"; render(); }
  }
});

async function loadCourse(){
  S.course=S.courses.find(x=>x.id===S.courseId);
  try{ const r=await fetch(S.course.catalog); S.catalog=await r.json(); }
  catch(err){ S.catalog=[]; }
}
fetch("courses/index.json").then(r=>r.json()).then(async c=>{
  S.courses=c;
  const known=c.find(x=>x.id===S.courseId);
  if(known && S.name && (!known.gender||S.gender)){ await loadCourse(); S.view="list"; }
  render();
}).catch(()=>{$("body").innerHTML='<div class="fb no">Não consegui carregar os cursos. Recarregue a página.</div>'});
