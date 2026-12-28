/* 開保險箱 (safe): pure rules and the computer teammate. No DOM; node can run it (engine.test.mjs, simulate.mjs).
   Ported from proto/safe/logic.js (the prototype stays as it is). The functions below the first block read and write the `sf` fields of the
   object they are given (the real one is the shell's G).
   Four players, cards 1–9 twice, two numbers each; you see your three teammates', not your own. Eight hints (two rounds), then all four
   pick their own two numbers at once: all right = the lock opens. */
export const PAIRS=[];for(let a=1;a<=9;a++)for(let b=a;b<=9;b++)PAIRS.push([a,b]);
const cnt=v=>{const c=Array(10).fill(0);for(const x of v)c[x]++;return c};
// hints: g* speak about "the six numbers I see", t* name one teammate; strong ones cost one of the table's shared marks
export const H={
 g_odd:{g:1,f:v=>v.filter(x=>x%2).length,say:n=>`單數有 ${n} 個`},
 g_big:{g:1,f:v=>v.filter(x=>x>=5).length,say:n=>`5 以上有 ${n} 個`},
 g_max:{g:1,f:v=>Math.max(...v),say:n=>`最大的是 ${n}`},
 g_min:{g:1,f:v=>Math.min(...v),say:n=>`最小的是 ${n}`},
 g_dup:{g:1,f:v=>cnt(v).filter(c=>c===2).length,say:n=>n?`有 ${n} 對一樣的`:'沒有一樣的'},
 g_s30:{g:1,f:v=>+(v.reduce((a,b)=>a+b,0)>=30),say:n=>n?'加起來有 30':'加起來不到 30'},
 t_par:{f:p=>+(p[0]%2===p[1]%2),say:n=>n?'兩個同單雙':'一單一雙'},
 t_big:{f:p=>p.filter(x=>x>=5).length,say:n=>`5 以上有 ${n} 個`},
 t_sum:{strong:1,f:p=>p[0]+p[1],say:n=>`加起來是 ${n}`},
 t_dif:{strong:1,f:p=>p[1]-p[0],say:n=>`兩個差 ${n}`}};
export const KEYS=Object.keys(H);
export const seen=(hands,j)=>hands.flatMap((h,i)=>i===j?[]:h);
export const val=(k,j,t,hands)=>H[k].g?H[k].f(seen(hands,j)):H[k].f(hands[t]);
export function deal(rnd=Math.random){const d=[];for(let i=1;i<=9;i++)d.push(i,i);for(let i=d.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[d[i],d[j]]=[d[j],d[i]]}
 return [0,1,2,3].map(i=>d.slice(i*2,i*2+2).sort((a,b)=>a-b))}
// what seat i can still be, from the cards she sees and the hints the others gave; hands[i] itself is never read
export function cands(hands,hints,i){const base=cnt(seen(hands,i)),out=[];
 for(const p of PAIRS){const c=base.slice();c[p[0]]++;c[p[1]]++;if(c[p[0]]>2||c[p[1]]>2)continue;
  const h=hands.slice();h[i]=p;let ok=true;
  for(const x of hints){if(x.j===i)continue;if(!H[x.k].g&&x.t!==i)continue;if(val(x.k,x.j,x.t,h)!==x.v){ok=false;break}}
  if(ok)out.push(p)}
 return out}
// what seat j may say now (never the same hint twice from her; a strong one needs a mark left)
export function options(hands,hints,j,budget){const out=[];
 for(const k of KEYS){const ts=H[k].g?[-1]:[0,1,2,3].filter(t=>t!==j);if(H[k].strong&&budget<=0)continue;
  for(const t of ts){if(hints.some(x=>x.j===j&&x.k===k&&x.t===t))continue;out.push({j,k,t,v:val(k,j,t,hands)})}}
 return out}
// the computer's hint: she does not know her own cards, so for each thing she could be she counts what the teammates would have left, and averages
export function botHint(hands,hints,j,budget,turnsLeft,help=[],trait={},rnd=Math.random){
 const mine=cands(hands,hints,j),ops=options(hands,hints,j,budget),sc=ops.map(()=>0);
 const sample=mine.length>12?mine.filter((_,i)=>i%Math.ceil(mine.length/12)===0):mine;
 for(const p of sample){const h=hands.slice();h[j]=p;
  ops.forEach((o,n)=>{const hs=hints.concat([{...o,v:val(o.k,j,o.t,h)}]);
   for(let i=0;i<4;i++){if(i===j)continue;const c=cands(h,hs,i).length;sc[n]+=(c-1)*(help[i]?2:1)}})}
 let bw=-1,bs=-1;ops.forEach((o,n)=>{const s=sc[n]/(sample.length||1)+(trait.whim||0)*rnd()*1.5;sc[n]=s;if(H[o.k].strong){if(bs<0||s<sc[bs])bs=n}else if(bw<0||s<sc[bw])bw=n});
 if(bs>=0&&(bw<0||sc[bw]-sc[bs]>=(turnsLeft<=budget?0.01:2.5-(trait.risk||0))))return ops[bs];
 return ops[bw]}
