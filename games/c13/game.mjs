import {RANKS,SUITS,TYPES,evaluate,compare,validLayout,ownsLayout,settle as scoreRound,redact as privateView,arrange,profileFor} from './engine.mjs';
import {cardFace,fullMode} from './cards.mjs';
import {MEASURED} from './stats.mjs';
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);document.head.appendChild(css);
// Big-hand calls (衝三 葫蘆 鐵支 同花順) by one announcer (user 2026-11-22: 4 clips, not per character):
// games/c13/voices.js sets window.C13V={t3,t6,t7,t8} as mp3 data URLs; decoded on first use with the shell's audio.
const c13Buf={};
function c13Decode(t,then){
 const d=window.C13V?.['t'+t];if(!d||typeof SND==='undefined'||!SND.on)return;const c=audio();if(!c)return;
 const b=c13Buf[t];if(b&&b!=='pending'){then?.(b);return}if(b)return;c13Buf[t]='pending';
 try{const s=atob(d.split(',')[1]),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);c.decodeAudioData(u.buffer,x=>{c13Buf[t]=x;then?.(x)},()=>{c13Buf[t]=null})}catch{c13Buf[t]=null}}
function c13Voice(t){const c=typeof SND!=='undefined'&&SND.on&&audio();if(!c||c.state!=='running')return;c13Decode(t,b=>playBuf(b,1.5))}
const C=GAMES.c13,ids=[0,1,2,3],caps=[3,5,5],rowNames=['頭墩','中墩','尾墩'];
const ai=TRAIT.map((t,i)=>({...profileFor(t),g:MEASURED[i].grade}));
GAME_AI.c13={name:'十三支',ai,stat:MEASURED.map(x=>[x.win,x.shot]),lab:['贏分率','打槍率'],styd:{均衡:'三墩兼顧，先排出不倒水的穩定組合。',尾墩強攻:'把較多牌力留給尾墩，追求強牌與打槍機會。',頭墩搶分:'多照顧頭墩，爭取每一墩的小優勢。',隨性:'偶爾跳過最穩的排法，讓牌局多一點變化。'}};
function rules(c){return{b:[100,300,500].includes(+c?.b)?+c.b:100,r:[4,8].includes(+c?.r)?+c.r:4,s:[30,60,90].includes(+c?.s)?+c.s:60}}
function deal(){
 const deck=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=Math.random()*(i+1)|0;[deck[i],deck[j]]=[deck[j],deck[i]]}
 G.c13Hands=ids.map(s=>deck.slice(s*13,s*13+13));G.c13Rows=ids.map(()=>null);G.c13Ready=[false,false,false,false];G.res=null;G.rdy=[0,0,0,0];G.ph='arrange';G.c13Started=G.c13ClockAt=Date.now();G.c13Deadline=Date.now()+cfg().s*1000;G.c13NextAt=0;bump();
}
function finish(){
 if(G.ph!=='arrange'||!G.c13Ready.every(Boolean))return;
 const result=scoreRound(G.c13Rows),d=result.scores.map(n=>n*cfg().b);
 if(d.reduce((a,b)=>a+b,0)!==0)throw Error('c13 non-zero settlement');
 settle(d);for(const s of ids){if(result.scores[s]>0)G.stat[s][0]++;G.stat[s][1]+=result.shots[s];if(result.homeruns[s])G.stat[s][2]++}
 G.res={...result,d,w:result.scores.indexOf(Math.max(...result.scores))};G.ph='end';G.rdy=[0,0,0,0];
 // Every client replays the same reveal from this moment; the ready countdown and auto-next start after it.
 G.c13RevealAt=Date.now();G.c13NextAt=G.c13RevealAt+(quick()?0:Math.max(...[-1,...ids].map(s=>revealPlan(G.res,s).len)))+15000;bump({s:G.res.w,t:'c13:reveal'});
}
// late: at the deadline the layout on the player's screen is taken as it is, 倒水 included (user rule 2026-11-21).
function ownsCards(hand,rows){try{return rows.length===3&&rows.every((r,i)=>Array.isArray(r)&&r.length===caps[i])&&new Set(rows.flat()).size===13&&rows.flat().every(c=>hand.includes(c))}catch{return false}}
function submit(s,rows,late){
 if(!Number.isInteger(s)||s<0||s>3||G.ph!=='arrange'||G.c13Ready[s]||!(ownsLayout(G.c13Hands[s],rows)||(late&&ownsCards(G.c13Hands[s],rows))))return false;
 G.c13Rows[s]=rows.map(r=>r.slice());G.c13Ready[s]=true;bump();finish();return true;
}
// Reveal timeline: rows 頭→中→尾. Front and middle turn over for all four at once.
// Seen from a seat (me>=0, 2026-11-21 user-approved prototype proto/c13rv): after the middle row, opponents I beat
// in both rows get a gun sight ("aim") and those who beat me in both are a threat ("danger"); the back row then opens
// mine first, the no-stake seats, then the stake seats last (danger last of all), each with a heartbeat pause,
// cards turning one at a time, and the result at once (shot / escaped / dodged). Spectators keep the plain order.
// seg marks where a tap jumps to; lit:o lights the back-row head-to-head dot of seat o.
const LATE=1500;   // grace around the deadline for a player's own (possibly foul) layout to arrive
const RV={flip:600,f0:1200,f1:1500,f2:1500,big:1800,cmp:1000,warn:1500,mine:1500,sus:1600,card:480,hold:500,res:1100,hit:1500,shot:800,hr:1500,tail:300};
const slowLen=n=>n*RV.card+RV.card*.8+RV.hold;
// When the last card's face shows (style.css: flip .42s, 35ms apart, face at the end; slow flip .5s each at --d).
const landFlip=n=>(n-1)*35+420,landSlow=n=>(n-2)*RV.card+RV.card*.8+500;
function duelOf(res,a,b){return res?.duels?.find(x=>(x.a===a&&x.b===b)||(x.a===b&&x.b===a))}
function vsMe(res,me,o,row){const d=duelOf(res,me,o);return d?.d?(d.a===me?1:-1)*d.d[row]:0}
function stakeOf(res,me,o){if(me<0||o===me)return'';const n=vsMe(res,me,o,0)+vsMe(res,me,o,1);return n===2?'aim':n===-2?'danger':''}
// Big hands by common table custom: 頭墩三條 (衝三), and 葫蘆 or better in the middle and back rows.
function bigHand(r,row){if(!r||r.length!==caps[row])return false;const t=evaluate(r)[0];return row?t>=6:t===3}
function revealPlan(res,me=-1){
 const steps=[];let t=0;const add=(ms,x)=>{steps.push({t,...x});t+=ms};
 // Every row opens one seat at a time, 東 first and clockwise (user 2026-11-21); a big hand gets its own beat after the flip.
 // The big beat (call + cut-in) starts the moment the last card shows its face, not after the seat's turn (user 2026-11-22: felt a beat late).
 const big=(s,row)=>res?.valid?.[s]!==false&&bigHand(typeof G!=='undefined'&&G.c13Rows?.[s]?.[row],row),flip=(ms,row,s,x={})=>{if(!big(s,row))return add(ms,{k:'flip',row,s,...x});const l=landFlip(caps[row]);add(l,{k:'flip',row,s,...x});add(RV.big+ms-l,{k:'big',row,s})};
 ids.forEach(s=>flip(RV.f0,0,s));add(RV.cmp,{k:'cmp',row:0});
 ids.forEach((s,i)=>flip(RV.f1,1,s,i?{}:{seg:1}));add(RV.cmp,{k:'cmp',row:1});
 const opp=ids.filter(o=>o!==me),aims=opp.filter(o=>stakeOf(res,me,o)==='aim'),dangers=opp.filter(o=>stakeOf(res,me,o)==='danger'),played=new Set();
 if(aims.length||dangers.length)add(RV.warn,{k:'warn',row:1,seg:1});
 if(me<0)ids.forEach((s,i)=>flip(RV.f2,2,s,i?{}:{seg:1}));
 else{
  flip(RV.mine,2,me,{seg:1});
  for(const o of opp)if(!aims.includes(o)&&!dangers.includes(o))flip(RV.f2,2,o,{lit:o});
  for(const o of [...aims,...dangers]){const st=stakeOf(res,me,o),d=duelOf(res,me,o);
   add(RV.sus,{k:'sus',row:2,s:o,st});if(big(o,2)){add(landSlow(5),{k:'slow',row:2,s:o,st});add(RV.big+slowLen(5)-landSlow(5),{k:'big',row:2,s:o})}else add(slowLen(3+2),{k:'slow',row:2,s:o,st});
   if(d.shot>=0){played.add(d);add(RV.hit,{k:'shot',row:2,s:d.shot,to:d.shot===d.a?d.b:d.a,m:d.multiplier,lit:o,seg:1})}
   else add(RV.res,{k:st==='aim'?'miss':'dodge',row:2,s:o,lit:o,seg:1})}
 }
 add(RV.cmp,{k:'cmp',row:2,seg:played.size?1:0});
 // Remaining shots one by one; a home run replaces its three single shots with one bigger beat at the end.
 let first=1;for(const d of res?.duels||[])if(d.shot>=0&&!played.has(d)&&!res.homeruns?.[d.shot]){add(RV.shot,{k:'shot',s:d.shot,to:d.shot===d.a?d.b:d.a,m:d.multiplier,...(first?{seg:1}:{})});first=0}
 (res?.homeruns||[]).forEach((h,s)=>{if(h){add(RV.hr,{k:'hr',s,...(first?{seg:1}:{})});first=0}});
 return{steps,len:t+RV.tail};
}
// Scores with thousands separators, no $ (money() is for balances): +1,800 like 大老二.
const sgn=n=>fmt(n).replace(/\d+/,d=>(+d).toLocaleString('en-US'));
function quick(){return(typeof SPEED!=='undefined'&&SPEED>50)||AUTO}
function calm(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}
function clock(){if(G.ph!=='arrange')return;const now=Date.now();if(now-(G.c13ClockAt||now)>1500)G.c13Deadline=now+cfg().s*1000;G.c13ClockAt=now}
Object.assign(C,{
 cfg0:{b:100,r:4,s:60},cfgKey:'c13Cfg',loadCfg(){try{return rules(JSON.parse(localStorage.getItem('c13Cfg')||'null'))}catch{return rules()}},cfgFix(c){Object.assign(c,rules(c))},
 cfgPill:c=>`<span>十三支</span><i>·</i><b>${c.r}</b><span>局</span><i>·</i><span>底</span><b>${c.b}</b><i>·</i><b>${c.s}</b><span>秒</span>`,
 cfgSheet:()=>`<div class="opt"><span>局數</span>${seg('r',[[4,'小局','4 局'],[8,'續攤','8 局']])}</div><div class="opt"><span>底</span>${seg('b',[[100,'小玩','100'],[300,'中注','300'],[500,'豪賭','500']])}</div><div class="opt"><span>排牌</span>${seg('s',[[30,'快手','30 秒'],[60,'標準','60 秒'],[90,'悠閒','90 秒']])}</div>`,
 buyIn:c=>c.b*30,
 newGame(){if(R&&!R.setG){G.st='lobby';flashMsg('十三支需要私密連線，請使用網路或 TURN 包廂。',true);bump();return}G.hand=0;G.stat=ids.map(()=>[0,0,0]);deal()},
 act(s,a){if(a.t==='set'&&a.hand===G.hand&&a.gid===G.gid)submit(s,a.rows,Date.now()>=G.c13Deadline-LATE)},timers:clock,
 hostTick(){
  const before=G.c13Deadline;clock();if(before!==G.c13Deadline)bump();const now=Date.now();
  if(G.ph==='arrange'){
   for(const s of ids){if(G.c13Ready[s])continue;if((isBot(s)&&now-G.c13Started>=700)||now>=G.c13Deadline+(isBot(s)?0:LATE))submit(s,arrange(G.c13Hands[s],ai[chr(s)]));if(G.ph!=='arrange')break}
  }else if(G.ph==='end'&&((R&&allReady())||((R||myAuto||AUTO)&&now>=G.c13NextAt)))C.nextHand();
 },
 ended:()=>G.ph==='end',nextHand(){if(G.ph!=='end')return;G.hand++;if(G.hand>=cfg().r){G.st='over';G.ph='';G.rdy=[0,0,0,0];bump();return}assignSeats();deal()},
 redact:privateView,
 // Presence actions are otherwise broadcast by the shell, even when G is redacted.
 redactPresence(p,sender,recipient){if(sender===recipient||p?.a?.t!=='set')return p;const copy={...p};delete copy.a;return copy},
 handKey:()=>(G.gid||'x')+':c13:'+G.hand,delta:()=>G.res?.d||null,
 histCfg:c=>[c.b,c.r,c.s],histStats:s=>(G.stat?.[s]||[0,0,0]).slice(),histRow:e=>({rule:`${e.c?.[1]||4} 局・底 ${e.c?.[0]||100}`,stats:`贏<b>${e.s?.[0]||0}</b>局・打槍<b>${e.s?.[1]||0}</b>次・全壘打<b>${e.s?.[2]||0}</b>次`}),
 render:renderC13,frame:frameC13,revealPlan
});
// Selection and unsubmitted drafts stay local to this module. Only accepted layouts enter G.
// handKey resets the editor on the next hand; incoming snapshots do not erase local work.
const ui={key:'',rows:[[],[],[]],sel:-1,cur:2,bySuit:false,last:null,peek:null,combos:null,moved:null,drag:null,dragAt:0,ready:[0,0,0,0],was:null,notice:'',waiting:null,retryAt:0,busy:false,job:0,seen:'',rvKey:'',rvAt:0,rvPlan:null,rvStep:-1,rvDone:''};
let worker=null,nextJob=0;const jobs=new Map();
function fallbackWorker(){worker?.terminate();worker=null;for(const [id,j]of jobs){jobs.delete(id);setTimeout(()=>{try{j.resolve(arrange(j.hand,j.profile))}catch(e){j.reject(e)}},0)}}
try{worker=new Worker(new URL('./arranger.mjs',import.meta.url),{type:'module'});worker.onmessage=({data})=>{const j=jobs.get(data.id);if(!j)return;jobs.delete(data.id);data.error?j.reject(Error(data.error)):j.resolve(data.rows)};worker.onerror=e=>{e.preventDefault();fallbackWorker()}}catch{}
function suggest(hand,profile){return new Promise((resolve,reject)=>{if(worker){const id=++nextJob;jobs.set(id,{hand,profile,resolve,reject});worker.postMessage({id,hand,profile})}else setTimeout(()=>{try{resolve(arrange(hand,profile))}catch(e){reject(e)}},0)})}
function mount(){let el=$('c13-game');if(el)return el;el=document.createElement('div');el.id='c13-game';el.innerHTML=`<div class="c13-felt"></div><header class="c13-head"><div><b>十三支</b><small id="c13-round"></small></div><div class="c13-tools"><button id="c13-auto-toggle">託管</button><button id="c13-settings">設定</button></div></header><div id="c13-players"></div><div id="c13-mask"></div><div id="c13-chips"></div><section id="c13-board"><div id="c13-hand"></div><div id="c13-pool"></div><div id="c13-types"></div></section><section id="c13-dock"><div class="c13-dock-l"><button id="c13-suggest">自動排牌</button><button id="c13-clear">全部收回</button><button id="c13-sort">依花色</button></div><div id="c13-status" role="status"></div><div class="c13-dock-r"><span id="c13-clock"></span><button id="c13-submit" class="c13-primary">確認排好</button></div></section><span id="c13-balance"></span><section id="c13-rv" hidden></section><section id="c13-results" hidden></section>`;root.appendChild(el);
 el.addEventListener('click',onClick);el.addEventListener('pointerdown',onDown);el.addEventListener('pointermove',onMove);el.addEventListener('pointerup',onUp);el.addEventListener('pointercancel',onUp);return el}
