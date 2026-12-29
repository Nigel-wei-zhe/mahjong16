import {H,cands,options,botHint,botGuess,profileFor,LOCKS,BUDGET,same,speaker,startLock,sayHint,askHelp,autoHelp,setGuess,allGuessed,reveal,redact as privateView,validPair} from './engine.mjs';
const VIMG={};for(const k of['closed','open','alarm']){VIMG[k]=new URL(`./img/vault_${k}.webp`,import.meta.url).href;new Image().src=VIMG[k]}
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);document.head.appendChild(css);
const B=GAMES.safe,ids=[0,1,2,3];
// a cooperative game: no grades, so no GAME_AI.safe (room page and profile then show no letter). TRAIT only shapes how each teammate hints.
const ai=TRAIT.map(profileFor);
// room rules: s = seconds to say a hint. No money at this table (the user's call, 2026-12-29): b = 0 only because the shell wants the field.
function rules(c){const p=(k,list,d)=>list.includes(+c?.[k])?+c[k]:d;return{b:0,s:p('s',[20,30,45],30)}}
const GUESS=45,FREEZE=5000;
// the reveal on screen: four answers one by one (0.75 s apart), then the title; the result stays 6 s
const ROW0=300,ROWD=750,REVT=3450,REV=3600,PAUSE=6000;
// every seated person turned 託管 on herself (practice: me on 託管). Someone who dropped out does not count: normal pace for her
function fastAll(){if(G.st!=='play'||!G.seats)return false;if(AUTO)return true;
 for(const id of G.seats){if(!id)continue;if(!R||id===myPeer){if(!myAuto)return false;continue}
  const q=plist.find(x=>x.id===id);if(!q||!q.pr.au)return false}
 return true}
const LOCAL=typeof location!=='undefined'&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // test hooks only on a local test server
function quick(){return AUTO||!!G.sfFast||(typeof SPEED!=='undefined'&&SPEED<.2)}
function calm(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}
/* ---------- host ---------- */
function think(){return fastAll()?300+Math.random()*200:(900+Math.random()*1100)*SPEED}
const expired=(now=Date.now())=>now>=G.sfDeadline;   // one test for an arriving action and for the host's timeout
function hintStart(extra=0){const now=Date.now();G.sfDeadline=now+extra+cfg().s*1000;G.sfClockAt=now;G.sfBotAt=now+extra+think()}
let pzSeen=false;
// G.sfNow: the host's clock at the last state it sent; a guest counts down from what was left then, by her own clock
function clock(){G.sfNow=Date.now();if(G.ph!=='play')return;const now=Date.now();if(G.pz){pzSeen=true;G.sfClockAt=now;return}
 const key=G.sfLock+':'+G.sfPh+':'+(G.sfHints||[]).length,full=(G.sfPh==='guess'?GUESS:cfg().s)*1000,grant=()=>{G.sfDeadline=now+full;G.sfBotAt=Math.max(G.sfBotAt||0,now+600)};
 if(pzSeen){pzSeen=false;grant()}else if(now-(G.sfClockAt||now)>FREEZE&&G.sfGrant!==key){G.sfGrant=key;grant()}
 G.sfClockAt=now}
// someone seated but away, not yet on the host's 託管 list. Before a phase that needs every seat (turning the lock, the next lock's seats)
// she goes on it: seat and ledger stay hers, the computer plays for her, and the shell takes her off the list the moment she is back.
const gone=s=>{const id=G.seats?.[s];return !!(R&&id&&id!==myPeer&&!present().has(id)&&!(G.sub||[]).includes(id))};
function keepAway(){if(!R||!G.seats)return;const sub=Array.isArray(G.sub)?G.sub.slice():[];let n=0;
 for(let s=0;s<4;s++)if(gone(s)){sub.push(G.seats[s]);n++}
 if(n)G.sub=sub}
let tick0=0;const settledIn=()=>!R||!G.seats||G.seats.every((id,s)=>!gone(s));
let rig=null;
function startLockH(){startLock(G,G.sfLock);if(rig){G.sfHands=rig;rig=null}
 G.ph='play';G.rdy=[0,0,0,0];G.sfNextAt=0;G.sfGrant='';G.sfGAt=null;hintStart(quick()?0:500);bump({s:speaker(G),t:'sf:new'})}
