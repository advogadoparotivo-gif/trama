/* Refrão 2.0: idiomas cantando. Conteúdo, textos e músicas originais. */
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LANGS = {fr:{name:"Francês", flag:"🇫🇷", tts:"fr-FR"}, en:{name:"Inglês", flag:"🇬🇧", tts:"en-US"}, es:{name:"Espanhol", flag:"🇪🇸", tts:"es-ES"}, it:{name:"Italiano", flag:"🇮🇹", tts:"it-IT"}, de:{name:"Alemão", flag:"🇩🇪", tts:"de-DE"}};
const LV = {ini:{name:"Iniciante", dot:"🟢", desc:"Escolha a palavra que falta"}, int:{name:"Intermediário", dot:"🟡", desc:"Escreva a palavra que falta"}, ava:{name:"Avançado", dot:"🔴", desc:"Sentido da frase e palavras sem dica"}};
const LVK = ["ini","int","ava"];
const RANKS = [[0,"Ouvinte"],[100,"Assobiador"],[250,"Afinado"],[450,"Backing vocal"],[700,"Solista"],[1000,"Vocalista"],[1400,"Voz da rua"],[1900,"Estrela do palco"],[2500,"Ídolo"],[3200,"Lenda"]];
const GOALS = {leve:{name:"Leve", n:1, min:5}, normal:{name:"Normal", n:2, min:10}, puxada:{name:"Puxada", n:4, min:20}};
const BOX_DAYS = [0,1,3,7,14,30];
const TIMER = {ini:15, int:25, ava:15};

/* ---------- Perfil local ---------- */
const P = (()=>{ try{ return JSON.parse(localStorage.getItem("refrao2")||"{}"); }catch(e){ return {}; } })();
const DEF = {xp:0, fichas:0, streak:0, best:0, lastDay:"", days:[], gel:1, gelWeek:"", goal:"normal", today:{}, hist:[], fav:[], nb:[], ach:{}, combo:0, listen:0, reviews:0, expr:{}, hour:20, speed:1, music:true, tr:true, lang:"", since:"", stars:{}, savedBy:0, mine:[], showEx:true};
for(const k in DEF) if(P[k]===undefined) P[k]=JSON.parse(JSON.stringify(DEF[k]));
try{ const old=JSON.parse(localStorage.getItem("refrao")||"null"); if(old&&!P.migrated){ P.xp+=old.xp||0; P.fichas+=old.xp||0; P.migrated=1; } }catch(e){}
if(!P.since) P.since=new Date().toISOString();
const save = () => { try{ localStorage.setItem("refrao2", JSON.stringify(P)); }catch(e){} };

const dk = (d=new Date()) => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const ago = n => dk(new Date(Date.now()-n*864e5));
function weekKey(d=new Date()){ const x=new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate()-((x.getDay()+6)%7)); return dk(x); }
function rank(xp=P.xp){ let i=0; RANKS.forEach((r,j)=>{ if(xp>=r[0]) i=j; }); return {i, name:RANKS[i][1], next:RANKS[i+1], cur:RANKS[i][0]}; }
function today(){ if(P.today.key!==dk()) P.today={key:dk(), songs:0, secs:0, pts:0}; return P.today; }
function weekGel(){ const w=weekKey(); if(P.gelWeek!==w){ P.gelWeek=w; P.gel=Math.min(2,P.gel+1); save(); } }
function liveStreak(){ return (P.lastDay===dk()||P.lastDay===ago(1)) ? P.streak : (P.lastDay===ago(2)&&P.gel>0 ? P.streak : 0); }
function touchStreak(){
  const t=dk(); if(P.lastDay===t) return;
  if(P.lastDay===ago(1)) P.streak++;
  else if(P.lastDay===ago(2) && P.gel>0){ P.gel--; P.streak++; P.savedBy++; if(!P.days.includes(ago(1))) P.days.push(ago(1)); toast("🧊 Um gelinho salvou sua sequência!"); }
  else P.streak=1;
  P.lastDay=t; if(!P.days.includes(t)) P.days.push(t); P.days=P.days.slice(-120);
  P.best=Math.max(P.best,P.streak);
}
function addPts(n){ P.xp+=n; P.fichas+=n; today().pts+=n; }
function weekPts(off=0){ const w0=new Date(weekKey()); const a=new Date(w0.getTime()-off*7*864e5), b=new Date(a.getTime()+7*864e5); return P.hist.filter(h=>{const d=new Date(h.at); return d>=a&&d<b;}).reduce((s,h)=>s+h.pts,0); }
function league(p){ return p>=1000?["💎","Diamante",null]:p>=500?["🥇","Ouro",1000]:p>=200?["🥈","Prata",500]:["🥉","Bronze",200]; }