function cardLabel(c){return SUITS[c%4]+RANKS[c>>2]}
function type(r){return [3,5].includes(r?.length)?TYPES[evaluate(r)[0]]:'尚未排滿'}
// Row label with the deciding rank, so two rows of the same type still show which one is bigger.
function typeKey(r,i){if(!r?.length)return'空';if(r.length!==caps[i])return`${r.length}／${caps[i]}`;const e=evaluate(r);return TYPES[e[0]]+' '+RANKS[e[1]-2]}
// Strength ladder: all nine types strongest first; the ones in my hand are buttons, and each row sits on its rung.
function ladder(rows,bad,editable){const e=rows.map((r,i)=>r.length===caps[i]?evaluate(r):null),lit=t=>t>0&&t<9&&editable&&!!ui.combos?.[t]?.length;
 // A lit rung's tap area grows toward a dark neighbour (dark rungs ignore taps) and stops at half the gap when the neighbour is lit too.
 return TYPES.map((_,t)=>8-t).map(t=>{const n=t?ui.combos?.[t]?.length||0:0,on=n&&editable,nb=on?`${t===8?' c13-top':lit(t+1)?' c13-nu':''}${t===0?' c13-bot':lit(t-1)?' c13-nd':''}`:'',mk=[2,1,0].filter(i=>e[i]?.[0]===t).sort((a,b)=>compare(e[b],e[a])).map(i=>`<s class="c13-mk${bad[i]?' c13-mkbad':''}">${rowNames[i][0]}</s>`).join('');
  return `<button ${on?`data-c13-type="${t}"`:'disabled'} class="${on?'':'c13-no'}${nb} ${ui.last?.t===t?'c13-on':''} ${mk?'c13-has':''}"><span class="c13-mks">${mk}</span><b>${TYPES[t]}</b>${n>1&&editable?`<i>×${n}</i>`:''}</button>`}).join('')}