function guessStart(){keepAway();const now=Date.now(),f=fastAll();G.sfDeadline=now+GUESS*1000;G.sfClockAt=now;
 G.sfGAt=ids.map(()=>now+(f?300+Math.random()*300:(1400+Math.random()*2600)*SPEED))}
function doHint(s,k,t){if(!sayHint(G,s,k,t))return false;autoHelp(G,isBot);if(G.sfPh==='guess')guessStart();else hintStart();bump({s,t:'sf:hint'});return true}
function botSay(s,trait){const o=botHint(G.sfHands,G.sfHints,s,G.sfBudget,8-G.sfHints.length,G.sfHelp,trait);if(o)doHint(s,o.k,o.t)}
// all four in. No settle(): wallet and ledger never move in this game
function doReveal(){if(!reveal(G))return;const r=G.sfRes;
 for(const s of ids)if(r.ok[s])G.stat[s][0]++;
 G.sfOpen=(G.sfOpen||[]).concat({o:+r.open,r:r.right,ok:r.ok.map(Number)});G.ph='end';G.rdy=[0,0,0,0];
 G.sfNextAt=Date.now()+(fastAll()?1500:quick()?700:!R&&calm()?PAUSE:REV+PAUSE);bump({s:-1,t:'sf:rev',f:+r.open})}
function doGuess(s,p){if(!setGuess(G,s,p))return false;if(allGuessed(G))doReveal();else bump({s,t:'sf:lock'});return true}
Object.assign(B,{
 cfg0:{b:0,s:30},cfgKey:'sfCfg',loadCfg(){try{return rules(JSON.parse(localStorage.getItem('sfCfg')||'null'))}catch{return rules()}},cfgFix(c){Object.assign(c,rules(c))},
 cfgPill:c=>`<span>開保險箱</span><i>·</i><b>${c.s}</b><span>秒</span>`,
 cfgSheet:()=>`<div class="opt"><span>暗示</span>${seg('s',[[20,'快手','20 秒'],[30,'標準','30 秒'],[45,'悠閒','45 秒']])}</div>`,
 // nothing to pay: anyone sits whatever her balance (the shell compares balances with this; the wallet's floor is −9,999,999), leaving costs nothing
 buyIn:()=>-1e8,escFee:()=>0,noRank:true,
 // The public presence of an old claude.ai room cannot keep the numbers private.
 newGame(){if(R&&!R.setG){G.st='lobby';flashMsg('開保險箱需要私密連線，請使用網路或 TURN 包廂。',true);bump();return}
  G.sfLock=0;G.sfOpen=[];G.stat=ids.map(()=>[0]);G.sfFast=0;startLockH()},
 // {t:'hint',gid,hn,at,hk,tg} (hk = hint key, tg = teammate or -1) / {t:'help',gid,hn} / {t:'guess',gid,hn,a,b}; hn = lock number,
 // at = hints said so far (not n v g k: the shell's). Refused unless this match, this lock, the right phase, before the deadline; a hint
 // only from the speaker with the right count and only one options() allows (so it is always true); an answer once per seat. Nothing is coerced.
 act(s,a){if(!a||a.gid!==G.gid||a.hn!==G.sfLock||G.ph!=='play'||s<0||s>3)return;
  if(a.t==='hint'){if(G.sfPh!=='hint'||s!==speaker(G)||a.at!==G.sfHints.length||expired())return;doHint(s,a.hk,a.tg);return}
  if(a.t==='help'){if(askHelp(G,s))bump({s,t:'sf:help'});return}
  if(a.t==='guess'){if(G.sfPh!=='guess'||expired())return;doGuess(s,[a.a,a.b])}},
 timers:clock,
 hostTick(){
  const before=G.sfDeadline;clock();if(before!==G.sfDeadline)bump();const now=Date.now(),f=fastAll()?1:0;if(G.sfFast!==f){G.sfFast=f;bump()}
  if(!tick0)tick0=now;
  if(G.ph==='end'){if(now>=G.sfNextAt&&(now-tick0>=6000||settledIn()))B.nextHand();return}
  if(G.ph!=='play')return;
  if(G.sfPh==='hint'){const s=speaker(G);
   if(isBot(s)){if(now>=G.sfBotAt||expired(now))botSay(s,ai[chr(s)]||{})}else if(expired(now))botSay(s,{})}   // time is up: the computer picks a line for her (it never reads her own numbers)
  else if(G.sfPh==='guess'){const ex=expired(now);
   for(const s of ids){if(G.sfGuess[s])continue;
    if(ex||(isBot(s)&&now>=(G.sfGAt?.[s]||0))){doGuess(s,botGuess(G.sfHands,G.sfHints,s));if(G.ph!=='play')return}}}},
 ended:()=>G.ph==='end',
 nextHand(){if(G.ph!=='end')return;G.sfLock++;if(G.sfLock>=LOCKS){G.st='over';G.ph='';G.rdy=[0,0,0,0];bump();return}keepAway();assignSeats();startLockH()},
 // who has to be there: the speaker while hints go round; whoever has not turned yet at the lock
 seatIdle:s=>G.ph!=='play'||(G.sfPh==='hint'?s!==speaker(G):G.sfPh==='guess'?!!G.sfGuess?.[s]:true),
 redact:privateView,
 // an answer travels as a presence action: only its sender and the host get it
 redactPresence(p,sender,recipient){if(sender===recipient||p?.a?.t!=='guess')return p;const copy={...p};delete copy.a;return copy},
 handKey:()=>(G.gid||'x')+':safe:'+G.sfLock,delta:()=>G.ph==='end'?[0,0,0,0]:null,
 histCfg:c=>[c.s],histStats:s=>[(G.sfOpen||[]).filter(x=>x.o).length,G.stat?.[s]?.[0]||0],
 histRow:e=>{const st=e.s||[];return{rule:'',stats:`開了<b>${st[0]||0}</b>道・轉對<b>${st[1]||0}</b>次`}},
 render:renderSF,frame:frameSF,
 // tests only: fix the next lock's numbers (host page, used once)
 ...(LOCAL?{testDeck(h){rig=Array.isArray(h)&&h.length===4&&h.every(validPair)?h.map(p=>p.slice()):null}}:{})
});
/* ---------- screen ---------- */
// what this tab alone knows: my notes, my pick, the 輔助 switch, effect timing. Never G.
const ui={key:'',notes:new Set(),pick:0,op:null,tg:-1,assist:(()=>{try{return localStorage.getItem('sfAssist')==='1'}catch{return false}})(),
 want:null,wantV:-1,retryAt:0,off:0,nowSeen:null,ev:-1,rvKey:'',rvAt:0,stage:-1,pend:false,autoOff:'',logN:0,logKey:'',ck:'',cv:null,sent:''};
