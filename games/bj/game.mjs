import {label,score,showScore,isBJ,players,startHand,bet as placeBetT,allBet,deal as dealT,legal,act as actT,dealerStep,redact as privateView,profileFor,decide,betFor,BETS} from './engine.mjs';
import {cardFace} from '../c13/cards.mjs';
import {MEASURED} from './stats.mjs';
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);document.head.appendChild(css);
const B=GAMES.bj,ids=[0,1,2,3];
const ai=TRAIT.map((t,i)=>({...profileFor(t),g:MEASURED[i].grade}));
GAME_AI.bj={name:'二十一點',ai,stat:MEASURED.map(x=>[x.win,x.bust]),lab:['勝率','爆牌率'],styd:{
 穩健:'幾乎照標準打法：該停就停、該加倍才加倍，下注也不大。',均衡:'大致照標準打法，偶爾手軟少要一張。',加碼:'下注大，贏了還要再加碼。',
 敢衝:'十幾點也想再要一張，能加倍就加倍。',豪注:'押得大、要得兇，贏一把就再加碼。',隨性:'偶爾不照常理出牌，下注也看心情。'}};
// room rules: r = hands each player deals (2 / 4), b = 底, s = seconds to act
function rules(c){const p=(k,list,d)=>list.includes(+c?.[k])?+c[k]:d;return{r:p('r',[2,4],2),b:p('b',[20,50,100],20),s:p('s',[10,15,20],15)}}
const BET_S=10,FREEZE=5000;
const total=()=>4*cfg().r;
const dealerOf=h=>Math.floor(h/cfg().r)%4;
// every seated person turned 託管 on herself (practice: me on 託管): the computers play on, briskly. A player who dropped out and is played for
// by the host (G.sub, or simply away) does not count as 託管 here: the table keeps its normal pace for her (review M2).
function fastAll(){if(G.st!=='play'||!G.seats)return false;if(AUTO)return true;
 for(const id of G.seats){if(!id)continue;if(!R||id===myPeer){if(!myAuto)return false;continue}
  const q=plist.find(x=>x.id===id);if(!q||!q.pr.au)return false}
 return true}
// test hooks only on a local test server (review L2)
const LOCAL=typeof location!=='undefined'&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
function quick(){return(typeof SPEED!=='undefined'&&SPEED>50)||AUTO||!!G.bjFast}
function calm(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}
const dealMs=()=>quick()||calm()?0:1300;   // the opening deal on screen (this tab's own setting)
// the deal's grace on the host's clock: online every guest may be watching the deal, whatever the host's own reduced-motion setting is (review L2)
const hostDealMs=()=>quick()?0:R?1300:calm()?0:1300;
const QSTEP=()=>fastAll()?300:100;   // a quick step: 託管 for the whole table still shows each card for a moment (review L6)
/* ---------- host ---------- */
function think(){return (fastAll()?300+Math.random()*200:500+Math.random()*1300)*SPEED}
const expired=(now=Date.now())=>now>=G.bjDeadline;   // one test for both ways in: an action arriving and the host's timeout (big2 review M3)
function turnStart(extra=0){const now=Date.now();G.bjDeadline=now+extra+cfg().s*1000;G.bjClockAt=now;if(G.bjTurn>=0)G.bjBotAt[G.bjTurn]=now+extra+think()}
// Absolute deadline. A full clock again only when a pause (G.pz) ends, or once per step after a long freeze (> 5 s between host ticks, e.g. the
// host's tab in the background): a host that keeps ticking slowly does not keep resetting it.
let pzSeen=false;
// G.bjNow: the host's clock at the last state it sent; a guest counts down from what was left then, by her own clock (review L7)
function clock(){G.bjNow=Date.now();if(G.ph!=='play')return;const now=Date.now();if(G.pz){pzSeen=true;G.bjClockAt=now;return}
 if(G.bjPh!=='bet'&&G.bjPh!=='act'){G.bjClockAt=now;return}
 const key=G.hand+':'+G.bjPh+':'+G.bjAt,grant=()=>{G.bjDeadline=now+(G.bjPh==='bet'?BET_S:cfg().s)*1000;G.bjBotAt=G.bjBotAt.map(t=>Math.max(t||0,now+600))};
 if(pzSeen){pzSeen=false;grant()}else if(now-(G.bjClockAt||now)>FREEZE&&G.bjGrant!==key){G.bjGrant=key;grant()}
 G.bjClockAt=now}
function startBet(){const now=Date.now();startHand(G,dealerOf(G.hand));
 G.ph='play';G.rdy=[0,0,0,0];G.bjNextAt=0;G.bjGrant='';G.bjClockAt=now;G.bjDeadline=now+BET_S*1000;G.bjStepAt=0;
 G.bjBotAt=ids.map(()=>now+(quick()?0:400)+think());bump({s:G.bjDealer,t:'bj:new'})}
function betNow(s,x){if(!placeBetT(G,s,x))return false;if(allBet(G))dealNow();else bump({s,t:'bj:bet'});return true}
// tests only: B.testDeck([cards in dealing order]) fixes the next deal (round one: the three players then the dealer's up card, round two: the
// players then the face-down card, then the cards drawn after); the rest of the deck is shuffled behind them. Host page only, used once.
let rig=null;
function rigged(){if(!rig)return undefined;const seq=rig,used=new Set(seq);rig=null;return [...[...Array(52).keys()].filter(x=>!used.has(x)).sort(()=>Math.random()-.5),...seq.slice().reverse()]}
// round 7 item 4 (LAN L9): betting needs nobody (seatIdle), so a player who drops while betting does not pause the table; her bet times out
// to 1 底. But the moment the cards are dealt she is a player who must act, seatIdle turns false and the shell's next pauseCheck stopped
// the whole table (one tick later: the old test sampled in between, so it failed only now and then). She sat out the whole betting
// window already: at the deal, whoever is seated but away goes on 託管 (G.sub, as between hands), and takes the seat back on return.
function dealNow(){const D=G.bjDealer,ex=hostDealMs();keepAway();dealT(G,Math.random,rigged());
 for(const s of players(D))if(G.bjOut[s]?.k==='bj')G.stat[s][0]++;
 if(G.bjPh==='end'){handEnd('bj:dbj',ex);return}
 if(G.bjPh==='act')turnStart(ex);else G.bjStepAt=Date.now()+ex+(quick()?QSTEP():700);   // every player has blackjack: straight to the dealer
 bump({s:D,t:'bj:deal'})}
function move(s,a){if(!actT(G,s,a))return false;
 const o=G.bjOut[s],k=o?.k==='five'?'bj:five':o?.k==='bust'?'bj:bust':'bj:'+a;if(o?.k==='five')G.stat[s][1]++;
 if(G.bjPh==='act')turnStart();else if(G.bjPh==='dealer')G.bjStepAt=Date.now()+(quick()?QSTEP():(o?.k==='five'?1300:700));
 bump({s,t:k});return true}