/* ---------- Texto ---------- */
const norm = w => w.toLowerCase().replace(/[^\p{L}\p{N}'’]/gu,"");
const loose = w => norm(w).normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[’']/g,"");
function split(tok){ const m=tok.match(/^([¿¡"«]*)(.*?)([.,!?;:"»]*)$/u); return {lead:m[1], core:m[2], trail:m[3]}; }
function lev(a,b){ const m=a.length,n=b.length, d=Array.from({length:m+1},(_,i)=>[i]); for(let j=1;j<=n;j++) d[0][j]=j;
  for(let i=1;i<=m;i++) for(let j=1;j<=n;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return d[m][n]; }
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }

/* ---------- Voz ---------- */
function bestVoice(lg){
  const vs=speechSynthesis.getVoices(); if(!vs.length) return null;
  const n=l=>(l||"").replace("_","-").toLowerCase(), L=lg.toLowerCase();
  const c=vs.filter(v=>n(v.lang)===L).concat(vs.filter(v=>n(v.lang).startsWith(L.slice(0,2))&&n(v.lang)!==L));
  const r=v=>{const nm=v.name.toLowerCase();return (nm.includes("google")?100:0)+(nm.includes("natural")?90:0)+(nm.includes("online")?80:0)+(v.localService?0:20)+(n(v.lang)===L?10:0);};
  return c.sort((a,b)=>r(b)-r(a))[0]||null;
}
let speakId=0;
function speak(text, done, lang){
  const id=++speakId; let fired=false;
  const fin=()=>{ if(fired||id!==speakId) return; fired=true; duck(false); done&&done(); };
  try{
    if(!("speechSynthesis" in window)) { setTimeout(fin,800); return; }
    speechSynthesis.cancel();
    const go=()=>{
      const lg=LANGS[lang||(S.song?S.song.lang:"en")].tts, u=new SpeechSynthesisUtterance(text);
      u.lang=lg; u.rate=0.95*P.speed; const v=bestVoice(lg); if(v) u.voice=v;
      u.onend=fin; u.onerror=fin; duck(true); speechSynthesis.speak(u);
      setTimeout(fin, Math.max(1800, text.length*95/P.speed)+1500);
    };
    if(speechSynthesis.getVoices().length) go();
    else { let ok=false; const once=()=>{ if(ok) return; ok=true; go(); }; speechSynthesis.addEventListener("voiceschanged",once,{once:true}); setTimeout(once,800); }
  }catch(e){ setTimeout(fin,800); }
}
function hush(){ speakId++; try{ speechSynthesis.cancel(); }catch(e){} duck(false); }
try{ speechSynthesis.getVoices(); }catch(e){}

/* ---------- Fundo musical sintetizado ---------- */
const M={ctx:null, gain:null, timer:null, step:0};
const CHORDS=[[261.6,329.6,392.0],[196.0,246.9,293.7],[220.0,261.6,329.6],[174.6,220.0,261.6]];
function musicStart(bpm){
  if(!P.music || M.timer || !bpm) return;
  try{
    M.ctx = M.ctx || new (window.AudioContext||window.webkitAudioContext)(); M.ctx.resume && M.ctx.resume();
    if(!M.gain){ M.gain=M.ctx.createGain(); M.gain.gain.value=0.05; M.gain.connect(M.ctx.destination); }
    const beat=60/bpm, tick=()=>{ const t=M.ctx.currentTime, ch=CHORDS[Math.floor(M.step/4)%4];
      if(M.step%4===0) ch.forEach(f=>note(f/2,t,beat*4,"triangle",0.5)); note(ch[M.step%3]*2,t,beat*0.9,"sine",0.35); M.step++; };
    tick(); M.timer=setInterval(tick, beat*1000);
  }catch(e){}
}
function note(f,t,d,type,v){ const o=M.ctx.createOscillator(), g=M.ctx.createGain(); o.type=type; o.frequency.value=f;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+0.04); g.gain.exponentialRampToValueAtTime(0.001,t+d); o.connect(g); g.connect(M.gain); o.start(t); o.stop(t+d+0.05); }
function musicStop(){ clearInterval(M.timer); M.timer=null; }
function duck(on){ if(M.gain&&M.ctx) M.gain.gain.setTargetAtTime(on?0.015:0.05, M.ctx.currentTime, 0.1); }
function sfx(ok){ try{ M.ctx = M.ctx || new (window.AudioContext||window.webkitAudioContext)(); const o=M.ctx.createOscillator(), g=M.ctx.createGain(), t=M.ctx.currentTime;
  o.frequency.setValueAtTime(ok?660:220,t); if(ok) o.frequency.setValueAtTime(880,t+.08); g.gain.setValueAtTime(.08,t); g.gain.exponentialRampToValueAtTime(.001,t+.25); o.connect(g); g.connect(M.ctx.destination); o.start(t); o.stop(t+.3); }catch(e){} }

/* ---------- Estado ---------- */
const S={songs:[], base:[], expr:{}, view:"home", tab:"perfil", q:"", fl:"", ft:"", sort:"novo", song:null, lvl:"ini", items:[], i:0, res:[], combo:0, maxc:0, pts:0, phase:"listen", timer:null, left:0, tries:0, kar:false, karIdx:-1, karT0:0, rev:null};
const song = id => P.mine.find(s=>s.id===id) || S.base.find(s=>s.id===id);
function refreshSongs(){ S.songs=[...P.mine, ...(P.showEx?S.base:[])]; }
const isMine = s => s && s.type==="minha";
const words = s => s.lines.flatMap(l=>l.t.split(/\s+/).map(w=>split(w).core)).filter(w=>w.length>=3);
function glossOf(w,s=S.song){ return (s&&s.gloss||{})[norm(w)]; }
function pool(lang){ const set=new Map(); S.songs.filter(s=>s.lang===lang).forEach(s=>words(s).forEach(w=>{ const k=loose(w); if(!set.has(k)) set.set(k,w.toLowerCase()); })); return [...set.values()]; }
function pickGap(line, s){ const toks=line.t.split(/\s+/); let best=-1, sc=-1;
  toks.forEach((t,i)=>{ const c=split(t).core; if(c.length<3) return; const v=(glossOf(c,s)?100:0)+c.length; if(v>sc){ sc=v; best=i; } }); return best; }
function distract(right, lang){ const r=loose(right); const cand=pool(lang).filter(w=>loose(w)!==r)
  .map(w=>[w, lev(loose(w),r)+Math.abs(w.length-right.length)*0.3+Math.random()*0.8]).sort((a,b)=>a[1]-b[1]).slice(0,3).map(x=>x[0]);
  return shuffle([right.toLowerCase(), ...cand]); }
function pickLines(s,lvl){ const ok=s.lines.map((_,i)=>i).filter(i=>pickGap(s.lines[i],s)>=0), N=10;
  if(ok.length<=N) return ok; const step=ok.length/N, off=LVK.indexOf(lvl)*step/3, out=[];
  for(let k=0;k<N;k++){ const i=ok[Math.min(ok.length-1,Math.floor(k*step+off))]; if(!out.includes(i)) out.push(i); } return out; }
function buildItems(s, lvl){
  const idx=isMine(s)?pickLines(s,lvl):s.lines.map((_,i)=>i), withPt=s.lines.filter(l=>l.pt), canMean=withPt.length>=4;
  return idx.map((li,k)=>{ const line=s.lines[li], gi=pickGap(line,s), right=gi>=0?split(line.t.split(/\s+/)[gi]).core:"";
    if(canMean && line.pt && ((lvl==="ava"&&k%2===0)||gi<0)){ const others=shuffle([...new Set(withPt.map(l=>l.pt).filter(p=>p!==line.pt))]).slice(0,3);
      return {kind:"mean", li, right:line.pt, opts:shuffle([line.pt,...others])}; }
    if(gi<0) return null;
    return {kind: lvl==="ini"?"choose":"type", li, gi, right, hint: lvl==="int", opts: lvl==="ini"?distract(right,s.lang):null};
  }).filter(Boolean);
}

/* ---------- YouTube ---------- */
const Y={bad:{}, p:null, ready:false, vid:null, poll:null, waiters:[], load:null};
function ytId(u){ u=(u||"").trim(); if(/^[\w-]{11}$/.test(u)) return u; const m=u.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/); return m?m[1]:""; }
function ytLoad(){ if(window.YT&&YT.Player) return Promise.resolve(); if(Y.load) return Y.load;
  Y.load=new Promise((res,rej)=>{ window.onYouTubeIframeAPIReady=res; const sc=document.createElement("script"); sc.src="https://www.youtube.com/iframe_api"; sc.onerror=()=>{ Y.load=null; rej(); }; document.head.appendChild(sc); }); return Y.load; }
function ytEnsure(vid){ return ytLoad().then(()=>new Promise(res=>{
  if(Y.p&&Y.ready){ if(Y.vid!==vid){ Y.vid=vid; Y.err=0; Y.p.cueVideoById(vid); } res(); return; }
  Y.waiters.push(res); if(Y.p) return; Y.vid=vid;
  Y.p=new YT.Player("ytp",{videoId:vid, width:"100%", height:"100%", playerVars:{playsinline:1, rel:0, modestbranding:1},
    events:{onReady:()=>{ Y.ready=true; Y.waiters.splice(0).forEach(f=>f()); },
      onError:e=>{ Y.err=e.data; Y.bad[Y.vid]=e.data; P.mine.filter(x=>x.yt===Y.vid).forEach(x=>x.blocked=e.data); save(); if(Y.testing) return; if(["sync","song","play"].includes(S.view)) render(); toast(e.data===101||e.data===150?"Este vídeo não pode tocar fora do YouTube. Tente outro link (ex.: lyric video).":"Não consegui tocar este vídeo."); }}});
})).catch(()=>toast("Sem conexão com o YouTube. Usando voz sintética.")); }
const synced = (s,li) => isMine(s) && s.yt && !s.blocked && typeof s.lines[li].s==="number";
const ytUrl = s => "https://www.youtube.com/watch?v="+s.yt;
const ytSearch = s => "https://www.youtube.com/results?search_query="+encodeURIComponent((s.title+" "+(s.artist||"")+" lyrics").trim());
function ytTest(id,cb){ ytEnsure(id).then(()=>{ if(!Y.p||!Y.p.loadVideoById) return cb(null); Y.err=0; Y.testing=1; try{ Y.p.mute(); Y.p.loadVideoById(id); }catch(e){}
  setTimeout(()=>{ const ok=!Y.err; try{ Y.p.stopVideo(); Y.p.unMute(); }catch(e){} Y.testing=0; cb(ok, Y.err); },3500); }); }
function blockedHTML(s){ return `<div class="banner bad">⚠️ O dono deste vídeo não deixa ele tocar fora do YouTube (erro ${s.blocked}). Escolha:
  <div class="row" style="margin-top:8px"><button class="ghost sm" id="editB2">✏️ Trocar o link</button><a class="ghost sm" target="_blank" rel="noopener" href="${ytSearch(s)}">🔎 Procurar outra versão (lyric video)</a></div>
  <small>Enquanto isso, os exercícios usam voz sintética e o 🎤 Karaokê funciona no <b>modo relógio</b>: toque a música no YouTube e a letra acompanha aqui.</small></div>`; }
function segEnd(s,li){ const st=s.lines[li].s; for(let j=li+1;j<s.lines.length;j++) if(typeof s.lines[j].s==="number"&&s.lines[j].s>st) return s.lines[j].s; return st+6; }
function playSeg(from,to,done){ clearInterval(Y.poll); const p=Y.p; if(!p||!p.seekTo){ done&&done(); return; }
  p.seekTo(Math.max(0,from-0.15),true); try{ p.setPlaybackRate(P.speed); }catch(e){} p.playVideo(); const t0=Date.now(); let warned=false;
  Y.poll=setInterval(()=>{ const t=p.getCurrentTime?p.getCurrentTime():0, st=p.getPlayerState?p.getPlayerState():-1;
    if(!warned&&Date.now()-t0>3000&&st!==1&&st!==3){ warned=true; toast("Toque no vídeo para começar a tocar."); }
    if(t>=to-0.05){ clearInterval(Y.poll); p.pauseVideo(); done&&done(); } },80); }
function ytStop(){ clearInterval(Y.poll); try{ Y.p&&Y.p.pauseVideo&&Y.p.pauseVideo(); }catch(e){} }
function placeYT(){ const w=$("ytwrap"), sl=$("ytslot"); if(!w) return; if(!sl){ w.classList.remove("on"); return; }
  const r=sl.getBoundingClientRect(); w.classList.add("on"); Object.assign(w.style,{top:r.top+"px",left:r.left+"px",width:r.width+"px",height:r.height+"px"}); }
addEventListener("scroll",placeYT,{passive:true}); addEventListener("resize",placeYT);
function lineSay(s,li,done){ if(synced(s,li)&&Y.ready&&!Y.err) playSeg(s.lines[li].s, segEnd(s,li), done); else speak(s.lines[li].t, done); }

/* ---------- Conquistas ---------- */
const ACH = [
 ["first","🎵","Primeiro refrão","Complete sua primeira música", ()=>doneSongs()>=1],
 ["s10","🎶","Repertório","Complete 10 músicas", ()=>doneSongs()>=10],
 ["s50","📀","Discoteca","Complete 50 músicas", ()=>doneSongs()>=50],
 ["pod1","🎧","Bom ouvinte","Complete seu primeiro diálogo", ()=>donePods()>=1],
 ["pod10","📻","Rádio ligado","Complete 10 diálogos", ()=>donePods()>=10],
 ["fan","💜","Fã número 1","Complete todas as músicas de um artista", ()=>{ const by={}; S.songs.filter(s=>s.type==="musica").forEach(s=>(by[s.artist]=by[s.artist]||[]).push(s.id)); return Object.values(by).some(ids=>ids.every(id=>P.hist.some(h=>h.id===id))); }],
 ["st3","🔥","Esquentando","3 dias seguidos", ()=>P.best>=3],
 ["st7","🔥","Uma semana inteira","7 dias seguidos", ()=>P.best>=7],
 ["st30","🌋","Mês de ouro","30 dias seguidos", ()=>P.best>=30],
 ["st100","☄️","Centenário","100 dias seguidos", ()=>P.best>=100],
 ["c8","⚡","Combo 8","Acerte 8 seguidas sem errar", ()=>P.combo>=8],
 ["3s","⭐","Nota máxima","Tire 3 estrelas numa música", ()=>Object.values(P.stars).some(v=>v>=3)],
 ["3s10","🌟","Constelação","3 estrelas em 10 exercícios", ()=>Object.values(P.stars).filter(v=>v>=3).length>=10],
 ["ava","🏔️","Sem rodinhas","Conclua um nível Avançado", ()=>P.hist.some(h=>h.lvl==="ava")],
 ["early","🌅","Madrugador","Pratique antes das 7h", ()=>P.hist.some(h=>new Date(h.at).getHours()<7)],
 ["owl","🦉","Coruja","Pratique depois das 23h", ()=>P.hist.some(h=>new Date(h.at).getHours()>=23)],
 ["listen","🎤","Microfone quente","60 min no karaokê ou ouvindo diálogos", ()=>P.listen>=3600],
 ["nb10","📒","Caderno cheio","Salve 10 frases no caderninho", ()=>P.nb.length>=10],
 ["rev20","🔁","Memória boa","Revise 20 cartões do caderninho", ()=>P.reviews>=20],
 ["tri","🌍","Poliglota","Pratique os 3 idiomas", ()=>new Set(P.hist.map(h=>(song(h.id)||{}).lang)).size>=3],
 ["lv5","🏅","Solista","Chegue ao 5º nível", ()=>rank().i>=4],
 ["gel","🧊","Salvo pelo gelinho","Um gelinho protegeu sua sequência", ()=>P.savedBy>=1],
 ["expr7","💬","Dicionário de rua","Aprenda 7 expressões do dia", ()=>Object.keys(P.expr).length>=7],
 ["found","🎟️","Primeira fila","Abriu o Refrão 2.0 nas primeiras semanas", ()=>new Date(P.since)<new Date("2027-01-31")],
];
const doneSongs = () => P.hist.filter(h=>["musica","minha"].includes((song(h.id)||{}).type)).length;
const donePods = () => P.hist.filter(h=>(song(h.id)||{}).type==="podcast").length;
function checkAch(){ const got=[]; ACH.forEach(a=>{ if(!P.ach[a[0]] && a[4]()){ P.ach[a[0]]=dk(); got.push(a); } }); if(got.length){ save(); setTimeout(()=>toast(got.map(a=>a[1]+" Conquista: "+a[2]).join(" · ")),600); } }

/* ---------- Componentes ---------- */
function topHTML(){ const st=liveStreak(), wl=league(weekPts());
  return `<button class="chip" data-go="profile:conq" title="Sequência">🔥 <b>${st}</b></button><button class="chip" data-go="profile:conq" title="Gelinhos">🧊 <b>${P.gel}</b></button><button class="chip" data-go="profile:liga" title="Liga">${wl[0]} <b>${weekPts()}</b></button><button class="chip" data-go="profile:conq" title="Fichas">🪙 <b>${P.fichas}</b></button>`; }
function navHTML(){ const it=[["home","🏠","Início"],["explore","🔎","Explorar"],["notebook","📒","Caderninho"],["fav","♡","Favoritos"],["profile","👤","Perfil"]];
  return it.map(([v,ic,t])=>`<button data-go="${v}" class="${S.view===v||(v==="explore"&&S.view==="song")?"on":""}"><span>${ic}</span>${t}</button>`).join(""); }
function card(s){ const st=LVK.map(l=>P.stars[s.id+":"+l]||0), tot=st.reduce((a,b)=>a+b,0);
  return `<button class="card" data-song="${s.id}">${cover(s)}
  <b>${esc(s.title)}</b><small>${esc(s.artist||"")}</small><small class="muted">${s.type==="podcast"?"Diálogo":isMine(s)?`${s.lines.length} linhas`:"Música"} · 3 níveis${tot?` · ⭐${tot}`:""}</small></button>`; }
function cover(s,big){ const th=isMine(s)&&s.yt?` style="background-image:url(https://i.ytimg.com/vi/${s.yt}/mqdefault.jpg),var(--${s.lang})"`:"";
  return `<div class="cover ${big?"big":""} c-${s.lang} ${th?"thumb":""}"${th}><span>${th?"▶":s.type==="podcast"?"🎧":"♪"}</span><em>${LANGS[s.lang].flag}</em></div>`; }
function ring(v,max,label){ const p=Math.min(1,v/max), C=2*Math.PI*26;
  return `<div class="ring"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" class="rbg"/><circle cx="32" cy="32" r="26" class="rfg" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-p)}"/></svg><span><b>${v}/${max}</b>${label}</span></div>`; }
function weekDots(){ const names=["D","S","T","Q","Q","S","S"]; let h="";
  for(let i=6;i>=0;i--){ const d=new Date(Date.now()-i*864e5), k=dk(d), on=P.days.includes(k); h+=`<span class="wd ${on?"on":""}"><i>${on?"🔥":""}</i>${i===0?"Hoje":names[d.getDay()]}</span>`; } return h; }
function exprToday(){ const lang=P.lang||["fr","en","es"][new Date().getDate()%3], list=S.expr[lang]||[]; if(!list.length) return null;
  const day=Math.floor(Date.now()/864e5); return {lang, ...list[day%list.length]}; }

/* ---------- Telas ---------- */
const V={};
V.home=()=>{ const t=today(), g=GOALS[P.goal], r=rank(), st=liveStreak(), e=exprToday(), wp=weekPts(), lg=league(wp);
  const pct=r.next?Math.round((P.xp-r.cur)/(r.next[0]-r.cur)*100):100, hist=P.hist.slice(-12).reverse().map(h=>h.id).filter((v,i,a)=>a.indexOf(v)===i).slice(0,6).map(song).filter(Boolean);
  const late = new Date().getHours()>=P.hour && t.songs<g.n;
  return `${late?`<div class="banner">⏰ Já passou das ${P.hour}h e sua meta de hoje ainda não fechou. Uma música rapidinha?</div>`:""}
  <section class="hero"><div class="hero-top"><div><p class="kicker">Olá!</p><h1>O que vamos praticar hoje?</h1></div>${ring(t.songs,g.n,"meta do dia")}</div>
   <div class="streak"><b>🔥 ${st} ${st===1?"dia":"dias"}</b><span class="muted">${st?"de sequência":"comece hoje sua sequência"}</span><span class="gelinho" title="Gelinhos protegem a sequência">🧊 ${P.gel}</span></div>
   <div class="week">${weekDots()}</div>
   <div class="lvl"><div class="row"><b>Nível ${r.i+1} · ${r.name}</b><span class="muted">${r.next?`${r.next[0]-P.xp} pts para ${r.next[1]}`:"nível máximo"}</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>
   <div class="mini"><span>⭐ ${Object.values(P.stars).reduce((a,b)=>a+b,0)} estrelas</span><span>🪙 ${P.fichas} fichas</span><button class="link" data-go="profile:liga">${lg[0]} Liga ${lg[1]} · ver a semana →</button></div></section>
  ${e?`<section class="expr"><p class="kicker">Expressão do dia · ${LANGS[e.lang].flag} ${LANGS[e.lang].name}</p><h2>${esc(e.term)}</h2><p>${esc(e.pt)}</p><blockquote>“${esc(e.ex)}”</blockquote>
   <div class="row"><button class="ghost" id="exprPlay">▶ Ouvir</button>${P.expr[e.term]?`<span class="ok">✓ aprendida (+10)</span>`:`<button class="ghost" id="exprGot">Aprendi! +10 pts</button>`}</div></section>`:""}
  <div class="search"><input id="q" placeholder="Buscar música, diálogo ou artista" value="${esc(S.q)}"></div>
  <h3>Minhas músicas</h3>${P.mine.length?`<div class="rail"><button class="card" data-go="add"><div class="cover addc"><span>＋</span></div><b>Adicionar música</b><small class="muted">link do YouTube + letra</small></button>${P.mine.map(card).join("")}</div>`
   :`<div class="panel cta"><b>Adicione sua primeira música</b><span>Cole o link do clipe no YouTube e a letra. O app monta os exercícios e o karaokê sozinho.</span><button class="big" data-go="add">＋ Adicionar música</button></div>`}
  ${hist.length?`<h3>Continuar</h3><div class="rail">${hist.map(card).join("")}</div>`:""}
  ${P.showEx?`<h3>Exemplos do app</h3><div class="rail">${S.base.map(card).join("")}</div>`:""}
  <h3>Artistas</h3><div class="artists">${[...new Set(S.songs.map(s=>s.artist).filter(Boolean))].map(a=>{ const s=S.songs.find(x=>x.artist===a); return `<button class="artist" data-artist="${esc(a)}"><span class="av c-${s.lang}">${esc(a[0])}</span>${esc(a)}</button>`; }).join("")}</div>
  <p class="note">Refrão versão 7 · As letras que você adiciona ficam salvas só neste aparelho. O vídeo toca pelo player oficial do YouTube.</p>`; };
V.explore=()=>{ let list=S.songs.filter(s=>(!S.fl||s.lang===S.fl)&&(!S.ft||s.type===S.ft)&&(!S.q||loose(s.title+" "+s.artist).includes(loose(S.q))));
  const plays=id=>P.hist.filter(h=>h.id===id).length, ord={"fácil":0,"médio":1,"difícil":2};
  if(S.sort==="pop") list.sort((a,b)=>plays(b.id)-plays(a.id)); if(S.sort==="lvl") list.sort((a,b)=>ord[a.level]-ord[b.level]); if(S.sort==="az") list.sort((a,b)=>a.title.localeCompare(b.title));
  const pill=(k,v,t,cur)=>`<button class="pill ${cur===v?"on":""}" data-${k}="${v}">${t}</button>`;
  return `<h1>Explorar</h1><div class="search"><input id="q" placeholder="Buscar música, diálogo ou artista" value="${esc(S.q)}"></div>
  <div class="filters"><div class="row">${pill("fl","","Todos",S.fl)}${Object.entries(LANGS).map(([k,l])=>pill("fl",k,l.flag+" "+l.name,S.fl)).join("")}</div>
  <div class="row">${pill("ft","","Tudo",S.ft)}${pill("ft","minha","Minhas",S.ft)}${P.showEx?pill("ft","musica","Exemplos",S.ft)+pill("ft","podcast","Diálogo",S.ft):""}<span class="sep"></span>${pill("sort","novo","Mais novos",S.sort)}${pill("sort","pop","Mais praticados",S.sort)}${pill("sort","lvl","Mais fáceis",S.sort)}${pill("sort","az","A–Z",S.sort)}</div></div>
  <p class="muted">${list.length} exercício${list.length===1?"":"s"}</p><div class="grid">${list.map(card).join("")||`<p class="muted">Nada encontrado.</p>`}</div>`; };
V.song=()=>{ const s=S.song, fav=P.fav.includes(s.id), top=P.hist.filter(h=>h.id===s.id).sort((a,b)=>b.pts-a.pts).slice(0,5);
  const ns=s.lines.filter(l=>typeof l.s==="number").length;
  return `<button class="back" data-go="home">← Voltar</button>
  <section class="songhead">${cover(s,true)}
   <div><p class="kicker">${s.type==="podcast"?"Diálogo":"Música"} · ${LANGS[s.lang].name}</p><h1>${esc(s.title)}</h1><p class="muted">${esc(s.artist||"")}${isMine(s)?` · ${s.lines.length} linhas`:` · nível ${s.level}`}</p>
   <div class="row"><button class="ghost" id="favB">${fav?"♥ Nos favoritos":"♡ Favoritar"}</button>${isMine(s)?`<button class="ghost" id="editB">✏️ Editar</button>${s.yt?`<button class="ghost" id="syncB">⏱ Sincronizar</button>`:""}<button class="ghost" id="ytFind">🔎 Procurar no YouTube</button><button class="ghost" id="delB">🗑 Excluir</button>`:""}</div></div></section>
  ${isMine(s)&&s.blocked?blockedHTML(s):""}
  ${isMine(s)?(s.yt?(ns<s.lines.length?`<div class="banner">⏱ ${ns}/${s.lines.length} linhas sincronizadas com o vídeo. <button class="link" id="syncB2">Sincronizar agora →</button><br><small>Sem sincronizar, as linhas que faltam são lidas por voz sintética.</small></div>`:`<p class="ok">✓ Sincronizada com o vídeo</p>`):`<p class="note">Sem link do YouTube: o app lê a letra com voz sintética. Use ✏️ Editar para colocar o link.</p>`):""}
  <h3>Escolha o nível</h3><div class="levels">${LVK.map(l=>{ const n=buildItems(s,l).length, st=P.stars[s.id+":"+l]||0;
    return `<button class="level" data-lvl="${l}"><span class="dot">${LV[l].dot}</span><div><b>${LV[l].name}</b><small>${LV[l].desc} · ${n} exercícios</small></div><span class="stars">${"★".repeat(st)}${"☆".repeat(3-st)}</span></button>`; }).join("")}
   <button class="level kar" data-lvl="kar"><span class="dot">🎤</span><div><b>${s.type==="podcast"?"Só ouvir":"Modo Karaokê"}</b><small>Letra sincronizada · segure uma linha para traduzir e salvar</small></div></button></div>
  <h3>🏆 Seus 5 melhores aqui</h3>${top.length?`<ol class="top">${top.map(h=>`<li><span>${LV[h.lvl].dot} ${LV[h.lvl].name}</span><span>${"★".repeat(h.stars)}</span><b>${h.pts} pts</b><small>${new Date(h.at).toLocaleDateString("pt-BR")}</small></li>`).join("")}</ol>`:`<p class="muted">Ainda sem tentativas. Seja o primeiro da sua própria lista.</p>`}`; };
function lyricLine(l,i,cur){ const it=S.items[S.i], past=S.res.filter(r=>r.li===i);
  let txt; if(S.kar) txt=l.t.split(/\s+/).map(w=>`<span class="w">${esc(w)}</span>`).join(" ");
  else txt=l.t.split(/\s+/).map((w,wi)=>{ const p=split(w); const r=past.find(r=>r.gi===wi); if(r) return esc(p.lead)+`<span class="gap ${r.ok?(r.first?"ok":"late"):"miss"}">${esc(p.core)}</span>`+esc(p.trail);
    const itm=S.items.find(x=>x.li===i&&x.gi===wi&&x.kind!=="mean"); if(itm && !past.length) return esc(p.lead)+`<span class="gap ${it===itm?"act":""}">${esc(p.core)}</span>`+esc(p.trail); return `<span class="w">${esc(w)}</span>`; }).join(" ");
  const cls=i===cur?"cur":i<cur?"done":"fut";
  return `<div class="ln ${cls}" data-li="${i}">${l.who?`<span class="who">${l.who}</span>`:""}<div class="t">${txt}</div>${(l.pt&&P.tr&&(i<cur||S.kar&&i<=cur))?`<div class="pt">${esc(l.pt)}</div>`:""}</div>`; }
V.play=()=>{ const s=S.song, it=S.items[S.i], cur=S.kar?S.karIdx:(it?it.li:s.lines.length), n=S.items.length;
  const ok=S.res.filter(r=>r.ok).length, bad=S.res.filter(r=>!r.ok).length, noteL=(s.notes||[]).find(x=>x.line===cur);
  return `<div class="playtop"><button class="back" id="quit">←</button><span class="chip">${S.kar?"🎤 "+(s.type==="podcast"?"Ouvindo":"Karaokê"):LV[S.lvl].dot+" "+LV[S.lvl].name}</span>
   ${S.kar?"":`<span class="combo ${S.combo>=2?"hot":""}">🔥×${S.combo}</span><span class="score"><b class="ok">✓${ok}</b> <b class="bad">✗${bad}</b></span>`}</div>
  <div class="stage"><div class="deck">${isMine(s)&&s.yt&&!s.blocked?`<div id="ytslot" class="ytslot"></div>`:`<div class="vinyl ${S.phase==="listen"||S.kar?"spin":""} c-${s.lang}"><span>${LANGS[s.lang].flag}</span></div>`}
    <b>${esc(s.title)}</b><small class="muted">${esc(s.artist||"")}</small>
    <div class="row ctl"><button class="ghost" id="spd">${P.speed<1?"🐢 0.75×":"1.00×"}</button>${s.bpm?`<button class="ghost" id="mus">${P.music?"🎶 fundo":"🔇 fundo"}</button>`:""}<button class="ghost" id="trT">${P.tr?"🇧🇷 tradução":"🇧🇷 oculta"}</button></div>
    <div class="prog"><span>${S.kar?Math.max(0,cur+1)+"/"+s.lines.length:Math.min(S.i+1,n)+"/"+n}</span><div class="bar"><i style="width:${S.kar?(cur+1)/s.lines.length*100:S.i/n*100}%"></i></div></div>
    ${noteL?`<details class="tnote" open><summary>📝 Nota da professora</summary>${esc(noteL.text)}</details>`:""}</div>
   <div class="lyrics" id="lyr">${s.lines.map((l,i)=>lyricLine(l,i,cur)).join("")}</div></div>
  ${S.kar?`<div class="dock">${clockMode(s)?`<p class="note">🕒 <b>Modo relógio:</b> abra a música no YouTube, dê play lá e toque em ▶ Tocar aqui no mesmo instante. Se a letra adiantar ou atrasar, use os botões ±.</p><div class="row" style="margin-bottom:8px"><a class="ghost sm" target="_blank" rel="noopener" href="${ytUrl(s)}">↗ Abrir no YouTube</a><button class="ghost sm" data-clk="-0.5">Letra −0,5s</button><button class="ghost sm" data-clk="0.5">Letra +0,5s</button></div>`:""}<div class="row"><button class="big" id="karGo">${S.karIdx>=s.lines.length-1&&!S.karPlaying?"⟲ Do começo":S.karPlaying?"⏸ Pausar":"▶ Tocar"}</button></div><p class="note">Segure (ou clique com o botão direito) numa linha para ver a tradução e salvar no caderninho.</p></div>`:""}
  ${!S.kar&&S.phase==="ask"&&it?askHTML(it):""}`; };
function askHTML(it){ const s=S.song, l=s.lines[it.li]; const masked=it.kind==="mean"?l.t:l.t.split(/\s+/).map((w,i)=>i===it.gi?split(w).lead+"____"+split(w).trail:w).join(" ");
  let body; if(it.kind==="choose") body=`<div class="opts">${it.opts.map((o,i)=>`<button class="opt" data-opt="${esc(o)}"><kbd>${i+1}</kbd>${esc(o)}</button>`).join("")}</div>`;
  else if(it.kind==="mean") body=`<div class="opts one">${it.opts.map((o,i)=>`<button class="opt" data-opt="${esc(o)}"><kbd>${i+1}</kbd>${esc(o)}</button>`).join("")}</div>`;
  else body=`<div class="type"><input id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${it.hint?`começa com “${esc(it.right[0])}” · ${it.right.length} letras`:"digite a palavra"}"><button class="big sm" id="send">OK</button></div>${it.hint?"":`<button class="link" id="hintB">💡 Mostrar a primeira letra (−2 pts)</button>`}`;
  return `<div class="modal"><div class="ask"><div class="timer" id="tm">${S.left}s</div><p class="kicker">${it.kind==="mean"?"O que significa?":"Qual palavra está faltando?"}</p>
   <div class="qline">${esc(masked)}</div><button class="ghost" id="again">🔊 Ouvir de novo</button>${body}
   <div class="msg" id="msg"></div><button class="link muted" id="dunno">Não sei <small>(conta como erro)</small></button></div></div>`; }
V.result=()=>{ const s=S.song, n=S.items.length, ok=S.res.filter(r=>r.ok).length, first=S.res.filter(r=>r.ok&&r.first).length, pct=Math.round(first/n*100), st=pct>=90?3:pct>=70?2:pct>=50?1:0;
  const miss=S.res.filter(r=>!r.ok||!r.first), nxt=LVK[LVK.indexOf(S.lvl)+1];
  return `<section class="result"><p class="kicker">${esc(s.title)} · ${LV[S.lvl].name}</p><div class="bigstars">${[1,2,3].map(i=>`<span class="${i<=st?"on":""}">★</span>`).join("")}</div>
  <h1>${st===3?"Afinadíssimo!":st===2?"Mandou bem!":st===1?"Bom começo!":"Vamos de novo?"}</h1>
  <div class="grid4"><div><b>${S.pts}</b>pontos</div><div><b>${ok}/${n}</b>acertos</div><div><b>${S.maxc}</b>maior combo</div><div><b>🔥${liveStreak()}</b>sequência</div></div>
  ${miss.length?`<h3>Revise o que escapou</h3><div class="review">${miss.map(r=>{ const l=s.lines[r.li]; return `<div class="rv"><div><b>${esc(l.t)}</b><small>${esc(l.pt)}</small><small class="${r.ok?"late":"bad"}">${r.kind==="mean"?"Sentido":"Resposta"}: ${esc(r.right)}${r.given?` · você: ${esc(r.given)}`:""}</small></div><button class="ghost sm" data-save="${r.li}">${inNb(l.t)?"✓ salvo":"⭐ Salvar"}</button></div>`; }).join("")}</div>`:`<p class="ok">Nenhum erro. Perfeito!</p>`}
  ${(s.notes||[]).length?`<h3>📝 Notas da professora</h3>${s.notes.map(x=>`<div class="tnote"><b>${esc(s.lines[x.line].t)}</b><br>${esc(x.text)}</div>`).join("")}`:""}
  <div class="row end"><button class="ghost" id="redo">⟲ Refazer</button>${nxt?`<button class="big sm" id="nextL">Próximo: ${LV[nxt].name} →</button>`:`<button class="big sm" data-lvl="kar">🎤 Karaokê</button>`}<button class="ghost" data-go="home">Início</button></div></section>`; };
const inNb = t => P.nb.some(c=>c.t===t);
V.fav=()=>{ const list=P.fav.map(song).filter(Boolean); return `<h1>Favoritos</h1>${list.length?`<div class="grid">${list.map(card).join("")}</div>`:`<p class="muted">Toque em ♡ Favoritar na página de uma música para guardar aqui.</p>`}`; };
V.notebook=()=>{ const due=P.nb.filter(c=>c.due<=dk());
  if(S.rev) return reviewHTML();
  return `<h1>Caderninho 📒</h1>${P.nb.length?`<div class="panel"><div class="row"><b>${due.length} para revisar hoje</b><span class="muted">de ${P.nb.length} frases</span></div><button class="big" id="revGo" ${due.length?"":"disabled"}>${due.length?"Revisar agora":"Tudo revisado por hoje ✓"}</button><p class="note">Revisão espaçada: cada acerto empurra a frase para mais longe (1, 3, 7, 14 e 30 dias); um erro traz de volta para amanhã.</p></div>
  <div class="nb">${P.nb.map((c,i)=>`<div class="rv"><div><b>${LANGS[c.lang].flag} ${esc(c.t)}</b><small>${esc(c.pt)}</small><small class="muted">caixa ${c.box+1} · próxima ${c.due.split("-").reverse().join("/")}</small></div><div class="row"><button class="ghost sm" data-say="${i}">▶</button><button class="ghost sm" data-del="${i}">✕</button></div></div>`).join("")}</div>`
  :`<p class="muted">Seu caderninho está vazio.</p><p>Durante o karaokê, segure uma linha para ver a tradução e tocar em ⭐ Salvar. No fim de cada exercício também dá para salvar as frases que você errou.</p>`}`; };
function reviewHTML(){ const c=P.nb[S.rev.q[0]]; if(!c){ S.rev=null; return V.notebook(); }
  return `<button class="back" id="revEnd">← Caderninho</button><div class="flash"><p class="kicker">${S.rev.q.length} restante${S.rev.q.length>1?"s":""}</p><h2>${esc(c.t)}</h2><button class="ghost" data-say="${S.rev.q[0]}">▶ Ouvir</button>
  ${S.rev.show?`<p class="pt">${esc(c.pt)}</p><div class="row"><button class="ghost" id="revNo">Errei</button><button class="big sm" id="revOk">Lembrei ✓</button></div>`:`<button class="big" id="revShow">Mostrar tradução</button>`}</div>`; }
V.profile=()=>{ const tabs=[["perfil","Perfil"],["conq","Conquistas"],["liga","Liga"],["hist","Histórico"]], r=rank(), g=GOALS[P.goal];
  let body="";
  if(S.tab==="perfil") body=`<div class="grid4"><div><b>${P.xp}</b>pontos</div><div><b>🔥${liveStreak()}</b>sequência</div><div><b>${new Set(P.hist.map(h=>h.id+h.lvl)).size}</b>completados</div><div><b>⚡${P.combo}</b>maior combo</div></div>
   <div class="panel"><b>Nível ${r.i+1} · ${r.name}</b><div class="bar"><i style="width:${r.next?Math.round((P.xp-r.cur)/(r.next[0]-r.cur)*100):100}%"></i></div><small class="muted">${r.next?`${r.next[0]-P.xp} pts para ${r.next[1]}`:"Você chegou ao topo."}</small></div>
   <div class="panel"><b>Idioma da expressão do dia</b><div class="row"><button class="pill ${!P.lang?"on":""}" data-plang="">Alternar</button>${Object.entries(LANGS).map(([k,l])=>`<button class="pill ${P.lang===k?"on":""}" data-plang="${k}">${l.flag} ${l.name}</button>`).join("")}</div></div>
   <div class="panel"><label class="row"><input type="checkbox" id="exT" ${P.showEx?"checked":""}> Mostrar as músicas de exemplo do app</label></div>
   <div class="links"><button data-go="notebook">📒 Meu caderninho <span>›</span></button><button data-go="fav">♡ Favoritos <span>›</span></button><button id="exp">⬇ Exportar meu progresso <span>›</span></button><button id="imp">⬆ Importar progresso <span>›</span></button></div>
   <p class="note">Seu progresso fica salvo neste aparelho. Use exportar/importar para levar do PC para o tablet.</p>`;
  if(S.tab==="conq") body=`<div class="grid4"><div><b>🔥${liveStreak()}</b>dias seguidos</div><div><b>🏅${P.best}</b>maior sequência</div><div><b>🧊${P.gel}</b>gelinhos</div><div><b>🪙${P.fichas}</b>fichas</div></div>
   <div class="panel"><b>🎯 Meta do dia</b><div class="row">${Object.entries(GOALS).map(([k,v])=>`<button class="pill ${P.goal===k?"on":""}" data-goal="${k}">${v.name}: ${v.n} ${v.n>1?"músicas":"música"} ou ${v.min} min</button>`).join("")}</div><small class="muted">Hoje: ${today().songs}/${g.n} exercícios · ${Math.round(today().secs/60)} min</small></div>
   <div class="panel"><b>🧊 Gelinho</b><small>Protege sua sequência se você faltar um dia. Você ganha 1 por semana e pode guardar até 2.</small><button class="ghost" id="buyGel" ${P.gel>=2||P.fichas<100?"disabled":""}>Comprar gelinho por 🪙 100</button><small class="muted">Cada ponto vira 1 ficha.</small></div>
   <div class="panel"><b>🔔 Lembrete</b><div class="row"><span>Me lembre às</span><select id="hour">${[7,8,9,12,13,18,19,20,21,22].map(h=>`<option ${P.hour===h?"selected":""}>${h}</option>`).join("")}</select><span>h</span>${"Notification" in window&&Notification.permission!=="granted"?`<button class="ghost sm" id="notif">Ativar notificação</button>`:""}</div><small class="muted">O aviso aparece quando você abre o app depois desse horário sem ter batido a meta.</small></div>
   <h3>Conquistas · ${Object.keys(P.ach).length}/${ACH.length}</h3><div class="ach">${ACH.map(a=>`<div class="a ${P.ach[a[0]]?"got":""}"><span>${a[1]}</span><b>${a[2]}</b><small>${a[3]}</small></div>`).join("")}</div>`;
  if(S.tab==="liga"){ const w=weekPts(), lw=weekPts(1), lg=league(w), end=7-((new Date().getDay()+6)%7);
   body=`<div class="panel league"><span class="medal">${lg[0]}</span><div><b>Liga ${lg[1]}</b><small>${lg[2]?`${lg[2]-w} pts para subir de liga`:"Liga máxima!"} · a semana fecha em ${end} dia${end>1?"s":""}</small></div></div>
   <div class="grid4"><div><b>${w}</b>pts nesta semana</div><div><b>${lw}</b>semana passada</div><div><b>${w>=lw?"▲":"▼"} ${Math.abs(w-lw)}</b>diferença</div><div><b>${today().pts}</b>hoje</div></div>
   <h3>Últimas semanas</h3><div class="weeks">${[5,4,3,2,1,0].map(o=>{ const p=weekPts(o), mx=Math.max(50,...[0,1,2,3,4,5].map(x=>weekPts(x))); return `<div><i style="height:${p/mx*100}%"></i><small>${o?"−"+o:"agora"}</small><b>${p}</b></div>`; }).join("")}</div>
   <p class="note">Bronze até 199 pts na semana, Prata a partir de 200, Ouro 500, Diamante 1000. Aqui você compete com você mesmo. Ranking com amigos precisa de um servidor e fica para uma próxima versão.</p>`; }
  if(S.tab==="hist") body=P.hist.length?`<div class="nb">${P.hist.slice().reverse().slice(0,60).map(h=>{ const s=song(h.id)||{title:h.id,lang:"en"}; return `<div class="rv"><div><b>${LANGS[s.lang].flag} ${esc(s.title)}</b><small>${LV[h.lvl].dot} ${LV[h.lvl].name} · ${new Date(h.at).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</small></div><span>${"★".repeat(h.stars)}${"☆".repeat(3-h.stars)} <b>${h.pts}</b></span></div>`; }).join("")}</div>`:`<p class="muted">Nada ainda. Seus exercícios aparecem aqui.</p>`;
  return `<h1>Perfil</h1><div class="tabs">${tabs.map(([k,t])=>`<button class="tab ${S.tab===k?"on":""}" data-tab="${k}">${t}</button>`).join("")}</div>${body}`; };

/* ---------- Render e eventos ---------- */
function render(){ weekGel(); $("top").innerHTML=topHTML(); $("nav").innerHTML=navHTML(); $("main").innerHTML=V[S.view]();
  document.body.dataset.view=S.view; bind(); requestAnimationFrame(placeYT); }
function go(v){ if(S.view==="play") stopPlay(); if(S.view==="sync") ytStop(); S.lr=null; if(v!=="add"&&v!=="sync") S.lrc=null; const [a,b]=v.split(":"); S.view=a; if(b) S.tab=b; if(a!=="notebook") S.rev=null; render(); $("main").scrollTop=0; window.scrollTo(0,0); }
function toast(t){ let e=document.querySelector(".tipw"); if(!e){ e=document.createElement("div"); e.className="tipw"; document.body.appendChild(e); } e.textContent=t; clearTimeout(e._t); e._t=setTimeout(()=>e.remove(),2600); }
function bind(){
  document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{ if(b.dataset.go==="add"&&S.view!=="song") S.edit=null; go(b.dataset.go); });
  document.querySelectorAll("[data-song]").forEach(b=>b.onclick=()=>{ S.song=song(b.dataset.song); go("song"); });
  document.querySelectorAll("[data-artist]").forEach(b=>b.onclick=()=>{ S.q=b.dataset.artist; S.fl=""; S.ft=""; go("explore"); });
  ["fl","ft","sort"].forEach(k=>document.querySelectorAll(`[data-${k}]`).forEach(b=>b.onclick=()=>{ S[k]=b.dataset[k]; render(); }));
  const q=$("q"); if(q){ q.oninput=()=>{ S.q=q.value; if(S.view!=="explore"){ S.view="explore"; render(); const n=$("q"); n.focus(); n.setSelectionRange(n.value.length,n.value.length); } else { const pos=q.selectionStart; render(); const n=$("q"); n.focus(); n.setSelectionRange(pos,pos); } }; }
  document.querySelectorAll("[data-lvl]").forEach(b=>b.onclick=()=>start(b.dataset.lvl));
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{ S.tab=b.dataset.tab; render(); });
  document.querySelectorAll("[data-goal]").forEach(b=>b.onclick=()=>{ P.goal=b.dataset.goal; save(); render(); });
  document.querySelectorAll("[data-plang]").forEach(b=>b.onclick=()=>{ P.lang=b.dataset.plang; save(); render(); });
  document.querySelectorAll("[data-save]").forEach(b=>b.onclick=()=>{ const l=S.song.lines[+b.dataset.save]; addNb(l,S.song.lang); b.textContent="✓ salvo"; });
  document.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>{ const c=P.nb[+b.dataset.say]; speak(c.t,null,c.lang); });
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{ P.nb.splice(+b.dataset.del,1); save(); render(); });
  const on=(id,f)=>{ const e=$(id); if(e) e.onclick=f; };
  on("favB",()=>{ const i=P.fav.indexOf(S.song.id); i<0?P.fav.push(S.song.id):P.fav.splice(i,1); save(); render(); });
  const e=exprToday(); on("exprPlay",()=>speak(e.term+". "+e.ex,null,e.lang)); on("exprGot",()=>{ P.expr[e.term]=dk(); addPts(10); touchStreak(); save(); checkAch(); render(); toast("+10 pts 💬"); });
  on("buyGel",()=>{ if(P.fichas>=100&&P.gel<2){ P.fichas-=100; P.gel++; save(); render(); toast("🧊 Gelinho comprado!"); } });
  const hr=$("hour"); if(hr) hr.onchange=()=>{ P.hour=+hr.value; save(); };
  on("notif",()=>Notification.requestPermission().then(()=>render()));
  on("exp",()=>{ const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([JSON.stringify(P)],{type:"application/json"})); a.download="refrao-progresso.json"; a.click(); });
  on("imp",()=>{ const i=document.createElement("input"); i.type="file"; i.accept=".json,application/json"; i.onchange=()=>{ const r=new FileReader(); r.onload=()=>{ try{ const d=JSON.parse(r.result); if(typeof d.xp!=="number") throw 0; Object.assign(P,d); save(); render(); toast("Progresso importado ✓"); }catch(x){ toast("Arquivo inválido"); } }; r.readAsText(i.files[0]); }; i.click(); });
  // caderninho
  on("revGo",()=>{ S.rev={q:P.nb.map((c,i)=>c.due<=dk()?i:-1).filter(i=>i>=0), show:false}; render(); });
  on("revShow",()=>{ S.rev.show=true; render(); }); on("revEnd",()=>{ S.rev=null; render(); });
  const grade=ok=>{ const i=S.rev.q.shift(), c=P.nb[i]; P.reviews++; S.rev.show=false;
    if(ok){ if(!c.miss) c.box=Math.min(5,c.box+1); c.due=dk(new Date(Date.now()+BOX_DAYS[Math.max(1,c.box)]*864e5)); c.miss=0; }
    else { c.box=0; c.miss=1; S.rev.q.push(i); }
    if(!S.rev.q.length){ S.rev=null; addPts(5); touchStreak(); toast("Revisão concluída! +5 pts"); } save(); checkAch(); render(); };
  on("revOk",()=>grade(true)); on("revNo",()=>grade(false));
  // tocar
  on("quit",()=>go("song")); on("again",()=>{ const it=S.items[S.i]; lineSay(S.song,it.li); });
  on("spd",()=>{ P.speed=P.speed<1?1:0.75; save(); render(); }); on("trT",()=>{ P.tr=!P.tr; save(); render(); });
  on("mus",()=>{ P.music=!P.music; save(); P.music?musicStart(S.song.bpm):musicStop(); render(); });
  document.querySelectorAll("[data-opt]").forEach(b=>b.onclick=()=>answer(b.dataset.opt,b));
  on("send",()=>answer($("ans").value)); const ans=$("ans"); if(ans){ ans.focus(); ans.onkeydown=ev=>{ if(ev.key==="Enter") answer(ans.value); }; }
  on("hintB",()=>{ const it=S.items[S.i]; it.hint=true; S.pts=Math.max(0,S.pts-2); const v=$("ans").value; render(); $("ans").value=v; });
  on("dunno",()=>answer(null)); on("redo",()=>start(S.lvl)); on("nextL",()=>start(LVK[LVK.indexOf(S.lvl)+1]));
  document.querySelectorAll("[data-clk]").forEach(b=>b.onclick=()=>{ S.clk-= +b.dataset.clk*1000; toast(+b.dataset.clk>0?"Letra adiantada 0,5s":"Letra atrasada 0,5s"); });
  on("karGo",()=>{ const s=S.song, yt=isMine(s)&&s.yt&&!s.blocked&&Y.ready&&!Y.err&&typeof s.lines[0].s==="number";
    if(S.karPlaying){ S.karPlaying=false; hush(); musicStop(); ytStop(); render(); return; }
    if(S.karIdx>=s.lines.length-1) S.karIdx=-1; S.karPlaying=true;
    if(!yt&&clockMode(s)){ const from=S.karIdx>=0?s.lines[S.karIdx].s:0; S.clk=Date.now()-from*1000; const last=[...s.lines].reverse().find(l=>typeof l.s==="number").s; clearInterval(Y.poll);
      Y.poll=setInterval(()=>{ const t=(Date.now()-S.clk)/1000; let k=-1; s.lines.forEach((l,i)=>{ if(typeof l.s==="number"&&l.s<=t) k=i; });
        if(k!==S.karIdx){ S.karIdx=k; render(); }
        if(t>last+8){ clearInterval(Y.poll); S.karPlaying=false; S.karIdx=s.lines.length-1; const secs=Math.round((Date.now()-S.t0)/1000); P.listen+=secs; today().secs+=secs; S.t0=Date.now(); touchStreak(); save(); checkAch(); render(); } },150);
      render(); return; }
    if(yt){ const from=S.karIdx>=0?s.lines[S.karIdx].s:Math.max(0,s.lines[0].s-1); Y.p.seekTo(from,true); try{ Y.p.setPlaybackRate(P.speed); }catch(e){} Y.p.playVideo();
      const last=[...s.lines].reverse().find(l=>typeof l.s==="number").s; clearInterval(Y.poll);
      Y.poll=setInterval(()=>{ const t=Y.p.getCurrentTime(); let k=-1; s.lines.forEach((l,i)=>{ if(typeof l.s==="number"&&l.s<=t+0.1) k=i; });
        if(k!==S.karIdx){ S.karIdx=k; render(); }
        if(t>last+8||Y.p.getPlayerState()===0){ clearInterval(Y.poll); ytStop(); S.karPlaying=false; S.karIdx=s.lines.length-1; const secs=Math.round((Date.now()-S.t0)/1000); P.listen+=secs; today().secs+=secs; S.t0=Date.now(); touchStreak(); save(); checkAch(); render(); } },150);
      render(); }
    else { musicStart(s.bpm); karNext(); } });
  document.querySelectorAll(".ln[data-li]").forEach(el=>{ let t; const show=()=>lineSheet(+el.dataset.li);
    el.oncontextmenu=ev=>{ ev.preventDefault(); show(); }; el.onpointerdown=()=>{ t=setTimeout(show,550); }; el.onpointerup=el.onpointerleave=()=>clearTimeout(t);
    el.querySelectorAll(".w").forEach(w=>w.onclick=()=>{ const g=glossOf(split(w.textContent).core); if(g) toast(split(w.textContent).core+" = "+g); }); });
  bindMine();
  const cur=document.querySelector(".ln.cur"); if(cur&&!S.noScroll) cur.scrollIntoView({block:"center",behavior:"smooth"});
}
function lineSheet(li){ const l=S.song.lines[li]; document.querySelector(".sheet")?.remove(); const d=document.createElement("div"); d.className="sheet";
  d.innerHTML=`<div><b>${esc(l.t)}</b><p>${esc(l.pt)}</p><div class="row"><button class="ghost" id="shSay">▶ Ouvir</button><button class="big sm" id="shSave">${inNb(l.t)?"✓ No caderninho":"⭐ Salvar no caderninho"}</button><button class="ghost" id="shX">Fechar</button></div></div>`;
  document.body.appendChild(d); $("shSay").onclick=()=>lineSay(S.song,li); $("shSave").onclick=()=>{ addNb(l,S.song.lang); $("shSave").textContent="✓ No caderninho"; }; $("shX").onclick=()=>d.remove(); d.onclick=ev=>{ if(ev.target===d) d.remove(); }; }