function mount(){let el=$('sf-game');if(el)return el;el=document.createElement('div');el.id='sf-game';
 el.innerHTML=`<header class="sf-head"><div id="sf-sign"></div><div class="sf-tools gtools">${gtools('sf-auto','sf-set','<button id="sf-assist" class="gtb" hidden>輔助</button>')}</div></header>`+
  `<div id="sf-mates"></div><section id="sf-log"></section><div id="sf-bot"><div id="sf-me"></div><div id="sf-hb"></div></div><section id="sf-side"></section><div id="sf-go"></div><section id="sf-res" hidden></section><section id="sf-over" hidden></section>`;
 root.appendChild(el);el.addEventListener('click',onClick);return el}
function put(id,html){const e=$(id);if(e&&e._h!==html){e._h=html;e.innerHTML=html;return true}return false}
const who=s=>s===mySeat()?'你':esc(nameOf(s));
const pk=p=>p[0]*10+p[1],unpk=k=>[Math.floor(k/10),k%10];
const face=(s,cls='')=>{const a=window.AVATARS?.[chr(s)]?.a;return `<span class="sf-face ${cls}">${a?`<img alt="" src="${a}" draggable="false">`:''}</span>`};
const tile=(n,cls='')=>`<i class="sf-tile ${cls}">${n||'?'}</i>`;
const num=t=>t.replace(/\d+/g,'<em>$&</em>');
function hostNow(){if(!R||isHost)return Date.now();const t=G.sfNow;if(typeof t==='number'&&t!==ui.nowSeen){if(ui.nowSeen!=null)ui.off=t-Date.now();ui.nowSeen=t}return Date.now()+ui.off}
const left=()=>((G.sfDeadline||0)-hostNow())/1000;
const live=()=>G.st==='play'&&G.ph==='play'&&!G.pz;
const free=()=>!pending&&!myAuto&&!AUTO&&!(ui.want&&wanted());   // nothing of mine on its way, and I am playing myself
const canSay=()=>{const me=mySeat();return me>=0&&live()&&G.sfPh==='hint'&&speaker(G)===me&&free()};
const canGuess=()=>{const me=mySeat();return me>=0&&live()&&G.sfPh==='guess'&&!G.sfGuess?.[me]&&free()};
const canHelp=()=>{const me=mySeat();return me>=0&&live()&&G.sfPh==='hint'&&!G.sfHelpUsed?.[me]&&free()};
const revealing=()=>G.st==='play'&&G.ph==='end'&&!!G.sfRes;
// what I can still be (never from my own numbers: cands() does not read them, and a guest's copy has [0,0] there)
function myC(){const me=mySeat();if(me<0||!G.sfHands)return[];const k=B.handKey()+':'+(G.sfHints||[]).length;if(ui.ck!==k){ui.ck=k;ui.cv=cands(G.sfHands,G.sfHints||[],me)}return ui.cv}
const lockNo=()=>Math.min(G.sfLock|0,LOCKS-1)+1;
function signHTML(){const spec=mySeat()<0&&G.st==='play';
 return ginf('開保險箱',[[`<i>第</i>${lockNo()}／${LOCKS}<i>道</i>`]],1)+(spec?'<em class="sf-spec">旁觀中</em>':'')}