function stepDealer(){const k=dealerStep(G);if(!k)return;if(k==='end'){handEnd('bj:end',0);return}
 G.bjStepAt=Date.now()+(quick()?QSTEP():850);bump({s:G.bjDealer,t:'bj:'+k})}
// the hand's money: G.bjD (in 底) × 底, one settle(d) per hand; stat per seat [blackjacks, 過五關, net as the dealer, best single hand]
function handEnd(ev,extra){const b=cfg().b,d=G.bjD.map(x=>x*b),D=G.bjDealer;
 if(d.reduce((x,y)=>x+y,0)!==0)throw Error('bj non-zero settlement');
 settle(d);G.stat[D][2]+=d[D];for(const s of ids)G.stat[s][3]=Math.max(G.stat[s][3]||0,d[s]);
 G.bjLast=G.bjD.slice();G.ph='end';G.rdy=[0,0,0,0];
 G.bjNextAt=Date.now()+(quick()?(fastAll()?1500:600):4000+extra);bump({s:D,t:ev})}
const view=s=>({cards:G.bjHands[s],up:G.bjHands[G.bjDealer][0],canDbl:legal(G,s).dbl});
// a seated person who is not connected and not on the host's 託管 list (G.sub)
const gone=s=>{const id=G.seats?.[s];return !!(R&&id&&id!==myPeer&&!present().has(id)&&!(G.sub||[]).includes(id))};
// Review H1: a seat that needs nobody right now (seatIdle) does not pause the table when she drops, so she never reached G.sub, and the next
// hand's assignSeats() emptied her seat (the hand went to a seatless computer: no ledger, dodge the deal). Before seats are dealt again,
// whoever is seated but away goes on the host's 託管 list: the seat and the ledger stay hers, the computer plays for her, and the shell takes
// her off the list the moment she is back (pauseCheck).
function keepAway(){if(!R||!G.seats)return;const sub=Array.isArray(G.sub)?G.sub.slice():[];let n=0;
 for(let s=0;s<4;s++)if(gone(s)){sub.push(G.seats[s]);n++}
 if(n)G.sub=sub}
// a host page that just came back (refresh) waits a moment for the guests to reconnect before it deals the next hand
let tick0=0;const settledIn=()=>!R||!G.seats||G.seats.every((id,s)=>!gone(s));
// four cards that cannot bust (aces as 1 make 11 or less): the fifth card is a sure 過五關, so the timeout takes it (review L5)
const sureFive=s=>{const h=G.bjHands[s]||[];return h.length===4&&score(h).lo<=11};
Object.assign(B,{
 cfg0:{r:2,b:20,s:15},cfgKey:'bjCfg',loadCfg(){try{return rules(JSON.parse(localStorage.getItem('bjCfg')||'null'))}catch{return rules()}},cfgFix(c){Object.assign(c,rules(c))},
 cfgPill:c=>`<span>莊</span><b>${c.r}</b><span>局</span><i>·</i><span>底</span><b>${c.b}</b><i>·</i><b>${c.s}</b><span>秒</span>`,   // values only, like 德州: the 755 LAN room top row has no room for the game's name or 每人當 (review M11)
 cfgSheet:()=>`<div class="opt"><span>當莊</span>${seg('r',[[2,'快打','每人 2 局'],[4,'續攤','每人 4 局']])}</div><div class="opt"><span>底</span>${seg('b',[[20,'小玩','20'],[50,'中注','50'],[100,'豪賭','100']])}</div><div class="opt"><span>行動</span>${seg('s',[[10,'快手','10 秒'],[15,'標準','15 秒'],[20,'悠閒','20 秒']])}</div>`,
 buyIn:c=>c.b*60,
 // The public presence of an old claude.ai room cannot keep the deck and the dealer's face-down card private.
 newGame(){if(R&&!R.setG){G.st='lobby';flashMsg('二十一點需要私密連線，請使用網路或 TURN 包廂。',true);bump();return}
  G.hand=0;G.stat=ids.map(()=>[0,0,0,0]);G.bjLast=[0,0,0,0];G.bjFast=0;startBet()},
 // {t:'bet',gid,hn,x} x = 1–3 底; {t:'hit'|'stand'|'dbl',gid,hn,at} at = actions taken this hand (not `n`: the shell's message number).
 // Refused unless this match, this hand, the right phase, her turn (not the dealer), before the deadline; nothing is coerced.
 act(s,a){if(!a||a.gid!==G.gid||a.hn!==G.hand||G.ph!=='play'||s<0||s>3)return;
  if(a.t==='bet'){if(G.bjPh==='bet'&&!expired()&&typeof a.x==='number'&&BETS.includes(a.x))betNow(s,a.x);return}
  if(a.t!=='hit'&&a.t!=='stand'&&a.t!=='dbl')return;
  if(G.bjPh!=='act'||s!==G.bjTurn||a.at!==G.bjAt||expired())return;move(s,a.t)},
 timers:clock,
 hostTick(){
  const before=G.bjDeadline;clock();if(before!==G.bjDeadline)bump();const now=Date.now(),f=fastAll()?1:0;if(G.bjFast!==f){G.bjFast=f;bump()}
  if(!tick0)tick0=now;
  if(G.ph==='end'){if(now>=G.bjNextAt&&(now-tick0>=6000||settledIn()))B.nextHand();return}
  if(G.ph!=='play')return;
  if(G.bjPh==='bet'){for(const s of players(G.bjDealer)){if(G.bjPh!=='bet')break;if(G.bjBets[s])continue;
    if(isBot(s)&&!gone(s)){if(now>=G.bjBotAt[s]||expired(now))betNow(s,betFor(ai[chr(s)],G.bjLast[s]))}else if(expired(now))betNow(s,1)}}   // time is up: one 底 (a computer seat never holds the table up; one who dropped while betting is treated like a slow one, review L9)
  else if(G.bjPh==='act'){const s=G.bjTurn;
   if(isBot(s)){if(now>=G.bjBotAt[s]||expired(now))move(s,decide(view(s),ai[chr(s)]).a)}else if(expired(now))move(s,sureFive(s)?'hit':'stand')}   // time is up: stand (a sure 過五關: hit)
  else if(G.bjPh==='dealer'){if(now>=G.bjStepAt)stepDealer()}},
 ended:()=>G.ph==='end',
 nextHand(){if(G.ph!=='end')return;G.hand++;if(G.hand>=total()){G.st='over';G.ph='';G.rdy=[0,0,0,0];bump();return}keepAway();assignSeats();startBet()},
 // the dealer never acts; betting never waits for anybody (10 s, then one 底); a player who finished (acting) needs nobody: her drop does not stop the table
 seatIdle:s=>G.ph!=='play'||s===G.bjDealer||G.bjPh==='dealer'||G.bjPh==='bet'||(G.bjPh==='act'&&!!G.bjDone?.[s]),
 redact:privateView,
 handKey:()=>(G.gid||'x')+':bj:'+G.hand,delta:()=>G.ph==='end'&&G.bjD?G.bjD.map(x=>x*cfg().b):null,
 histCfg:c=>[c.b,c.r,c.s],histStats:s=>(G.stat?.[s]||[0,0,0,0]).slice(0,4),
 // stats: whole items only (review M13): each item is one box; style.css wraps what does not fit onto a hidden second line, so a row never ends in half a word
 histRow:e=>{const st=e.s||[],it=(t,v,i)=>`<span class="bj-hs">${i?'・':''}${t}<b>${v}</b></span>`;return{rule:`莊 ${e.c?.[1]||2} 局・底 ${e.c?.[0]||20}`,stats:[st[0]?['黑傑克',st[0]]:0,st[1]?['過五關',st[1]]:0,['當莊',sgn(st[2]||0)],['單局最多贏',sgn(st[3]||0)]].filter(Boolean).map((x,i)=>it(x[0],x[1],i)).join('')}},   // 0 黑傑克 / 過五關 left out (L8)
 render:renderBJ,frame:frameBJ,
 ...(LOCAL?{testDeck(seq){rig=Array.isArray(seq)&&seq.every(c=>Number.isInteger(c)&&c>=0&&c<52)&&new Set(seq).size===seq.length?seq.slice():null}}:{})
});
/* ---------- screen ---------- */
// 2026-12-05 半圓賭桌（定稿 proto/bjseat/final2/）：直邊＝莊家那一側（粉燈條）。別人當莊：直邊在上，莊家坐上方正中、她的牌在桌面印好的
// 「莊家牌區」裡；左右家各一欄（牌 → 資訊列 → 座位），我在下方。我當莊：整張桌上下翻，莊家牌區在我面前，三位閒家在上方弧上（左、上、右）。
// 全桌一種牌：64px 寬（70:98）；完整露出的牌 cardFace(id,0)，被蓋住的用索引版 cardFace(id,4)。位置一律照邏輯寬高（RW×RH）算，寫在 inline style。
// ZC: the dealer's cards inside her frame; ZP: her points and net, inside the same frame on its right (review7 M4); SB／HZ: the upright and the across seats
const CW=64,CH=89.6,BMAX=200,SMAX=144,STEP=34,ZC=208,ZP=78,ZW=ZC+ZP,ZH=100,FT=56,SB=120,HZ=206;
// effect timing and what this tab has already drawn: this module only, never G
const ui={cutUntil:0,swapUntil:0,dlKey:'',dlSeen:-1,mode:'',key:'',ev:-1,seen:[0,0,0,0],dealEnd:0,pend:false,flip:'',autoOff:'',want:null,wantV:-1,retryAt:0,off:0,nowSeen:null,endKey:'',endSeen:0,geo:null,edge:{k:'',v:40}};
function mount(){let el=$('bj-game');if(el)return el;el=document.createElement('div');el.id='bj-game';
 el.innerHTML=`<div class="bj-felt"></div><div class="bj-zbox"></div><div class="bj-zlab">莊家</div><div class="bj-pay">黑傑克 1.5 倍・過五關 2 倍</div><b id="bj-swap"></b>`+
  `<header class="bj-head"><div class="bj-ttl"><b>二十一點</b><small id="bj-prog"></small></div><div class="bj-tools"><button id="bj-auto">託管</button><button id="bj-set">設定</button></div></header>`+
  `<div id="bj-seats"></div><div id="bj-mine"><div class="bj-hand"></div><div class="bj-inf"></div><div class="bj-dcol"></div></div>`+
  `<div id="bj-me"></div><div id="bj-stat"><b id="bj-say"></b><span id="bj-sub"></span></div><div id="bj-btns"></div><div id="bj-fx"></div><section id="bj-res" hidden></section>`;
 root.appendChild(el);el.addEventListener('click',onClick);return el}
