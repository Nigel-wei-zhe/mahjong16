import {UP,rankOf,countHand,handKind,litOf,validBid,minCount,minRaise,bestFace,startHand,bid as bidT,call as callT,autoMove,revealOrder,redact as privateView,profileFor,decide,viewOf,newNotes,noteHand,MAXC,MINOPEN} from './engine.mjs';
import {MEASURED} from './stats.mjs';
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);document.head.appendChild(css);
const B=GAMES.liar,ids=[0,1,2,3];
const ai=TRAIT.map((t,i)=>({...profileFor(t),g:MEASURED[i].grade}));
GAME_AI.liar={name:'吹牛',ai,stat:MEASURED.map(x=>[x.callWin,x.caught]),lab:['抓對率','被抓率'],styd:{
 老狐狸:'算得精又會唬，喊什麼都面不改色，很難看穿。',愛唬:'常喊自己沒有的點數，真真假假讓你猜。',穩紮:'貼著機率喊，一次只加一，不輕易開盅。',
 愛抓:'覺得不對勁就開盅，誰喊太大都會被她抓。',猛衝:'一喊就跳好幾顆，逼你表態，很少開盅。',均衡:'看機率也看人，該抓就抓、該喊就喊。',隨性:'偶爾不照常理出牌，喊法看心情。'}};
// room rules: r = hands in a match (8 / 16), b = 底, s = seconds per turn
function rules(c){const p=(k,list,d)=>list.includes(+c?.[k])?+c[k]:d;return{r:p('r',[8,16],8),b:p('b',[20,50,100],20),s:p('s',[10,15,20],15)}}
const FREEZE=5000;
const total=()=>cfg().r;
// every seated person turned 託管 on herself (practice: me on 託管). Someone who dropped out does not count: normal pace for her (as 二十一點 M2)
function fastAll(){if(G.st!=='play'||!G.seats)return false;if(AUTO)return true;
 for(const id of G.seats){if(!id)continue;if(!R||id===myPeer){if(!myAuto)return false;continue}
  const q=plist.find(x=>x.id===id);if(!q||!q.pr.au)return false}
 return true}
const LOCAL=typeof location!=='undefined'&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // test hooks only on a local test server (review L7)
function quick(){return(typeof SPEED!=='undefined'&&SPEED>50)||AUTO||!!G.lrFast}
function calm(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}
// the opening ritual on screen: four cups shake 0.9 s, slam down (叩), my cup lifts and my five dice pop out one by one; the first turn's clock starts after it
const CER=1450,rollMs=()=>quick()||calm()?0:CER;
// the ritual's grace on the host's clock: online the guests may be watching it, whatever the host's own reduced-motion setting is (review L2)
const hostRoll=()=>quick()?0:R?CER:calm()?0:CER;
// the reveal on screen: 抓！, then the four cups one by one (the bidder last), each counted die lighting up, then the result.
// Once the result is certain the rest open fast; if it is still open before the last cup: a pause, two heartbeats, 還差 N 顆, then that cup slowly.
const CUT=800,STEP=850,LIT0=260,LITD=100,FSTEP=420,FL0=120,FLD=40,SUS=850,SLD=190,TAIL=250,PAUSE=4000;
function plan(r){const order=revealOrder(r),steps=[];let t=CUT,cum=0,goal=null;
 order.forEach((s,i)=>{const fast=cum>=r.c||cum+6*(4-i)<r.c,sus=!fast&&i===3,susAt=sus?t:-1;if(sus)t+=SUS;
  const l0=fast?FL0:LIT0,ld=fast?FLD:sus?SLD:LITD;steps.push({s,at:t,l0,ld,susAt});t+=fast?FSTEP:sus?l0+5*ld+300:STEP;
  if(!goal&&r.held){const L=litOf(G.lrDice[s],r.f,r.wild);let c=cum;L.forEach((x,j)=>{if(x&&!goal&&++c>=r.c)goal={s,j}});if(!goal&&cum+r.per[s]>=r.c)goal={s,j:-1}}
  cum+=r.per[s]});
 return{steps,goal,end:t+TAIL}}
/* ---------- host ---------- */
function think(){return (fastAll()?300+Math.random()*200:700+Math.random()*1600)*SPEED}   // 託管 for the whole table: still a short think (review L6)
const expired=(now=Date.now())=>now>=G.lrDeadline;   // one test for an arriving action and for the host's timeout
function turnStart(extra=0){const now=Date.now();G.lrDeadline=now+extra+cfg().s*1000;G.lrClockAt=now;G.lrBotAt=now+extra+think()}
let pzSeen=false;
// G.lrNow: the host's clock at the last state it sent; a guest counts the turn down from what was left then, by her own clock (review L3)
function clock(){G.lrNow=Date.now();if(G.ph!=='play')return;const now=Date.now();if(G.pz){pzSeen=true;G.lrClockAt=now;return}
 if(G.lrPh!=='bid'){G.lrClockAt=now;return}
 const key=G.lrHandNo+':'+G.lrBids.length,grant=()=>{G.lrDeadline=now+cfg().s*1000;G.lrBotAt=Math.max(G.lrBotAt||0,now+600)};
 if(pzSeen){pzSeen=false;grant()}else if(now-(G.lrClockAt||now)>FREEZE&&G.lrGrant!==key){G.lrGrant=key;grant()}
 G.lrClockAt=now}
// a computer's short line, now and then (one per seat per hand); picked at random, never from her dice. Sent as the event's f (index into LINES).
// each character's own lines: bid (a bluffer's air), call, won (caught her), lost (got caught). Never from the dice.
const LINES=[
 {bid:['親愛的，信我一次。','這個數，我很放心。'],call:['親愛的，別逞強了。','掀開吧，我想看。'],won:['說謊的人要受罰喔。','我早就看穿你了。'],lost:['被你發現了……真壞。','這次讓你得逞一回。']},
 {bid:['姊喊的，誰敢不跟！','再加！氣勢不能輸！'],call:['少來！姊不吃這套！','開！吹太大了吧！'],won:['哈！就知道你在吹！','罰酒三杯，快喝！'],lost:['嘖，算你眼尖！','好啦，姊認了！']},
 {bid:['喵～猜猜看嘛～','本喵說有就有喵～'],call:['騙小貓不行喔喵！','爪子伸出來囉～'],won:['抓到小老鼠了喵～','逃不出本喵手心～'],lost:['嗚喵，尾巴被踩到～','人家只是想玩嘛～']},
 {bid:['數字我算過了。','這份報價很合理。'],call:['數據對不上，開。','這筆帳有問題。'],won:['預測準確，結案。','假帳一查就破。'],lost:['……計算失誤。','這季先認列損失。']},
 {bid:['我從不作偽證。','就這個數，照實申報。'],call:['不許動，開盅檢查！','你涉嫌謊報，開！'],won:['人贓俱獲。','謊報屬實，帶走。'],lost:['……我行使緘默權。','這次算你破案。']},
 {bid:['妾身從不說謊呢～','信妾身，不吃虧。'],call:['狐狸面前別裝了。','讓妾身瞧瞧真心。'],won:['三百年的眼力呢。','凡人的把戲罷了～'],lost:['妾身失算了呢～','難得遇到聰明人。']},
 {bid:['主人，請相信我…','這、這是真的喔！'],call:['主人，失禮了，開！','我、我要抓了喔！'],won:['我、我猜對了耶！','主人說謊要罰喔～'],lost:['對不起主人，我錯了…','嗚，手又抖了…']},
 {bid:['音量再加大！','跟上我的節奏！'],call:['這拍不對，停！','切歌！開盅！'],won:['節拍抓得剛好！','全場為我尖叫！'],lost:['這拍掉了…','唱片刮到了啦！']}];