function addNb(l,lang){ if(inNb(l.t)) return; P.nb.push({t:l.t, pt:l.pt, lang, box:0, due:ago(-1), at:dk()}); save(); checkAch(); toast("⭐ Salvo no caderninho"); }

/* ---------- Jogo ---------- */
function start(lvl){ hush(); clearInterval(S.timer); S.view="play"; S.kar=lvl==="kar"; S.karPlaying=false; S.karIdx=-1; S.t0=Date.now();
  if(!S.kar){ S.lvl=lvl; S.items=buildItems(S.song,lvl); S.i=0; S.res=[]; S.combo=0; S.maxc=0; S.pts=0; }
  if(S.kar) startKar();
  render(); const go2=()=>{ if(S.view==="play"&&!S.kar){ musicStart(S.song.bpm); listen(); } };
  if(isMine(S.song)&&S.song.yt&&!S.song.blocked) ytEnsure(S.song.yt).then(go2); else go2(); }
function listen(){ S.phase="listen"; render(); const it=S.items[S.i]; setTimeout(()=>lineSay(S.song, it.li, ()=>{ if(S.view==="play"&&S.phase==="listen"&&S.items[S.i]===it) ask(); }), 350); }
function ask(){ S.phase="ask"; S.tries=0; S.left=TIMER[S.lvl]; render(); clearInterval(S.timer);
  S.timer=setInterval(()=>{ S.left--; const t=$("tm"); if(t){ t.textContent=S.left+"s"; t.classList.toggle("low",S.left<=5); } if(S.left<=0){ clearInterval(S.timer); answer(null); } },1000); }