function put(id,html){const e=$(id);if(e&&e._h!==html){e._h=html;e.innerHTML=html}}
function setH(e,h){if(e._h!==h){e._h=h;e.innerHTML=h}}
function portrait(s,key='n'){const a=window.AVATARS?.[chr(s)]||{};if(!a[key])key='n';const wide=(a.nx||[]).includes(key);return `<div class="bj-win ${wide?'bj-wide':''}">${a[key]?`<img alt="${esc(BOTS[chr(s)]||'')}" src="${a[key]}" draggable="false">`:''}</div>`}
const who=s=>s===mySeat()?'你':esc(nameOf(s));
// the host's clock as this tab estimates it: a guest takes the host's stamp (G.bjNow) when a new one arrives and counts on by her own clock,
// so a device whose clock is off still shows the right seconds (the first stamp after joining may be old, so it is only noted)
function hostNow(){if(!R||isHost)return Date.now();const t=G.bjNow;if(typeof t==='number'&&t!==ui.nowSeen){if(ui.nowSeen!=null)ui.off=t-Date.now();ui.nowSeen=t}return Date.now()+ui.off}
const secs=t=>Math.max(0,Math.ceil(((t||0)-hostNow())/1000));
function myView(){const me=mySeat(),turn=G.st==='play'&&G.ph==='play'&&G.bjPh==='act'&&G.bjTurn===me&&me>=0&&!G.pz;return{me,turn,L:turn?legal(G,me):null}}
function canAct(){return myView().turn&&!pending&&!myAuto&&!AUTO&&!(ui.want&&wanted())}   // a move on its way (H2) is not chosen twice
function canBet(){const me=mySeat();return G.st==='play'&&G.ph==='play'&&G.bjPh==='bet'&&me>=0&&me!==G.bjDealer&&!G.bjBets[me]&&!G.pz&&!pending&&!myAuto&&!AUTO&&!(ui.want&&wanted())}
const settled=()=>Date.now()>=ui.dealEnd;
const cutOn=()=>Date.now()<ui.cutUntil;   // round 4 item 7: the 黑傑克／過五關 banner is up: the seat's own tag waits until it is gone
// who is counting down right now: the player acting, or (betting) every player who has not bet yet. Her clock sits on her own name plate,
// in every phase and for every seat (review H3: 資訊要有歸屬); during the change-of-dealer move the clocks wait (display only)
const ticking=s=>G.st==='play'&&G.ph==='play'&&s>=0&&(G.bjPh==='act'?G.bjTurn===s:G.bjPh==='bet'&&s!==G.bjDealer&&!G.bjBets?.[s]);
const clockHTML=(s,cid)=>ticking(s)&&Date.now()>=ui.swapUntil?`<em class="bj-clock" id="${cid}"></em>`:'';
// whose move it is (pink means only this): the player acting, the dealer while she opens and draws, every player still to bet
const lit=s=>G.st==='play'&&G.ph==='play'&&!G.pz&&s>=0&&(G.bjPh==='act'?G.bjTurn===s:G.bjPh==='dealer'?s===G.bjDealer:G.bjPh==='bet'&&s!==G.bjDealer&&!G.bjBets?.[s]);
// the plate's first cell: the real playing order (the dealer's next seat first, clockwise), 莊 (cyan) for the dealer.
// done (cyan) once she has finished, now (pink) while she acts, grey before her turn
// betting is simultaneous: the cell stays (no jump) but shows no number then (review7 M3: 1／2／3 read as 底)
function ordHTML(s){const D=G.bjDealer;if(s===D)return '<span class="bj-ord bj-odl">莊</span>';const n=players(D).indexOf(s)+1;if(n<1)return '';
 if(G.ph==='play'&&G.bjPh==='bet')return '<span class="bj-ord"></span>';
 const st=G.ph==='end'||G.bjPh==='dealer'?' bj-odone':G.bjPh==='act'?(G.bjTurn===s&&G.ph==='play'?' bj-onow':G.bjDone?.[s]?' bj-odone':''):'';
 return `<span class="bj-ord${st}">${n}</span>`}