// small labels on a seat: 託管 (the shell's word), 求助 (she asked for a hint), 已轉好 (her answer is in)
function tags(s){const t=(autoTag(s)?'<em class="sf-au">託管</em>':'')+(G.ph==='play'&&G.sfPh==='hint'&&G.sfHelp?.[s]?'<em class="sf-ask">求助</em>':'')+(G.ph==='play'&&G.sfPh==='guess'&&G.sfGuess?.[s]?'<em class="sf-in">已轉好</em>':'');
 return t?`<span class="sf-tags">${t}</span>`:''}
// whose clock runs: the speaker's while hints go round; at the lock everyone's who has not turned yet (the same 45 s)
const ticking=s=>live()&&(G.sfPh==='hint'?speaker(G)===s:G.sfPh==='guess'&&!G.sfGuess?.[s]);
const turn=s=>live()&&G.sfPh==='hint'&&speaker(G)===s;
function matesHTML(pov){return [1,2,3].map(rel=>{const s=(pov+rel)%4,h=G.sfHands?.[s]||[0,0],pickT=canSay()&&ui.tg===s;
 return `<div class="sf-seat${turn(s)?' sf-on':''}${pickT?' sf-tg':''}" data-sf-seat="${s}">${tags(s)}${face(s)}<span class="sf-tiles">${tile(h[0])}${tile(h[1])}</span>`+
  `<div class="sf-plate"><b>${esc(nameOf(s))}</b>${ticking(s)?'<em class="sf-clock"></em>':''}</div></div>`}).join('')}
function budHTML(){const n=BUDGET[lockNo()-1]||0;return `<span class="sf-bud"><i>強暗示</i>${n?Array.from({length:n},(_,i)=>`<u class="${i<(G.sfBudget|0)?'sf-lit':''}"></u>`).join(''):'<b>0</b>'}</span>`}
function logHTML(){const L=G.sfHints||[],me=mySeat();let h=`<div class="sf-lh"><b>暗示</b>${budHTML()}</div>`;
 L.forEach((x,n)=>{if(n%4===0)h+=`<div class="sf-rd">第 ${n/4+1} 輪</div>`;
  h+=`<p class="${x.j===me?'sf-mine':''}${x.t===me&&me>=0?' sf-tome':''}${n===L.length-1?' sf-last':''}"><span class="sf-who">${who(x.j)}${x.t>=0?` → ${who(x.t)}`:''}</span><span class="sf-tx">${H[x.k].g?'我看到的 ':''}${num(H[x.k].say(x.v))}</span></p>`});
 return h}