function canEdit(){const s=mySeat();return G.st==='play'&&G.ph==='arrange'&&s>=0&&!G.c13Ready?.[s]&&!G.pz&&!ui.waiting&&!ui.busy&&!myAuto&&!AUTO}
// Arranging starts empty (user 2026-11-21): the thirteen cards wait in the hand and the player puts them into the rows.
function resetEditor(){const key=C.handKey();if(ui.key===key)return;const me=mySeat();ui.key=key;ui.rows=G.c13Rows?.[me]?.map(r=>r.slice())||[[],[],[]];ui.cur=2;ui.sel=-1;ui.last=null;ui.peek=null;ui.combos=null;ui.notice='';ui.waiting=null;ui.busy=false;ui.job++;ui.drag=null;ui.ready=[0,0,0,0];ui.was=(G.c13Ready||[]).slice()}
// Hand types found in my thirteen cards, strongest first; each candidate is the cards that make the type.
function combosOf(hand){
 const by=Array.from({length:13},()=>[]),suit=[[],[],[],[]],out=TYPES.map(()=>[]),seen=new Set();for(const c of hand.slice().sort((a,b)=>b-a)){by[c>>2].push(c);suit[c%4].push(c)}
 const put=(t,cs)=>{const k=t+':'+cs.slice().sort((a,b)=>a-b).join();if(!seen.has(k)&&out[t].length<6){seen.add(k);out[t].push(cs)}},hi=[12,11,10,9,8,7,6,5,4,3,2,1,0];
 const runs=[];for(let h=12;h>=4;h--)runs.push([h,h-1,h-2,h-3,h-4]);runs.push([12,3,2,1,0]);
 for(const s of suit)for(const run of runs){const cs=run.map(r=>s.find(c=>c>>2===r));if(cs.every(c=>c!==undefined))put(8,cs)}
 const pairs=hi.filter(r=>by[r].length>=2),trips=hi.filter(r=>by[r].length>=3);
 for(const r of hi)if(by[r].length===4)put(7,by[r].slice());
 for(const t of trips)for(const p of pairs)if(p!==t)put(6,[...by[t].slice(0,3),...by[p].slice(0,2)]);
 for(const s of suit){const n=s.length;if(n<5)continue;const rec=(i,cs)=>{if(out[5].length>=6)return;if(cs.length===5){if(evaluate(cs)[0]===5)put(5,cs.slice());return}for(let j=i;j<=n-(5-cs.length);j++){cs.push(s[j]);rec(j+1,cs);cs.pop()}};rec(0,[])}
 for(const run of runs){if(!run.every(r=>by[r].length))continue;const cs=run.map(r=>by[r][0]);if(evaluate(cs)[0]===8){const i=run.findIndex(r=>by[r].length>1);if(i<0)continue;cs[i]=by[run[i]][1]}put(4,cs)}
 for(const t of trips)put(3,by[t].slice(0,3));
 for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++)put(2,[...by[pairs[i]].slice(0,2),...by[pairs[j]].slice(0,2)]);
 for(const p of pairs)put(1,by[p].slice(0,2));
 return out}
// Cards still in my hand (not yet in a row).
function left(){const used=new Set(ui.rows.flat());return(G.c13Hands?.[mySeat()]||[]).filter(c=>c>=0&&!used.has(c))}
// After a row fills up, the next one with room becomes current (back → middle → front).
function nextRow(){if(ui.rows[ui.cur].length<caps[ui.cur])return;const r=[2,1,0].find(i=>ui.rows[i].length<caps[i]);if(r!==undefined)ui.cur=r}
function placeCard(c){nextRow();if(ui.rows[ui.cur].length>=caps[ui.cur])return;ui.rows[ui.cur].push(c);ui.moved=[c];ui.last=null;nextRow()}
function unplace(c){const w=where(c);if(!w)return;ui.rows[w[0]].splice(w[1],1);ui.cur=w[0];ui.last=null}
// Time is up with cards still in hand: they fill the empty slots as they are (big cards to the back), 倒水 or not.
function fillRest(){const l=left().sort((a,b)=>b-a);for(const r of [2,1,0])while(ui.rows[r].length<caps[r]&&l.length)ui.rows[r].push(l.shift())}
// Tapping a type takes it from the hand into the current row (or the first row with room); the same type again swaps in the next one.
function pickCombo(t){
 const same=ui.last?.t===t&&ui.last.cards.every(c=>ui.rows[ui.last.row].includes(c)),pool=same?left().concat(ui.last.cards):left(),list=combosOf(pool)[t]||[];if(!list.length)return null;const n=list[0].length;
 const room=r=>ui.rows[r].length-(same&&r===ui.last.row?n:0)+n<=caps[r],row=same?ui.last.row:room(ui.cur)?ui.cur:[2,1,0].find(room);if(row===undefined)return null;
 const i=same?(ui.last.i+1)%list.length:0;return{t,row,i,cards:list[i],same}}