const dealNo=()=>{const r=cfg().r;return `第 <i>${G.hand%r+1}／${r}</i> 局`};   // review7 M5: short, the name comes first
const dealTag=()=>{const r=cfg().r;return `<em class="bj-dno">莊 <i>${G.hand%r+1}／${r}</i></em>`};   // my plate: where a player's clock sits (the dealer has none)
// Where each of the other three seats is drawn (G's seat numbers, the playing order and redact are unchanged; only the place on screen).
// 0 = the bottom (me, or seat 0 for a spectator), 1 right, 3 left, 2 top = the dealer; whoever sat across moves to the side the dealer left.
// When I deal, the three players sit on the arc in playing order: 4 left, 5 top, 6 right.
function placeOf(s){const pov=Math.max(0,mySeat()),D=G.bjDealer,rel=(s-pov+4)%4;if(!rel)return 0;
 if(!(D>=0&&D<4))return rel;
 if(D===pov)return 4+players(D).indexOf(s);
 return s===D?2:rel===2?(D-pov+4)%4:rel}
const sideOf=s=>{const p=placeOf(s);return p===4?3:p===6?1:p===5?2:p};   // the cut-in comes in from her side of the table
const sgn=n=>fmt(n).replace(/\d+/,d=>(+d).toLocaleString('en-US'));   // round 7 item 2: signed amounts with thousands (+1,200), no $ (that is money())
// the --edge variable in logical px (cached per window size)
function edgePx(el){const k=RW+'x'+RH;if(ui.edge.k!==k){const p=document.createElement('i');p.style.cssText='position:absolute;visibility:hidden;width:var(--edge);height:0';el.appendChild(p);ui.edge={k,v:p.offsetWidth||40};p.remove()}return ui.edge.v}
// the table's geometry for this window (the mock's 755×395 numbers, measured from the bottom for my row and from the top for the dealer's)
function geo(el,up){const W=RW,H=RH,E=edgePx(el),cx=W/2,BOT=H-20,STR=BOT-48,RAIL=STR-5,SX=E+6,MY=RAIL-3-CH,fi=Math.max(14,E-26);
 const g={W,H,E,cx,STR,RAIL,SX,up,fi};
 if(!up){g.felt=[FT,RAIL];g.zy=FT+4;const sy=FT+8;
  g.zx=cx-ZW/2;
  g.P={2:{sb:{x:cx-HZ/2,y:3,hz:1},hand:{x:g.zx+ZC/2,y:sy,al:'c',big:1},dcol:{x:g.zx+ZC,y:sy}},
   3:{hand:{x:SX,y:sy,al:'l'},inf:{x:SX,y:sy+CH+4,w:SMAX,h:26},sb:{x:SX,y:sy+CH+4+32}},
   1:{hand:{x:W-SX,y:sy,al:'r'},inf:{x:W-SX-SMAX,y:sy+CH+4,w:SMAX,h:26,r:1},sb:{x:W-SX-SB,y:sy+CH+4+32}},
   0:{hand:{x:cx,y:MY,al:'c',big:1},inf:{x:cx-BMAX/2,y:MY-36,w:BMAX,h:30,big:1}}};
  g.payY=Math.round((g.zy+ZH+MY-36)/2)-7;g.cutY=MY-94}
 else{g.felt=[22,RAIL];g.zy=RAIL-3-ZH;g.zx=cx-ZW/2;const cy=RAIL-3-CH,ry=cy-30;
  g.P={5:{sb:{x:cx-HZ/2,y:3,hz:1},hand:{x:cx,y:60,al:'c'},inf:{x:cx-SMAX/2,y:60+CH+4,w:SMAX,h:26}},
   4:{sb:{x:SX,y:ry-6-78},inf:{x:SX,y:ry,w:SMAX,h:26},hand:{x:SX,y:cy,al:'l'}},
   6:{sb:{x:W-SX-SB,y:ry-6-78},inf:{x:W-SX-SMAX,y:ry,w:SMAX,h:26,r:1},hand:{x:W-SX,y:cy,al:'r'}},
   0:{hand:{x:g.zx+ZC/2,y:MY,al:'c',big:1},dcol:{x:g.zx+ZC,y:MY}}};
  g.payY=Math.round((60+CH+4+26+g.zy)/2)-7;g.cutY=g.zy-94}
 return g}