function answer(v,btn){ const it=S.items[S.i]; if(!it||S.phase!=="ask") return;
  const ok = v!==null && (it.kind==="mean" ? v===it.right : loose(v)===loose(it.right));
  if(!ok && v!==null && S.tries===0 && it.kind!=="mean"){ S.tries=1; sfx(false); if(btn){ btn.classList.add("bad"); btn.disabled=true; } const m=$("msg"); if(m){ m.textContent="Quase! Mais uma tentativa."; m.className="msg bad"; } const a=$("ans"); if(a){ a.value=""; a.focus(); } S.combo=0; return; }
  clearInterval(S.timer); sfx(ok); const first=ok&&S.tries===0;
  if(first){ S.combo++; S.maxc=Math.max(S.maxc,S.combo); S.pts+=10+2*Math.min(S.combo-1,5); } else { S.combo=0; if(ok) S.pts+=4; }
  S.res.push({li:it.li, gi:it.gi, kind:it.kind, ok, first, right:it.right, given:ok?"":(v||"")});
  S.phase="fb"; const m=$("msg"); if(m){ m.innerHTML=ok?(first?"Isso! ✓":"Agora sim ✓"):`Era: <b>${esc(it.right)}</b>`; m.className="msg "+(ok?"ok":"bad"); }
  document.querySelectorAll("[data-opt]").forEach(b=>{ b.disabled=true; if(b.dataset.opt===it.right) b.classList.add("right"); });
  setTimeout(()=>{ if(S.view!=="play") return; S.i++; if(S.i>=S.items.length) finish(); else listen(); }, ok?900:2200); }