// my notes: 45 pairs, upper triangle. A tap crosses one out; at the lock a tap picks my answer. 輔助 crosses out what the hints rule out.
function padHTML(me){const guess=G.st==='play'&&G.ph==='play'&&G.sfPh==='guess',mine=G.sfGuess?.[me],C=myC(),ok=new Set(C.map(pk)),sel=Array.isArray(mine)?pk(mine):guess?ui.pick:0;
 let h=`<div class="sf-pl"><b>${guess&&!mine?'點出你的兩個數字':'筆記'}</b>${ui.assist&&G.ph==='play'?`<span>還剩 <i>${C.length}</i> 種</span>`:''}</div><div class="sf-grid">`;
 for(let a=1;a<=9;a++)for(let b=1;b<=9;b++){if(b<a){h+='<span></span>';continue}const k=a*10+b,x=ui.notes.has(k)||(ui.assist&&!ok.has(k));
  h+=`<button data-sf-k="${k}" class="${x?'sf-x':''}${sel===k?' sf-sel':''}" aria-label="${a} 和 ${b}">${a}${b}</button>`}
 return h+'</div>'}
// my turn to speak: the composer takes the notes' place. Six lines about the six numbers I see; or a teammate, then four about her two.
function pickerHTML(me){const ops=options(G.sfHands,G.sfHints,me,99),g=ops.filter(o=>H[o.k].g),t=ops.filter(o=>o.t===ui.tg);
 const btn=o=>{const st=H[o.k].strong,sel=ui.op&&ui.op.k===o.k&&ui.op.t===o.t;return `<button class="sf-op${st?' sf-strong':''}${sel?' sf-sel':''}" data-sf-o="${o.k}:${o.t}" ${st&&G.sfBudget<=0?'disabled':''}>${num(H[o.k].say(o.v))}</button>`};
 return `<div class="sf-pick"><div class="sf-grp">我看到的六個數字</div><div class="sf-ops sf-o3">${g.map(btn).join('')}</div>`+
  `<div class="sf-grp">指名隊友</div><div class="sf-ops sf-o3">${[1,2,3].map(r=>{const s=(me+r)%4;return `<button class="sf-op sf-tb${ui.tg===s?' sf-sel':''}" data-sf-t="${s}">${esc(nameOf(s))}${G.sfHelp?.[s]?'<s>求助</s>':''}</button>`}).join('')}</div>`+
  (ui.tg>=0?`<div class="sf-ops sf-o2">${t.map(btn).join('')}</div>`:'')+'</div>'}
function goHTML(me){if(me<0||G.st!=='play'||G.ph!=='play')return'';const two=p=>`<i>${p[0]}</i><i>${p[1]}</i>`;
 if(G.sfPh==='hint')return speaker(G)===me&&canSay()?`<button id="sf-say" class="sf-primary" ${ui.op?'':'disabled'}>就說這句</button>`:'';
 if(G.sfPh==='guess'){const m=G.sfGuess?.[me];if(Array.isArray(m))return `<span class="sf-done">已轉好${two(m)}</span>`;
  const w=ui.want?.t==='guess'&&wanted()?[ui.want.a,ui.want.b]:null;if(w)return `<span class="sf-done">已轉好${two(w)}</span>`;
  return `<button id="sf-turn" class="sf-primary" ${ui.pick&&canGuess()?'':'disabled'}>轉鎖${ui.pick?two(unpk(ui.pick)):''}</button>`}
 return''}
function meHTML(me,pov){const s=me<0?pov:me,h=G.sfPh==='done'?G.sfHands?.[s]||[0,0]:[0,0];   // never my own numbers before the lock has turned (the host's page holds them)
 return `${tags(s)}${face(s)}<div class="sf-mtxt"><span class="sf-ml1"><b>${esc(nameOf(s))}</b>${ticking(s)?'<em class="sf-clock"></em>':''}</span></div><span class="sf-tiles sf-mytiles">${tile(h[0])}${tile(h[1])}</span>`}
