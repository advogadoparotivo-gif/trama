/* Refrão: aprenda idiomas completando músicas originais */
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LANGS = {fr:{name:"Francês", tts:"fr-FR"}, en:{name:"Inglês", tts:"en-US"}, es:{name:"Espanhol", tts:"es-ES"}};
const LEVELS = ["fácil","médio","difícil"];
const MODES = {choose:"Escolha", type:"Escreva", karaoke:"Karaokê"};
const PER_LINE = {"fácil":1, "médio":2, "difícil":3};

/* ---------- Perfil salvo ---------- */
const P = (()=>{ try{ return JSON.parse(localStorage.getItem("refrao")||"{}"); }catch(e){ return {}; } })();
P.xp ??= 0; P.words ??= {}; P.best ??= {}; P.streak ??= 0; P.lastDay ??= ""; P.lang ??= "en";
P.speed ??= 1; P.music ??= true; P.tr ??= true;
const save = () => { try{ localStorage.setItem("refrao", JSON.stringify(P)); }catch(e){} };
const level = () => 1 + Math.floor(P.xp/200);
function dayKey(d=new Date()){ return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
function touchStreak(){
  const t=dayKey(), y=dayKey(new Date(Date.now()-864e5));
  if(P.lastDay===t) return;
  P.streak = P.lastDay===y ? P.streak+1 : 1; P.lastDay=t; save();
}
function liveStreak(){ const t=dayKey(), y=dayKey(new Date(Date.now()-864e5)); return (P.lastDay===t||P.lastDay===y)?P.streak:0; }

/* ---------- Texto ---------- */
const norm = w => w.toLowerCase().replace(/[^\p{L}\p{N}'’]/gu,"");
const loose = w => norm(w).normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[’']/g,"");
function split(tok){ const m=tok.match(/^([¿¡"«]*)(.*?)([.,!?;:"»]*)$/u); return {lead:m[1], core:m[2], trail:m[3]}; }

/* ---------- Voz ---------- */
function bestVoice(lg){
  const vs=speechSynthesis.getVoices(); if(!vs.length) return null;
  const n=l=>(l||"").replace("_","-").toLowerCase(), L=lg.toLowerCase();
  const c=vs.filter(v=>n(v.lang)===L).concat(vs.filter(v=>n(v.lang).startsWith(L.slice(0,2))&&n(v.lang)!==L));
  const r=v=>{const nm=v.name.toLowerCase();return (nm.includes("google")?100:0)+(nm.includes("natural")?90:0)+(nm.includes("online")?80:0)+(v.localService?0:20)+(n(v.lang)===L?10:0);};
  return c.sort((a,b)=>r(b)-r(a))[0]||null;
}
let speakId=0;
function speak(text, done){
  const id=++speakId; let fired=false;
  const fin=()=>{ if(fired||id!==speakId) return; fired=true; duck(false); done&&done(); };
  try{
    if(!("speechSynthesis" in window)) { setTimeout(fin,800); return; }
    speechSynthesis.cancel();
    const go=()=>{
      const u=new SpeechSynthesisUtterance(text), lg=LANGS[S.song?S.song.lang:P.lang].tts;
      u.lang=lg; u.rate=0.95*P.speed; const v=bestVoice(lg); if(v) u.voice=v;
      u.onend=fin; u.onerror=fin; duck(true); speechSynthesis.speak(u);
      setTimeout(fin, Math.max(1800, text.length*95/P.speed)+1500);
    };
    if(speechSynthesis.getVoices().length) go();
    else { let ok=false; const once=()=>{ if(ok) return; ok=true; go(); }; speechSynthesis.addEventListener("voiceschanged",once,{once:true}); setTimeout(once,800); }
  }catch(e){ setTimeout(fin,800); }
}
try{ speechSynthesis.getVoices(); }catch(e){}

/* ---------- Fundo musical (sintetizado, original) ---------- */
const M={ctx:null, gain:null, timer:null, step:0};
const CHORDS=[[261.6,329.6,392.0],[196.0,246.9,293.7],[220.0,261.6,329.6],[174.6,220.0,261.6]];
function musicStart(bpm){
  if(!P.music || M.timer) return;
  try{
    M.ctx = M.ctx || new (window.AudioContext||window.webkitAudioContext)();
    M.ctx.resume && M.ctx.resume();
    if(!M.gain){ M.gain=M.ctx.createGain(); M.gain.gain.value=0.05; M.gain.connect(M.ctx.destination); }
    const beat=60/bpm;
    const tick=()=>{
      const t=M.ctx.currentTime, ch=CHORDS[Math.floor(M.step/4)%4];
      if(M.step%4===0) ch.forEach(f=>note(f/2,t,beat*4,"triangle",0.5));
      note(ch[M.step%3]*2,t,beat*0.9,"sine",0.35);
      M.step++;
    };
    tick(); M.timer=setInterval(tick, beat*1000);
  }catch(e){}
}
function note(f,t,d,type,v){
  const o=M.ctx.createOscillator(), g=M.ctx.createGain();
  o.type=type; o.frequency.value=f; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+0.04); g.gain.exponentialRampToValueAtTime(0.001,t+d);
  o.connect(g); g.connect(M.gain); o.start(t); o.stop(t+d+0.05);
}
function musicStop(){ clearInterval(M.timer); M.timer=null; }
function duck(on){ if(M.gain&&M.ctx) M.gain.gain.setTargetAtTime(on?0.02:0.05, M.ctx.currentTime, 0.1); }

/* ---------- Estado ---------- */
const S={songs:[], view:"home", song:null, mode:"choose", diff:"fácil", lines:[], gaps:[], g:0, li:0, pts:0, first:0, tries:0, learned:new Set(), playing:false};

function glossOf(w){ const s=S.song||{}; return (s.gloss||{})[norm(w)]; }
function prepare(){
  const s=S.song, n=PER_LINE[S.diff];
  S.lines = s.lines.map(l=>l.t.split(" ").map(t=>({...split(t), raw:t})));
  S.gaps=[];
  S.lines.forEach((toks,li)=>{
    const cand=toks.map((t,wi)=>s.gloss[norm(t.core)]?wi:-1).filter(i=>i>=0);
    const pick=cand.sort(()=>Math.random()-.5).slice(0,n).sort((a,b)=>a-b);
    pick.forEach(wi=>{ toks[wi].gap=true; toks[wi].state=""; S.gaps.push({li,wi}); });
  });
  S.g=0; S.li=0; S.pts=0; S.first=0; S.tries=0; S.learned=new Set();
}

/* ---------- Telas ---------- */
function statsHTML(){ return `<span>Nível <b>${level()}</b></span><span>🔥 <b>${liveStreak()}</b></span><span>📚 <b>${Object.keys(P.words).length}</b></span>`; }
function homeHTML(){
  const list=S.songs.filter(s=>s.lang===P.lang);
  return `<span class="kicker">Aprenda cantando</span><h1>Ouça, complete e cante</h1>
  <p class="muted">Escolha um idioma e uma música. Complete as palavras que faltam enquanto ela toca.</p>
  <div class="tabs">${Object.entries(LANGS).map(([k,v])=>`<button class="tab ${P.lang===k?"on":""}" data-lang="${k}">${v.name}</button>`).join("")}</div>
  <div class="songs">${list.map(s=>{const b=P.best[s.id];return `<button class="song" data-song="${s.id}"><span class="disc" aria-hidden="true"></span><span class="meta"><h2>${esc(s.title)}</h2><span class="badge">${esc(s.level)}</span></span><span class="stars" aria-label="${b?b.stars:0} estrelas">${"★".repeat(b?b.stars:0)}${"☆".repeat(3-(b?b.stars:0))}</span></button>`;}).join("")}</div>
  <p class="note">Todas as músicas são originais do Refrão, cantadas por voz sintetizada do seu aparelho.</p>`;
}
function setupHTML(){
  const s=S.song;
  return `<button class="ghost" data-go="home">‹ Músicas</button>
  <span class="kicker" style="display:block;margin-top:14px">${LANGS[s.lang].name} · ${esc(s.level)}</span><h1>${esc(s.title)}</h1>
  <div class="panel"><b>Modo de jogo</b><div class="row">${Object.entries(MODES).map(([k,v])=>`<button class="pill ${S.mode===k?"on":""}" data-mode="${k}">${v}</button>`).join("")}</div>
  <span class="note">${S.mode==="choose"?"Toque na palavra certa entre 4 opções.":S.mode==="type"?"Digite a palavra que você ouviu. Acentos não contam como erro.":"Letra completa com tradução. Ouça e cante junto."}</span></div>
  ${S.mode!=="karaoke"?`<div class="panel"><b>Dificuldade</b><div class="row">${LEVELS.map(l=>`<button class="pill ${S.diff===l?"on":""}" data-diff="${l}">${l} · ${PER_LINE[l]} lacuna${PER_LINE[l]>1?"s":""}/verso</button>`).join("")}</div></div>`:""}
  <div class="panel"><b>Som</b><div class="row">
   <button class="pill ${P.speed<1?"on":""}" data-toggle="speed">🐢 voz lenta</button>
   <button class="pill ${P.music?"on":""}" data-toggle="music">🎶 fundo musical</button>
   <button class="pill ${P.tr?"on":""}" data-toggle="tr">🇧🇷 tradução</button></div></div>
  <button class="big" data-go="start">▶ Começar</button>`;
}
function lineHTML(toks, li){
  const st = S.mode==="karaoke" ? (li===S.li?"cur":"") : (li<S.li?"done":li===S.li?"cur":"fut");
  const cur=S.gaps[S.g];
  const words=toks.map((t,wi)=>{
    if(t.gap && S.mode!=="karaoke"){
      const act = cur && cur.li===li && cur.wi===wi;
      if(!t.state) return `${esc(t.lead)}<span class="gap ${act?"act":""}" aria-label="lacuna">${esc(t.core)}</span>${esc(t.trail)}`;
      return `${esc(t.lead)}<span class="gap ${t.state} w" data-g="${esc(t.core)}">${esc(t.core)}</span>${esc(t.trail)}`;
    }
    return glossOf(t.core)?`${esc(t.lead)}<span class="w" data-g="${esc(t.core)}">${esc(t.core)}</span>${esc(t.trail)}`:esc(t.raw);
  }).join(" ");
  const showTr = P.tr && (S.mode==="karaoke" || li<S.li);
  return `<div class="ln ${st}" data-line="${li}"><div class="t">${words}</div>${showTr?`<div class="pt">${esc(S.song.lines[li].pt)}</div>`:""}</div>`;
}
function playHTML(){
  const pct = S.mode==="karaoke" ? Math.round(100*S.li/S.lines.length) : Math.round(100*S.g/S.gaps.length);
  return `<div class="player"><button class="ghost" data-go="setup">‹</button><b style="flex:1">${esc(S.song.title)}</b>
   <button class="ghost" data-act="replay" title="Ouvir o verso de novo">↻ ouvir</button>
   <button class="ghost ${P.speed<1?"on":""}" data-toggle="speed" title="Voz lenta">${P.speed<1?"🐢 lenta":"🐇 normal"}</button>
   <button class="ghost" data-toggle="music" title="Fundo musical">${P.music?"🎶":"🔇"}</button></div>
   <div class="bar"><i style="width:${pct}%"></i></div>
   <p class="muted" style="margin:.6em 0">${S.mode==="karaoke"?"Toque em um verso para ouvi-lo. Toque em uma palavra para ver a tradução.":`Lacuna ${Math.min(S.g+1,S.gaps.length)} de ${S.gaps.length} · <b>${S.pts}</b> pontos`}</p>
   <div class="lyrics" id="lyrics">${S.lines.map(lineHTML).join("")}</div>
   <div class="dock">${dockHTML()}<div class="msg" id="msg"></div></div>`;
}
function dockHTML(){
  if(S.mode==="karaoke") return `<div class="row"><button class="big" data-act="sing">${S.playing?"⏸ Pausar":"▶ Tocar a música"}</button></div>
    <div class="row" style="margin-top:8px"><button class="ghost" data-act="finish" style="width:100%">Terminar</button></div>`;
  const gp=S.gaps[S.g]; if(!gp) return "";
  const right=S.lines[gp.li][gp.wi].core;
  if(S.mode==="choose"){
    S.opts ||= options(right);
    return `<div class="opts">${S.opts.map((o,i)=>`<button class="opt" data-opt="${i}">${esc(o)}</button>`).join("")}</div>`;
  }
  return `<form class="type" id="tform" autocomplete="off"><input id="tin" placeholder="Digite a palavra" autocapitalize="off" spellcheck="false" aria-label="Palavra que falta"><button class="big" style="width:auto">OK</button></form>
   <div class="row" style="margin-top:8px"><button class="ghost" data-act="hint">💡 dica</button><button class="ghost" data-act="skip">Pular</button></div>`;
}
function options(right){
  const pool=[...new Set(S.songs.filter(s=>s.lang===S.song.lang).flatMap(s=>Object.keys(s.gloss)))].filter(w=>loose(w)!==loose(right) && !w.includes("'"));
  pool.sort((a,b)=>Math.abs(a.length-right.length)-Math.abs(b.length-right.length)+(Math.random()-.5)*4);
  const cap=/^\p{Lu}/u.test(right), fix=w=>cap?w[0].toUpperCase()+w.slice(1):w;
  return [right,...pool.slice(0,3).map(fix)].sort(()=>Math.random()-.5);
}
function endHTML(){
  const total=S.gaps.length, acc=total?Math.round(100*S.first/total):0;
  const stars=acc>=90?3:acc>=70?2:acc>=50?1:0;
  return `<span class="kicker">Música concluída</span><h1>${esc(S.song.title)}</h1>
   <div class="row"><span class="score">${S.pts}</span><span class="muted">pontos</span><span class="stars" style="font-size:1.6rem">${"★".repeat(stars)}${"☆".repeat(3-stars)}</span></div>
   <div class="grid3"><div><b>${acc}%</b>acerto de 1ª</div><div><b>${S.learned.size}</b>palavras</div><div><b>${level()}</b>nível</div></div>
   ${S.learned.size?`<div class="panel"><b>Palavras desta música</b><div class="chips">${[...S.learned].map(w=>`<span><b>${esc(w)}</b> · ${esc(glossOf(w)||"")}</span>`).join("")}</div></div>`:""}
   <div class="row" style="margin-top:12px"><button class="big" data-go="start">↻ Jogar de novo</button></div>
   <div class="row" style="margin-top:8px"><button class="ghost" data-mode-next="karaoke" style="flex:1">🎤 Cantar no karaokê</button><button class="ghost" data-go="home" style="flex:1">Outras músicas</button></div>`;
}

/* ---------- Render ---------- */
function render(){
  $("stats").innerHTML=statsHTML();
  const m=$("main");
  if(S.view==="home") m.innerHTML=homeHTML();
  else if(S.view==="setup") m.innerHTML=setupHTML();
  else if(S.view==="play"){ m.innerHTML=playHTML(); const c=document.querySelector(".ln.cur"); if(c) try{c.scrollIntoView({block:"center",behavior:"smooth"});}catch(e){} const i=$("tin"); if(i) i.focus({preventScroll:true}); }
  else if(S.view==="end") m.innerHTML=endHTML();
  if(S.view==="home"||S.view==="end"||S.view==="setup") m.scrollTop=0;
}
function say(t,cls){ const e=$("msg"); if(e){ e.textContent=t; e.className="msg "+(cls||""); } }
function toast(t){ let e=document.querySelector(".tipw"); if(!e){ e=document.createElement("div"); e.className="tipw"; document.body.appendChild(e); } e.textContent=t; clearTimeout(e._t); e._t=setTimeout(()=>e.remove(),2200); }

/* ---------- Jogo ---------- */
function start(){
  prepare(); S.view="play"; S.opts=null; S.playing=false; render();
  musicStart(S.song.bpm);
  if(S.mode!=="karaoke") playLine();
}
function playLine(){ speak(S.song.lines[S.li].t); }
function answer(ok){
  const gp=S.gaps[S.g], t=S.lines[gp.li][gp.wi];
  if(ok){
    t.state = S.tries? "late":"ok";
    if(!S.tries){ S.first++; S.pts+=10; } else S.pts+=4;
    S.learned.add(t.core); P.words[loose(t.core)]=1;
    advance();
  } else {
    S.tries++;
    if(S.tries>=2){ t.state="miss"; say(`A palavra era “${t.core}”.`,"bad"); setTimeout(advance,1100); render(); say(`A palavra era “${t.core}”.`,"bad"); }
    else { say("Quase! Ouça de novo.","bad"); playLine(); }
  }
}
function advance(){
  S.g++; S.tries=0; S.opts=null;
  if(S.g>=S.gaps.length){ finish(); return; }
  const changed = S.gaps[S.g].li!==S.li;
  S.li=S.gaps[S.g].li; render();
  if(changed) setTimeout(playLine,250);
}
function finish(){
  musicStop(); speechSynthesis.cancel?.(); S.playing=false;
  if(S.mode!=="karaoke"){
    const total=S.gaps.length, acc=total?S.first/total:0, stars=acc>=.9?3:acc>=.7?2:acc>=.5?1:0;
    const b=P.best[S.song.id]||{stars:0,score:0};
    P.best[S.song.id]={stars:Math.max(b.stars,stars), score:Math.max(b.score,S.pts)};
    P.xp+=S.pts; touchStreak(); save(); S.view="end"; render();
  } else { P.xp+=5; touchStreak(); save(); S.view="setup"; render(); }
}
function sing(from){
  S.playing=true; S.li=from; render();
  const step=()=>{ if(!S.playing||S.view!=="play") return; render(); speak(S.song.lines[S.li].t, ()=>{ if(!S.playing) return; if(S.li<S.lines.length-1){ S.li++; setTimeout(step,500); } else { S.playing=false; render(); } }); };
  step();
}

/* ---------- Eventos ---------- */
document.addEventListener("click",e=>{
  const t=e.target;
  const lg=t.closest("[data-lang]"); if(lg){ P.lang=lg.dataset.lang; save(); render(); return; }
  const sg=t.closest("[data-song]"); if(sg){ S.song=S.songs.find(s=>s.id===sg.dataset.song); S.diff=S.song.level; S.view="setup"; render(); return; }
  const md=t.closest("[data-mode]"); if(md){ S.mode=md.dataset.mode; render(); return; }
  const mn=t.closest("[data-mode-next]"); if(mn){ S.mode=mn.dataset.modeNext; start(); return; }
  const df=t.closest("[data-diff]"); if(df){ S.diff=df.dataset.diff; render(); return; }
  const tg=t.closest("[data-toggle]");
  if(tg){ const k=tg.dataset.toggle;
    if(k==="speed") P.speed = P.speed<1 ? 1 : 0.75;
    if(k==="music"){ P.music=!P.music; if(!P.music) musicStop(); else if(S.view==="play") musicStart(S.song.bpm); }
    if(k==="tr") P.tr=!P.tr;
    save(); render(); return; }
  const go=t.closest("[data-go]");
  if(go){ const v=go.dataset.go; S.playing=false; speechSynthesis.cancel?.();
    if(v==="start"){ start(); return; }
    if(v!=="play") musicStop();
    S.view=v; render(); return; }
  const w=t.closest(".w[data-g]"); if(w){ const g=glossOf(w.dataset.g); if(g) toast(`${w.dataset.g} = ${g}`); if(S.mode==="karaoke"||S.view!=="play") return; }
  const ln=t.closest("[data-line]"); if(ln && S.mode==="karaoke" && !w){ S.playing=false; S.li=+ln.dataset.line; render(); speak(S.song.lines[S.li].t); return; }
  const ac=t.closest("[data-act]");
  if(ac){ const a=ac.dataset.act;
    if(a==="replay") playLine();
    if(a==="sing"){ if(S.playing){ S.playing=false; speechSynthesis.cancel?.(); render(); } else sing(S.li); }
    if(a==="finish") finish();
    if(a==="hint"){ const gp=S.gaps[S.g], c=S.lines[gp.li][gp.wi].core, i=$("tin"); const n=Math.min(c.length, (i.value.length&&c.toLowerCase().startsWith(i.value.toLowerCase())?i.value.length:0)+1); i.value=c.slice(0,n); i.focus(); S.pts=Math.max(0,S.pts-2); S.tries=Math.max(S.tries,1); }
    if(a==="skip"){ S.tries=2; const gp=S.gaps[S.g]; S.lines[gp.li][gp.wi].state="miss"; render(); say(`A palavra era “${S.lines[gp.li][gp.wi].core}”.`,"bad"); setTimeout(advance,1000); }
    return; }
  const op=t.closest("[data-opt]");
  if(op && S.view==="play"){ const gp=S.gaps[S.g], right=S.lines[gp.li][gp.wi].core;
    if(loose(S.opts[+op.dataset.opt])===loose(right)) answer(true);
    else { op.classList.add("bad"); op.disabled=true; answer(false); } }
});
document.addEventListener("submit",e=>{
  if(e.target.id!=="tform") return; e.preventDefault();
  const i=$("tin"), gp=S.gaps[S.g]; if(!gp||!i.value.trim()) return;
  const right=S.lines[gp.li][gp.wi].core;
  if(loose(i.value)===loose(right)) answer(true);
  else { i.value=""; answer(false); }
});

/* ---------- Início ---------- */
fetch("songs.json").then(r=>r.json()).then(d=>{ S.songs=d; render(); })
  .catch(()=>{ $("main").innerHTML='<p>Não consegui carregar as músicas. Recarregue a página.</p>'; });