function where(c){for(let r=0;r<3;r++){const i=ui.rows[r].indexOf(c);if(i>=0)return[r,i]}return null}
function applyCombo(p){if(p.same)ui.rows[p.row]=ui.rows[p.row].filter(c=>!ui.last.cards.includes(c));ui.rows[p.row].push(...p.cards);ui.cur=p.row;ui.last={t:p.t,row:p.row,i:p.i,cards:p.cards.slice()};ui.moved=p.cards.slice();ui.sel=-1;nextRow()}
function swapCards(a,b){const x=where(a),y=where(b);if(!x||!y||a===b)return;ui.rows[x[0]][x[1]]=b;ui.rows[y[0]][y[1]]=a;ui.moved=[a,b];ui.last=null;ui.sel=-1}
function swapRows(){[ui.rows[1],ui.rows[2]]=[ui.rows[2],ui.rows[1]];if(ui.last&&ui.last.row>0)ui.last.row=3-ui.last.row;if(ui.cur>0)ui.cur=3-ui.cur;nextRow();ui.moved=[...ui.rows[1],...ui.rows[2]];ui.sel=-1}
// A row is marked when it is stronger than the row behind it (倒水).
function fouls(rows){if(rows.flat().length!==13)return[false,false,false];const e=rows.map(evaluate);return[compare(e[0],e[1])>0,compare(e[1],e[2])>0,false]}
function portrait(s,key='n'){const a=window.AVATARS?.[chr(s)]||{};if(!a[key])key='n';const wide=(a.nx||[]).includes(key);return `<div class="c13-window ${wide?'c13-wide':''}">${a[key]?`<img alt="${esc(BOTS[chr(s)]||'')}" src="${a[key]}">`:''}</div>`}
// Seats face each other like the mahjong table. An opponent who finishes arranging changes pose and her name tag lights once.
function players(){const me=mySeat(),pov=Math.max(0,me),now=Date.now();return ids.map(s=>{const rel=(s-pov+4)%4;if(!rel)return `<div class="c13-player c13-pos0">${portrait(s)}<div class="c13-player-info"><b>${esc(nameOf(s))}</b></div></div>`;const ready=G.ph==='arrange'&&G.c13Ready?.[s];if(ready&&ui.was&&!ui.was[s]){ui.was[s]=true;ui.ready[s]=now}
 return `<div class="c13-player c13-pos${rel} ${ready&&now-ui.ready[s]<900?'c13-readied':''}">${portrait(s,ready?'n2':'n')}<div class="c13-player-info"><b>${esc(nameOf(s))}</b><small>${sgn(G.score[s])}</small><span class="${ready?'c13-ok':''}">${G.st==='over'?'整場結束':G.ph==='end'?(G.rdy?.[s]?'已準備':'已開牌'):ready?'已排好':'排牌中…'}</span></div></div>`}).join('')}
// On the arranging mask: the other three as small chips (上家, 對家, 下家), lit once when they finish.
function chips(){const pov=Math.max(0,mySeat()),now=Date.now();return[3,2,1].map(rel=>{const s=(pov+rel)%4,ready=!!G.c13Ready?.[s];return`<span class="c13-chip ${ready?'c13-ok':''} ${ready&&now-ui.ready[s]<900?'c13-readied':''}"><b>${esc(nameOf(s))}</b><i>${ready?'已排好':'排牌中…'}</i></span>`}).join('')}
function put(id,html){const e=$(id);if(e._h!==html){e._h=html;e.innerHTML=html}}
// One card size on both screens (2026-12-05, proto/m0c13): 64×89.6, so the full face (mode 0: small corner index, pips) can show.
// Stacked cards are full faces too (user 2026-12-05: like real cards in a pile, you see as much as shows); mode 4 is not used.
const CW=64,CH=89.6,px=v=>Math.round(v*10)/10+'px',box=(x,y,w,h)=>`left:${px(x)};top:${px(y)};width:${px(w)};height:${px(h)}`,fm=()=>0;
let edgeK='',edgeV=40;
// the --edge variable in logical px (cached per window size)
function edgePx(el){const k=RW+'x'+RH;if(edgeK!==k){edgeK=k;edgeV=40;try{const p=document.createElement('i');p.style.cssText='position:absolute;visibility:hidden;width:var(--edge);height:0';el.appendChild(p);edgeV=p.offsetWidth||40;p.remove()}catch{}}return edgeV}
// Arranging (做法 A): three rows stacked on the left (labels 46 wide), the hand in the middle column, the ladder 96 wide on the right,
// the buttons 44 high 20 from the bottom. Taller screens keep the sizes and centre the rows; narrow ones put the hand on three lines.
function arrGeo(el){
 const W=RW,H=RH,E=edgePx(el),BOT=H-20,barY=BOT-44,y0=58+Math.max(0,Math.round((H-395)/2));
 const st=W>=800?40:36,rw=CW+4*st,lw=46,ry=[0,1,2].map(i=>y0+i*(CH+6)),ladW=96,ladX=W-E-ladW,rung=Math.max(20,Math.min(26,(barY-8-y0-24)/9));
 const pX=E+lw+4+rw+16,pW=ladX-14-pX;return{W,H,E,BOT,barY,y0,st,rw,lw,ry,ladX,ladW,rung,pX,pW};
}
function poolLines(hand,g){
 const n=hand.length,per=l=>Math.ceil(n/l),stp=l=>per(l)<2?0:Math.min(CW+4,(g.pW-CW)/(per(l)-1));let L=n>7?2:1;if(L===2&&stp(2)<32)L=3;
 const k=per(L)||1,lines=[];for(let i=0;i<n;i+=k)lines.push(hand.slice(i,i+k));
 const gap=L===3?Math.min(CH+8,(g.barY-8-16-8-g.y0-CH)/2):CH+8,sy=L===3?g.y0+2*gap+CH+8:g.y0+2*(CH+8)+8;
 return{lines,gap,sy,st:l=>l.length<2?0:Math.min(CW+4,(g.pW-CW)/(l.length-1))};
}
function renderC13(){
 const el=mount(),on=G.game==='c13'&&(G.st==='play'||G.st==='over');el.hidden=!on;if(!on)return;
 show('table',false);show('result',false);resetEditor();const me=mySeat();
 $('c13-round').textContent=`第 ${Math.min(G.hand+1,cfg().r)}／${cfg().r} 局 · 底 ${cfg().b}`;
 put('c13-players',players());$('c13-auto-toggle').textContent=myAuto?'取消託管':'託管';
 el.style.setProperty('--c13-ww',(RW>=820?100:84)+'px');
 const open=G.ph==='end'||G.st==='over',arr=!open&&me>=0,spec=!open&&me<0;el.classList.toggle('c13-arr',arr);el.classList.toggle('c13-spec',spec);$('c13-mask').hidden=!arr;$('c13-chips').hidden=!arr;if(arr)put('c13-chips',chips());$('c13-players').hidden=open||arr;$('c13-board').hidden=open||spec;$('c13-dock').hidden=open;$('c13-balance').hidden=open||arr||spec;if(!open)ui.seen=C.handKey();
 const rv=open?revealNow():null;$('c13-rv').hidden=!rv;$('c13-results').hidden=!open||!!rv;
 if(open){if(rv)renderReveal(rv);else renderResults();frameC13();return}
 const submitted=!!G.c13Ready?.[me],current=submitted?(G.c13Rows?.[me]||ui.rows):ui.rows,editable=canEdit(),full=current.flat().length===13,bad=fouls(current),legal=full&&!bad.some(Boolean);
 if(submitted){ui.waiting=null;ui.busy=false}
 const hand=submitted?[]:left();ui.combos=combosOf(hand);
 const g=arrGeo(el),order=hand.slice().sort((a,b)=>ui.bySuit?(b%4-a%4)||(b-a):b-a),pl=poolLines(order,g);
 for(const [k,v] of [['cw',CW],['px',g.pX],['pw',g.pW],['bary',g.barY],['sy',pl.sy],['lx',g.ladX],['ly',g.y0],['ladw',g.ladW],['rung',g.rung]])el.style.setProperty('--c13-'+k,px(v));
 const peek=ui.peek?.cards||[],moved=ui.moved||[];
 const cur=editable&&!full?ui.cur:-1,face=(c,m)=>`<img alt="${cardLabel(c)}" src="${cardFace(c,m)}" draggable="false">`;
 const card=(c,x,m)=>`<button class="c13-card ${ui.sel===c?'c13-selected':''} ${peek.includes(c)?'c13-peek':''} ${moved.includes(c)?'c13-moved':''}" style="left:${px(x)}" data-c13-card="${c}" aria-label="${cardLabel(c)}" aria-pressed="${ui.sel===c}" ${editable?'':'disabled'}>${face(c,m)}</button>`;
 const slot=(x,w,next)=>`<span class="c13-slot ${next?'c13-next':''}" style="left:${px(x)};width:${px(w)}"></span>`;
 // Rows: the front row three side by side 4 apart; middle and back stack at the step, the last card whole, empty slots share what is left.
 put('c13-hand',current.map((r,i)=>{const k=r.length,x0=g.lw+4;let h=`<div class="c13-row ${bad[i]?'c13-foul':''} ${i===cur?'c13-cur':''}" style="${box(g.E,g.ry[i],x0+g.rw,CH)}"><div class="c13-rl" ${editable?`data-c13-row="${i}"`:''} style="${box(0,18,g.lw,CH-36)}"><b>${rowNames[i]}</b><span${k&&k<caps[i]?' class="c13-cnt"':''}>${typeKey(r,i)}</span>${bad[i]?'<em>倒水</em>':''}</div>`;
  if(!i)for(let j=0;j<3;j++){const x=x0+j*(CW+4);h+=j<k?card(r[j],x,0):slot(x,CW,i===cur&&j===k)}
  else{r.forEach((c,j)=>h+=card(c,x0+j*g.st,fm(j,k,g.st)));if(k<5){const used=k?(k-1)*g.st+CW+4:0,rest=5-k,sw=(g.rw-used-(rest-1)*4)/rest;for(let j=0;j<rest;j++)h+=slot(x0+used+j*(sw+4),sw,i===cur&&!j)}}
  return h+'</div>'}).join('')+(editable?`<button id="c13-swap"${bad[1]?' class="c13-fix"':''} style="${box(g.E+g.lw/2-11,g.ry[2]-18,30,30)}" aria-label="中墩和尾墩整排對調"><svg viewBox="0 0 24 24" width="15" height="15"><path d="M8 4v15m0 0l-4-4m4 4l4-4M16 20V5m0 0l-4 4m4-4l4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`:''));
 // The hand: up to seven cards on one line, eight or more on two; step = (column − card) / (cards − 1), at most 68.
 put('c13-pool',hand.length?pl.lines.map((l,i)=>{const st=pl.st(l);return`<div class="c13-pl" style="${box(g.pX,g.y0+i*pl.gap,g.pW,CH)}">${l.map((c,k)=>`<button class="c13-card ${peek.includes(c)?'c13-peek':''}" style="left:${px(k*st)}" data-c13-in="${c}" aria-label="${cardLabel(c)}" ${editable?'':'disabled'}>${face(c,fm(k,l.length,st))}</button>`).join('')}</div>`}).join(''):`<div class="c13-empty" style="${box(g.pX,g.y0,g.pW,CH)}">手牌已全部放進墩</div>`);
 $('c13-sort').textContent=ui.bySuit?'依大小':'依花色';$('c13-sort').disabled=!editable||!hand.length;
 put('c13-types',ladder(current,bad,editable));
 $('c13-status').textContent=spec?'旁觀中・等大家排好':submitted?'已排好，等其他人':ui.waiting?'送出中…':ui.busy?'排牌中…':ui.notice||(!editable?'':ui.sel>=0?'點另一張對調・點手牌換上・再點一次收回':full?(legal?"排好了，按確認":bad[1]?"中墩比尾墩大・按 ⇅ 對調":"頭墩比中墩大・把大牌往後放"):`點手牌放進${rowNames[ui.cur]}・點墩名換墩`);
 $('c13-status').classList.toggle('c13-bad',!spec&&!submitted&&editable&&full&&!legal&&!ui.notice&&ui.sel<0);$('c13-balance').textContent=`餘額 ${money(G.bk?.[meId()]??W.bal)}`;
 $('c13-submit').disabled=!editable||!legal;$('c13-submit').hidden=submitted||spec;$('c13-clear').disabled=!editable;$('c13-suggest').disabled=!editable;frameC13();
}
function sendDraft(){if(!ui.waiting)return;ui.retryAt=Date.now()+800;if(!pending)doAct({t:'set',gid:G.gid,hand:G.hand,rows:ui.waiting.map(r=>r.slice())})}
// Drag one card onto another to swap them (a tap on two cards does the same). Pointer deltas are turned into table pixels.
function onDown(e){
 const t=e.target.closest?.('[data-c13-type]'),card=e.target.closest?.('[data-c13-card]');if(!canEdit()||e.button>0)return;
 if(t){ui.peek=pickCombo(+t.dataset.c13Type);renderC13();return}   // hold: see which cards before they move
 if(card)ui.drag={id:e.pointerId,c:+card.dataset.c13Card,x:e.clientX,y:e.clientY,on:false}}