export const botGuess=(hands,hints,i,rnd=Math.random)=>{const c=cands(hands,hints,i);return c[Math.floor(rnd()*c.length)]};
// TRAIT (0–2 each, index.html) → the two numbers botHint reads: risk = spends a strong hint sooner, whim = now and then not the best hint
export const profileFor=t=>({risk:Math.min(1.5,(t?.risk||0)*.75),whim:Math.min(1,(t?.whim||0)*.5)});

/* ---------- one lock on a state object (G) ---------- */
export const LOCKS=3,BUDGET=[3,1,0],HINTS=8;
const ids=[0,1,2,3];
export const same=(a,b)=>!!a&&!!b&&a[0]===b[0]&&a[1]===b[1];
export const speaker=g=>(g.sfStart+g.sfHints.length)%4;
export function startLock(g,n,rnd=Math.random){g.sfLock=n;g.sfHands=deal(rnd);g.sfHints=[];g.sfBudget=BUDGET[n]??0;g.sfHelp=[0,0,0,0];g.sfHelpUsed=[0,0,0,0];
 g.sfStart=(n+1)%4;g.sfPh='hint';g.sfGuess=[null,null,null,null];g.sfRes=null}
// seat s says hint k about teammate t (-1 for the six-number ones). The value is the host's own: a hint is always true. false = refused
export function sayHint(g,s,k,t){if(g.sfPh!=='hint'||s!==speaker(g)||typeof k!=='string'||!Object.hasOwn(H,k)||!Number.isInteger(t))return false;
 const o=options(g.sfHands,g.sfHints,s,g.sfBudget).find(x=>x.k===k&&x.t===t);if(!o)return false;
 if(H[k].strong)g.sfBudget--;g.sfHints.push({j:s,k,t,v:o.v});if(t>=0&&g.sfHelp[t])g.sfHelp[t]=0;
 if(g.sfHints.length>=HINTS)g.sfPh='guess';return true}
// 「我需要提示」: once per seat per lock, while hints are still being given
export function askHelp(g,s){if(g.sfPh!=='hint'||!ids.includes(s)||g.sfHelpUsed[s])return false;g.sfHelp[s]=1;g.sfHelpUsed[s]=1;return true}
// the second round opens: a computer seat with four or more left asks by herself
export function autoHelp(g,isBot){if(g.sfPh!=='hint'||g.sfHints.length!==4)return 0;let n=0;
 for(const s of ids)if(isBot(s)&&!g.sfHelpUsed[s]&&cands(g.sfHands,g.sfHints,s).length>=4){askHelp(g,s);n++}return n}
export const validPair=p=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&Number.isInteger(p[1])&&p[0]>=1&&p[0]<=p[1]&&p[1]<=9;
export function setGuess(g,s,p){if(g.sfPh!=='guess'||!ids.includes(s)||g.sfGuess[s]||!validPair(p))return false;g.sfGuess[s]=[p[0],p[1]];return true}
export const allGuessed=g=>g.sfGuess.every(Boolean);
// all four are in: open. sfRes = {ok[seat], right, open, sure (seats that had one thing left), left[seat]}. No money in this game.
export function reveal(g){if(g.sfPh!=='guess'||!allGuessed(g))return false;
 const left=ids.map(i=>cands(g.sfHands,g.sfHints,i).length),ok=ids.map(i=>same(g.sfGuess[i],g.sfHands[i])),right=ok.filter(Boolean).length,open=right===4;
 g.sfRes={ok,right,open,sure:left.filter(n=>n===1).length,left};g.sfPh='done';return true}

/* ---------- what one seat may see (whitelist; unknown fields never leave the host) ----------
   Until the lock is turned: never your own two numbers ([0,0] = "two numbers, unseen"), and of the others' answers only that they are in (1).
   Someone not seated (seat < 0) gets no numbers at all. After: everything. */
const KEEP=['st','game','v','gid','seats','nm','cfg','score','bk','bkv','chs','lchs','rdy','pz','sub','co','ph','stat',
 'sfLock','sfHints','sfBudget','sfHelp','sfHelpUsed','sfStart','sfPh','sfRes','sfOpen','sfDeadline','sfNextAt','sfFast','sfNow'];
const EVK=['n','s','t','f'];
const pick=(o,keys)=>{const r={};for(const k of keys)if(o[k]!==undefined)r[k]=JSON.parse(JSON.stringify(o[k]));return r};
export function redact(g,seat){const out=pick(g,KEEP);if(g.ev)out.ev=pick(g.ev,EVK);
 const open=g.sfPh==='done'&&!!g.sfRes;
 if(Array.isArray(g.sfHands))out.sfHands=g.sfHands.map((h,s)=>open||(seat>=0&&s!==seat)?h.slice():[0,0]);
 if(Array.isArray(g.sfGuess))out.sfGuess=g.sfGuess.map((p,s)=>!p?null:open||s===seat?p.slice():1);
 if(!open)out.sfRes=null;
 if(Array.isArray(out.sfHints))out.sfHints=out.sfHints.map(x=>({j:x.j,k:x.k,t:x.t,v:x.v}));
 return out}