// the reveal: four answers one by one (mine last), then the title. stage = rows shown (0–4), 5 = all of it
function stageNow(){const t=Date.now()-ui.rvAt;if(t>=REVT)return 5;let n=0;for(let i=0;i<4;i++)if(t>=ROW0+ROWD*i)n++;return n}
function resHTML(st,me,pov){const r=G.sfRes,done=st>=5,order=[1,2,3,0].map(x=>(pov+x)%4);
 const rows=order.map((s,i)=>{const g=G.sfGuess?.[s]||[0,0],ok=r.ok[s],c=ok?'sf-ok':'sf-bad',h=G.sfHands[s];
  return `<div class="sf-rv${i<st?' sf-shown':''}${s===me?' sf-rvme':''}">${face(s)}<b>${esc(nameOf(s))}${s===me?'<s>你</s>':''}</b><span class="sf-tiles">${tile(g[0],c)}${tile(g[1],c)}</span><em class="sf-wl sf-wl-${ok?'w':'l'}">${ok?'對':'錯'}</em><small>${ok?'':`其實 <i>${h[0]}</i> <i>${h[1]}</i>`}</small></div>`}).join('');
 return `<div class="sf-rl"><img class="sf-vault" alt="" src="${VIMG[done?(r.open?'open':'alarm'):'closed']}"><h2 class="${done?(r.open?'sf-w':'sf-l'):''}">${done?(r.open?'鎖開了':'警報響了'):''}</h2>`+
  (done?`<p>轉鎖前 <i>${r.sure}</i> 人已經確定，<i>${r.right}</i> 人轉對</p>${me<0?'':`<p>你當時還剩 <i>${r.left[me]}</i> 種</p>`}<small class="sf-nx" id="sf-nx"></small>`:'')+
  `</div><div class="sf-rr">${rows}</div>`}
function overHTML(me){const L=G.sfOpen||[],n=L.filter(x=>x.o).length,hum=R&&humans().length>1;
 const ready=hum?`<span class="sf-ready">${humans().filter(s=>G.rdy?.[s]).length}／${humans().length} 人準備</span>`:'';
 const rows=L.map((x,i)=>`<div class="sf-or"><span class="sf-on1">第 <i>${i+1}</i> 道</span><em class="sf-wl sf-wl-${x.o?'w':'l'}">${x.o?'開了':'警報'}</em><span class="sf-oc"><i>${x.r}</i> 人轉對</span>${me>=0?`<span class="sf-om">你${x.ok?.[me]?'對了':'錯了'}</span>`:'<span></span>'}</div>`).join('');
 return `<header class="sf-oh"><div><small>整場結束</small><h2>開了 <i>${n}</i> 道</h2></div><div>${ready}`+
  (me<0?'':`<button data-sf-next class="sf-primary" ${R&&G.rdy?.[me]?'disabled':''}>${R&&G.rdy?.[me]?'已準備':'再來一場'}</button>`)+`<button data-sf-leave>離開</button></div></header>`+
  `<div class="sf-ob">${rows}</div>`}