function onMove(e){
 const d=ui.drag;if(!d||e.pointerId!==d.id)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.on&&Math.hypot(dx,dy)<10)return;
 const el=$('c13-hand').querySelector?.(`[data-c13-card="${d.c}"]`);if(!el){ui.drag=null;return}
 if(!d.on){d.on=true;ui.sel=-1;el.classList.add('c13-drag')}
 const z=typeof UIZ==='number'?UIZ:1,turned=typeof rot!=='undefined'&&rot;el.style.transform=`translate(${(turned?dy:dx)/z}px,${(turned?-dx:dy)/z}px) scale(1.06)`}
function onUp(e){
 if(ui.peek){ui.peek=null;setTimeout(renderC13,0)}
 const d=ui.drag;if(!d||e.pointerId!==d.id)return;ui.drag=null;if(!d.on)return;ui.dragAt=Date.now();
 const el=$('c13-hand').querySelector?.(`[data-c13-card="${d.c}"]`);if(el){el.classList.remove('c13-drag');el.style.transform=''}
 const to=e.type==='pointerup'&&document.elementFromPoint?.(e.clientX,e.clientY)?.closest?.('[data-c13-card]');if(to&&canEdit())swapCards(d.c,+to.dataset.c13Card);renderC13()}
async function onClick(e){
 const b=e.target.closest('button'),card=e.target.closest('[data-c13-card]'),kind=e.target.closest('[data-c13-type]'),inh=e.target.closest('[data-c13-in]'),rowL=e.target.closest('[data-c13-row]');
 if(b?.id==='c13-settings'){$('cfgBtn').click();return}
 if(b?.id==='c13-auto-toggle'){$('auto').click();return}
 if(revealNow()){ui.rvTapped=1;const h=$('c13-rv-hint');if(h)h.hidden=true;revealSkip();renderC13();return}   // tap anywhere: on to the next part, this screen only
 if(b?.hasAttribute('data-c13-next')){doAct({t:'next'});renderC13();return}
 if(b?.hasAttribute('data-c13-leave')){leaveRoom();return}
 if(b?.hasAttribute('data-c13-profile')){openProf(chr(+b.dataset.c13Profile));return}
 if(!canEdit()||Date.now()-(ui.dragAt||0)<350)return;ui.moved=null;
 if(card){const c=+card.dataset.c13Card;if(ui.sel<0)ui.sel=c;else if(ui.sel===c){unplace(c);ui.sel=-1}else swapCards(ui.sel,c);ui.notice='';renderC13();return}   // tap once: lift; again: back to hand; another: swap
 if(inh){const c=+inh.dataset.c13In,w=ui.sel>=0&&where(ui.sel);if(w){ui.rows[w[0]][w[1]]=c;ui.moved=[c];ui.last=null;ui.sel=-1}else placeCard(c);ui.notice='';renderC13();return}   // a lifted card in a row is replaced by the hand card
 if(b?.id==='c13-swap'){swapRows();renderC13();return}
 if(rowL){ui.cur=+rowL.dataset.c13Row;ui.sel=-1;ui.notice='';renderC13();return}
 if(b?.id==='c13-sort'){ui.bySuit=!ui.bySuit;renderC13();return}
 if(kind){const p=pickCombo(+kind.dataset.c13Type);if(p){applyCombo(p);ui.notice=''}else ui.notice='放不下了，先收回幾張';renderC13();return}
 if(b?.id==='c13-swap'){swapRows();renderC13();return}
 if(b?.id==='c13-clear'){ui.rows=[[],[],[]];ui.cur=2;ui.sel=-1;ui.last=null;ui.notice='';renderC13();return}
 if(b?.id==='c13-submit'&&validLayout(ui.rows)){ui.waiting=ui.rows.map(r=>r.slice());sendDraft();renderC13();return}
 if(b?.id==='c13-suggest'){
  const key=ui.key,job=++ui.job;ui.busy=true;ui.sel=-1;renderC13();try{const rows=await suggest(G.c13Hands[mySeat()].slice(),profileFor({pat:1,risk:1,agg:1,whim:0}));if(ui.key!==key||ui.job!==job)return;ui.rows=rows;ui.cur=2;ui.last=null;ui.notice=''}catch{ui.notice='暫時無法自動排牌'}finally{if(ui.key===key&&ui.job===job){ui.busy=false;renderC13()}}
 }
}
// Local reveal position. The host timestamp is used when this client has it; guests count from the moment
// they saw the hand open (redact does not forward c13RevealAt, and clocks differ between devices).
// A tab that never saw this hand being arranged (reload, late join) goes straight to the table.
function revealNow(){
 if(G.st!=='play'||G.ph!=='end'||!G.res)return null;const key=C.handKey();
 if(ui.rvKey!==key){ui.rvKey=key;ui.rvAt=ui.seen===key?Date.now():0;ui.rvPlan=revealPlan(G.res,mySeat());ui.rvStep=-1;ui.rvSkip=0}
 if(ui.rvDone===key)return null;
 const e=Math.max(0,Date.now()-(G.c13RevealAt??ui.rvAt))+(ui.rvSkip||0);
 if(quick()||calm()||e>=ui.rvPlan.len){ui.rvDone=key;return null}
 let i=0;while(i+1<ui.rvPlan.steps.length&&ui.rvPlan.steps[i+1].t<=e)i++;
 return{i,step:ui.rvPlan.steps[i]};
}
// A tap moves this screen on to the next part (next row, then the shots, then the table); the host clock is untouched.
function revealSkip(){
 const p=ui.rvPlan,e=Math.max(0,Date.now()-(G.c13RevealAt??ui.rvAt))+(ui.rvSkip||0),first=f=>p.steps.find(f)?.t;
 const next=first(x=>x.seg&&x.t>e);
 if(next===undefined)ui.rvDone=C.handKey();else ui.rvSkip=(ui.rvSkip||0)+next-e}