function finish(){ musicStop(); const n=S.items.length, first=S.res.filter(r=>r.ok&&r.first).length, pct=first/n*100, st=pct>=90?3:pct>=70?2:pct>=50?1:0, key=S.song.id+":"+S.lvl;
  P.stars[key]=Math.max(P.stars[key]||0,st); P.combo=Math.max(P.combo,S.maxc); touchStreak(); addPts(S.pts); const t=today(); t.songs++; t.secs+=Math.round((Date.now()-S.t0)/1000);
  P.hist.push({id:S.song.id, lvl:S.lvl, at:new Date().toISOString(), pts:S.pts, stars:st}); P.hist=P.hist.slice(-400); save();
  S.view="result"; render(); checkAch(); if(t.songs===GOALS[P.goal].n) setTimeout(()=>toast("🎯 Meta do dia batida!"),1200); }
function karNext(){ if(!S.karPlaying||S.view!=="play") return; S.karIdx++; const L=S.song.lines;
  if(S.karIdx>=L.length){ S.karIdx=L.length-1; S.karPlaying=false; musicStop(); const secs=Math.round((Date.now()-S.t0)/1000); P.listen+=secs; const t=today(); t.secs+=secs; S.t0=Date.now();
    if(t.secs>=GOALS[P.goal].min*60 && !t.minDone){ t.minDone=1; toast("🎯 Meta de minutos batida!"); } touchStreak(); save(); checkAch(); render(); return; }
  render(); speak(L[S.karIdx].t, ()=>setTimeout(karNext, 500)); }