function renderSF(){
 const el=mount(),on=G.game==='safe'&&(G.st==='play'||G.st==='over');el.hidden=!on;if(!on)return;
 show('table',false);show('result',false);
 const key=B.handKey();if(ui.key!==key){ui.key=key;ui.notes=new Set();ui.pick=0;ui.op=null;ui.tg=-1;ui.rvKey='';ui.sent=''}
 events();
 const me=mySeat(),pov=Math.max(0,me),over=G.st==='over',rev=revealing();
 if(rev&&ui.rvKey!==key){ui.rvKey=key;ui.stage=-1;ui.rvAt=quick()||calm()?-1e9:Date.now()}
 if(!canSay()){ui.op=null;ui.tg=-1}
 if(over&&R&&myAuto&&me>=0&&ui.autoOff!==G.gid){ui.autoOff=G.gid;setTimeout(()=>{if(G.st==='over'&&myAuto)$('auto').click()},0)}   // 託管 ends with the match, so 再來一場 counts this player
 gauto('sf-auto');const ab=$('sf-assist');ab.hidden=me<0||!!myAuto||over;ab.classList.toggle('on',ui.assist);
 put('sf-sign',signHTML());
 put('sf-mates',G.sfHands?matesHTML(pov):'');
 const L=G.sfHints||[];if(put('sf-log',G.sfHands?logHTML():'')){const lk=key+':'+L.length;
  if(ui.logKey!==lk){const fresh=ui.logKey.startsWith(key+':')&&L.length;ui.logKey=lk;if(fresh&&!quick()&&!calm())try{$('sf-log').querySelector('p.sf-last')?.animate([{background:'#ff8ad840'},{background:'#ff8ad800'}],{duration:600,easing:'ease-out'})}catch{}}}
 put('sf-me',G.sfHands?meHTML(me,pov):'');$('sf-me').classList.toggle('sf-on',turn(me<0?pov:me));
 put('sf-hb',me>=0&&G.st==='play'&&G.ph==='play'&&G.sfPh==='hint'&&!G.sfHelpUsed?.[me]&&!(ui.want?.t==='help'&&wanted())?`<button id="sf-help" ${canHelp()?'':'disabled'}>我需要提示</button>`:'');
 const say=canSay();put('sf-side',me<0||!G.sfHands||over?'':say?pickerHTML(me):padHTML(me));$('sf-side').classList.toggle('sf-picking',say);
 put('sf-go',goHTML(me));
 const rs=$('sf-res');rs.hidden=!rev;if(rev){const st=stageNow(),was=ui.stage;ui.stage=st;if(put('sf-res',resHTML(st,me,pov))&&st>was&&st<5&&was>=0&&!calm())try{rs.querySelectorAll('.sf-rv')[st-1]?.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'})}catch{}}
 const ov=$('sf-over');ov.hidden=!over;if(over)put('sf-over',overHTML(me));
 el.classList.toggle('sf-cover',rev||over);
 frameSF()}
// Sounds follow the host's events (G.ev); a tab that missed some just draws the latest state.
function events(){const e=G.ev;if(!e)return;if(ui.ev<0||e.n<ui.ev){ui.ev=e.n;return}if(e.n===ui.ev)return;const skip=e.n>ui.ev+1;ui.ev=e.n;if(skip||quick())return;
 const me=mySeat(),snd=(k,t=0)=>setTimeout(()=>{try{sfx(k)}catch{}},t);
 if(e.t==='sf:new'){if(me>=0&&speaker(G)===me)snd('turn',200)}
 else if(e.t==='sf:hint'){snd('clack');if(G.sfPh==='guess')snd('turn',300);else if(me>=0&&speaker(G)===me)snd('turn',260)}
 else if(e.t==='sf:help')snd('pick');
 else if(e.t==='sf:lock')snd('lock')}
function revealSounds(a,b){if(quick()||calm()||a<0||b<=a)return;const r=G.sfRes,me=mySeat(),pov=Math.max(0,me),snd=(k,t=0)=>setTimeout(()=>{try{sfx(k)}catch{}},t);
 if(b<5){const s=([1,2,3,0].map(x=>(pov+x)%4))[b-1];snd('lock');snd(r.ok[s]?'hit':'miss',120)}
 else if(r.open)snd(me<0?'other':'win');else{snd('alarm');snd(me<0?'other':'lose',350)}}
function frameSF(){
 const el=$('sf-game');if(!el||el.hidden)return;
 if(G.pz&&G.ph==='play'&&isHost)clock();
 if(pending!==ui.pend){ui.pend=pending;renderSF();return}   // the shell drops pending after 2.5 s without telling the game: redraw the controls
 if(revealing()){const st=stageNow();if(st!==ui.stage){const was=ui.stage;revealSounds(was,st);renderSF();return}}
 const t=left(),sec=Math.max(0,Math.ceil(t)),hot=sec<=5&&!G.pz,v=G.pz?'暫停':`${Math.min(99,sec)}<small>秒</small>`;
 for(const c of el.querySelectorAll('.sf-clock'))if(c._v!==v){c._v=v;c.innerHTML=v;c.classList.toggle('sf-hot',hot)}
 // the answer picked on my notes goes in by itself in the last second (the host fills a missing one at random from what she could be)
 if(canGuess()&&ui.pick&&t<=1&&ui.sent!==ui.key){ui.sent=ui.key;const p=unpk(ui.pick);send({t:'guess',gid:G.gid,hn:G.sfLock,a:p[0],b:p[1]});renderSF();return}
 resend();
 const nx=$('sf-nx');if(nx&&G.ph==='end'){const n=Math.max(0,Math.ceil(((G.sfNextAt||0)-hostNow())/1000)),last=G.sfLock>=LOCKS-1,h=`<i>${n}</i> 秒後${last?'看總結':'下一道'}${R?'':'・點一下繼續'}`;if(nx._v!==h){nx._v=h;nx.innerHTML=h}}}
function onClick(e){
 const b=e.target.closest('button');
 if(revealing()&&(!b||b.closest('#sf-res'))){if(ui.stage<5){revealSounds(ui.stage,5);ui.rvAt=-1e9;renderSF();return}if(!R)doAct({t:'next'});return}   // tap: the whole result now; then (practice) the next lock
 if(!b){const seat=e.target.closest('.sf-seat');if(seat&&canSay()){pickT(+seat.dataset.sfSeat)}return}
 if(b.id==='sf-set'){$('cfgBtn').click();return}
 if(b.id==='sf-auto'){$('auto').click();return}
 if(b.id==='sf-assist'){ui.assist=!ui.assist;try{localStorage.setItem('sfAssist',ui.assist?'1':'0')}catch{}try{sfx('pick')}catch{}renderSF();return}
 if(b.hasAttribute('data-sf-next')){doAct({t:'next'});renderSF();return}
 if(b.hasAttribute('data-sf-leave')){leaveRoom();return}
 const me=mySeat();if(me<0||b.disabled)return;
 if(b.dataset.sfK){const k=+b.dataset.sfK;
  if(G.st==='play'&&G.ph==='play'&&G.sfPh==='guess'){if(!canGuess())return;ui.pick=ui.pick===k?0:k}
  else ui.notes.has(k)?ui.notes.delete(k):ui.notes.add(k);
  try{sfx('pick')}catch{}renderSF();return}
 if(b.dataset.sfT){if(canSay())pickT(+b.dataset.sfT);return}
 if(b.dataset.sfO){if(!canSay())return;const [k,t]=b.dataset.sfO.split(':');ui.op={k,t:+t};if(H[k]?.g)ui.tg=-1;try{sfx('pick')}catch{}renderSF();return}
 if(b.id==='sf-say'){if(canSay()&&ui.op){const o=ui.op;send({t:'hint',gid:G.gid,hn:G.sfLock,at:G.sfHints.length,hk:o.k,tg:o.t});renderSF()}return}
 if(b.id==='sf-help'){if(canHelp()){send({t:'help',gid:G.gid,hn:G.sfLock});renderSF()}return}
 if(b.id==='sf-turn'){if(canGuess()&&ui.pick){const p=unpk(ui.pick);ui.sent=ui.key;send({t:'guess',gid:G.gid,hn:G.sfLock,a:p[0],b:p[1]});renderSF()}}}
function pickT(s){if(s===mySeat())return;if(ui.tg!==s){ui.tg=s;ui.op=null}try{sfx('pick')}catch{}renderSF()}
// The shell takes a guest's action only if it carries the host's current state version, and that version moves for other reasons too (at the
// lock all four act at once; someone turns 託管 on; a pause ends): an action could be dropped without a word. What I chose is kept and sent
// again until the host's state shows it; the host takes it once (hint: the count `at`; help and answer: once per seat per lock).
function send(a){ui.want=a;ui.wantV=G.v;ui.retryAt=Date.now()+800;doAct(a)}
function wanted(){const w=ui.want,me=mySeat();if(!w||me<0||myAuto||AUTO||G.st!=='play'||G.ph!=='play'||w.gid!==G.gid||w.hn!==G.sfLock)return false;
 return w.t==='hint'?G.sfPh==='hint'&&speaker(G)===me&&G.sfHints.length===w.at:w.t==='help'?G.sfPh==='hint'&&!G.sfHelpUsed?.[me]:w.t==='guess'?G.sfPh==='guess'&&!G.sfGuess?.[me]:false}
function resend(){if(!ui.want)return;if(!wanted()){ui.want=null;renderSF();return}
 if(pending||G.pz||isHost)return;if(G.v===ui.wantV&&Date.now()<ui.retryAt)return;
 ui.wantV=G.v;ui.retryAt=Date.now()+800;doAct(ui.want)}