const px=v=>Math.round(v*10)/10+'px';
function place(e,p,w,h){if(!p){e.hidden=true;return}e.hidden=false;const s=e.style,l=px(p.x),t=px(p.y);if(s.left!==l)s.left=l;if(s.top!==t)s.top=t;if(w!=null){const ww=px(w);if(s.width!==ww)s.width=ww}if(h!=null){const hh=px(h);if(s.height!==hh)s.height=hh}}
// One hand, kept element by element across redraws, so a new card slides in alone and the others close up (left / width, 0.2 s).
// 1–3 cards side by side (me and the dealer; 1–2 for the others), more overlap: step = min(34, (widest − 64) ÷ (n − 1)).
function drawHand(box,s,a){const h=G.bjHands?.[s]||[],D=G.bjDealer,back=s===D&&G.bjHole!=null&&h.length===1,items=h.map(c=>({k:'c'+c,c}));if(back)items.push({k:'bk'});
 const n=items.length,full=a.big?3:2,maxW=a.big?BMAX:SMAX,st=n<2?0:n<=full?CW+4:Math.min(STEP,(maxW-CW)/(n-1)),tw=n?CW+(n-1)*st:0;
 place(box,{x:a.al==='c'?a.x-tw/2:a.al==='r'?a.x-tw:a.x,y:a.y},tw,CH);
 const n0=ui.seen[s],order=[...players(D),D].indexOf(s),still=quick()||calm(),kids=[...box.children];
 items.forEach((it,i)=>{let e=kids[i];
  if(!e||e.dataset.k!==it.k){const ne=document.createElement('span');ne.dataset.k=it.k;
   if(it.k==='bk'){ne.className='bj-c'+(!still&&n0===0&&ui.opening?' bj-in':'');ne.style.setProperty('--d',(4+order)*.12+'s');ne.innerHTML='<i class="bj-back"></i>'}
   else{const i0=i,fresh=i0>=n0&&!still,open=G.bjPh!=='bet'&&i0<2&&ui.opening,flip=s===D&&i0===1&&ui.flip===ui.key;
    ne.className='bj-c'+(fresh?(flip?' bj-flip':' bj-in'):'');ne.style.setProperty('--d',(open?(i0*4+order)*.12:0)+'s');ne.innerHTML=`<img alt="${label(it.c)}" draggable="false">`}
   ne.style.left=px(i*st);
   if(e)box.replaceChild(ne,e);else box.appendChild(ne);e=ne}
  const l=px(i*st);if(e.style.left!==l)e.style.left=l;e.style.zIndex=i;
  if(it.c!=null){const img=e.firstChild,src=cardFace(it.c,i<n-1&&st<CW?4:0);if(img.getAttribute('src')!==src)img.setAttribute('src',src)}});
 for(let i=kids.length-1;i>=n;i--)if(box.children[i])box.children[i].remove()}
// a player's info row: [points][tag] at the cards' outer end, [bet ring + chips][amount] at the inner end; mirrored for the right seat.
// Settled: the ring empties and the amount becomes the hand's result (amber / red / grey, no $), 勝／負／和 in the tag's place.
function tagOf(s){const end=G.ph==='end'&&settled()&&G.bjD;if(end){const d=G.bjD[s];return `<em class="bj-tag bj-t-${d>0?'w':d<0?'l':'p'}">${d>0?'勝':d<0?'負':'和'}</em>`}
 if(!settled())return '';const k=G.bjOut?.[s]?.k;
 if(k==='bust')return '<em class="bj-tag bj-t-bust">爆</em>';
 if(k==='five'||k==='bj')return cutOn()?'':`<em class="bj-tag bj-t-hot">${k==='bj'?'黑傑克':'過五關'}</em>`;
 if(G.bjDbl?.[s])return '<em class="bj-tag bj-t-dbl">加倍</em>';
 if(G.bjPh==='act'&&G.bjDone?.[s]||G.bjPh==='dealer')return '<em class="bj-tag bj-t-st">停牌</em>';return ''}
const ptsHTML=(h,hole)=>h.length?`<span class="bj-pts${score(h).t>21?' bj-over':''}">${hole&&score(h).t===11?'A':showScore(h)}${hole?'<u>＋?</u>':''}</span>`:'';
const ring=(n,ask)=>`<span class="bj-ring${ask?' bj-ask':''}">${'<i></i>'.repeat(n)}</span>`;
function infHTML(s){const h=G.bjHands?.[s]||[],b=cfg().b,me=mySeat(),bet=G.bjBets?.[s]||0,end=G.ph==='end'&&settled()&&G.bjD;
 let bg;
 if(end){const v=G.bjD[s]*b;bg=`<span class="bj-net${v<0?' bj-neg':v?'':' bj-zero'}">${v?sgn(v):'0'}</span>`}
 else if(bet)bg=ring(G.bjDbl?.[s]?2:1)+`<span class="bj-amt">${money(bet*b)}</span>`;
 else if(G.bjPh==='bet'&&G.ph==='play'&&s===me&&me>=0)bg='<span class="bj-hint">請下注</span>'+ring(0,1);
 else bg='';   // review7 S4: no empty ring before she bets (S3: none once settled either)
 return `<div class="bj-ig">${ptsHTML(h,false)}${tagOf(s)}</div><div class="bj-bg">${bg}</div>`}
// the dealer's column, right of her printed frame: points (her face-down card as "6＋?", a lone ace "A＋?"), 爆／黑傑克, her net once settled
function dcolHTML(s){const h=G.bjHands?.[s]||[],hole=G.bjHole!=null&&h.length===1,b=cfg().b,end=G.ph==='end'&&settled()&&G.bjD;
 const t=!settled()?'':G.bjDbj?(cutOn()?'':'<em class="bj-tag bj-t-hot">黑傑克</em>'):score(h).t>21?'<em class="bj-tag bj-t-bust">爆</em>':'';
 const v=end?G.bjD[s]*b:0;return ptsHTML(h,hole)+t+(end?`<span class="bj-net${v<0?' bj-neg':v?'':' bj-zero'}">${v?sgn(v):'0'}</span>`:'')}
// a seat (portrait + name plate, one piece): upright 90×78 at the sides; across (172×52) for whoever sits at the top middle
function sbHTML(s,hz){const D=G.bjDealer,au=autoTag(s)?'<em class="bj-au">託管</em>':'';
 const key=G.ph==='end'&&settled()&&G.bjD?.[s]>0&&G.bjOut?.[s]?'n2':'n';
 const pl=s===D?`<div class="bj-plate">${ordHTML(s)}<div class="bj-pn"><b>${esc(nameOf(s))}</b><small>${dealNo()}</small></div></div>`
  :`<div class="bj-plate">${ordHTML(s)}<b>${esc(nameOf(s))}</b>${clockHTML(s,'bj-clock'+s)}</div>`;
 return portrait(s,key)+pl+au}
// One element per seat, kept across redraws, so a seat moving to its new place when the deal passes can slide there (FLIP, transform only)
function seatEls(){const host=$('bj-seats'),pov=Math.max(0,mySeat()),list=[1,2,3].map(r=>(pov+r)%4);
 for(const e of [...host.children])if(!list.includes(+e.dataset.bjSeat))e.remove();
 return list.map(s=>{let e=host.querySelector(`[data-bj-seat="${s}"]`);if(!e){e=document.createElement('div');e.className='bj-seat';e.dataset.bjSeat=s;e.innerHTML='<div class="bj-sb"></div><div class="bj-hand"></div><div class="bj-inf"></div><div class="bj-dcol"></div>';host.appendChild(e)}return [s,e]})}