const lineOf=(s,k,j)=>LINES[chr(s)]?.[k]?.[j];
function quipFor(s,k){if(!isBot(s)||G.lrQuip[s]||Math.random()>.3)return undefined;G.lrQuip[s]=1;return Math.random()*2|0}
let rig=null;
function startRound(){startHand(G,G.lrStarter);if(rig){G.lrDice=rig;rig=null}const ex=hostRoll();
 G.ph='play';G.rdy=[0,0,0,0];G.lrNextAt=0;G.lrGrant='';G.lrQuip=[0,0,0,0];turnStart(ex+(quick()?0:300));bump({s:G.lrStarter,t:'lr:new'})}
function doBid(s,c,f){if(!bidT(G,s,c,f))return false;turnStart();bump({s,t:'lr:bid',f:quipFor(s,'bid')});return true}
// the call: count, one settle(d), the loser opens the next hand; stat per seat [抓對, 被抓, 喊中 (called and it held), 抓錯]
function doCall(s){if(!callT(G,s))return false;const r=G.lrRes,b=cfg().b,d=G.lrD.map(x=>x*b);
 if(d.reduce((x,y)=>x+y,0)!==0)throw Error('liar non-zero settlement');
 noteHand(G.lrOpp,G);settle(d);
 if(r.held){G.stat[r.bidder][2]++;G.stat[r.caller][3]++}else{G.stat[r.caller][0]++;G.stat[r.bidder][1]++}
 G.lrStarter=r.loser;G.ph='end';G.rdy=[0,0,0,0];
 // the reveal plays on every screen that does not skip it; online its length does not depend on the host's own settings. Practice with reduced
 // motion has no reveal to wait for (review L2); 託管 for the whole table: the result stays 1.5 s (L6)
 G.lrNextAt=Date.now()+(fastAll()?1500:quick()?700:!R&&calm()?PAUSE:plan(r).end+PAUSE);bump({s,t:'lr:call',f:quipFor(s,'call')});return true}
function botMove(s){const m=decide(viewOf(G,s,G.lrOpp),ai[chr(s)]);if(m.a==='call'?doCall(s):doBid(s,m.c,m.f))return;timeMove(s)}
function timeMove(s){const m=autoMove(G,s);m.a==='call'?doCall(s):doBid(s,m.c,m.f)}
// Review M1 (same as 二十一點 H1): someone who drops while it is not her turn does not pause the table, so she never reached G.sub, and the
// next hand's assignSeats() emptied her seat. Before seats are dealt again whoever is seated but away goes on the host's 託管 list: seat
// and ledger stay hers, the computer plays for her, and the shell takes her off the list the moment she is back (pauseCheck).
const gone=s=>{const id=G.seats?.[s];return !!(R&&id&&id!==myPeer&&!present().has(id)&&!(G.sub||[]).includes(id))};
function keepAway(){if(!R||!G.seats)return;const sub=Array.isArray(G.sub)?G.sub.slice():[];let n=0;
 for(let s=0;s<4;s++)if(gone(s)){sub.push(G.seats[s]);n++}
 if(n)G.sub=sub}