// Reveal geometry (proto/m0c13): the row being compared is 64px for all four (five cards 34 apart, 40 on 844+; three side by side).
// Top seat: window left of the cards, lights left of the window, types right. Side seats: window at the edge, lights under it,
// types under the cards. Mine: centred on the bottom, label left, the other two rows as 26px cards right, my window bottom left.
function rvGeo(el){
 const W=RW,H=RH,E=edgePx(el),cx=W/2,BOT=H-20,st5=W>=800?40:34,rw=CW+4*st5,oy=Math.max(0,(H-395)/2),TY=58+oy/2,SY=TY+CH+10+oy/2,sx=E+72+10;
 return{W,H,E,cx,BOT,st5,rw,st3:(rw-CW)/2,TY,SY,MY:BOT-CH,tx:cx-rw/2,lx:sx,rx:W-sx-rw,midW:W-2*(sx+rw)-8};
}
function renderReveal(rv){
 const el=$('c13-rv'),key=C.handKey(),me=mySeat(),pov=Math.max(0,me),res=G.res,st=rv.step,who=s=>s===me?'你':esc(nameOf(s)),g=rvGeo(el);
 const rel=s=>(s-pov+4)%4,seatCls=s=>{const r=rel(s);return`c13-rv-seat c13-rv-pos${r}${r===2?' c13-rv-top c13-rv-opp':r===3?' c13-rv-side c13-rv-L c13-rv-opp':r===1?' c13-rv-side c13-rv-R c13-rv-opp':' c13-rv-mine'}`};
 const sight='<svg class="c13-rv-sight" viewBox="0 0 92 92" aria-hidden="true"><g fill="none" stroke="#ff8ad8" stroke-width="2.4"><circle cx="46" cy="46" r="36"/><circle cx="46" cy="46" r="4" fill="#fff6fc"/><path d="M46 2v20M46 70v20M2 46h20M70 46h20"/></g></svg>';
 const bkey=key+':'+RW+'x'+RH;
 if(el.dataset.key!==bkey){
  el.dataset.key=bkey;ui.rvStep=-1;el.style.setProperty('--c13-rw',px(g.rw));el.style.setProperty('--c13-midw',px(g.midW));
  for(const x of ui.rvPlan.steps)if(x.k==='big')c13Decode(evaluate(G.c13Rows[x.s][x.row])[0]);   // decode the calls this hand needs before they play
  // Head-to-head lights (頭 中 尾, from my side) only for a seated player; 你對她 says whose result they are.
  const h2h=s=>me>=0?`<span class="c13-rv-h2h" id="c13-rv-h2h${s}"><span class="c13-rv-hk">你對她</span><i>頭</i><i>中</i><i>尾</i></span>`:'';
  const seat=s=>{const r=rel(s);let wb='',rb;
   if(r===2){wb=box(g.tx-12-66-8-40,g.TY,114,90);rb=box(g.tx,g.TY,g.rw+12+100,CH)}
   else if(r){const L=r===3;wb=box(L?g.E:g.W-g.E-72,g.SY-6,72,128);rb=box(L?g.lx:g.rx,g.SY,g.rw,Math.min(CH+36,g.MY-4-g.SY))}
   else rb=box(g.tx,g.MY,g.rw,CH);
   return`<div class="${seatCls(s)}" id="c13-rv-seat${s}">${r?`<div class="c13-rv-who" style="${wb}"><span class="c13-rv-wb" id="c13-rv-win${s}">${portrait(s)}${me>=0?`${sight}<em class="c13-rv-tag c13-rv-tag-a">你瞄準她</em><em class="c13-rv-tag c13-rv-tag-d">她在瞄你</em>`:''}<b>${esc(nameOf(s))}</b>${validLayout(G.c13Rows[s])?'':'<em class="c13-rv-foul">倒水</em>'}</span>${h2h(s)}</div>`:''}<div class="c13-rv-rows" id="c13-rv-rows${s}" style="${rb}"></div></div>`};
  el.innerHTML=`${ids.map(seat).join('')}<div class="c13-rv-mid" style="${box(0,g.SY,g.W,g.MY-8-g.SY)}"><div id="c13-rv-banner"></div><footer><span id="c13-rv-hint"${ui.rvTapped?' hidden':''}>點一下跳到下一段</span></footer></div><div class="c13-rv-me${me<0?' c13-rv-pov':''}" id="c13-rv-win${pov}" style="${box(g.E,g.BOT-84,72,84)}">${portrait(pov)}${me>=0?'<em class="c13-rv-tag c13-rv-tag-d">小心被打槍</em>':''}<b>${esc(nameOf(pov))}</b>${validLayout(G.c13Rows[pov])?'':'<em class="c13-rv-foul">倒水</em>'}</div>`;
 }
 if(ui.rvStep===rv.i)return;ui.rvStep=rv.i;
 const best=row=>Math.max(...ids.map(s=>pts(s,row))),cur=st.row??3,pts=(s,row)=>res.duels.reduce((n,d)=>n+(d.a===s?d.d[row]:d.b===s?-d.d[row]:0),0);
 const past=ui.rvPlan.steps.slice(0,rv.i+1),hit=s=>past.some(x=>x.k==='shot'?x.to===s:x.k==='hr'&&x.s!==s);
 const compared=row=>past.some(x=>x.k==='cmp'&&x.row===row),warned=past.some(x=>x.k==='warn'),settled=o=>compared(2)||past.some(x=>x.lit===o);
 const cut=st.k==='shot'||st.k==='hr';   // while a shot plays, the earlier aim/danger marks step aside
 const stake=o=>!cut&&warned&&!settled(o)?stakeOf(res,me,o):'';
 // Back row: a seat is face up once its own flip (or slow flip) has started.
 const opened=(s,row)=>row<cur||(row===cur&&(st.k==='cmp'||past.some(x=>x.row===row&&(x.k==='flip'||x.k==='slow')&&(x.all||x.s===s))));
 if(ui.rvSfx!==key+':'+rv.i){ui.rvSfx=key+':'+rv.i;const n0=me>=0&&st.k==='cmp'?pts(me,st.row):0,snd=k=>{try{if(typeof sfx==='function')sfx(k)}catch{}},later=(k,ms)=>setTimeout(()=>{if(ui.rvSfx===key+':'+rv.i)snd(k)},ms);
  if(st.k==='slow')for(let j=0;j<5;j++)later('clack',j*RV.card+(j===4?RV.card*.8:0));
  else if(st.k==='sus'){snd('beat');later('beat',800)}
  else if(st.k==='warn'){const a=ids.filter(o=>stakeOf(res,me,o)==='aim').length;snd(a?'lock':'alarm');if(a&&ids.some(o=>stakeOf(res,me,o)==='danger'))later('alarm',400)}
  else if(st.k==='big'){snd('pon');c13Voice(evaluate(G.c13Rows[st.s][st.row])[0])}
  else snd(st.k==='flip'?'clack':st.k==='shot'?(st.to===me?'kan':'pon'):st.k==='hr'?'win':st.k==='miss'?'drawgame':st.k==='dodge'?'other':n0>0?'other':n0<0?'lose':'turn')}
 // The row on show stays the back row once all three are compared (shots, home run).
 const lay=Math.min(cur,2),others=[0,1,2].filter(x=>x!==lay);
 for(const s of ids){
  const slow=st.k==='slow'&&st.s===s,rows=G.c13Rows[s]||[[],[],[]],mine=s===pov,face=mine&&me>=0;
  const tk=(row,cls='c13-rv-type')=>`<span class="${cls}${bigHand(rows[row],row)&&res.valid?.[s]!==false?' c13-rv-bigt':''}">${typeKey(rows[row],row)}</span>`;
  let html=rows.map((r,row)=>{
   const up=opened(s,row),now=!slow&&st.k==='flip'&&st.row===row&&(st.all||st.s===s),done=row<cur||(row===cur&&(st.k==='cmp'||st.k==='warn')),big=row===lay,sl=slow&&row===2;
   // Frame on a compared row: the best hand of the row glows pink (any seat); green / red only on my own row. Opponents' result is in the 你對她 lights.
   const n=pts(s,row),frame=done&&big&&n?(n>0&&n===best(row)?'c13-rv-w':!mine?'':n>0?'c13-rv-fw':'c13-rv-fl'):'';
   const cls=`c13-rv-row ${up?'c13-rv-up':'c13-rv-wait'} ${now?'c13-rv-now':''} ${sl?'c13-rv-slow':''} ${big?'c13-rv-cur':''} ${frame}`;
   if(big){const step=r.length===3?g.st3:g.st5;
    return`<div class="${cls}"><div class="c13-rv-cards">${r.map((c,j)=>`<span class="c13-rv-card" style="left:${px(j*step)};--j:${j}${sl?`;--d:${j*RV.card+(j===r.length-1?RV.card*.8:0)}ms`:''}">${up?`<img src="${cardFace(c,fm(j,r.length,step))}" alt="${cardLabel(c)}">`:''}</span>`).join('')}</div>${up?`<div class="c13-rv-lab c13-rv-cl"><b><small>${rowNames[row]}</small>${sl?tk(row).replace('<span class="','<span style="--late:'+((r.length-1)*RV.card+RV.card*.8+250)+'ms" class="c13-rv-late '):tk(row)}</b></div>`:''}</div>`}
   // Not on show: hidden for the others (their types are listed beside the big row); mine as 26px cards right of my big row.
   const shown=up||face,oi=others.indexOf(row);
   return`<div class="${cls}"${mine?` style="left:${px(g.rw+14)};top:${px(CH-36.4-(1-oi)*42)}"`:''}>${mine?`<span class="c13-rv-ml">${rowNames[row][0]}</span>`:''}<div class="c13-rv-cards" style="width:${px((r.length-1)*28+26)}">${r.map((c,j)=>`<span class="c13-rv-card${shown?' c13-rv-fc':''}" style="left:${px(j*28)};--j:${j}">${shown?`<img src="${cardFace(c,1)}" alt="${cardLabel(c)}">`:''}</span>`).join('')}</div>${mine&&shown?`<span class="c13-rv-lab c13-rv-mlab">${up?tk(row):tk(row,'c13-rv-mty')}</span>`:''}</div>`;
  }).join('');
  if(!mine){const o=others.filter(x=>opened(s,x));if(o.length)html+=`<div class="c13-rv-oth">${o.map(x=>`<div class="c13-rv-lab c13-rv-ol"><small>${rowNames[x][0]}</small>${tk(x)}</div>`).join('')}</div>`}
  $('c13-rv-rows'+s).innerHTML=html;
  const role=st.k==='flip'||st.k==='big'?(st.all||st.s===s?'c13-rv-on':''):st.k==='sus'||st.k==='slow'?(st.s===s?'c13-rv-spot':''):st.k==='shot'?(st.s===s?'c13-rv-shooter':st.to===s?'c13-rv-hit':''):st.k==='hr'?(st.s===s?'c13-rv-shooter':'c13-rv-hit'):'';
  const sk=s===me?'':stake(s);
  $('c13-rv-seat'+s).className=seatCls(s)+' '+role+(sk?' c13-rv-'+sk:'');
  el.classList?.toggle('c13-rv-fx',st.k==='shot'||st.k==='hr'||st.k==='big');   // the cut-in owns the middle: opponents' rows step aside
  // Seats that have been shot so far swap their window to the dejected pose (no dimming, no extra art).
  const w=$('c13-rv-win'+s),pose=hit(s)?'X':'n';if(w&&w.dataset.pose!==pose){w.dataset.pose=pose;const o=w.querySelector('.c13-window');if(o)o.outerHTML=portrait(s,pose);else w.innerHTML=portrait(s,pose);w.classList?.toggle('c13-rv-down',pose==='X')}
  // Head-to-head lights: row by row; the back-row light of a seat comes on when that seat is settled.
  const hh=$('c13-rv-h2h'+s);if(hh){const dots=hh.querySelectorAll?.('i')||[];[0,1,2].forEach(row=>{const v=vsMe(res,me,s,row),on=row<2?compared(row):settled(s),c=on?(v>0?'c13-rv-hw':v<0?'c13-rv-hl':'c13-rv-ht'):'';if(dots[row]&&dots[row].className!==c)dots[row].className=c})}
 }
 // My window: red while someone still has me in her sights.
 const mw=$('c13-rv-win'+pov);if(mw&&me>=0)mw.classList?.toggle('c13-rv-danger',ids.some(o=>stake(o)==='danger'));
 const art=(s,k,cls)=>{const a=window.AVATARS?.[chr(s)]||{};return a[k]?`<img class="c13-rv-art ${cls}" src="${a[k]}" alt="">`:''};
 const step=(b,sub,cls='')=>`<div class="c13-rv-step ${cls}"><b>${b}</b><span>${sub}</span></div>`,names=l=>l.map(o=>esc(nameOf(o))).join('、');
 const aimL=ids.filter(o=>stakeOf(res,me,o)==='aim'),dgL=ids.filter(o=>stakeOf(res,me,o)==='danger');
 const tk=(s,row)=>typeKey(G.c13Rows[s]?.[row],row);
 $('c13-rv-banner').innerHTML=st.k==='flip'?`<div class="c13-rv-step c13-rv-say"><span>${rowNames[st.row]}・${who(st.s)}</span><b>${tk(st.s,st.row)}</b></div>`
  :st.k==='big'?`<div class="c13-rv-shot c13-rv-big">${art(st.s,'p','c13-rv-a')}<b>${type(G.c13Rows[st.s][st.row])}</b><span>${who(st.s)} ${rowNames[st.row]}${st.row?'':'・衝三'}</span></div>`
  :st.k==='warn'?step('槍口對準了',[aimL.length?`<em class="c13-rv-ea">你瞄準 ${names(aimL)}</em>`:'',dgL.length?`<em class="c13-rv-ed">${names(dgL)} 瞄準你</em>`:''].join(''),aimL.length?'c13-rv-pk':'c13-rv-rd')
  :st.k==='sus'||st.k==='slow'?(st.st==='aim'?step(`${esc(nameOf(st.s))}……`,'你贏這墩就打槍她','c13-rv-pk'):step(`${esc(nameOf(st.s))}……`,'她贏這墩就打槍你','c13-rv-rd'))
  :st.k==='miss'?step('被她逃了',`${esc(nameOf(st.s))} 尾墩 ${type(G.c13Rows[st.s][2])}`)
  :st.k==='dodge'?step('閃過！',`你的${type(G.c13Rows[me][2])}擋下來了`,'c13-rv-pk')
  :st.k==='cmp'?`<div class="c13-rv-step c13-rv-cmp"><b>${rowNames[st.row]}比牌</b></div>`
  :st.k==='shot'?`<div class="c13-rv-shot ${st.to===me?'c13-rv-shot-me':''}">${art(st.s,'p','c13-rv-a')}<b>${st.to===me?'被打槍！':'打槍！'}</b><span>${who(st.s)} <u>▶</u> ${who(st.to)} <i>×${st.m}</i></span></div>`
  :`<div class="c13-rv-shot c13-rv-hr">${art(st.s,'W','c13-rv-a')}<b>全壘打！</b><span>${who(st.s)} 通殺三家 <i>×4</i></span></div>`;
}
function renderResults(){
 const el=$('c13-results'),key=G.gid+':'+G.hand+':'+G.st+':'+(G.rdy||[]).join('');if(el.dataset.key===key)return;el.dataset.key=key;
 const me=mySeat(),res=G.res,over=G.st==='over',players=ids.slice().sort((a,b)=>G.score[b]-G.score[a]);
 el.classList.toggle('c13-match-over',over);
 const title=over?'今晚的勝負':res?.homeruns?.[me]?'全壘打！':res?.shots?.[me]?'打槍得分！':'三墩見真章';
 const ready=R&&humans().length>1?`<span class="c13-ready">${humans().filter(s=>G.rdy?.[s]).length}／${humans().length} 人準備</span>`:'';
 const head=`<header class="c13-result-head"><div><small>${over?`整場結束 · 共 ${cfg().r} 局`:`第 ${G.hand+1} 局開牌`}</small><h2>${title}</h2></div><div><span class="c13-hbal">你的餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i></span>${ready}<button data-c13-next class="c13-primary" ${R&&G.rdy?.[me]?'disabled':''}>${R&&G.rdy?.[me]?'已準備':over?'再來一場':'下一局'}<span id="c13-next-clock"></span></button><button data-c13-leave>離開</button></div></header>`;
 const person=(s,note)=>`<button class="c13-result-person" data-c13-profile="${s}">${portrait(s)}<b>${esc(nameOf(s))}</b><small>${note}</small></button>`;
 let body;
 if(over){
  // Match totals have no delayed card reveal: fast simulated matches and restored tabs render completely.
  body=`<div class="c13-result-grid c13-labels"><span>名次</span><span>牌搭子</span><span>本場表現</span><span>本場輸贏</span></div>`+players.map(s=>{
   const rank=players.findIndex(p=>G.score[p]===G.score[s])+1,st=G.stat?.[s]||[0,0,0];
   return `<div class="c13-result-grid ${s===me?'c13-me':''}"><span class="c13-rank">${rank}</span>${person(s,G.rdy?.[s]?'已準備':s===me?'你':'牌搭子')}<div class="c13-match-stats">贏 ${st[0]} 局 · 打槍 ${st[1]} 次<small>全壘打 ${st[2]} 次</small></div><strong class="${G.score[s]<0?'c13-negative':''}">${sgn(G.score[s])}</strong></div>`;
  }).join('');
 }else{
  // Win/lose tags (walkthrough C1: a bare 勝 under her cards read as her win). Seated, the tag is my result against her and
  // says so (贏她／輸她／平手), the same reading as the reveal's head-to-head lights on her seat; my own row is tagged only
  // when the row went one way against all three (全贏／全輸). A spectator has no side: each row shows that seat's own net (勝／負).
  const net=(s,i)=>res.duels.reduce((n,d)=>n+(d.a===s?d.d[i]:d.b===s?-d.d[i]:0),0),tag=(v,w,l,t)=>`<i class="c13-wl c13-wl-${v>0?'w':v<0?'l':'t'}">${v>0?w:v<0?l:t}</i>`;
  const wl=(s,i)=>{if(me<0){const n=net(s,i);return n?tag(n,'勝','負'):''}
   if(s===me){const v=ids.filter(o=>o!==me).map(o=>vsMe(res,me,o,i)),w=v.filter(x=>x>0).length,l=v.filter(x=>x<0).length,t=3-w-l,txt=`${w}勝${l}負${t?t+'和':''}`;return tag(w-l,txt,txt,txt)}
   return tag(vsMe(res,me,s,i),'贏她','輸她','平手')};
  body=`<div class="c13-result-grid c13-labels"><span>牌搭子</span><span>頭墩</span><span>中墩</span><span>尾墩</span><span>本局</span></div>`+ids.map(s=>{
   const duel=s===me?null:res.duels.find(x=>x.a===Math.min(s,me)&&x.b===Math.max(s,me));
   const note=G.rdy?.[s]?'已準備':!validLayout(G.c13Rows[s])?'倒水':res.homeruns[s]?'全壘打 <i class="c13-mx">×4</i>':duel?.shot>=0?(duel.shot===me?`你打槍她 <i class="c13-mx">×${duel.multiplier}</i>`:`<span class="c13-shotme">她打槍你 <i class="c13-mx">×${duel.multiplier}</i></span>`):res.shots[s]?`打槍 ${res.shots[s]} 家`:'';
   return `<div class="c13-result-grid ${s===me?'c13-me':''}">${person(s,note)}${G.c13Rows[s].map((r,i)=>{
    return `<div class="c13-reveal" style="--c13-delay:${i*160}ms"><div class="c13-result-cards">${r.map(c=>`<img src="${cardFace(c,1)}" alt="${cardLabel(c)}">`).join('')}</div><small>${wl(s,i)}${bigHand(r,i)&&validLayout(G.c13Rows[s])?`<span class="c13-bigt">${type(r)}</span>`:type(r)}</small></div>`;
   }).join('')}<strong class="${res.d[s]<0?'c13-negative':''}">${sgn(res.d[s])}</strong></div>`;
  }).join('');
 }
 el.innerHTML=head+body;
}