function clockMode(s){ return isMine(s) && (!s.yt||s.blocked) && s.lines.some(l=>typeof l.s==="number"); }
function startKar(){ if(isMine(S.song)&&S.song.yt&&!S.song.blocked) ytEnsure(S.song.yt); }
function stopPlay(){ hush(); musicStop(); ytStop(); clearInterval(S.timer); S.karPlaying=false;
  if(S.kar){ const secs=Math.round((Date.now()-S.t0)/1000); if(secs>3){ P.listen+=secs; today().secs+=secs; save(); checkAch(); } } }
document.addEventListener("keydown",ev=>{ if(S.view!=="play"||S.phase!=="ask") return; const it=S.items[S.i]; if(!it||it.kind==="type") return;
  const n=+ev.key; if(n>=1&&n<=4){ const b=document.querySelectorAll("[data-opt]")[n-1]; if(b&&!b.disabled) answer(b.dataset.opt,b); } });

/* ---------- Minhas músicas: adicionar, editar, sincronizar ---------- */
V.add=()=>{ const e=S.edit?song(S.edit):null;
  return `<button class="back" data-go="${e?"song":"home"}">← Voltar</button><h1>${e?"Editar música":"Adicionar música"}</h1>
  <div class="form">
   <label>Link do YouTube <input id="fYt" placeholder="https://www.youtube.com/watch?v=..." value="${e&&e.yt?"https://youtu.be/"+e.yt:""}"></label><div class="row"><button class="ghost sm" id="ytFind" type="button">🔎 Procurar a música no YouTube</button><span id="ytChk" class="note"></span></div>
   <div class="row2"><label>Título <input id="fT" value="${esc(e?e.title:"")}"></label><label>Artista <input id="fA" value="${esc(e?e.artist||"":"")}"></label></div>
   <label>Idioma da música <select id="fL">${Object.entries(LANGS).map(([k,l])=>`<option value="${k}" ${(e?e.lang:"en")===k?"selected":""}>${l.flag} ${l.name}</option>`).join("")}</select></label>
   <div class="panel lrbox"><b>⚡ Letra já sincronizada (automático)</b><small class="muted">Busca a letra com os tempos de cada linha pelo título e artista. Depois é só conferir com o vídeo.</small><button class="ghost" id="lrFind">🔎 Buscar letra sincronizada</button>${lrHTML()}</div>
   <label>Letra <small class="muted">uma linha por verso; linhas como [Refrão] são ignoradas</small><textarea id="fLy" rows="12" placeholder="Cole aqui a letra">${esc(e?e.lines.map(l=>l.t).join("\n"):"")}</textarea></label>
   <label>Tradução (opcional) <small class="muted">uma linha para cada verso, na mesma ordem. Libera o nível Avançado e a tradução embaixo da letra.</small><textarea id="fPt" rows="8" placeholder="Cole aqui a tradução">${esc(e?e.lines.map(l=>l.pt||"").join("\n"):"")}</textarea></label>
   <div class="msg bad" id="fMsg"></div>
   <button class="big" id="fSave">${e?"Salvar alterações":"Salvar e sincronizar com o vídeo"}</button>
   <p class="note">A letra fica salva só neste aparelho. Para levar ao tablet, use Perfil → Exportar progresso.</p></div>`; };