function drawSeat(s,e,p,me){const D=G.bjDealer,[sb,hd,inf,dc]=me?[null,...e.children]:e.children;
 if(sb){const cls=`bj-sb${p.sb.hz?' bj-hz':''}${lit(s)?' bj-on':''}`;if(sb.className!==cls)sb.className=cls;place(sb,p.sb);setH(sb,sbHTML(s,p.sb.hz))}
 drawHand(hd,s,p.hand);
 if(s!==D&&p.inf){const cls=`bj-inf${p.inf.r?' bj-r':''}${p.inf.big?' bj-ib':''}`;if(inf.className!==cls)inf.className=cls;place(inf,p.inf,p.inf.w,p.inf.h);setH(inf,infHTML(s))}else inf.hidden=true;
 if(s===D&&p.dcol){place(dc,p.dcol);setH(dc,dcolHTML(s))}else dc.hidden=true}
function drawTable(el,swap){const D=G.bjDealer,pov=Math.max(0,mySeat()),up=D===pov,g=ui.geo=geo(el,up);
 // the felt and what is printed on it
 const f=el.querySelector('.bj-felt'),fc=`bj-felt ${up?'bj-up':'bj-dn'}`;if(f.className!==fc)f.className=fc;
 Object.assign(f.style,{left:g.fi+'px',right:g.fi+'px',top:g.felt[0]+'px',height:(g.felt[1]-g.felt[0])+'px'});
 Object.assign(el.querySelector('.bj-zbox').style,{left:px(g.zx),top:px(g.zy),width:ZW+'px',height:ZH+'px'});
 Object.assign(el.querySelector('.bj-zlab').style,{left:px(g.zx-20),top:px(g.zy+6)});
 Object.assign(el.querySelector('.bj-pay').style,{left:px(g.cx),top:px(g.payY)});Object.assign($('bj-swap').style,{left:px(g.cx),top:px(g.payY-4)});
 const els=seatEls(),parts=e=>[...e.children].filter(c=>!c.hidden);
 const first=swap?els.map(([,e])=>parts(e).map(c=>[c,c.getBoundingClientRect()])):null;
 if(swap)for(const [,e] of els)for(const c of e.children){c.style.transition='none';c.style.transform=''}
 for(const [s,e] of els)drawSeat(s,e,g.P[placeOf(s)],false);
 drawSeat(pov,$('bj-mine'),g.P[0],true);
 if(!swap)return;
 // FLIP: each part slides from where it was (the shape changes at once: an upright seat becomes the across one at the top)
 for(const list of first)for(const [c,a] of list){if(c.hidden)continue;const b=c.getBoundingClientRect();if(!a.width||!b.width)continue;
  const k=c.offsetWidth/b.width||1,dx=(a.left+a.width/2-b.left-b.width/2)*k,dy=(a.top+a.height/2-b.top-b.height/2)*k;   // k: the shell's page zoom
  if(Math.abs(dx)<1&&Math.abs(dy)<1)continue;
  c.style.transform=`translate(${dx}px,${dy}px)`;c.getBoundingClientRect();c.style.transition='transform 1s cubic-bezier(.25,.8,.25,1)';c.style.transform=''}}
// the bottom right when there are no buttons: what the table is waiting for (one plain line, no glow)
function status(me){const D=G.bjDealer;
 if(G.st!=='play')return['',''];
 if(G.pz)return['牌局暫停',''];
 if(G.ph==='end'){if(!settled())return['發牌…',''];return['',`<i id="bj-nx"></i> 秒後下一局${!R&&!myAuto&&!AUTO?'・點一下繼續':''}`]}
 if(G.bjPh==='bet'){if(me>=0&&me!==D&&!G.bjBets[me])return['',''];return[me===D?'等閒家下注…':'等其他人下注…','']}
 if(G.bjPh==='act'){if(!settled())return['發牌…',''];if(G.bjTurn===me&&me>=0)return['',''];return[`等 ${who(G.bjTurn)} 行動…`,'']}
 if(G.bjPh==='dealer')return[G.bjHole!=null?'莊家翻牌…':'莊家補牌中…',''];return['','']}