function frameC13(){
 const el=$('c13-game');if(!el||el.hidden)return;
 if(G.st==='play'&&G.ph==='end'){const rv=revealNow();if(rv)renderReveal(rv);else if(!$('c13-rv').hidden)renderC13()}
 const clockEl=$('c13-clock');if(clockEl){clockEl.hidden=G.ph!=='arrange';const left=G.ph==='arrange'?Math.max(0,Math.ceil((G.c13Deadline-Date.now())/1000)):0;const txt=G.ph==='arrange'?`${G.pz?'暫停 ':''}${left}秒`:'';if(clockEl.textContent!==txt){clockEl.textContent=txt;const hot=left<=10&&!G.pz;clockEl.classList.toggle('c13-hot',hot);if(hot&&clockEl.animate&&!calm())clockEl.animate([{transform:'scale(1.2)'},{transform:'scale(1)'}],{duration:260,easing:'ease-out'})}}
 if(G.ph==='arrange'&&ui.ready.some(t=>t&&Date.now()-t>=900&&Date.now()-t<1200)){put('c13-players',players());if(!$('c13-chips').hidden)put('c13-chips',chips())}
 const me=mySeat();if(G.st==='play'&&G.ph==='arrange'&&!G.pz&&me>=0&&!G.c13Ready?.[me]&&!ui.waiting&&!myAuto&&!AUTO&&G.c13Hands?.[me]?.[0]>=0&&Date.now()>=G.c13Deadline-400){fillRest();ui.waiting=ui.rows.map(r=>r.slice());sendDraft();renderC13();return}   // time is up: what is on screen goes in
 if(ui.waiting&&G.ph==='arrange'&&!G.pz&&Date.now()>=ui.retryAt&&!G.c13Ready?.[me])sendDraft();
 const next=$('c13-next-clock');if(next)next.textContent=G.st!=='over'&&(R||myAuto)?` ${Math.max(0,Math.ceil((G.c13NextAt-Date.now())/1000))}`:'';
}