// a host page that just came back (refresh) waits a moment for the guests to reconnect before the next hand
let tick0=0;const settledIn=()=>!R||!G.seats||G.seats.every((id,s)=>!gone(s));
Object.assign(B,{
 cfg0:{r:8,b:20,s:15},cfgKey:'lrCfg',loadCfg(){try{return rules(JSON.parse(localStorage.getItem('lrCfg')||'null'))}catch{return rules()}},cfgFix(c){Object.assign(c,rules(c))},
 cfgPill:c=>`<span>吹牛</span><i>·</i><b>${c.r}</b><span>局</span><i>·</i><span>底</span><b>${c.b}</b><i>·</i><b>${c.s}</b><span>秒</span>`,
 cfgSheet:()=>`<div class="opt"><span>局數</span>${seg('r',[[8,'小酌','8 局'],[16,'續攤','16 局']])}</div><div class="opt"><span>底</span>${seg('b',[[20,'小玩','20'],[50,'中注','50'],[100,'豪賭','100']])}</div><div class="opt"><span>時間</span>${seg('s',[[10,'快手','10 秒'],[15,'標準','15 秒'],[20,'悠閒','20 秒']])}</div>`,
 buyIn:c=>c.b*30,
 // The public presence of an old claude.ai room cannot keep the dice private.
 newGame(){if(R&&!R.setG){G.st='lobby';flashMsg('吹牛需要私密連線，請使用網路或 TURN 包廂。',true);bump();return}
  G.lrHandNo=0;G.stat=ids.map(()=>[0,0,0,0]);G.lrOpp=newNotes();G.lrFast=0;G.lrStarter=0;startRound()},
 // {t:'bid',gid,hn,at,c,f} (c = how many, f = face 1–6) / {t:'call',gid,hn,at}; hn = hand number, at = bids made so far this hand
 // (not `n`: the shell's message number). Refused unless this match, this hand, bidding, her turn, the right bid count, before the deadline,
 // and the bid is legal (bigger than the standing bid, the first at least 5; no call on the first bid). Nothing is coerced.
 act(s,a){if(!a||a.gid!==G.gid||a.hn!==G.lrHandNo||G.ph!=='play'||G.lrPh!=='bid'||s<0||s>3||s!==G.lrTurn||a.at!==G.lrBids.length||expired())return;
  if(a.t==='bid'){if(typeof a.c==='number'&&typeof a.f==='number')doBid(s,a.c,a.f);return}
  if(a.t==='call')doCall(s)},
 timers:clock,
 hostTick(){
  const before=G.lrDeadline;clock();if(before!==G.lrDeadline)bump();const now=Date.now(),f=fastAll()?1:0;if(G.lrFast!==f){G.lrFast=f;bump()}
  if(!tick0)tick0=now;
  if(G.ph==='end'){if(now>=G.lrNextAt&&(now-tick0>=6000||settledIn()))B.nextHand();return}
  if(G.ph!=='play'||G.lrPh!=='bid')return;const s=G.lrTurn;
  if(isBot(s)){if(now>=G.lrBotAt||expired(now))botMove(s)}else if(expired(now))timeMove(s)},   // time is up: the smallest legal raise
 ended:()=>G.ph==='end',
 nextHand(){if(G.ph!=='end')return;G.lrHandNo++;if(G.lrHandNo>=total()){G.st='over';G.ph='';G.rdy=[0,0,0,0];bump();return}keepAway();assignSeats();startRound()},
 // only the seat whose turn it is needs a person
 seatIdle:s=>G.ph!=='play'||G.lrPh!=='bid'||s!==G.lrTurn,
 redact:privateView,
 handKey:()=>(G.gid||'x')+':liar:'+G.lrHandNo,delta:()=>G.ph==='end'&&G.lrD?G.lrD.map(x=>x*cfg().b):null,
 histCfg:c=>[c.b,c.r,c.s],histStats:s=>(G.stat?.[s]||[0,0,0,0]).slice(0,4),
 histRow:e=>{const st=e.s||[];return{rule:`一場 ${e.c?.[1]||8} 局・底 ${e.c?.[0]||20}`,stats:`抓對<b>${st[0]||0}</b>・被抓<b>${st[1]||0}</b>・喊中<b>${st[2]||0}</b>`}},
 render:renderLR,frame:frameLR,
 // tests only: fix the next hand's dice (host page, used once at the next deal)
 ...(LOCAL?{testDice(d){rig=Array.isArray(d)&&d.length===4&&d.every(h=>Array.isArray(h)&&h.length===5&&h.every(x=>Number.isInteger(x)&&x>=1&&x<=6))?d.map(h=>h.slice()):null}}:{})
});
/* ---------- screen ---------- */
// effect timing and what this tab has already drawn: this module only, never G
const ui={want:null,wantV:-1,retryAt:0,off:0,nowSeen:null,key:'',ev:-1,rollEnd:0,pend:false,autoOff:'',turnKey:'',selC:5,selF:2,rvKey:'',rvAt:0,stage:'',sndN:-1,last:'',slam:-1,plan:null,planKey:'',hold:0,held:false};
// pitched blips for sounds that climb (the bid's count, each counted die); the shell's tone() and sound switch
function ping(f,ms=0,dur=.16,vol=.13,type='triangle'){setTimeout(()=>{try{if(!SND.on||mute())return;const c=audio();if(!c||c.state!=='running')return;tone(c.currentTime+.01,f,dur,vol,type)}catch{}},ms)}
const semi=n=>Math.pow(2,n/12);
const PIP={1:[[20,20]],2:[[12,12],[28,28]],3:[[11,11],[20,20],[29,29]],4:[[12,12],[28,12],[12,28],[28,28]],5:[[11,11],[29,11],[20,20],[11,29],[29,29]],6:[[12,10],[28,10],[12,20],[28,20],[12,30],[28,30]]};
function die(f,cls=''){if(!f)return `<svg class="lr-d lr-dq ${cls}" viewBox="0 0 40 40" aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="8"/></svg>`;
 return `<svg class="lr-d ${cls}" viewBox="0 0 40 40" role="img" aria-label="${f} 點"><rect x="2" y="2" width="36" height="36" rx="8"/>${PIP[f].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${f===1?6.5:3.6}"${f===1?' class="lr-p1"':''}/>`).join('')}</svg>`}
const CUP=`<svg class="lr-cupsvg" viewBox="0 0 64 48" aria-hidden="true"><path class="lr-cb" d="M12 42 L18 12 Q32 2 46 12 L52 42 Z"/><path class="lr-cr" d="M20 16 Q32 9 44 16"/><ellipse class="lr-cl" cx="32" cy="42" rx="24" ry="4.5"/></svg>`;
const MYCUP=`<div class="lr-mycup"><svg viewBox="0 0 100 56" aria-hidden="true"><path class="lr-cb" d="M14 50 L22 14 Q50 0 78 14 L86 50 Z"/><path class="lr-cr" d="M26 18 Q50 8 74 18"/><ellipse class="lr-cl" cx="50" cy="50" rx="37" ry="5.5"/></svg></div>`;
const head=s=>{const a=window.AVATARS?.[chr(s)]?.a;return `<span class="lr-face${s===mySeat()?' lr-faceme':''}">${a?`<img alt="${esc(nameOf(s))}" src="${a}" draggable="false">`:''}</span>`};
const bidHTML=(b,size='')=>b?`<span class="lr-bid ${size}"><i>${b.c}</i><small>個</small>${die(b.f)}</span>`:'';
function mount(){let el=$('lr-game');if(el)return el;el=document.createElement('div');el.id='lr-game';
 el.innerHTML=`<div class="lr-felt"></div><header class="lr-head"><div class="lr-sign" id="lr-sign"></div><div class="lr-tools"><button id="lr-auto">託管</button><button id="lr-set">設定</button></div></header>`+
  `<div id="lr-seats"></div><section id="lr-mid"></section><div id="lr-me"></div><div id="lr-mine"></div><div id="lr-ctl"></div><div id="lr-fx"></div><section id="lr-res" hidden></section>`;
 root.appendChild(el);el.addEventListener('click',onClick);el.addEventListener('pointerdown',onDown);return el}
function put(id,html){const e=$(id);if(e&&e._h!==html){e._h=html;e.innerHTML=html}}
function portrait(s,key='n'){const a=window.AVATARS?.[chr(s)]||{};if(!a[key])key='n';const wide=key!=='X'&&(a.nx||[]).includes(key);return `<div class="lr-win ${wide?'lr-wide':''} ${key==='X'?'lr-lose':''}">${a[key]?`<img alt="${esc(BOTS[chr(s)]||'')}" src="${a[key]}" draggable="false">`:''}</div>`}
const who=s=>s===mySeat()?'你':esc(nameOf(s));
// a match / hand result: sign and thousands separator, no $ (balances go through the shell's money()) — 8th round
const amt=n=>(n>0?'+':n<0?'-':'')+Math.abs(n).toLocaleString('en-US');
// the host's clock as this tab estimates it (see clock(): a guest takes each new stamp and counts on by her own clock; the first one after
// joining may be old, so it is only noted)
function hostNow(){if(!R||isHost)return Date.now();const t=G.lrNow;if(typeof t==='number'&&t!==ui.nowSeen){if(ui.nowSeen!=null)ui.off=t-Date.now();ui.nowSeen=t}return Date.now()+ui.off}
const secs=t=>Math.max(0,Math.ceil(((t||0)-hostNow())/1000));
const myTurn=()=>{const me=mySeat();return G.st==='play'&&G.ph==='play'&&G.lrPh==='bid'&&G.lrTurn===me&&me>=0&&!G.pz};
function canAct(){return myTurn()&&!pending&&!myAuto&&!AUTO&&Date.now()>=ui.rollEnd&&!(ui.want&&wanted())}   // a bid on its way is not made twice
// the reveal, by this tab's own clock from the moment it saw the call (devices' clocks differ)
function revealing(){return G.ph==='end'&&!!G.lrRes}
const rvKeyOf=()=>B.handKey()+':'+(G.lrBids||[]).length+':'+G.lrRes?.c+'x'+G.lrRes?.f+':'+G.lrRes?.caller+':'+(G.lrDice||[]).flat().join('');
function planNow(){const k=rvKeyOf();if(ui.planKey!==k){ui.planKey=k;ui.plan=plan(G.lrRes)}return ui.plan}
function stage(){const r=G.lrRes;if(!r)return null;const P=planNow(),t=Date.now()-ui.rvAt,st={cut:t<CUT,open:[0,0,0,0],lit:[0,0,0,0],tag:[0,0,0,0],count:0,done:t>=P.end,cur:-1,sus:0,need:0,goal:0};
 for(const p of P.steps){const s=p.s;if(t<p.at){if(p.susAt>=0&&t>=p.susAt){st.sus=1;st.cur=s}break}
  st.open[s]=1;st.cur=s;const L=litOf(G.lrDice[s],r.f,r.wild);let n=0;
  L.forEach((x,j)=>{if(x&&t>=p.at+p.l0+j*p.ld){n++;if(P.goal&&P.goal.s===s&&P.goal.j===j)st.goal=1}});const tagAt=p.at+p.l0+5*p.ld;
  if(t>=(r.kind[s]==='str'?p.at+p.l0:tagAt))st.tag[s]=1;
  const bonus=r.kind[s]==='leo'&&r.per[s]&&t>=tagAt?1:0;if(bonus&&P.goal&&P.goal.s===s&&P.goal.j<0)st.goal=1;
  st.lit[s]=n;st.count+=n+bonus}
 if(st.done){st.open=[1,1,1,1];st.tag=[1,1,1,1];st.lit=G.lrDice.map(d=>litOf(d,r.f,r.wild).filter(x=>x).length);st.count=r.total;st.cur=-1;st.sus=0;st.goal=P.goal?1:0}
 st.need=Math.max(0,r.c-st.count);return st}
// a seat's five dice with lights; n lit so far (in order)
function diceRow(s,st,cls){const r=G.lrRes,d=G.lrDice?.[s]||[0,0,0,0,0];if(!r||!st)return d.map(f=>die(f,cls)).join('');
 const L=litOf(d,r.f,r.wild),g=st.goal&&ui.plan?.goal;let k=0;return d.map((f,j)=>{let c=cls;if(L[j]){k++;if(k<=st.lit[s]){c+=L[j]===2?' lr-wild':' lr-hit';if(g&&g.s===s&&g.j===j)c+=' lr-goal'}}return die(f,c)}).join('')}
function kindTag(s,st){const r=G.lrRes;if(!r||!st||!st.tag[s])return'';const k=r.kind[s];
 if(k==='str')return'<em class="lr-kt lr-ks">順子・算 0 顆</em>';if(k==='leo'&&r.per[s]){const g=st.goal&&ui.plan?.goal;return `<em class="lr-kt lr-kl${g&&g.s===s&&g.j<0?' lr-goal':''}">豹子 +1</em>`}return''}
const lastBidOf=s=>{const L=G.lrBids||[];for(let i=L.length-1;i>=0;i--)if(L[i].s===s)return L[i];return null};
// a seat's win / loss: on her own name plate (mine is the big line in the middle instead, so the amount shows once — UI review M8)
function resTag(s,st,noAmt){const r=G.lrRes;if(!r||!st?.done||!G.lrD?.[s])return'';const w=G.lrD[s]>0;return `<span class="lr-pres"><em class="lr-wl lr-wl-${w?'w':'l'}">${w?'勝':'負'}</em>${noAmt?'':`<strong class="${w?'':'lr-neg'}">${amt(G.lrD[s]*cfg().b)}</strong>`}</span>`}
// small labels above a name plate (the shell's place for 託管); 被抓 marks the bidder while the cups open, until the result says the rest (UI review M13, M14)
function ptags(s,st){const t=(autoTag(s)?'<em class="lr-au">託管</em>':'')+(st&&!st.done&&!st.cut&&G.lrRes&&G.lrRes.bidder===s?'<em class="lr-caught">被抓</em>':'');return t?`<span class="lr-ptag">${t}</span>`:''}
const cntTag=(s,st)=>{const r=G.lrRes;if(st&&r&&r.kind[s]==='str'&&st.tag[s])return'';return st&&st.open[s]?`<span class="lr-cnt${r.per[s]?' lr-on':''}">${st.done||st.tag[s]?`算 ${r.per[s]} 顆`:''}</span>`:''};
// the standing bid's bubble: the latest one only brighter (pink frames mean "her turn" only — UI review M14); none once the cups open (M6)
function bubHTML(s){const lb=lastBidOf(s);if(!lb||G.lrRes)return'';const b=G.lrBid,top=b&&lb.c===b.c&&lb.f===b.f&&lb.s===b.s;return `<span class="lr-bub${top?' lr-top':''}">${bidHTML(lb)}</span>`}
function seats(st){const me=mySeat(),pov=Math.max(0,me);return [1,2,3].map(rel=>{const s=(pov+rel)%4,on=G.ph==='play'&&G.lrPh==='bid'&&G.lrTurn===s&&!G.pz;
 const r=G.lrRes,open=st&&st.open[s],art=st?.done&&r?(r.loser===s?'X':r.winner===s?'n2':'n'):'n';
 return `<div class="lr-seat lr-pos${rel}${on?' lr-on':''}${st&&st.cur===s?' lr-cur':''}${open?' lr-opened':''}" data-lr-seat="${s}"><div class="lr-who">${portrait(s,art)}<div class="lr-plate">${ptags(s,st)}<span class="lr-pl1"><b>${esc(nameOf(s))}</b>${on?`<em class="lr-clock" id="lr-clock${s}"></em>`:''}</span>${resTag(s,st)}</div></div>`+
  `<div class="lr-zone"><div class="lr-bubw">${bubHTML(s)}</div><div class="lr-tray${open?' lr-open':''}${Date.now()<ui.rollEnd&&!open?' lr-shake':''}">${open?`<div class="lr-dice">${diceRow(s,st,'')}</div>`:CUP}</div><div class="lr-tags">${kindTag(s,st)}${cntTag(s,st)}</div></div></div>`}).join('')}
// how many of face f my five dice count for (the same number in the gauge and in the bid panel — UI review H3)
function mineOf(f){const me=mySeat(),d=me>=0?G.lrDice?.[me]:null;return d&&f?countHand(d,f,!!G.lrWild&&f!==1):-1}
// pressure gauge, hung right under the big numbers: always the standing bid only, lit cyan, on every turn (7th round: a draft of mine here
// was read as a picture of the bid above it — review6 H1); none before the first bid. Its face at the left end; 全桌平均約 N 個 right above
// its line through the tubes, kept inside the bar near the ends (review6 M1); 5/10/15 under tubes 5/10/15. Nothing about how many I hold.
function gauge(){const b=G.lrBid;if(!b)return'';const f=b.f,c=b.c,wild=!!G.lrWild&&f!==1,avg=MAXC*(wild?1/3:1/6),pc=(Math.min(MAXC,avg)/MAXC*100).toFixed(1),at=x=>`left:${(Math.min(MAXC,x)/MAXC*100).toFixed(1)}%`;
 const segs=Array.from({length:MAXC},(_,i)=>`<i class="${i<c?'lr-gc':''}" style="--k:${(.5+.5*(i+1)/MAXC).toFixed(2)}"></i>`).join('');
 const nums=[5,10,15].map(n=>`<b class="lr-gn" style="--n:${n-1}">${n}</b>`).join('');   // tube n's middle: (n-1)·(tube+gap) + tube/2
 return `<div class="lr-gauge"><span class="lr-gf">${die(f)}</span><div class="lr-gbar"><b class="lr-gm lr-gavg" style="left:clamp(38px,${pc}%,calc(100% - 38px))">全桌平均約 <i>${Math.round(avg)}</i> 個</b><div class="lr-gsegs">${segs}</div><span class="lr-gline" style="${at(avg)}"></span>${nums}</div></div>`}
// the result, told from this player's side (or neutrally when she is not in it)
function resultHTML(r,me){const d=(G.lrD?.[me]||0)*cfg().b,T=me===r.caller?(r.held?['抓錯了…',0]:['抓到了！',1]):me===r.bidder?(r.held?['喊中了！',1]:['被抓包！',0]):null;
 if(!T)return `<b class="lr-say lr-mid0">${r.held?`${esc(nameOf(r.bidder))} 喊中了`:`${esc(nameOf(r.caller))} 抓到 ${esc(nameOf(r.bidder))}`}</b>`;
 return `<b class="lr-say ${T[1]?'lr-sayw':'lr-sayl'}">${T[0]}</b><strong class="lr-amt${d<0?' lr-neg':''}">${amt(d)}</strong>`}
const progTxt=()=>G.st==='play'?`第 <i>${Math.min(G.lrHandNo,total()-1)+1}</i>／<i>${total()}</i> 局`:'';
// top left: the table's sign (unlit), the hand count (fixed place — UI review L4) and, for someone not seated, her own state (H2)
function wildTag(){if(G.st!=='play'||!G.lrDice)return'';const on=G.lrRes?!!G.lrRes.wild:!!G.lrWild;return on?'<em class="lr-wtag lr-won">1 點萬用中</em>':'<em class="lr-wtag">1 不再萬用</em>'}
function signHTML(){const spec=mySeat()<0&&G.st==='play',w=wildTag();return `<span class="lr-sg1"><b>吹牛</b><small class="lr-prog">${progTxt()}</small></span>${w||spec?`<span class="lr-sg2">${w}${spec?'<em class="lr-spec">旁觀中・下一局入座</em>':''}</span>`:''}`}
function midHTML(st,me){const r=G.lrRes,b=G.lrBid;
 if(G.pz)return `<b class="lr-say">牌局暫停</b>`;
 if(r&&st){const goal=`<span class="lr-tg">要 <i>${r.c}</i> 顆 ${die(r.f)}</span>`,sofar=`<span class="lr-tq">顆・</span>`;   // 「6 顆・要 13 顆」, no slash (低2)
  // counting: the running total big; before the last cup: only 還差 N (L5); the result: the total shrinks to one line, the viewer's line is the brightest (M8)
  if(st.done)return `<div class="lr-tally lr-tsm"><span class="lr-tn">${st.count}</span>${sofar}${goal}</div>${resultHTML(r,me)}<small class="lr-nx" id="lr-nx"></small>`;
  if(st.sus)return `<b class="lr-need">還差 <i>${st.need}</i> 顆 ${die(r.f)}</b><div class="lr-tally lr-tsm">${goal}</div>`;
  return `<div class="lr-tally"><span class="lr-tn${st.goal?' lr-ok':''}">${st.count}</span>${sofar}${goal}</div><span class="lr-who2">${who(r.caller)} 抓 ${who(r.bidder)}</span>`}
 const L=G.lrBids||[],prev=L[L.length-2],jump=b&&prev&&b.c-prev.c>=2?b.c-prev.c:0,slam=ui.slam===L.length?' lr-slam':'';
 const hero=b?`<div class="lr-now${slam}">${head(b.s)}${bidHTML(b,'lr-lg')}${jump?`<em class="lr-jump">跳 +${jump}</em>`:''}</div>`
  :myTurn()?'<b class="lr-first">你先喊・至少 <i>5</i> 個</b>':G.lrPh==='bid'&&G.ph==='play'?`<span class="lr-line">${who(G.lrTurn)} 先喊</span>`:'';
 return {hero,gauge:G.lrPh==='bid'?gauge():''}}   // two layers: the bid, its gauge right under it (4th round; no history row); drawn apart (putMid)
// the middle: during bidding two boxes (display:contents) so − ＋ and the faces redraw only the gauge, not the slamming bid above it
function putMid(m){if(typeof m==='string'){put('lr-mid',m);return}if(!$('lr-hero'))put('lr-mid','<div id="lr-hero" class="lr-mbox"></div><div id="lr-gw" class="lr-mbox"></div>');put('lr-hero',m.hero);put('lr-gw',m.gauge)}
function myBal(st){const me=mySeat();let v=G.bk?.[meId()]??W.bal;if(G.lrRes&&st&&!st.done&&G.lrD?.[me])v-=G.lrD[me]*cfg().b;return v}   // the balance moves when the result shows, not before
function kindMine(d){const k=handKind(d);return k==='str'?'<em class="lr-kt lr-ks">順子・算 0 顆</em>':k==='leo'?'<em class="lr-kt lr-kl">豹子 +1</em>':''}
// bottom right, two groups (UI review H1, M1, M2, M10): "what I bid" (count stepper + how many I hold of the picked face, the six faces) and,
// apart from it, the two moves stacked: 抓 above, 喊 (with the whole bid written on it) in the thumb corner. Nothing during the ritual (L6).
function ctlHTML(){const me=mySeat();if(me<0||G.st!=='play'||G.ph!=='play'||G.lrPh!=='bid'||G.lrTurn!==me||Date.now()<ui.rollEnd)return'';
 const ok=canAct(),b=G.lrBid,c=ui.selC,f=ui.selF,valid=validBid(G,c,f),wild=G.lrWild&&f!==1,d=G.lrDice[me],n=mineOf(f),k=handKind(d);
 // 順子: no corner numbers (every face counts 0; the tray says 順子・算 0 顆)
 const faces=UP.map(x=>{const h=k==='str'?0:mineOf(x);return `<button class="lr-fb${x===f?' lr-sel':''}" data-lr-f="${x}" ${ok&&validBid(G,c,x)?'':'disabled'} aria-label="${x} 點${h?`，我有 ${h} 顆`:''}">${die(x)}${h?`<b class="lr-fn" title="我有 ${h} 顆">×${h}</b>`:''}</button>`}).join('');
 return `<div class="lr-pick"><div class="lr-row"><button class="lr-st" data-lr-c="-1" ${ok&&c>lowC()?'':'disabled'} aria-label="少一個">−</button><span class="lr-n"><i>${c}</i><small>個</small></span><button class="lr-st" data-lr-c="1" ${ok&&c<MAXC?'':'disabled'} aria-label="多一個">＋</button></div><div class="lr-row lr-faces">${faces}</div></div>`+
  `<div class="lr-acts"><button id="lr-call" class="lr-cyan" ${ok&&b?'':'disabled'}>抓</button><button id="lr-bid" class="lr-primary" ${ok&&valid?'':'disabled'} aria-label="喊 ${c} 個 ${f} 點"><span>喊</span><i>${c}</i><small>個</small>${die(f)}</button></div>`}
// the smallest count any legal bid can have now (no standing bid: 5; else the same count with a bigger face, or one more after 1s)
function lowC(){const b=G.lrBid;return b?(rankOf(b.f)<6?b.c:b.c+1):MINOPEN}
// default selection when my turn starts: the smallest legal raise (the opening: 5 of my best face)
function syncSel(){const me=mySeat(),k=G.lrHandNo+':'+(G.lrBids||[]).length+':'+G.gid+':'+(G.lrDice?.[me]||[]).join('');if(!myTurn()||ui.turnKey===k)return;ui.turnKey=k;
 if(!G.lrBid){ui.selC=MINOPEN;ui.selF=bestFace(G.lrDice[me],!!G.lrWild)}else{const m=minRaise(G);if(m){ui.selC=m.c;ui.selF=m.f}}}
function fixSel(){if(validBid(G,ui.selC,ui.selF))return;const f=UP.find(x=>validBid(G,ui.selC,x));if(f)ui.selF=f}
function renderLR(){
 const el=mount(),on=G.game==='liar'&&(G.st==='play'||G.st==='over');el.hidden=!on;if(!on)return;
 show('table',false);show('result',false);
 const key=B.handKey()+':'+(G.lrDice?.[Math.max(0,mySeat())]||[]).join('');if(ui.key!==key){ui.key=key;ui.rollEnd=0;ui.rvKey='';ui.slam=-1;if(G.st==='play'&&G.ph==='play'&&G.lrPh==='bid'&&!(G.lrBids||[]).length)ritual()}
 events();
 const rk=revealing()?rvKeyOf():'';if(rk&&ui.rvKey!==rk){ui.rvKey=rk;ui.stage='';ui.rvAt=quick()||calm()?-1e9:Date.now()}
 const me=mySeat(),over=G.st==='over',st=revealing()?stage():null;
 $('lr-res').hidden=!over;el.classList.toggle('lr-resOn',over);if(over)renderRes();
 if(over&&R&&myAuto&&me>=0&&ui.autoOff!==G.gid){ui.autoOff=G.gid;setTimeout(()=>{if(G.st==='over'&&myAuto)$('auto').click()},0)}   // 託管 ends with the match, so 再來一場 counts this player
 $('lr-auto').textContent=myAuto?'取消託管':'託管';
 syncSel();fixSel();
 put('lr-seats',seats(st));putMid(midHTML(st,me));put('lr-sign',signHTML());
 $('lr-mid').classList.toggle('lr-midme',myTurn());
 $('lr-mid').classList.toggle('lr-hush',!!(st&&st.cut));el.classList.toggle('lr-rdone',!!(st&&st.done));   // under the 抓！ banner the middle waits (2nd review 中6); the result line alone is brightest (低4)
 const turn=myTurn();
 // a spectator (not seated: joined mid-match, or waiting for the next hand) sees seat 0 where her own seat would be, drawn like the other three:
 // her face, name, clock, last bid, cup or dice, her result on her plate. The spectator's own state is not in that plate (UI review H2): it is
 // the line under the sign, top left. No controls.
 const spec=me<0&&G.st==='play',ps=spec?0:me;
 const face=s=>{const a=window.AVATARS?.[chr(s)]?.a;return `<span class="lr-mface">${a?`<img alt="" src="${a}" draggable="false">`:''}</span>`};
 if(spec){const open=!!(st&&st.open[0]),on0=G.ph==='play'&&G.lrPh==='bid'&&G.lrTurn===0&&!G.pz;
  put('lr-me',`${ptags(0,st)}${face(0)}<div class="lr-mtxt"><span class="lr-ml1"><b>${esc(nameOf(0))}</b>${on0?'<em class="lr-clock" id="lr-clock0"></em>':''}</span>${resTag(0,st)}</div>`);
  $('lr-me').classList.toggle('lr-on',on0);
  put('lr-mine',`<div class="lr-mytray"></div><div class="lr-mk">${bubHTML(0)}${open?kindTag(0,st)+cntTag(0,st):''}</div>`+
   (open?`<div class="lr-dice lr-big">${diceRow(0,st,'')}</div>`:`<div class="lr-tray${Date.now()<ui.rollEnd?' lr-shake':''}">${CUP}</div>`));
  $('lr-mine').classList.remove('lr-cer','lr-pick');put('lr-ctl','');frameLR();return}
 // my plate: my character's face like the other seats (M3), name, my clock, balance; my ± is the big line in the middle (M8)
 put('lr-me',me<0?'':`${ptags(me,st)}${face(me)}<div class="lr-mtxt"><span class="lr-ml1"><b>${esc(nameOf(me))}</b><em class="lr-bsec" id="lr-bsec"></em></span><span class="lr-ml2"><span class="lr-bal">餘額 <i>${money(myBal(st))}</i></span>${resTag(me,st,1)}</span></div>`);
 $('lr-me').classList.toggle('lr-on',turn);
 const d=me>=0?G.lrDice?.[me]:null,cer=Date.now()<ui.rollEnd&&G.ph==='play'&&!(G.lrBids||[]).length;
 // above my tray, like the other seats' zones: my last bid (M3), my 順子／豹子, my count once open
 put('lr-mine',!d||G.st!=='play'?'':`<div class="lr-mytray"></div>${MYCUP}<div class="lr-mk">${cer?'':(myTurn()?'':bubHTML(me))+(st&&st.open[me]?kindTag(me,st)+cntTag(me,st):kindMine(d))}</div><div class="lr-dice lr-big">${diceRow(me,st&&st.open[me]?st:st?{...st,lit:[0,0,0,0]}:null,'')}</div>`);
 $('lr-mine').classList.toggle('lr-cer',cer);$('lr-mine').classList.toggle('lr-pick',canAct());
 put('lr-ctl',ctlHTML());
 frameLR()}
// the newest bid's bubble pops once, when this tab first draws that bid; a later redraw shows it plain (the CSS animation used to restart on
// every redraw of the seats, so a redraw caught it small and faint — 6th round)
function popTop(){const k=B.handKey()+':'+(G.lrBids||[]).length;if(ui.popKey===k)return;ui.popKey=k;if(quick()||calm())return;
 const e=document.querySelector('#lr-game .lr-bub.lr-top .lr-bid');try{e?.animate([{opacity:0,transform:'scale(.7)'},{opacity:1,transform:'none'}],{duration:250,easing:'ease-out'})}catch{}}
// the opening ritual (this tab's clock, from the moment it sees the new hand): shake, 叩, my cup lifts, my dice pop out
function ritual(){const ms=rollMs();if(!ms)return;ui.rollEnd=Date.now()+ms;const snd=(k,t)=>setTimeout(()=>{try{sfx(k)}catch{}},t);
 snd('shake',0);snd('cup',900);for(let i=0;i<5;i++)ping(1568*semi(i*2),980+i*70,.06,.05,'sine');
 setTimeout(()=>{renderLR();if(myTurn())snd('turn',60)},ms+20)}
// Sounds and the cut-ins follow the host's events (G.ev); a tab that missed events just draws the latest state.
function events(){const e=G.ev;if(!e)return;if(ui.ev<0||e.n<ui.ev){ui.ev=e.n;return}if(e.n===ui.ev)return;const skip=e.n>ui.ev+1;ui.ev=e.n;if(skip)return;
 const me=mySeat(),snd=(k,t=0)=>setTimeout(()=>{try{sfx(k)}catch{}},t),q=quick()||calm();
 if(e.t==='lr:new'){if(!rollMs()&&myTurn())snd('turn',100)}
 else if(e.t==='lr:bid'){const L=G.lrBids||[],b=L.at(-1),p=L.at(-2);if(!q)ui.slam=L.length;
  if(b){const f=330*semi(Math.min(15,Math.max(0,b.c-5)));ping(f,0,.1,.12);ping(f*1.5,55,.14,.1)}
  if(b&&p&&b.c-p.c>=2)snd('jump',20);if(G.lrTurn===me&&me>=0)snd('turn',260)}
 else if(e.t==='lr:call'){snd('slam');$('lr-fx').querySelectorAll('.lr-quip').forEach(x=>x.remove());ui.rvKey=rvKeyOf();ui.stage='';ui.rvAt=q?-1e9:Date.now();ui.sndN=-1;if(!q)cutIn(e.s)}
 const k=e.t==='lr:bid'?'bid':e.t==='lr:call'?'call':'';if(k&&e.f>=0&&!q){const t=lineOf(e.s,k,e.f);if(t)quip(e.s,t)}}   // the shell's event keeps s t f only: f = the line's index (0/1)
// 抓！: her `p` art and the big word, short (~0.9 s)
function cutIn(s){if(s==null||s<0)return;const a=window.AVATARS?.[chr(s)]||{},d=document.createElement('div');d.className='lr-cut';
 d.innerHTML=`${a.p?`<img alt="" src="${a.p}">`:''}<b>抓！</b><span>${who(s)} 開盅</span>`;$('lr-fx').appendChild(d);setTimeout(()=>d.remove(),CUT+150)}
// a computer's line (Noto Serif TC, ~2.6 s) in a bubble right under her window and plate, its tail pointing at her face (UI review M12)
function quip(s,t,ms=2600){const me=mySeat(),rel=(s-Math.max(0,me)+4)%4;if(!rel)return;const fx=$('lr-fx');fx.querySelectorAll('.lr-q'+rel).forEach(x=>x.remove());
 const d=document.createElement('div');d.className='lr-quip lr-q'+rel;d.style.animationDuration=ms+'ms';d.textContent=t;fx.appendChild(d);setTimeout(()=>d.remove(),ms);
 const wb=box(document.querySelector(`.lr-seat[data-lr-seat="${s}"] .lr-who`)),win=box(document.querySelector(`.lr-seat[data-lr-seat="${s}"] .lr-win`));if(!wb||!win)return;
 const w=d.offsetWidth,cx=win.x+win.w/2,x=rel===1?win.x+win.w-w:win.x;
 d.style.left=x.toFixed(1)+'px';d.style.top=(wb.y+wb.h+(rel===2?4:9)).toFixed(1)+'px';d.style.setProperty('--tx',Math.max(10,Math.min(w-10,cx-x)).toFixed(1)+'px')}
// an element's box in #lr-game's own coordinates
function box(el){if(!el)return null;const w=el.offsetWidth,h=el.offsetHeight;let x=0,y=0;while(el&&el.id!=='lr-game'){x+=el.offsetLeft;y+=el.offsetTop;el=el.offsetParent}return el?{x,y,w,h}:null}
// a window's (or my plate's) centre in #lr-game's own coordinates (the root may be zoomed or turned)
function cen(el){if(!el)return null;let x=el.offsetWidth/2,y=el.offsetHeight/2;while(el&&el.id!=='lr-game'){x+=el.offsetLeft;y+=el.offsetTop;el=el.offsetParent}return el?{x,y}:null}
const seatEl=s=>s===mySeat()?$('lr-me'):document.querySelector(`.lr-seat[data-lr-seat="${s}"] .lr-win`);
// the money: one chip from the loser to the winner on an arc (0.5 s, once)
function chip(r){const a=cen(seatEl(r.loser)),b=cen(seatEl(r.winner));if(!a||!b)return;const d=document.createElement('div');d.className='lr-chip';d.textContent=cfg().b;$('lr-fx').appendChild(d);
 const mx=(a.x+b.x)/2,my=Math.min(a.y,b.y)-70,K=[];for(let i=0;i<=10;i++){const u=i/10,x=(1-u)*(1-u)*a.x+2*u*(1-u)*mx+u*u*b.x,y=(1-u)*(1-u)*a.y+2*u*(1-u)*my+u*u*b.y;
  K.push({transform:`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(.7+.5*Math.sin(u*Math.PI)).toFixed(2)})`,opacity:i===10?.2:1})}
 try{d.animate(K,{duration:500,easing:'ease-in-out',fill:'forwards'}).onfinish=()=>d.remove()}catch{d.remove()}setTimeout(()=>d.remove(),900)}
// the result lines: the one who caught her and the one caught (computers only), same line on every screen
function resQuips(r){if(r.held)return;const h=(B.handKey()+r.caller).split('').reduce((a,c)=>a*31+c.charCodeAt(0)|0,7);
 for(const [s,k] of [[r.caller,'won'],[r.bidder,'lost']])if(isBot(s)&&s!==mySeat()){const t=lineOf(s,k,Math.abs(h+s)%2);if(t)quip(s,t,3400)}}
function renderRes(){
 const el=$('lr-res'),k=G.gid+':'+G.st+':'+(G.rdy||[]).join('')+':'+myAuto;if(el.dataset.key===k)return;el.dataset.key=k;
 const me=mySeat(),hum=R&&humans().length>1,order=ids.slice().sort((a,b)=>G.score[b]-G.score[a]);
 const ready=hum?`<span class="lr-ready">${humans().filter(s=>G.rdy?.[s]).length}／${humans().length} 人準備</span>`:'';
 const short=me>=0&&G.bk&&G.bk[meId()]<B.buyIn(cfg());
 const head=`<header class="lr-rh"><div><small>整場結束・共 ${total()} 局</small><h2>今晚的勝負</h2></div><div><span class="lr-hbal">你的餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i></span>${ready}`+
  (me<0?'':short?`<button data-lr-bank class="lr-primary">餘額不足・去錢莊</button>`:`<button data-lr-next class="lr-primary" ${R&&G.rdy?.[me]?'disabled':''}>${R&&G.rdy?.[me]?'已準備':'再來一場'}</button>`)+`<button data-lr-leave>離開</button></div></header>`;
 const person=(s,note)=>`<button class="lr-person" data-lr-prof="${s}">${portrait(s)}<b>${esc(nameOf(s))}${s===me?'<s>你</s>':''}</b><small>${note}</small></button>`;
 const art=window.AVATARS?.[chr(order[0])]||{},wsrc=art.W||(art.Wp&&art.Wp[0])||art.n||'';
 const rows=order.map(s=>{const rank=order.findIndex(p=>G.score[p]===G.score[s])+1,st=G.stat?.[s]||[0,0,0,0];
  return `<div class="lr-row2${s===me?' lr-mine':''}"><span class="lr-rank">${rank}</span>${person(s,hum&&G.rdy?.[s]?'已準備':'')}<div class="lr-ostat">抓對 <i>${st[0]}</i>・被抓 <i>${st[1]}</i>・喊中 <i>${st[2]}</i></div><strong class="${G.score[s]<0?'lr-neg':''}">${amt(G.score[s])}</strong></div>`}).join('');
 el.innerHTML=head+`<div class="lr-rbody"><div class="lr-rart">${wsrc?`<img alt="" src="${wsrc}">`:''}</div><div class="lr-rows">${rows}</div></div>`}
function frameLR(){
 const el=$('lr-game');if(!el||el.hidden)return;
 popTop();
 if(G.pz&&G.ph==='play'&&isHost)clock();
 if(pending!==ui.pend){ui.pend=pending;renderLR();return}   // the shell drops pending after 2.5 s without telling the game: redraw the controls
 if(ui.rollEnd&&Date.now()>=ui.rollEnd&&ui.rollEnd!==ui.drawnRoll){ui.drawnRoll=ui.rollEnd;renderLR();return}
 if(revealing()){const st=stage(),j=JSON.stringify(st);if(j!==ui.stage){const prev=ui.stage?JSON.parse(ui.stage):null;ui.stage=j;revealSounds(prev,st);renderLR();return}}
 const t=secs(G.lrDeadline),hot=t<=3&&!G.pz,txt=G.pz?'暫停':String(t);
 const box=v=>v===''?'':G.pz?v:`${Math.min(99,+v)}<small>秒</small>`;   // a clock is its own little box: the number and 秒, never three digits (2nd review 中2)
 for(const c of el.querySelectorAll('.lr-clock')){const h=box(txt);if(c._v!==h){c._v=h;c.innerHTML=h;c.classList.toggle('lr-hot',hot)}}
 resend();
 const bs=$('lr-bsec');if(bs){const v=canAct()?box(String(t)):'';if(bs._v!==v){bs._v=v;bs.innerHTML=v;bs.classList.toggle('lr-hot',!!v&&t<=5)}}
 // the result's own next step, under it (UI review M7): seconds to the next hand (host clock), and in practice a tap goes on now
 const nx=$('lr-nx');if(nx&&G.ph==='end'){const n=Math.max(0,Math.ceil(((G.lrNextAt||0)-hostNow())/1000)),last=G.lrHandNo>=total()-1,v=`<i>${n}</i> 秒後${last?'看總結':'下一局'}${R?'':'・點一下繼續'}`;if(nx._v!==v){nx._v=v;nx.innerHTML=v}}}
function revealSounds(a,b){if(!a||!b||quick()||calm())return;const me=mySeat(),r=G.lrRes,snd=(k,t=0)=>setTimeout(()=>{try{sfx(k)}catch{}},t);
 if(b.open.some((x,i)=>x&&!a.open[i])&&!b.done)snd('clack');
 if(b.count>a.count&&!b.done)ping(523*semi(Math.min(24,b.count-1)),0,.14,.11);   // each counted die: a ding a step higher
 if(b.goal&&!a.goal&&!b.done)snd('hit');
 if(b.sus&&!a.sus){snd('beat');snd('beat',540)}
 if(b.done&&!a.done){const d=G.lrD?.[me],end=me<0||!d?'other':d>0?'win':'lose';if(!r.held){snd('miss');snd(end,380)}else{if(!a.goal)snd('hit');snd(end,150)}chip(r);resQuips(r)}}
// never below the legal minimum: a long press stops there (review M3)
function step(dc){if(!canAct())return false;const c=Math.max(lowC(),Math.min(MAXC,ui.selC+dc));if(c===ui.selC)return false;ui.selC=c;fixSel();try{sfx('pick')}catch{}renderLR();return true}
function holdStop(){clearTimeout(ui.hold);clearInterval(ui.hold);ui.hold=0;setTimeout(()=>{ui.held=false},0)}
// long press on − / ＋: one step now, then repeat
function onDown(e){const b=e.target.closest('[data-lr-c]');if(!b||b.disabled||!canAct())return;const dc=+b.dataset.lrC;clearTimeout(ui.hold);clearInterval(ui.hold);ui.held=true;step(dc);
 ui.hold=setTimeout(()=>{ui.hold=setInterval(()=>{if(!step(dc))holdStop()},85)},380)}
addEventListener('pointerup',holdStop);addEventListener('pointercancel',holdStop);addEventListener('touchend',holdStop);addEventListener('touchcancel',holdStop);
function onClick(e){
 const pd=e.target.closest('#lr-mine .lr-big .lr-d');
 if(pd&&canAct()){const i=[...pd.parentNode.children].indexOf(pd),f=G.lrDice?.[mySeat()]?.[i];const m=f&&minCount(G,f);if(m){ui.selF=f;if(!validBid(G,ui.selC,f))ui.selC=Math.max(ui.selC,m);try{sfx('pick')}catch{}renderLR()}return}   // tap one of my dice: bid that face
 const b=e.target.closest('button');
 if(!b){if(G.st==='play'&&G.ph==='end'&&!e.target.closest('#lr-res')){const st=stage();if(st&&!st.done){ui.rvAt=-1e9;renderLR();return}if(!R)doAct({t:'next'})}return}   // tap: skip to the result; then (practice) the next hand now
 if(b.id==='lr-set'){$('cfgBtn').click();return}
 if(b.id==='lr-auto'){$('auto').click();return}
 if(b.hasAttribute('data-lr-next')){doAct({t:'next'});renderLR();return}
 if(b.hasAttribute('data-lr-leave')){leaveRoom();return}
 if(b.hasAttribute('data-lr-bank')){try{sessionStorage.setItem('mjBank','1')}catch{}leaveRoom();return}   // the shell opens the bank on the street
 if(b.hasAttribute('data-lr-prof')){openProf(chr(+b.dataset.lrProf));return}
 if(!canAct())return;
 if(b.hasAttribute('data-lr-c')){if(ui.held){ui.held=false;return}step(+b.dataset.lrC);return}
 if(b.hasAttribute('data-lr-f')){ui.selF=+b.dataset.lrF;try{sfx('pick')}catch{}renderLR();return}
 if(b.id==='lr-bid'&&validBid(G,ui.selC,ui.selF)){send({t:'bid',gid:G.gid,hn:G.lrHandNo,at:G.lrBids.length,c:ui.selC,f:ui.selF});renderLR();return}
 if(b.id==='lr-call'&&G.lrBid){send({t:'call',gid:G.gid,hn:G.lrHandNo,at:G.lrBids.length});renderLR()}}
// One person acts at a time, but the shell takes a guest's action only if it carries the host's current state version, and that version also
// moves for other reasons (someone turns 託管 on or off, a pause ends, the clock is granted again): a bid could be dropped without a word, as in
// 二十一點 H2. What she chose is kept and sent again until the host's state shows it; the host takes it once (the bid count `at` moves on).
function send(a){ui.want=a;ui.wantV=G.v;ui.retryAt=Date.now()+800;doAct(a)}
function wanted(){const w=ui.want,me=mySeat();return !!w&&me>=0&&!myAuto&&!AUTO&&G.st==='play'&&G.ph==='play'&&G.lrPh==='bid'&&w.gid===G.gid&&w.hn===G.lrHandNo&&G.lrTurn===me&&(G.lrBids||[]).length===w.at}
function resend(){if(!ui.want)return;if(!wanted()){ui.want=null;return}
 if(pending||G.pz||isHost)return;if(G.v===ui.wantV&&Date.now()<ui.retryAt)return;
 ui.wantV=G.v;ui.retryAt=Date.now()+800;doAct(ui.want)}