const cleanLines = t => t.split(/\r?\n/).map(x=>x.replace(/\s+/g," ").trim()).filter(x=>x && !/^[\[(].*[\])]$/.test(x));
function saveSong(){ const yt=ytId($("fYt").value), title=$("fT").value.trim(), lang=$("fL").value, ly=cleanLines($("fLy").value), pt=$("fPt").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const m=$("fMsg"); if($("fYt").value.trim()&&!yt){ m.textContent="Não reconheci o link do YouTube."; return; }
  if(!title){ m.textContent="Dê um título à música."; return; } if(ly.length<3){ m.textContent="Cole pelo menos 3 linhas de letra."; return; }
  const old=S.edit?song(S.edit):null;
  const lines=ly.map((t,i)=>{ const o=old&&old.lines[i]&&old.lines[i].t===t?old.lines[i]:null; const l={t}; if(pt[i]) l.pt=pt[i]; if(o&&typeof o.s==="number"&&old.yt===yt) l.s=o.s; return l; });
  if(S.lrc&&S.lrc.lines) applyLrc(lines, S.lrc.lines); const auto=S.lrc&&S.lrc.lines; S.lrc=null;
  const obj={id:old?old.id:"u"+Date.now().toString(36), type:"minha", lang, title, artist:$("fA").value.trim(), yt, lines, notes:[], gloss:{}, bpm:0, level:"—"};
  if(Y.bad[yt]) obj.blocked=Y.bad[yt];
  if(old) P.mine[P.mine.indexOf(old)]=obj; else { P.mine.unshift(obj); if(P.mine.length===1) P.showEx=false; }
  save(); refreshSongs(); S.song=obj; S.edit=null;
  if(yt && auto){ S.sy={i:obj.lines.length, sel:0, auto:1}; go("sync"); ytEnsure(yt); }
  else if(yt && obj.lines.some(l=>typeof l.s!=="number")){ S.sy={i:Math.max(0,obj.lines.findIndex(l=>typeof l.s!=="number")), sel:-1}; go("sync"); ytEnsure(yt); } else go("song"); }
const fmt = t => typeof t==="number" ? Math.floor(t/60)+":"+(t%60).toFixed(1).padStart(4,"0") : "—";
V.sync=()=>{ const s=S.song, i=S.sy.i, sel=S.sy.sel;
  return `<button class="back" id="syBack">← ${esc(s.title)}</button><h1>Sincronizar com o vídeo</h1>
  ${S.sy.auto?`<div class="banner">⚡ Tempos preenchidos automaticamente. Dê play: se a letra vier <b>adiantada ou atrasada</b> (o clipe tem introdução diferente), toque na <b>linha 1</b> no instante em que ela começa a ser cantada e depois em <b>📍 Alinhar tudo aqui</b>.</div>`
   :`<p class="muted">Dê play e toque em <b>⏱ Marcar</b> no instante em que cada linha começa a ser cantada. Ou use a busca automática abaixo.</p>`}
  ${s.blocked?blockedHTML(s):""}
  <div class="stage"><div class="deck"><div id="ytslot" class="ytslot"></div>
    <button class="big" id="mark" ${i>=s.lines.length?"disabled":""}>${i<s.lines.length?`⏱ Marcar linha ${i+1}`:"✓ Todas marcadas"}</button>
    <div class="row ctl"><button class="ghost" id="syPlay">▶ / ⏸</button><button class="ghost" id="syBackS">⏪ 5s</button><button class="ghost" id="undo" ${i?"":"disabled"}>↩ Desfazer</button></div>
    ${sel>=0?`<div class="panel adj"><b>Linha ${sel+1}: ${fmt(s.lines[sel].s)}</b><div class="row"><button class="ghost sm" data-nudge="-0.5">−0,5s</button><button class="ghost sm" data-nudge="-0.1">−0,1s</button><button class="ghost sm" data-nudge="0.1">+0,1s</button><button class="ghost sm" data-nudge="0.5">+0,5s</button><button class="ghost sm" id="selPlay">▶ ouvir</button><button class="ghost sm" id="selHere">marcar aqui</button><button class="ghost sm" id="alignHere">📍 Alinhar tudo aqui</button></div><small class="muted">“Alinhar” move todas as linhas para que esta comece no ponto atual do vídeo.</small></div>`:""}
    <div class="row ctl"><span class="muted">Mover tudo:</span><button class="ghost sm" data-shift="-1">−1s</button><button class="ghost sm" data-shift="-0.3">−0,3s</button><button class="ghost sm" data-shift="0.3">+0,3s</button><button class="ghost sm" data-shift="1">+1s</button></div>
    <div class="panel lrbox"><button class="ghost" id="lrFind">⚡ Buscar tempos automáticos</button>${lrHTML()}</div>
    <button class="big sm" id="sySave">Salvar</button></div>
   <div class="lyrics sy">${s.lines.map((l,j)=>`<div class="ln ${j===i?"cur":""} ${j===sel?"sel":""}" data-sel="${j}"><span class="tc">${fmt(l.s)}</span><div class="t">${esc(l.t)}</div></div>`).join("")}</div></div>`; };
function syMark(){ const s=S.song; if(Y.err){ toast("Este vídeo não toca aqui. Troque o link em ✏️ Editar."); return; } if(!Y.ready){ toast("O vídeo ainda está carregando…"); return; } if(S.sy.i>=s.lines.length) return; const t=Math.round(Y.p.getCurrentTime()*10)/10; s.lines[S.sy.i].s=t; S.sy.i++; save(); render(); }
setInterval(()=>{ if(S.view!=="sync"||!Y.ready||!Y.p.getCurrentTime) return; const t=Y.p.getCurrentTime(); let k=-1;
  S.song.lines.forEach((l,i)=>{ if(typeof l.s==="number"&&l.s<=t) k=i; }); document.querySelectorAll(".lyrics.sy .ln").forEach((el,i)=>el.classList.toggle("live",i===k)); },200);