function renderBJ(){
 const el=mount(),on=G.game==='bj'&&(G.st==='play'||G.st==='over');el.hidden=!on;if(!on)return;
 show('table',false);show('result',false);
 const key=B.handKey();if(ui.key!==key){ui.key=key;ui.seen=[0,0,0,0];ui.dealEnd=0;ui.opening=false}
 events();
 const{me,turn,L}=myView(),over=G.st==='over',D=G.bjDealer;
 $('bj-res').hidden=!over;el.classList.toggle('bj-resOn',over);if(over)renderRes();
 if(over&&R&&myAuto&&me>=0&&ui.autoOff!==G.gid){ui.autoOff=G.gid;setTimeout(()=>{if(G.st==='over'&&myAuto)$('auto').click()},0)}   // 託管 ends with the match, so 再來一場 counts this player
 $('bj-auto').textContent=myAuto?'取消託管':'託管';$('bj-auto').hidden=me<0;   // a spectator has no hand to hand over (round 4 item 5)
 el.classList.toggle('bj-still',quick()||calm());
 const h=Math.min(G.hand,total()-1);
 put('bj-prog',G.st!=='play'?'':`第 <i>${h+1}／${total()}</i> 局・底 <i>${cfg().b}</i>`);
 const pov=Math.max(0,me);let swap=false,flipT=false;
 // the deal passed to someone else since this tab last drew (a guest: from the moment she sees the new hand): ~1 s, display only (the host's
 // deadlines do not wait). The same table: the seats slide to their new places. The table turned over (I deal now, or I just stopped): the felt and
 // the seats fade in from the turn (sliding everything across a flipped table reads as chaos). Not with quick play, 託管 for all or reduced motion.
 if(G.st==='play'&&D>=0){const k=G.gid+':'+pov,m=D===pov?'up':'dn';
  if(ui.dlKey===k&&ui.dlSeen!==D&&!quick()&&!calm()){ui.swapUntil=Date.now()+1100;if(ui.mode&&ui.mode!==m)flipT=true;else swap=true}
  ui.dlKey=k;ui.dlSeen=D;ui.mode=m}
 if(flipT){el.classList.remove('bj-tflip');void el.offsetWidth;el.classList.add('bj-tflip');clearTimeout(ui.tft);ui.tft=setTimeout(()=>el.classList.remove('bj-tflip'),900)}
 const swapping=G.st==='play'&&G.ph==='play'&&Date.now()<ui.swapUntil;
 put('bj-swap',swapping?(D===pov?'換你當莊':`換莊：${esc(nameOf(D))}`):'');el.classList.toggle('bj-swapping',swapping);
 if(G.st==='play')drawTable(el,swap);
 // my plate bottom left: [order or 莊][the face I play as (= the banner's art, review2 M9)][name + clock (as the dealer: 莊 k／r) / balance].
 // A spectator sees seat 0's plate drawn like any seat (no tag, no balance); that she is watching is said bottom right (review7 M2)
 const spec=me<0&&G.st==='play',ps=spec?0:me,face=ps<0?'':window.AVATARS?.[chr(ps)]?.a,iDeal=ps>=0&&ps===D;
 const bal=spec?'':`餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i>`;
 put('bj-me',ps<0||G.st!=='play'?'':`${ordHTML(ps)}<span class="bj-mface">${face?`<img alt="${esc(BOTS[chr(ps)]||'')}" src="${face}" draggable="false">`:''}${autoTag(ps)?'<em class="bj-au">託管</em>':''}</span>`+
  `<div class="bj-mtxt"><div class="bj-ml1"><b>${esc(nameOf(ps))}</b>${iDeal?dealTag():clockHTML(ps,spec?'bj-clock0':'bj-clockme')}</div>${bal?`<small class="bj-bal">${bal}</small>`:''}</div>`);
 $('bj-me').classList.toggle('bj-on',ps>=0&&lit(ps));
 if(G.ph==='end'&&settled()&&ui.endKey!==key){ui.endKey=key;ui.endSeen=Date.now()}   // the result is on screen from now (a tap may skip it 0.5 s later)
 // buttons, bottom right: betting (1/2/3 底 with the amount, lit until I bet), acting on my turn (加倍 cyan, the secondary move; 停牌 要牌 pink)
 let bh='';const b=cfg().b;
 if(me>=0&&G.st==='play'&&G.ph==='play'){
  if(G.bjPh==='bet'&&me!==D&&!G.bjBets[me]){const cb=canBet();bh=BETS.map(x=>`<button data-bj-bet="${x}" ${cb?'':'disabled'}>${x} 底<i>${money(x*b)}</i></button>`).join('')}
  else if(turn&&!G.bjDone[me]){const ok=canAct()&&!!L&&settled();
   bh=`<button id="bj-dbl" ${ok&&L.dbl?'':'disabled'}>加倍<i>+${money((G.bjBets[me]||1)*b)}</i></button><span class="bj-pair"><button id="bj-stand" ${ok?'':'disabled'}>停牌</button><button id="bj-hit" ${ok?'':'disabled'}>要牌</button></span>`}}
 put('bj-btns',bh);$('bj-btns').classList.toggle('bj-act',bh.includes('bj-dbl'));$('bj-btns').classList.toggle('bj-lit',!!bh);
 let[say,sub]=bh?['','']:status(me);
 if(spec)say='<span class="bj-spt">旁觀中</span>・下一局入座'+(say?'・'+say:'');   // plain words, not a button: she takes a seat when the next hand starts
 put('bj-say',say);put('bj-sub',sub);
 for(let s=0;s<4;s++)ui.seen[s]=(G.bjHands?.[s]||[]).length;
 frameBJ()}
// Sounds and the cut-ins follow the host's events (G.ev); a tab that missed events just draws the latest state.
function events(){const e=G.ev;if(!e)return;if(ui.ev<0||e.n<ui.ev){ui.ev=e.n;return}if(e.n===ui.ev)return;const skip=e.n>ui.ev+1;ui.ev=e.n;if(skip)return;
 const me=mySeat(),snd=(k,t=0)=>setTimeout(()=>{try{sfx(k)}catch{}},t),q=quick()||calm();
 if(e.t==='bj:bet')snd('pick');
 else if(e.t==='bj:deal'||e.t==='bj:dbj'){ui.opening=true;const ms=dealMs();ui.dealEnd=Date.now()+ms;if(!q)for(let i=0;i<8;i++)snd('clack',i*120+60);
  setTimeout(()=>{ui.opening=false;
   if(e.t==='bj:dbj')cutIn(G.bjDealer,'莊家黑傑克','','閒家都輸，同是黑傑克的退回');
   else{const bj=players(G.bjDealer).filter(s=>G.bjOut?.[s]?.k==='bj');if(bj.length)cutIn(bj[0],'黑傑克！',bj.map(who).join('、'),'贏 1.5 倍')}
   renderBJ();
   if(e.t==='bj:dbj')snd(me>=0&&G.bjD?.[me]<0?'lose':me===G.bjDealer?'win':'other',300);
   else if(G.bjPh==='act'&&G.bjTurn===me&&me>=0)snd('turn',200)},ms)}
 else if(e.t==='bj:hit'||e.t==='bj:flip'||e.t==='bj:draw'){snd('clack');if(e.t==='bj:flip')ui.flip=ui.key}
 else if(e.t==='bj:stand')snd('tick');
 else if(e.t==='bj:dbl')snd('chi');
 else if(e.t==='bj:bust'){snd('clack');snd(e.s===me?'lose':'pick',220)}
 else if(e.t==='bj:five'){snd('clack');snd('pon',200);cutIn(e.s,'過五關！',who(e.s),'五張沒爆，贏 2 倍')}
 else if(e.t==='bj:end'){const d=G.bjD?.[me];snd(me<0?'other':d>0?'win':d<0?'lose':'other',300)}
 if(e.t!=='bj:deal'&&e.t!=='bj:dbj'&&G.ph==='play'&&G.bjPh==='act'&&G.bjTurn===me&&me>=0&&e.s!==me)snd('turn',220)}
// 黑傑克／過五關: her `p` art and big neon words, once (~1.2 s). The banner stays between the side seats (their points and bets stay in view,
// review M10 / L4) and her art comes in from her own side of the table (me: from below), next to her name in big letters
function cutIn(s,big,names,small){if(quick()||s==null||s<0)return;const a=window.AVATARS?.[chr(s)]||{},d=document.createElement('div'),me=mySeat(),pov=Math.max(0,me);
 d.className='bj-cut bj-from'+sideOf(s);const g=ui.geo;if(g)Object.assign(d.style,{left:px(g.SX+SMAX+10),right:px(g.SX+SMAX+10),top:px(g.cutY)});
 d.innerHTML=`${a.p?`<img alt="" src="${a.p}">`:''}<div class="bj-cutt">${names?`<em>${names}</em>`:''}<b>${big}</b><span>${small}</span></div>`;$('bj-fx').appendChild(d);const ms=calm()?900:1250;ui.cutUntil=Date.now()+ms;setTimeout(()=>{d.remove();renderBJ()},ms)}   // set before the frame that shows the hand is drawn (events() runs first; the deal calls cutIn before renderBJ)
function renderRes(){
 const el=$('bj-res'),k=G.gid+':'+G.st+':'+(G.rdy||[]).join('')+':'+myAuto;if(el.dataset.key===k)return;el.dataset.key=k;
 const me=mySeat(),hum=R&&humans().length>1,order=ids.slice().sort((a,b)=>G.score[b]-G.score[a]);
 const ready=hum?`<span class="bj-ready">${humans().filter(s=>G.rdy?.[s]).length}／${humans().length} 人準備</span>`:'';
 const short=me>=0&&G.bk&&G.bk[meId()]<B.buyIn(cfg());
 const head=`<header class="bj-rh"><div><small>整場結束・共 ${total()} 局</small><h2>今晚的勝負</h2></div><div><span class="bj-hbal">你的餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i></span>${ready}`+
  (me<0?'':short?`<button data-bj-bank class="bj-primary">餘額不足・去錢莊</button>`:`<button data-bj-next class="bj-primary" ${R&&G.rdy?.[me]?'disabled':''}>${R&&G.rdy?.[me]?'已準備':'再來一場'}</button>`)+`<button data-bj-leave>離開</button></div></header>`;   // a spectator has nothing to be ready for
 const person=(s,note)=>`<button class="bj-person" data-bj-prof="${s}">${portrait(s)}<b>${esc(nameOf(s))}${s===me?'<s>你</s>':''}</b>${note?`<small>${note}</small>`:''}</button>`;
 const art=window.AVATARS?.[chr(order[0])]||{},wsrc=art.W||(art.Wp&&art.Wp[0])||art.n||'';
 const rows=order.map(s=>{const rank=order.findIndex(p=>G.score[p]===G.score[s])+1,st=G.stat?.[s]||[0,0,0,0];
  return `<div class="bj-row${s===me?' bj-mine':''}"><span class="bj-rank">${rank}</span>${person(s,hum&&G.rdy?.[s]?'已準備':'')}<div class="bj-ostat">${[st[0]?`黑傑克 <i>${st[0]}</i>`:'',st[1]?`過五關 <i>${st[1]}</i>`:'',st[2]?`當莊 <i class="${st[2]<0?'bj-neg':''}">${sgn(st[2])}</i>`:''].filter(Boolean).join('・')}</div><strong class="${G.score[s]<0?'bj-neg':''}">${sgn(G.score[s])}</strong></div>`}).join('');
 el.innerHTML=head+`<div class="bj-rbody"><div class="bj-rart">${wsrc?`<img alt="" src="${wsrc}">`:''}</div><div class="bj-rows">${rows}</div></div>`}
function frameBJ(){
 const el=$('bj-game');if(!el||el.hidden)return;
 if(ui.swapUntil&&Date.now()>=ui.swapUntil){ui.swapUntil=0;for(const c of el.querySelectorAll('.bj-seat>*'))c.style.transition=c.style.transform='';renderBJ();return}   // the 換莊 line steps aside for the phase's own words
 if(G.pz&&G.ph==='play'&&isHost)clock();   // host: note the pause so the step restarts with a full clock
 if(pending!==ui.pend){ui.pend=pending;renderBJ();return}   // the shell drops pending after 2.5 s without telling the game: redraw the controls
 if(ui.dealEnd&&settled()&&ui.dealEnd!==ui.drawnEnd){ui.drawnEnd=ui.dealEnd;renderBJ();return}
 const t=secs(G.bjDeadline),hot=t<=5&&!G.pz,txt=G.pz?'暫停':String(t);
  for(const c of el.querySelectorAll('.bj-clock'))if(c.textContent!==txt||c.classList.contains('bj-low')!==hot){c.textContent=txt;c.classList.toggle('bj-low',hot);c.classList.toggle('bj-pz',!!G.pz)}   // not bj-hot: that is the 黑傑克 tag (review L4)
 resend();
 const nx=$('bj-nx');if(nx){const v=String(secs(G.bjNextAt));if(nx.textContent!==v)nx.textContent=v}}
// Review H2: the shell takes a guest's action only if it carries the host's current state version; betting is simultaneous, so another bet
// landing first dropped hers without a word. What she chose is kept here and sent again until the host's state shows it (or it no longer
// applies). The host takes it once: a second bet is refused (bjBets), a second move carries an old action count (bjAt).
function send(a){ui.want=a;ui.wantV=G.v;ui.retryAt=Date.now()+800;doAct(a)}
function wanted(){const w=ui.want,me=mySeat();if(!w||me<0||myAuto||AUTO||G.st!=='play'||G.ph!=='play'||w.gid!==G.gid||w.hn!==G.hand)return false;
 return w.t==='bet'?G.bjPh==='bet'&&!G.bjBets[me]:G.bjPh==='act'&&G.bjTurn===me&&G.bjAt===w.at}
function resend(){if(!ui.want)return;if(!wanted()){ui.want=null;return}
 if(pending||G.pz||isHost)return;if(G.v===ui.wantV&&Date.now()<ui.retryAt)return;   // as soon as a newer state shows it was not taken, else every 0.8 s
 ui.wantV=G.v;ui.retryAt=Date.now()+800;doAct(ui.want)}
function onClick(e){
 const b=e.target.closest('button');
 if(!b){if(G.st==='play'&&G.ph==='end'&&!R&&settled()&&ui.endSeen&&Date.now()-ui.endSeen>=500&&!e.target.closest('#bj-res'))doAct({t:'next'});return}   // practice: tap to deal the next hand now (once the result has been up 0.5 s, review L3)
 if(b.id==='bj-set'){$('cfgBtn').click();return}
 if(b.id==='bj-auto'){$('auto').click();return}
 if(b.hasAttribute('data-bj-next')){doAct({t:'next'});renderBJ();return}
 if(b.hasAttribute('data-bj-leave')){leaveRoom();return}
 if(b.hasAttribute('data-bj-bank')){try{sessionStorage.setItem('mjBank','1')}catch{}leaveRoom();return}   // the shell opens the bank on the street (as mahjong's 餘額不足・去錢莊)
 if(b.hasAttribute('data-bj-prof')){openProf(chr(+b.dataset.bjProf));return}
 if(b.hasAttribute('data-bj-bet')){if(!canBet())return;try{sfx('pick')}catch{}send({t:'bet',gid:G.gid,hn:G.hand,x:+b.dataset.bjBet});renderBJ();return}
 if(!canAct()||!settled())return;const{L}=myView();if(!L)return;
 const a=b.id==='bj-hit'?'hit':b.id==='bj-stand'?'stand':b.id==='bj-dbl'&&L.dbl?'dbl':'';
 if(a){send({t:a,gid:G.gid,hn:G.hand,at:G.bjAt});renderBJ()}}