document.addEventListener("keydown",ev=>{ if(S.view==="sync"&&ev.code==="Space"&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){ ev.preventDefault(); syMark(); } });
/* ---------- Letra sincronizada (LRCLIB, base aberta e gratuita) ---------- */
function shiftAll(d){ S.song.lines.forEach(l=>{ if(typeof l.s==="number") l.s=Math.max(0,Math.round((l.s+d)*10)/10); }); save(); render(); }
function parseLrc(txt){ const out=[]; (txt||"").split(/\r?\n/).forEach(row=>{ const tags=[...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]; const t=row.replace(/\[[^\]]*\]/g,"").trim();
  if(!tags.length||!t) return; tags.forEach(m=>out.push({s:Math.round((+m[1]*60+ +m[2])*10)/10, t})); }); return out.sort((a,b)=>a.s-b.s); }
const sim=(a,b)=>{ const A=new Set(loose(a).split(/\s+/)), B=loose(b).split(/\s+/); if(!B.length) return 0; return B.filter(w=>A.has(w)).length/Math.max(A.size,B.length); };
function applyLrc(lines, lrc){ let j=0; lines.forEach(l=>{ for(let k=j;k<Math.min(lrc.length,j+6);k++){ if(sim(l.t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,""), lrc[k].t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,""))>=0.6){ l.s=lrc[k].s; j=k+1; return; } } }); }
function lrHTML(){ const L=S.lr; if(!L) return ""; if(L.busy) return `<p class="muted">Buscando…</p>`; if(L.msg) return `<p class="bad">${esc(L.msg)}</p>`;
  return `<div class="lrres">${L.res.map((r,i)=>`<button class="rv" data-lr="${i}"><div><b>${esc(r.trackName)}</b><small>${esc(r.artistName)}${r.albumName?" · "+esc(r.albumName):""} · ${Math.floor(r.duration/60)}:${String(Math.round(r.duration%60)).padStart(2,"0")}</small></div><span class="${r.syncedLyrics?"ok":"muted"}">${r.syncedLyrics?"⚡ sincronizada":"só texto"}</span></button>`).join("")}</div>`; }
function lrFind(){ const inForm=!!$("fT"), title=inForm?$("fT").value.trim():S.song.title, artist=inForm?$("fA").value.trim():(S.song.artist||"");
  if(!title){ toast("Preencha o título primeiro."); return; }
  const keep=inForm?{yt:$("fYt").value,t:$("fT").value,a:$("fA").value,l:$("fL").value,ly:$("fLy").value,pt:$("fPt").value}:null;
  S.lr={busy:1, res:[]}; render(); if(keep) restoreForm(keep);
  const q=new URLSearchParams({track_name:title}); if(artist) q.set("artist_name",artist);
  fetch("https://lrclib.net/api/search?"+q).then(r=>r.ok?r.json():Promise.reject()).then(list=>{
    list=(list||[]).filter(r=>!r.instrumental&&(r.syncedLyrics||r.plainLyrics)).sort((a,b)=>(b.syncedLyrics?1:0)-(a.syncedLyrics?1:0)).slice(0,6);
    S.lr={res:list, msg:list.length?"":"Não achei essa música. Confira o título e o artista (sem “clipe oficial”, “lyric video” etc.) ou marque à mão."};
  }).catch(()=>{ S.lr={res:[], msg:"Sem conexão com a base de letras agora. Tente de novo ou marque à mão."}; })
  .finally(()=>{ const k=inForm&&$("fT")?{yt:$("fYt").value,t:$("fT").value,a:$("fA").value,l:$("fL").value,ly:$("fLy").value,pt:$("fPt").value}:null; render(); if(k) restoreForm(k); }); }
function restoreForm(k){ $("fYt").value=k.yt; $("fT").value=k.t; $("fA").value=k.a; $("fL").value=k.l; $("fLy").value=k.ly; $("fPt").value=k.pt; }
function lrPick(i){ const r=S.lr.res[i]; const lrc=parseLrc(r.syncedLyrics);
  if($("fLy")){ const k={yt:$("fYt").value,t:$("fT").value||r.trackName,a:$("fA").value||r.artistName,l:$("fL").value,ly:"",pt:$("fPt").value};
    if(lrc.length){ const seen=[]; lrc.forEach(x=>seen.push(x.t)); k.ly=seen.join("\n"); S.lrc={lines:lrc}; } else { k.ly=cleanLines(r.plainLyrics||"").join("\n"); S.lrc=null; }
    S.lr=null; render(); restoreForm(k); toast(lrc.length?"⚡ Letra com tempos carregada. Confira e salve.":"Letra carregada (sem tempos).");
  } else { if(!lrc.length){ toast("Essa versão não tem tempos. Escolha uma ⚡ sincronizada."); return; }
    S.song.lines.forEach(l=>delete l.s); applyLrc(S.song.lines, lrc); const n=S.song.lines.filter(l=>typeof l.s==="number").length;
    S.sy={i:S.song.lines.findIndex(l=>typeof l.s!=="number"), sel:0, auto:1}; if(S.sy.i<0) S.sy.i=S.song.lines.length; S.lr=null; save(); render();
    toast(`⚡ ${n}/${S.song.lines.length} linhas com tempo. Confira com o vídeo.`); } }
function bindMine(){ const on=(id,f)=>{ const e=$(id); if(e) e.onclick=f; };
  on("lrFind",lrFind); document.querySelectorAll("[data-lr]").forEach(b=>b.onclick=()=>lrPick(+b.dataset.lr));
  on("ytFind",()=>{ const f=$("fT"); const o=f?{title:f.value||"",artist:$("fA").value||""}:S.song; if(!o.title){ toast("Preencha o título primeiro."); return; } window.open(ytSearch(o),"_blank","noopener"); });
  if(S.view==="song"&&isMine(S.song)&&S.song.yt&&!S.song.blocked&&!S.song.okYt&&!S.testing){ const sg=S.song; S.testing=1;
    ytTest(sg.yt,ok=>{ S.testing=0; if(ok) sg.okYt=1; save(); if(S.view==="song"&&S.song===sg) render(); }); }
  on("fSave",saveSong); on("editB2",()=>{ S.edit=S.song.id; go("add"); });
  const fy=$("fYt"); if(fy){ let tm; fy.oninput=()=>{ clearTimeout(tm); tm=setTimeout(()=>{ const id=ytId(fy.value), c=$("ytChk"); if(!id||!c) return; c.className="note"; c.textContent="Testando se o vídeo toca aqui…";
    ytTest(id,(ok,code)=>{ const c2=$("ytChk"); if(!c2||ytId($("fYt").value)!==id) return;
      if(ok===null){ c2.textContent="Não consegui testar agora (sem conexão com o YouTube)."; return; }
      c2.className=ok?"note ok":"note bad"; c2.innerHTML=ok?"✓ Este vídeo toca no app.":`⚠️ Este vídeo é bloqueado fora do YouTube (erro ${code}). Procure outra versão da mesma música, como um lyric video: <a target="_blank" rel="noopener" href="${ytSearch({title:$("fT").value||"",artist:$("fA").value||""})}">🔎 buscar no YouTube</a>`; }); },700); }; } on("editB",()=>{ S.edit=S.song.id; go("add"); });
  const sync=()=>{ const s=S.song; S.sy={i:Math.max(0,s.lines.findIndex(l=>typeof l.s!=="number")), sel:-1}; if(S.sy.i<0) S.sy.i=s.lines.length; go("sync"); ytEnsure(s.yt); };
  on("syncB",sync); on("syncB2",sync);
  on("delB",()=>{ const b=$("delB"); if(!b.dataset.sure){ b.dataset.sure=1; b.textContent="Toque de novo para excluir"; b.classList.add("bad"); return; }
    P.mine=P.mine.filter(x=>x.id!==S.song.id); P.fav=P.fav.filter(x=>x!==S.song.id); save(); refreshSongs(); go("home"); toast("Música excluída"); });
  const ex=$("exT"); if(ex) ex.onchange=()=>{ P.showEx=ex.checked; save(); refreshSongs(); render(); };
  if(S.view!=="sync") return;
  on("mark",syMark); on("syBack",()=>go("song"));
  document.querySelectorAll("[data-shift]").forEach(b=>b.onclick=()=>{ shiftAll(+b.dataset.shift); });
  on("alignHere",()=>{ if(!Y.ready) return toast("O vídeo ainda está carregando…"); const l=S.song.lines[S.sy.sel]; if(typeof l.s!=="number") return; shiftAll(Y.p.getCurrentTime()-l.s); toast("Tudo alinhado ✓"); });
  on("syPlay",()=>{ if(!Y.ready) return; Y.p.getPlayerState()===1?Y.p.pauseVideo():Y.p.playVideo(); });
  on("syBackS",()=>{ if(Y.ready) Y.p.seekTo(Math.max(0,Y.p.getCurrentTime()-5),true); });
  on("undo",()=>{ S.sy.i=Math.max(0,S.sy.i-1); delete S.song.lines[S.sy.i].s; save(); if(Y.ready){ const p=S.song.lines[S.sy.i-1]; if(p&&typeof p.s==="number") Y.p.seekTo(p.s,true); } render(); });
  on("sySave",()=>{ save(); go("song"); toast("Sincronização salva ✓"); });
  document.querySelectorAll("[data-sel]").forEach(el=>el.onclick=()=>{ const j=+el.dataset.sel; S.sy.sel=S.sy.sel===j?-1:j; render(); });
  document.querySelectorAll("[data-nudge]").forEach(b=>b.onclick=()=>{ const l=S.song.lines[S.sy.sel]; if(typeof l.s!=="number") return; l.s=Math.max(0,Math.round((l.s+ +b.dataset.nudge)*10)/10); save(); render(); });
  on("selPlay",()=>{ const j=S.sy.sel; if(typeof S.song.lines[j].s==="number"&&Y.ready) playSeg(S.song.lines[j].s, segEnd(S.song,j)); });
  on("selHere",()=>{ if(!Y.ready) return; S.song.lines[S.sy.sel].s=Math.round(Y.p.getCurrentTime()*10)/10; save(); render(); });
}

/* ---------- Início ---------- */
Promise.all([fetch("songs.json",{cache:"no-cache"}).then(r=>r.json()), fetch("expr.json",{cache:"no-cache"}).then(r=>r.json()).catch(()=>({}))]).then(([s,e])=>{
  S.base=s; S.expr=e; refreshSongs(); checkAch(); render();
  const g=GOALS[P.goal]; if(new Date().getHours()>=P.hour && today().songs<g.n && "Notification" in window && Notification.permission==="granted"){
    try{ new Notification("Refrão",{body:"Bora cantar? Sua meta de hoje ainda está aberta.", icon:"icons/icon-192.png"}); }catch(x){} }
}).catch(()=>{ $("main").innerHTML=`<p>Não consegui carregar as músicas. Verifique a conexão e recarregue.</p>`; });
