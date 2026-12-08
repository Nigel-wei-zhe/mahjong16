import {RANKS,label,score,handName,startName,newHand,legal,apply,dealStreet,showdown,pots,chipsAfter,levelOf,paceOf,blindsAt,bustOrder,PRIZE,nextButton,redact as privateView} from './engine.mjs';
import {profileFor,decide,newNotes,noteHand} from './ai.mjs';
import {cardFace} from '../c13/cards.mjs';
import {MEASURED} from './stats.mjs';
import * as coach from './coach.mjs';
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);document.head.appendChild(css);
const B=GAMES.holdem,ids=[0,1,2,3];
const ai=TRAIT.map((t,i)=>({...profileFor(t),g:MEASURED[i].grade}));
// the profile card draws the second number as a lower-is-better one (like 放槍率 in mahjong): showdowns lost
GAME_AI.holdem={name:'德州撲克',ai,stat:MEASURED.map(x=>[x.vpip,+(100-x.sdw).toFixed(1)]),lab:['入池率','攤牌輸率'],styd:{
 均衡:'照牌力和位置打，該下注就下注，該放就放。',緊兇:'起手挑得嚴，可是一進場就積極加注，偶爾演一手詐唬。',穩守:'只玩好牌，很少詐唬，被大注推就收手。',
 狂攻:'很多手都想玩，加注、全下都不手軟。',鬆兇:'常常進場，喜歡主動下注搶底池。',愛詐唬:'牌不好也敢下注演戲，讓人猜不透。',隨性:'偶爾不照最好的打，讓牌局多一點變數。'}};
// room rules: mode 0 淘汰賽 / 1 現金桌; pace (tourney) 1 標準 (1,500 chips, 10/20, a level every 6 hands) / 0 快速 (1,000, 25/50, every 5).
// The numbers: the shell stores every option as a number. A match plays the pace kept in G.hdPace (set at its start; missing = 快速, so an
// old save or an old host's table keeps the old blinds).
function rules(c){const p=(k,list,d)=>list.includes(+c?.[k])?+c[k]:d;return{mode:p('mode',[0,1],0),pace:p('pace',[0,1],1),fee:p('fee',[500,1000,2000],500),b:p('b',[20,50,100],20),r:p('r',[10,20,30],20),s:p('s',[15,20,30],20)}}
const cash=()=>cfg().mode===1;
function quick(){return(typeof SPEED!=='undefined'&&SPEED>50)||AUTO||!!G.hdFast}
function calm(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}
const out=s=>!cash()&&!!(G.hdPlace&&G.hdPlace[s]>1);   // knocked out of the tourney (place 2–4; 1 = the winner)
const fmtc=n=>cash()?money(n):Math.round(n).toLocaleString('en-US');   // cash: money; tourney: chips, no $
const fmtd=n=>(n>0?'+':n<0?'-':'')+fmtc(Math.abs(n));   // a hand's net, signed, thousands separated (cash: $)
const fmtm=n=>(n>0?'+':'')+money(n);   // match money (prizes, cash totals): the shell's money() with a sign
/* ---------- host ---------- */
// Everyone human is out or on 託管: the computers play fast and the humans may jump to the end.
function fastAll(){return G.st==='play'&&humans().every(s=>out(s))}
function think(){return (fastAll()?150:600+Math.random()*1600)*SPEED}   // 0.6–2.2 s whatever the cards: timing tells nothing
function turnStart(extra=0){const now=Date.now();G.hdDeadline=now+extra+cfg().s*1000;G.hdClockAt=now;G.hdBotAt=now+extra+think()}
const FREEZE=5000;let pzSeen=false;
// Absolute deadline. A full clock again only when a pause (G.pz) ends, or once per turn after a long freeze (> 5 s between host ticks, e.g. the
// host's tab in the background): a host that keeps ticking slowly does not keep resetting it, the turn times out on the clock.
const expired=(now=Date.now())=>now>=G.hdDeadline;   // one test for both ways in: an action arriving and the host's timeout
function clock(){if(G.ph!=='play'||!G.hdH||G.hdH.phase!=='bet')return;const now=Date.now();if(G.pz){pzSeen=true;G.hdClockAt=now;return}
 const key=G.hand+':'+G.hdH.n,grant=()=>{G.hdDeadline=now+cfg().s*1000;G.hdBotAt=Math.max(G.hdBotAt||0,now+600)};
 if(pzSeen){pzSeen=false;grant()}else if(now-(G.hdClockAt||now)>FREEZE&&G.hdGrant!==key){G.hdGrant=key;grant()}
 G.hdClockAt=now}
// tourney: between hands the seats stay with the entrants; a newcomer does not get a seat, an entrant who is away leaves it empty (the AI
// plays her chips) and gets her own seat back on return
function keepRoster(){const r=G.hdRoster;G.seats=r.map(id=>id&&G.seats.includes(id)?id:'');G.nm=G.seats.map((id,i)=>id?peerName(id,i):'')}
const nextAlive=(from,ok)=>{for(let i=1;i<=4;i++){const o=(from+i)%4;if(ok(o))return o}return from};
function deal(){
 const c=cfg(),cs=c.mode===1;
 if(cs)for(const s of ids)if(G.hdChips[s]<=0){G.hdChips[s]=100*c.b;G.hdTop[s]=G.hand}   // empty stack: topped back up to 100 big blinds
 const alive=s=>G.hdChips[s]>0;G.hdBtn=G.hand===0?(alive(G.hdBtn)?G.hdBtn:nextAlive(G.hdBtn,alive)):nextButton(G.hdChips,G.hdBtn,G.hdBB);   // heads-up begins: last big blind does not pay it twice
 const [sb,bb]=cs?[c.b/2,c.b]:blindsAt(G.hand,G.hdPace);G.hdLv=cs?-1:levelOf(G.hand,G.hdPace);
 const {h,holes,deck}=newHand({chips:G.hdChips,btn:G.hdBtn,sb,bb});
 G.hdH=h;G.hdHole=holes;G.hdDeck=deck;G.hdBB=h.bbS;G.hdD=null;G.ph='play';G.rdy=[0,0,0,0];G.hdNextAt=0;G.res=null;
 turnStart(quick()?0:900);if(!autoSteps())bump({s:G.hdBtn,t:'hd:deal'})}
// Deal streets, start an all-in run-out, settle a showdown: whatever needs no player. true = it bumped already.
function autoSteps(){const h=G.hdH;
 for(let i=0;i<6;i++){
  if(h.phase==='deal'){dealStreet(h,G.hdDeck);if(h.phase==='bet'){turnStart(quick()?0:500);return false}continue}
  if(h.phase==='run'){if(!G.hdRunAt){G.hdRunAt=Date.now()+(quick()||calm()?250:1700);return false}return false}
  if(h.phase==='show'){showdown(h,G.hdHole);handEnd();return true}
  if(h.phase==='done'){handEnd();return true}
  return false}return false}
function move(s,a,amt){const h=G.hdH;if(G.st!=='play'||G.ph!=='play'||!h)return false;const st0=h.street;if(!apply(h,s,a,amt))return false;
 const wasRun=h.phase==='run';G.hdRunAt=0;if(h.phase==='bet')turnStart();   // same street, next seat (a new street restarts the clock in autoSteps)
 const ai=a!=='fold'&&h.last[s]&&h.last[s].ai;if(!autoSteps())bump({s,t:ai?'hd:allin':h.street!==st0||wasRun?'hd:street':'hd:act'});return true}
function handEnd(){
 const h=G.hdH,res=h.res,c=cfg(),cs=c.mode===1,after=chipsAfter(h);noteHand(G.hdOpp,h,G.hdHole);   // hole cards: only the ones shown at showdown are read
 const pot=h.tot.reduce((a,b)=>a+b,0);
 for(const s of ids){if(!h.inH[s])continue;const st=G.stat[s];if(res.w.includes(s)){st[0]++;st[1]=Math.max(st[1],res.won[s])}if(h.log.some(e=>e.s===s&&e.ai&&e.a!=='fold'))st[2]++}   // st[1]: the most she collected in one hand
 if(cs){settle(res.d);G.hdD=res.d;if(G.hand+1>=c.r)G.hdOver=1}
 else{G.hdPlace=bustOrder(G.hdChips,after,G.hdPlace);if(G.hdPlace.includes(1))G.hdOver=1;payPlaces()}   // one left: the winner has place 1
 G.hdChips=after;G.ph='end';G.hdRunAt=0;
 G.hdNextAt=Date.now()+(quick()?(fastAll()?400:0):res.fold?3500:5000);bump({s:res.w[0],t:res.fold?'hd:win':'hd:show'})}
// Tourney money: each entrant is settled once, as soon as the place is final — 3rd / 4th when knocked out, 1st and 2nd when the last hand ends —
// so a player who leaves after being knocked out has already paid. Always by the entrants fixed at the start (G.hdRoster): a seat left
// empty or a newcomer never takes over someone's entry. Over the match the four amounts add up to zero.
// An entrant who is not at the table when her place becomes final walked out with chips: the computer played them, but she gets no prize —
// she owes the entry fee, the same amount her own page charges as 逃跑費 (escFee), so the ledger and her wallet agree (the shell's
// ledger overwrite then neither undoes nor repeats it). Back in her seat before that moment = she finished the match: the normal prize.
const gone=id=>!!id&&!!R&&!plist.some(p=>p.id===id);
function payPlaces(){const fee=cfg().fee,pr=PRIZE(fee),paid=G.hdPaid||(G.hdPaid=[0,0,0,0]),esc=G.hdEsc||(G.hdEsc=[0,0,0,0]),d=[0,0,0,0];let any=false;
 const ros=G.hdRoster||G.seats;
 for(const s of ids)if(G.hdPlace[s]&&!paid[s]){if(gone(ros[s])){esc[s]=1;d[s]=-fee}else d[s]=pr[G.hdPlace[s]];paid[s]=1;any=true}
 if(!any)return;const seats=G.seats;G.seats=ros;try{settle(d)}finally{G.seats=seats}G.hdD=d;
 for(const s of ids)if(esc[s]&&d[s])G.seats[s]='';   // her seat is no longer hers: coming back later she only watches (no second result for her)
 if(G.hdOver&&!esc.some(x=>x)&&G.score.reduce((a,b)=>a+b,0)!==0)throw Error('holdem non-zero prizes')}   // with a walk-out the prize she forfeits is not paid out
function finishMatch(){G.st='over';G.ph='';G.rdy=[0,0,0,0];bump()}
// 看結果: everyone human is out or on 託管 — play the rest at once.
function finishFast(){
 for(let i=0;i<40000&&G.st==='play';i++){const h=G.hdH;
  if(G.ph==='end'){B.nextHand();continue}
  if(h.phase==='run'){dealStreet(h,G.hdDeck);if(h.phase==='show'){showdown(h,G.hdHole);handEnd()}continue}
  if(h.phase!=='bet'){autoSteps();continue}
  const s=h.turn,m=decide({seat:s,hole:G.hdHole[s],h,notes:G.hdOpp},ai[chr(s)],Math.random,150);if(!m||!move(s,m.a,m.amt))move(s,legal(h,s).check?'check':'fold')}}
const ACTS=['fold','check','call','raise'];
Object.assign(B,{
 cfg0:{mode:0,pace:1,fee:500,b:20,r:20,s:20},cfgKey:'holdemCfg',loadCfg(){try{return rules(JSON.parse(localStorage.getItem('holdemCfg')||'null'))}catch{return rules()}},cfgFix(c){Object.assign(c,rules(c))},
 // short: a network room's code and 邀請 share the 755-wide top bar (the labels 盲注 / 進場 dropped; the numbers say it)
 cfgPill:c=>c.mode===1?`<span>現金桌</span><i>·</i><b>${c.b/2}/${c.b}</b><i>·</i><b>${c.r}</b><span>手</span><i>·</i><b>${c.s}</b><span>秒</span>`
  :`<span>淘汰賽</span><i>·</i><span>${c.pace===0?'快速':'標準'}</span><i>·</i><b>${money(c.fee)}</b><i>·</i><b>${c.s}</b><span>秒</span>`,
 cfgSheet:()=>{const c=cfg();return `<div class="opt"><span>賽制</span>${seg('mode',[[0,'淘汰賽','打到剩一人'],[1,'現金桌','籌碼就是錢']])}</div>`+
  (c.mode===1?`<div class="opt"><span>盲注</span>${seg('b',[[20,'小玩','10/20'],[50,'中注','25/50'],[100,'豪賭','50/100']])}</div><div class="opt"><span>手數</span>${seg('r',[[10,'快打','10 手'],[20,'標準','20 手'],[30,'續攤','30 手']])}</div>`
   :`<div class="opt"><span>節奏</span>${seg('pace',[[1,'標準','1,500 籌碼'],[0,'快速','1,000 籌碼']])}</div><div class="opt"><span>進場費</span>${seg('fee',[[500,'小玩','$500'],[1000,'中注','$1,000'],[2000,'豪賭','$2,000']])}</div>`)+
  `<div class="opt"><span>出牌</span>${seg('s',[[15,'快手','15 秒'],[20,'標準','20 秒'],[30,'悠閒','30 秒']])}</div>`},
 buyIn:c=>(c.mode===1?200*c.b:c.fee),
 // The public presence of an old claude.ai room cannot keep hole cards private.
 newGame(){if(R&&!R.setG){G.st='lobby';flashMsg('德州撲克需要私密連線，請使用網路或 TURN 包廂。',true);bump();return}
  const c=cfg();G.hand=0;G.stat=ids.map(()=>[0,0,0]);G.hdPace=c.mode===1?0:c.pace;G.hdChips=ids.map(()=>c.mode===1?100*c.b:paceOf(G.hdPace).chips);G.hdPlace=[0,0,0,0];G.hdTop=[-1,-1,-1,-1];
  G.hdBtn=Math.random()*4|0;G.hdOpp=newNotes();G.hdOver=0;G.hdFast=0;G.hdRunAt=0;G.hdBB=-1;G.hdPaid=[0,0,0,0];G.hdEsc=[0,0,0,0];G.hdGrant='';
  G.hdRoster=c.mode===1?null:G.seats.slice();deal()},   // the tourney's four entrants, fixed for the whole match
 // a bet: {t:'bet',gid,hand,at,a,amt} (at = the hand's action count; not `n`, which the shell's transport uses for its own message number).
 // Refused unless it is this seat's turn in this hand at this action count, before the deadline, a known action, and (raise) an integer
 // amount the rules allow. Nothing is coerced.
 act(s,a){if(!a||a.gid!==G.gid)return;
  if(a.t==='fin'){if(fastAll()&&s>=0)finishFast();return}
  if(a.t==='skip'){if(!R&&G.ph==='end')B.nextHand();return}   // practice: tap to deal the next hand now
  if(a.t!=='bet'||a.hand!==G.hand||G.ph!=='play')return;const h=G.hdH;
  if(!h||h.phase!=='bet'||s!==h.turn||a.at!==h.n||expired()||!ACTS.includes(a.a))return;
  if(a.a==='raise'&&(typeof a.amt!=='number'||!Number.isInteger(a.amt)))return;
  move(s,a.a,a.a==='raise'?a.amt:undefined)},
 timers:clock,
 hostTick(){
  const before=G.hdDeadline;clock();if(before!==G.hdDeadline)bump();const now=Date.now(),f=fastAll()?1:0;if(G.hdFast!==f){G.hdFast=f;bump()}
  if(G.ph==='play'){const h=G.hdH;
   if(h.phase==='run'){if(!G.hdRunAt)G.hdRunAt=now+250;if(now>=G.hdRunAt){dealStreet(h,G.hdDeck);if(h.phase==='show'){showdown(h,G.hdHole);handEnd()}else{G.hdRunAt=now+(quick()||calm()?250:1300);bump({s:-1,t:'hd:run'})}}return}
   if(h.phase!=='bet'){autoSteps();return}
   const s=h.turn;
   if(isBot(s)){if(now>=G.hdBotAt){const m=decide({seat:s,hole:G.hdHole[s],h,notes:G.hdOpp},ai[chr(s)]);if(!m||!move(s,m.a,m.amt))move(s,legal(h,s).check?'check':'fold')}}
   else if(expired(now))move(s,legal(h,s).check?'check':'fold')}   // time is up: check if free, else fold
  else if(G.ph==='end'&&now>=G.hdNextAt)B.nextHand()},   // no readiness between hands; the match end uses the shell's
 // "This player is done" for the shell (it then keeps no 逃跑費 note): cash — between hands (every hand is settled); tourney — knocked out
 // (already paid) or the match is decided. A tourney player still holding chips who leaves between hands has walked out.
 ended:()=>cash()?G.ph==='end':out(mySeat())||(G.ph==='end'&&!!G.hdOver),
 // shell hooks: a knocked-out seat needs nobody (her drop does not pause the table); 逃跑費 = the entry fee while she still holds tourney
 // chips (one big blind at the cash table); the history ranks by finishing place, not money (3rd and 4th have the same amount)
 seatIdle:s=>out(s),
 escFee:(g,s)=>cash()?cfg().b:out(s)?0:cfg().fee,
 places:()=>cash()?null:ids.map(s=>G.hdEsc&&G.hdEsc[s]?4:G.hdPlace[s]||1),   // a walk-out forfeits her place
 nextHand(){if(G.ph!=='end')return;if(G.hdOver){finishMatch();return}G.hand++;assignSeats();if(G.hdRoster)keepRoster();deal()},
 redact:privateView,
 // a bet the host has not taken yet stays between its sender and the host (the host keeps the raw request; once taken it is public in h.log)
 redactPresence(p,sender,recipient){if(sender===recipient||p?.a?.t!=='bet')return p;const c={...p};delete c.a;return c},
 handKey:()=>(G.gid||'x')+':holdem:'+G.hand,
 delta:()=>G.ph==='end'&&G.hdD?G.hdD:null,   // what this hand settled: cash — every hand; tourney — the places that became final
 histCfg:c=>[c.mode,c.mode===1?c.b:c.fee,c.r,c.s,c.mode===1?0:(G.hdPace===1?1:0)],   // [4] the pace this match played (no G.hdPace = an old host: 快速); rows saved before it have none
 histStats:s=>[...(G.stat?.[s]||[0,0,0]).slice(0,3),cash()?G.hand+1:(G.hdEsc?.[s]?4:G.hdPlace?.[s]||0)],
 histRow:e=>{const c=e.c||[],st=e.s||[];if(c[0]===0&&st[3]>=1&&st[3]<=4)e.n=st[3];   // tourney: the badge is the finishing place (the shell ranks by money: 3rd and 4th tie)
  const big=c[0]===1?money(st[1]||0):(st[1]||0).toLocaleString('en-US');
  return {rule:c[0]===1?`現金桌・盲注 ${(c[1]||20)/2}/${c[1]||20}・${st[3]||c[2]||20} 手`:`淘汰賽・${c[4]===1?'標準 ':c[4]===0?'快速 ':'進場 '}${money(c[1]||500)}・第 ${st[3]||e.n||0} 名`,
   stats:`贏<b>${st[0]||0}</b>手・最大一手<b>${big}</b>`}},   // the history row is narrow: all-ins stay on the match-over screen
 render:renderHd,frame:frameHd
});
/* ---------- screen ---------- */
// 2026-12-05 64px 版面（定稿 proto/m0holdem/mock.html）：全桌一種牌 64×89.6，一律 cardFace(id,0)（對家疊放時壓在下面那張也畫完整牌面，使用者 2026-12-05）。
// 位置一律照邏輯寬高（RW×RH）算、寫在 inline style（像二十一點半圓桌）：公牌五格置中、底池字貼公牌左上；我的兩張底牌在中下、左上一行新手輔助
// （攤牌時換成我的結果）；底部列＝左我的名牌、右三顆鈕（不是我的回合換成一行「等 XX 行動…」）；左右家直式座位（窗口＋兩行名牌），座位下方是
// 下注籌碼與動作標籤，攤牌時換成她的兩張牌＋結果；對家橫式座位在頂列、左上小字的右邊，她亮的牌疊放在座位右邊、結果再右邊。
const CW=64,CH=89.6,GAP=5,PAIR=CW*2+4,BW=CW*5+GAP*4,SW=132,SWH=56,SPH=38,SH=SWH+SPH,TSW=164,TSH=52,TST=36,PW=266;
// the top seat sits 8 px down; her shown cards are inside a panel joined to her seat (TPI inset), and the board starts ≥20 px under them (review M1)
const TY=8,TPI=3,GTOP=17.4;
// The raise panel, its amount, effect timing: this module only, never G.
const ui={key:'',ev:-1,rp:false,amt:0,boardN:0,dealt:'',endKey:'',pend:false,street:-1,bets:null,seenEnd:'',edge:{k:'',v:40},note:0};
function mount(){let el=$('hd-game');if(el)return el;el=document.createElement('div');el.id='hd-game';
 el.innerHTML=`<div class="hd-felt"></div><header class="hd-head"><div class="hd-ttl" id="hd-info"></div><div class="hd-tools gtools">${gtools('hd-auto','hd-set','<button id="hd-coach" class="gtb" hidden>教練</button>')}</div></header>`+
  `<div id="hd-seats"></div><section id="hd-mid"><div id="hd-pot"></div><div id="hd-board"></div></section>`+
  `<div id="hd-hole"></div><div id="hd-me"></div><div id="hd-tip"></div><div id="hd-mybet"></div>`+
  `<div id="hd-rp" hidden><div class="hd-pre"><button data-hd-pre="min">最小</button><button data-hd-pre="0.5">½ 池</button><button data-hd-pre="0.67">⅔ 池</button><button data-hd-pre="1">滿池</button><button data-hd-pre="all">全下</button></div>`+
  `<div class="hd-amt"><button id="hd-minus" aria-label="少一個大盲">−</button><div id="hd-amtv"></div><button id="hd-plus" aria-label="多一個大盲">＋</button><button id="hd-go" class="hd-primary"></button></div></div>`+
  `<div id="hd-bar"><small id="hd-odds"></small><span id="hd-fnote" hidden>不用錢就能過牌</span><div class="hd-btns"><button id="hd-fold">棄牌</button><button id="hd-call">過牌</button><button id="hd-raise">加注</button></div></div>`+
  `<div id="hd-co" hidden></div><div id="hd-nx"><small class="hd-skip" id="hd-skip" hidden></small><button id="hd-fin" hidden>看結果</button></div>`+
  `<div id="hd-fx"></div><section id="hd-res" hidden></section>`;
 root.appendChild(el);el.addEventListener('click',onClick);return el}
// 教練: practice tables only (a network table gives nobody hints). The advice for this decision is worked out once (keyed by hand and
// action count) from my own cards and the public hand; after my move, one line of feedback when it was clearly off, kept a few seconds.
const co={st:coach.load(),key:'',adv:null,fb:null};
if(window.__dbg)window.__hdCoach=co;   // tests (localhost only)
const coachCan=()=>!R&&mySeat()>=0&&G.st==='play';
function coachAdv(){const{me,h,L}=myView();if(!L)return null;const key=B.handKey()+':'+h.n;if(co.key===key)return co.adv;
 const hole=shownHole(me);co.key=key;co.adv=null;if(!hole)return null;
 try{co.adv=coach.advise({seat:me,hole,h,notes:G.hdOpp,lesson:co.st.l,who:s=>esc(nameOf(s)),fmt:fmtc})}catch(e){console.warn('coach',e)}return co.adv}
function coachJudge(a){if(!coachCan()||!co.st.on)return;const o=coachAdv(),r=coach.judge(o,a);if(!r)return;
 const opened=coach.record(co.st,o.kind,r.ok);coach.save(co.st);
 const text=(r.text||'')+(opened?(r.text?' ':'')+coach.LESSONS[co.st.l].open:'');if(text)co.fb={head:r.head||(opened?'下一課開放':''),text,until:Date.now()+(opened?10000:8000)}}   // stays into the next hand, until my next decision
// numbers (with $ and %) in the dot font; ⟦…⟧ never breaks across lines
const coTxt=t=>t.replace(/⟦([^⟧]*)⟧/g,'<u>$1</u>').replace(/(-?\$?\d[\d,]*%?)/g,'<i>$1</i>');
const coSug=()=>{if(!coachCan()||!co.st.on||!canAct())return null;return coachAdv()};
function coachHTML(act,noteOn){if(!coachCan()||!co.st.on||noteOn||ui.rp)return'';   // the raise panel takes the card's place: its amount carries the coach's mark instead
 const tag=k=>`<em>教練${k}<small>第 ${co.st.l}／${coach.LAST} 課・${coach.LESSONS[co.st.l].t}</small></em>`;
 if(act){const o=coachAdv();if(o)return tag('')+`<b>建議${coTxt(o.say)}${o.alt?`<small>${o.alt}也可以</small>`:''}</b><span>${coTxt(o.why)}</span>`;return''}
 if(co.fb&&Date.now()<co.fb.until)return tag('・回顧')+(co.fb.head?`<b>${co.fb.head}</b>`:'')+`<span>${coTxt(co.fb.text)}</span>`;return''}
function put(id,html){const e=$(id);if(e&&e._h!==html){e._h=html;e.innerHTML=html}}
// the --edge variable in logical px (cached per window size)
function edgePx(el){const k=RW+'x'+RH;if(ui.edge.k!==k){const p=document.createElement('i');p.style.cssText='position:absolute;visibility:hidden;width:var(--edge);height:0';el.appendChild(p);ui.edge={k,v:p.offsetWidth||40};p.remove()}return ui.edge.v}
// The table for this window: the mock's 755×395 numbers; my row from the bottom (20 px clear), the seats from the top. A taller screen (tablet)
// moves the board down a little; nothing grows.
function geo(el){const W=RW,H=RH,E=edgePx(el),cx=W/2,ex=Math.max(0,H-395),STR=H-20-48;
 const g={W,H,E,cx,STR,BX:cx-BW/2,BY:TY+TPI+CH+TPI+GTOP+Math.round(ex*.35),MX:cx-PAIR/2-14,MY:0,SY:60,TSX:Math.max(E+182,cx-160),PX:W-E-PW};
 // my cards 4 px over the bottom row, or lower (into the free middle of that row: my plate is left, the buttons right) so the hint line fits under the board
 g.MY=Math.max(STR-4-CH,g.BY+CH+22);g.TCX=g.TSX+TSW+6;return g}
const px=v=>Math.round(v*10)/10+'px';
function pos(e,x,y,w,h){if(!e)return;const s=e.style,l=px(x),t=px(y);if(s.left!==l)s.left=l;if(s.top!==t)s.top=t;if(w!=null&&s.width!==px(w))s.width=px(w);if(h!=null&&s.height!==px(h))s.height=px(h)}
function portrait(s,key='n'){const a=window.AVATARS?.[chr(s)]||{};if(!a[key])key='n';const wide=(a.nx||[]).includes(key);return `<div class="hd-win ${wide?'hd-wide':''}">${a[key]?`<img alt="${esc(BOTS[chr(s)]||'')}" src="${a[key]}" draggable="false">`:''}</div>`}
const face=(c,cls='',mode=0,st='')=>`<img class="${cls}" alt="${label(c)}" src="${cardFace(c,mode)}" draggable="false"${st?` style="${st}"`:''}>`;
const who=s=>s===mySeat()?'你':esc(nameOf(s));
const H=()=>G.hdH;
function secs(){return Math.max(0,Math.ceil(((G.hdDeadline||0)-Date.now())/1000))}
function myView(){const me=mySeat(),h=H(),turn=G.st==='play'&&G.ph==='play'&&h&&h.phase==='bet'&&h.turn===me&&!G.pz;return{me,h,turn,L:turn?legal(h,me):null}}
function canAct(){const v=myView();return v.turn&&v.me>=0&&!pending&&!myAuto&&!AUTO}
function potTotal(h){return h?h.tot.reduce((a,b)=>a+b,0):0}
// the action tag beside a bet chip says only the verb (the chip has the amount); without a chip it says the amount too
const VERB={fold:'棄牌',check:'過牌',call:'跟注'};
function actText(l,short){if(!l)return'';if(l.a==='fold')return'棄牌';if(l.a==='check')return'過牌';if(l.a==='sb'||l.a==='bb')return l.ai?'全下':l.a==='sb'?'小盲':'大盲';if(l.ai&&(l.a==='raise'||l.a==='call'))return'全下';
 if(short)return l.a==='raise'?(l.op?'下注':'加注'):VERB[l.a]||'';
 if(l.a==='call')return `跟注 ${fmtc(l.amt)}`;if(l.a==='raise')return l.op?`下注 ${fmtc(l.amt)}`:`加注到 ${fmtc(l.amt)}`;return''}
function tags(s){const h=H();if(!h)return'';return (h.btn===s?'<i class="hd-d" title="莊家位">莊</i>':'')+(h.sbS===s&&h.inH[s]?'<i class="hd-bl">小盲</i>':'')+(h.bbS===s&&h.inH[s]?'<i class="hd-bl">大盲</i>':'')}
// the host's G holds every hole card: draw only mine and those turned up (showdown / all-in run-out), never a folded one
const shownHole=s=>{const h=H(),x=(G.hdHole||[])[s];if(!x||x[0]==null)return null;if(s===mySeat())return x;return h&&h.show.includes(s)&&!h.fold[s]?x:null};
const bestSet=()=>{const h=H(),r=h&&h.res;if(!r||r.fold)return new Set();const w=r.w&&r.w.length?r.w:[];return new Set(w.flatMap(s=>(r.best&&r.best[s])||[]))};
// A hand's result on each seat: the NET this hand (what she collected minus what she put in, uncalled chips already returned) — the four add
// up to zero and equal her chip change. Everyone who put chips in shows it, folded blinds too (勝 green, 負 red, 棄牌 grey).
function netOf(s){const h=H(),r=h&&h.res;return r?(r.won[s]||0)-(h.tot[s]||0):0}
function result(s){const h=H(),r=h&&G.ph==='end'?h.res:null;if(!r)return'';const win=r.w.includes(s),net=netOf(s);
 const name=!r.fold&&r.show.includes(s)&&r.sc[s]?handName(r.sc[s]):'';
 const amt=net?`<span class="${net>0?'hd-won':'hd-lost'}" data-hd-net="${net}">${fmtd(net)}</span>`:'';
 if(win)return `<div class="hd-out"><em class="hd-wl">勝</em>${name?`<b class="hd-hn">${name}</b>`:''}${amt}</div>`;
 if(name)return `<div class="hd-out"><em class="hd-wl hd-l">負</em><b class="hd-hn hd-dim">${name}</b>${amt}</div>`;
 if(net<0)return `<div class="hd-out"><em class="hd-wl ${h.fold[s]?'hd-f':'hd-l'}">${h.fold[s]?'棄牌':'負'}</em>${amt}</div>`;return''}
// one tag under each seat: 出局 (red), 全下 (white tube, kept until the hand ends: with 0 chips she is not out — review M3), 補碼, her action
// this street; when the hand is over only 棄牌 stays (her net, if any, already says 棄牌 — review S8)
function seatTag(s,short){const h=H();if(out(s))return G.ph==='end'&&h&&h.inH[s]?'':'<em class="hd-tag hd-tag-out">出局</em>';   // the hand that knocked her out shows its result first
 if(G.ph==='end')return h&&h.inH[s]&&h.fold[s]&&!result(s)?'<em class="hd-tag hd-tag-fold">棄牌</em>':'';
 if(h&&h.inH[s]&&h.allin[s]&&!h.fold[s])return '<em class="hd-tag hd-tag-ai">全下</em>';
 if(G.hdTop&&G.hdTop[s]===G.hand&&G.ph==='play')return '<em class="hd-tag hd-tag-top">補碼</em>';
 const l=h&&h.last[s];const t=actText(l,short);return t?`<em class="hd-tag${l.a==='fold'?' hd-tag-fold':''}">${t}</em>`:''}
const winner=s=>{const h=H(),r=h&&G.ph==='end'?h.res:null;return !!r&&r.w.includes(s)};
const betOf=s=>{const h=H();return h&&h.bet[s]>0&&G.ph==='play'?h.bet[s]:0};
const betHTML=s=>{const b=betOf(s);return b?`<div class="hd-bet" data-hd-bet="${s}"><i></i>${fmtc(b)}</div>`:''};
const stackOf=s=>{const h=H();return (h&&G.ph==='play'?h.stack[s]:G.hdChips?.[s])||0};
// the other three: 1 = right (下家), 2 = top (對家), 3 = left (上家); a spectator sees the table from seat 0 (seat 0 drawn at the bottom)
function seats(g){const pov=Math.max(0,mySeat()),h=H(),best=bestSet();return [1,2,3].map(rel=>{const s=(pov+rel)%4,on=G.ph==='play'&&h&&h.phase==='bet'&&h.turn===s;
 const hole=shownHole(s),inH=h&&h.inH[s]&&!h.fold[s],top=rel===2,b=betOf(s);
 // the top seat's two cards overlap (step 36), both full faces
 const cards=hole?(top?`<div class="hd-sh hd-stack">${hole.map((c,i)=>face(c,best.has(c)?'hd-best':'',0,`left:${i*TST}px`)).join('')}</div>`
  :`<div class="hd-sh">${hole.map(c=>face(c,best.has(c)?'hd-best':'',0)).join('')}</div>`):'';
 const backs=!hole&&inH?'<div class="hd-backs"><i></i><i></i></div>':'';
 const below=`<div class="hd-below">${seatTag(s,b>0)}${betHTML(s)}</div>`,res=result(s);
 // the top seat: her shown cards and her result sit in one panel joined to her seat (one group, apart from the board)
 const tail=top?(cards||res?`<div class="hd-tpad">${cards}${res}</div>`:''):cards+res;
 const plate=`<div class="hd-plate"><span class="hd-pl1"><b>${esc(nameOf(s))}</b>${on?`<em class="hd-clock" id="hd-clock${s}"></em>`:''}</span><span class="hd-ml2"><span class="hd-tags">${tags(s)}</span><span class="hd-chips"><i>${fmtc(stackOf(s))}</i></span></span></div>`;
 const x=top?g.TSX:rel===3?g.E:g.W-g.E-SW,y=top?TY:g.SY;
 return `<div class="hd-seat hd-pos${rel}${top?' hd-h':' hd-v'}${on?' hd-on':''}${winner(s)?' hd-winner':''}${hole?' hd-shown':''}${top&&(cards||res)?' hd-padded':''}" data-hd-seat="${s}" style="left:${px(x)};top:${px(y)}">${portrait(s)}${plate}${autoTag(s)?'<em class="hd-au">託管</em>':''}${backs}${below}${tail}</div>`}).join('')}
function boardHTML(){const h=H(),b=h?h.board:[],best=bestSet();let o='';for(let i=0;i<5;i++)o+=b[i]!=null?`<span class="hd-card${i>=ui.boardShown?' hd-flip':''}" style="--d:${Math.max(0,i-ui.boardShown)*.16}s">${face(b[i],best.has(b[i])?'hd-best':'',0)}</span>`:'<span class="hd-slot"></span>';return o}
// the pot sits on the board's top left (the top seat's shown cards are to its right): more than one side pot is said as one 邊池 total
function potHTML(){const h=H();if(!h)return'';const tot=potTotal(h);
 if(G.ph==='end')return'';   // the pot is shared out: each seat's net says where it went
 const col=h.tot.map((t,s)=>t-h.bet[s]),ps=pots(col,h.fold,h.allin),street=h.bet.reduce((a,b)=>a+b,0);
 if(ps.length>1)return `<span>主池 <i>${fmtc(ps[0].amt)}</i></span><span>邊池 <i>${fmtc(ps.slice(1).reduce((a,p)=>a+p.amt,0))}</i></span>`+(street?`<small>本輪 ${fmtc(street)}</small>`:'');
 return `<span>底池 <i>${fmtc(tot)}</i></span>`}
// the small second line top left (the first, #hd-info, says the format and, in a tourney, that chips are not money)
function lvRow(){const h=H();if(!h)return[];const c=cfg();
 if(c.mode===1)return [`<i>第</i>${G.hand+1}／${c.r}<i>手</i>`];
 const P=paceOf(G.hdPace),lv=levelOf(G.hand,G.hdPace),left=P.per-G.hand%P.per;return [`<i>盲注</i>${h.sb}/${h.bb}`,lv>=P.lv.length-1?'<i>盲注到頂</i>':`<i>再</i>${left}<i>手升盲</i>`]}
function tipHTML(me,h){
 if(me<0||!h)return'';if(out(me))return '你出局了，留下來看結果';const hole=shownHole(me);if(!hole||!h.inH[me])return'';
 if(G.ph==='end')return'';if(h.fold[me])return '已棄牌，等下一手';
 return !h.board.length?`<em>起手：</em>${startName(hole[0],hole[1])}`:`<em>目前：</em>${handName(score([...hole,...h.board]))}`}
function renderHd(){
 const el=mount(),on=G.game==='holdem'&&(G.st==='play'||G.st==='over');el.hidden=!on;if(!on)return;
 show('table',false);show('result',false);
 const key=B.handKey();if(ui.key!==key){ui.key=key;ui.rp=false;ui.note=0;ui.amt=0;ui.boardShown=quick()||calm()?5:0;ui.street=-1}
 const flying=snapBets();
 events();
 const{me,h,turn,L}=myView(),over=G.st==='over',g=geo(el),end=G.ph==='end'&&G.st==='play';
 $('hd-res').hidden=!over;el.classList.toggle('hd-resOn',over);if(over)renderRes();
 // the match is over: 託管 ends with it, so the shell counts this player again when everyone presses 再來一場 (it skips seats on 託管)
 if(over&&R&&myAuto&&me>=0&&ui.autoOff!==G.gid){ui.autoOff=G.gid;setTimeout(()=>{if(G.st==='over'&&myAuto)$('auto').click()},0)}
 const c=cfg();// with a room number the format takes the tag's place (as 一圈 does in mahjong): a third row would reach the left seat
 {const f=c.mode===1?['現金桌']:['淘汰賽',G.hdPace===1?'標準':'快速'],bl=c.mode===1?[`<i>盲注</i>${fmtc(c.b/2)}/${fmtc(c.b)}`]:[];
  put('hd-info',roomCode?ginf(c.mode===1?'現金桌':f[1]+'賽',[[...bl,...lvRow()]]):ginf('德州撲克',[[...f.map(x=>`<i>${x}</i>`),...bl],lvRow()]))}
 gauto('hd-auto');
 const cbn=$('hd-coach');cbn.hidden=!coachCan()||!!myAuto;cbn.classList.toggle('hd-coach-on',!!co.st.on);cbn.classList.toggle('on',!!co.st.on);
 // felt and fixed boxes
 const felt=el.querySelector('.hd-felt'),fh=g.STR-44;pos(felt,14,40,g.W-28,fh);felt.style.borderRadius=px(Math.min(fh/2,142));   // a tall screen keeps the phone's corner, so the side seats' lines stay inside
 put('hd-seats',seats(g));
 pos($('hd-pot'),g.BX,g.BY-22);pos($('hd-board'),g.BX,g.BY,BW,CH);
 const bh=boardHTML();put('hd-board',bh);ui.boardShown=h?h.board.length:0;
 put('hd-pot',potHTML());
 // the bottom seat: me, or seat 0 for a spectator (her cards only when turned up)
 const bs=me>=0?me:0,spect=me<0,best=bestSet(),bIn=h&&h.inH[bs];
 const hole=shownHole(bs),fresh=!spect&&ui.dealt!==key&&hole;if(fresh)ui.dealt=key;
 pos($('hd-hole'),g.MX,g.MY,PAIR,CH);
 put('hd-hole',hole&&bIn?hole.map((x,i)=>`<span class="hd-mine${fresh&&!quick()&&!calm()?' hd-in':''}" style="--d:${i*.12}s">${face(x,best.has(x)?'hd-best':'',0)}</span>`).join('')
  :spect&&bIn&&!h.fold[bs]?'<span class="hd-mine hd-back"></span><span class="hd-mine hd-back"></span>':'');
 const bTurn=G.ph==='play'&&h&&h.phase==='bet'&&h.turn===bs&&!G.pz;
 const myFace=window.AVATARS?.[chr(bs)]?.a;   // my character's face: the same one the all-in cut-in and the standings use for me
 pos($('hd-me'),g.E,g.STR);
 put('hd-me',`<span class="hd-mface">${myFace?`<img alt="" src="${myFace}" draggable="false">`:''}</span><div class="hd-mtxt"><span class="hd-pl1"><b>${esc(nameOf(bs))}</b>${bTurn?'<em class="hd-clock" id="hd-clockme"></em>':''}</span>`+
  `<span class="hd-ml2"><span class="hd-tags">${tags(bs)}</span><span class="hd-chips">籌碼 <i>${fmtc(stackOf(bs))}</i></span></span></div>${spect?'<em class="hd-au hd-au-watch">旁觀中</em>':autoTag(bs)?'<em class="hd-au">託管</em>':''}`);
 $('hd-me').classList.toggle('hd-on',!!bTurn);$('hd-me').classList.toggle('hd-winner',winner(bs));
 // the line on my cards' top left: the beginner's help while playing, my result when the hand is over (no cards: in their middle)
 const tip=end?result(bs):spect?'':tipHTML(me,h);put('hd-tip',tip);
 pos($('hd-tip'),g.MX,hole&&bIn||spect&&bIn?g.MY-20:g.MY+CH/2-9);
 const bb=betOf(bs),mt=seatTag(bs,bb>0);put('hd-mybet',mt||bb?mt+betHTML(bs):'');
 const mb=$('hd-mybet');mb.style.right=px(g.W-g.MX+6);mb.style.top=px(Math.min(g.MY+CH-24,g.STR-31));   // inside the felt: its edge runs at STR−4
 // bar
 const act=canAct()&&!!L;
 if(!act)ui.rp=false;
 const fb=$('hd-fold');fb.disabled=!act;fb.classList.toggle('hd-free',!!act&&!L.call);
 const nt=$('hd-fnote'),noteOn=act&&!ui.rp&&Date.now()<ui.note;nt.hidden=!noteOn;if(noteOn)setTimeout(()=>{if(Date.now()>=ui.note)renderHd()},ui.note-Date.now()+30);
 const cb=$('hd-call');cb.disabled=!act;const ch=act&&L.call?`跟注<i>${L.toCall>=h.stack[me]?'全下':fmtc(L.toCall)}</i>`:'過牌';if(cb._h!==ch){cb._h=ch;cb.innerHTML=ch}
 const rb=$('hd-raise');rb.disabled=!act||!L.canRaise;rb.textContent=ui.rp?'收起':h&&h.cur>0?'加注':'下注';rb.classList.toggle('hd-open',ui.rp);
 
 // the coach's mark on the button it advises (and on the raise amount while it is the advised one)
 const sg=coSug(),sa=sg&&!ui.rp?sg.top:'';
 // the one pink button: 過牌／跟注 as always — with the coach on, the button it advises (two signals must not disagree)
 cb.classList.toggle('hd-primary',!ui.rp&&(!sa||sa==='call'||sa==='check'));fb.classList.toggle('hd-primary',sa==='fold');rb.classList.toggle('hd-primary',sa==='raise');fb.classList.toggle('hd-sug',sa==='fold');cb.classList.toggle('hd-sug',sa==='call'||sa==='check');rb.classList.toggle('hd-sug',sa==='raise');
 // Not my turn: no buttons at all (a dim 過牌 there read as a pre-select and could be wrong), only one line saying what we wait for;
// folded / all in / out: not even that line unless the board is still running out. The pot itself is said once, in the middle.
 const fin=!!(G.hdFast&&G.st==='play'&&me>=0)&&!act;
 const odds=$('hd-odds'),live=h&&me>=0&&h.inH[me]&&!h.fold[me],waiting=G.ph==='play'&&h&&h.phase==='bet'&&!turn&&live&&!h.allin[me]?`等 ${who(h.turn)} 行動…`:G.ph==='play'&&h&&h.phase==='run'&&live?'全下！發完剩下的公牌':'';
 odds.textContent=act?'':fin?'':myAuto||AUTO?(live?'託管中':''):pending?'送出中…':G.pz?'牌局暫停':waiting;
 $('hd-bar').classList.toggle('hd-wait',!act);
 const bar=$('hd-bar');bar.style.right=px(g.E);bar.style.top=px(g.STR);
 ['hd-hole','hd-me','hd-tip','hd-mybet'].forEach(id=>$(id).hidden=over);bar.hidden=me<0||over||G.ph!=='play'||(!act&&!odds.textContent);   // the betting bar folds away after the hand
 // the same corner when there is nothing to press: the next-hand line, 看結果, a spectator's note
 const nx=$('hd-nx');nx.style.right=px(g.E);nx.style.top=px(g.STR);$('hd-skip').hidden=!end;$('hd-fin').hidden=!fin;nx.hidden=over||!(end||fin);
 // raise panel: two rows over the buttons, flush right
 $('hd-rp').hidden=!(act&&ui.rp&&L.canRaise);pos($('hd-rp'),g.PX,g.STR-8-44-6-44,PW,94);
 if(act&&ui.rp&&L.canRaise){ui.amt=Math.max(L.minTo,Math.min(L.maxTo,ui.amt||L.minTo));const n=ui.amt;
  put('hd-amtv',`<b>${fmtc(n)}</b>`);$('hd-amtv').classList.toggle('hd-sug',!!sg&&sg.top==='raise'&&n===Math.max(L.minTo,Math.min(L.maxTo,sg.amt)));put('hd-go',`${n===L.maxTo?'全下':h.cur>0?'加注到':'下注'}<i>${fmtc(n)}</i>`);
  $('hd-minus').disabled=n<=L.minTo;$('hd-plus').disabled=n>=L.maxTo}
 // the coach's card: over my buttons (over the raise panel when it is open), the same right edge — it speaks about what to press
 const cx=coachHTML(act,noteOn),ce=$('hd-co');put('hd-co',cx);ce.hidden=!cx||over;ce.style.right=px(g.E);ce.style.bottom=px(g.H-g.STR+14);
 if(cx&&!act&&co.fb)setTimeout(()=>{if(co.fb&&Date.now()>=co.fb.until){co.fb=null;renderHd()}},co.fb.until-Date.now()+40);
 flyBets(flying);
 frameHd()}
// chips into the pot: where the bets were before this redraw (only when the street or the hand moved on)
function snapBets(){const h=H(),st=h?(G.ph==='end'?9:h.street*10+(h.phase==='run'?5:0)):-1,o=[];
 if(ui.street>=0&&st!==ui.street&&!quick()&&!calm())for(const b of document.querySelectorAll('#hd-game .hd-bet')){const r=b.getBoundingClientRect();o.push([r.left,r.top,b.textContent])}
 ui.street=st;return o}
function flyBets(list){if(!list.length)return;const fx=$('hd-fx'),p=$('hd-pot').getBoundingClientRect(),z=parseFloat(getComputedStyle(document.getElementById('root')).zoom)||1;
 for(const [x,y,t] of list){const d=document.createElement('div');d.className='hd-bet hd-fly';d.innerHTML=`<i></i>${esc(t)}`;d.style.left=x/z+'px';d.style.top=y/z+'px';
  d.style.setProperty('--tx',((p.left+p.width/2)/z-x/z-20)+'px');d.style.setProperty('--ty',(p.top/z-y/z)+'px');fx.appendChild(d);setTimeout(()=>d.remove(),700)}}
// Sounds and the all-in cut-in follow the host's events (G.ev); a tab that missed events draws the latest state only.
function events(){const e=G.ev;if(!e)return;if(ui.ev<0||e.n<ui.ev){ui.ev=e.n;return}if(e.n===ui.ev)return;const skip=e.n>ui.ev+1;ui.ev=e.n;if(skip)return;
 const me=mySeat(),h=H(),snd=k=>{try{sfx(k)}catch{}},l=h&&e.s>=0?h.last[e.s]:null;
 if(e.t==='hd:deal')snd('clack');
 else if(e.t==='hd:act'||e.t==='hd:street'){snd(!l?'pick':l.a==='fold'?'pick':l.a==='check'?'tick':l.a==='raise'?(l.ai?'kan':'chi'):'clack');if(e.t==='hd:street')setTimeout(()=>snd('clack'),200)}
 else if(e.t==='hd:allin'){snd('kan');allinFx(e.s)}
 else if(e.t==='hd:run')snd('clack');
 else if(e.t==='hd:win'||e.t==='hd:show'){const r=h&&h.res;if(r){if(e.t==='hd:show'&&l===null)snd('clack');setTimeout(()=>snd(r.w.includes(me)?'win':me>=0&&r.d[me]<0?'lose':'other'),quick()?0:350);collectFx(r)}}
 if(G.ph==='play'&&h&&h.phase==='bet'&&h.turn===me&&me>=0&&e.s!==me)setTimeout(()=>snd('turn'),200)}
function allinFx(s){if(quick()||s==null||s<0)return;
 const a=window.AVATARS?.[chr(s)]||{},d=document.createElement('div');d.className='hd-allin';
 d.innerHTML=`${a.p?`<img alt="" src="${a.p}">`:''}<b>全下！</b><span>${who(s)} 推出所有籌碼</span>`;$('hd-fx').appendChild(d);setTimeout(()=>d.remove(),calm()?900:1500)}
function collectFx(r){if(quick()||calm())return;const fx=$('hd-fx'),z=parseFloat(getComputedStyle(document.getElementById('root')).zoom)||1,p=$('hd-pot').getBoundingClientRect(),me=mySeat();
 for(const s of r.w){const t=s===me?$('hd-me'):document.querySelector(`#hd-seats [data-hd-seat="${s}"] .hd-plate`);if(!t)continue;const q=t.getBoundingClientRect();
  const d=document.createElement('div');d.className='hd-bet hd-fly hd-take';d.innerHTML=`<i></i>${fmtc(r.won[s])}`;d.style.left=(p.left+p.width/2)/z-24+'px';d.style.top=p.top/z+'px';
  d.style.setProperty('--tx',((q.left+q.width/2)-(p.left+p.width/2))/z+'px');d.style.setProperty('--ty',(q.top-p.top)/z+'px');fx.appendChild(d);setTimeout(()=>d.remove(),900)}}
function renderRes(){
 const el=$('hd-res'),k=G.gid+':'+G.st+':'+(G.rdy||[]).join('')+':'+myAuto;if(el.dataset.key===k)return;el.dataset.key=k;
 const me=mySeat(),hum=R&&humans().length>1,cs=cash(),c=cfg();
 const order=cs?ids.slice().sort((a,b)=>G.score[b]-G.score[a]):ids.slice().sort((a,b)=>(G.hdPlace[a]||4)-(G.hdPlace[b]||4));
 const ready=hum?`<span class="hd-ready">${humans().filter(s=>G.rdy?.[s]).length}／${humans().length} 人準備</span>`:'';
 const short=me>=0&&G.bk&&G.bk[meId()]<buyIn();
 const head=`<header class="hd-rh"><div><small>整場結束・${cs?`現金桌 ${c.r} 手`:'淘汰賽'}</small><h2>今晚的勝負</h2></div><div><span class="hd-hbal">你的餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i></span>${ready}`+
  `<button data-hd-next class="hd-primary" ${R&&G.rdy?.[me]||short?'disabled':''}>${short?'餘額不足':R&&G.rdy?.[me]?'已準備':'再來一場'}</button><button data-hd-leave>離開</button></div></header>`;
 const person=(s,note)=>`<button class="hd-person" data-hd-prof="${s}">${portrait(s)}<b>${esc(nameOf(s))}${s===me?'<s>你</s>':''}</b><small>${note}</small></button>`;
 const star=order[0],art=window.AVATARS?.[chr(star)]||{},wsrc=art.W||(art.Wp&&art.Wp[0])||art.n||'';
 const rows=order.map((s,i)=>{const rank=cs?order.findIndex(p=>G.score[p]===G.score[s])+1:(G.hdPlace[s]||4),st=G.stat?.[s]||[0,0,0];
  const note=hum&&G.rdy?.[s]?'已準備':cs?'':rank===1?'冠軍':'';
  return `<div class="hd-row${s===me?' hd-myrow':''}"><span class="hd-rank">${rank}</span>${person(s,note)}<div class="hd-ostat">贏 <i>${st[0]}</i> 手・最大一手 <i>${fmtc(st[1])}</i>・全下 <i>${st[2]}</i> 次</div>`+
   `<div class="hd-pay">${cs?'':`<small>${rank===1?'獎金':rank===2?'拿回進場費':'輸掉進場費'}</small>`}<strong class="${G.score[s]<0?'hd-neg':''}">${fmtm(G.score[s])}</strong></div></div>`}).join('');
 el.innerHTML=head+`<div class="hd-rbody"><div class="hd-rart">${wsrc?`<img alt="" src="${wsrc}">`:''}</div><div class="hd-rows">${rows}</div></div>`}
function frameHd(){
 const el=$('hd-game');if(!el||el.hidden)return;
 if(G.pz&&G.ph==='play'&&isHost)clock();
 if(pending!==ui.pend){ui.pend=pending;renderHd();return}   // the shell drops pending after 2.5 s without telling the game: redraw the controls
 const t=secs(),hot=t<=5&&!G.pz,html=G.pz?'暫停':`${Math.min(99,t)}<small>秒</small>`;   // its own little box on the name plate, the same on all four
 for(const c of el.querySelectorAll('.hd-clock'))if(c._v!==html){c._v=html;c.innerHTML=html;c.classList.toggle('hd-hot',hot)}
 const sk=$('hd-skip');if(sk&&!sk.hidden){const n=Math.max(0,Math.ceil(((G.hdNextAt||0)-Date.now())/1000)),nx=G.hdOver?'看結果':'下一手',v=(G.hdNextAt&&isFinite(G.hdNextAt)?`<i>${n}</i> 秒後${nx}`:nx)+(R?'':'・點一下繼續');if(sk._v!==v){sk._v=v;sk.innerHTML=v}}}
function rpAmt(kind){const{h,me,L}=myView();if(!L)return 0;const pot=potTotal(h);
 if(kind==='min')return L.minTo;if(kind==='all')return L.maxTo;const f=+kind;return Math.round(h.cur+f*(pot+L.toCall))}
function send(a,amt){const h=H();ui.rp=false;coachJudge(a);doAct({t:'bet',gid:G.gid,hand:G.hand,at:h.n,a,...(a==='raise'?{amt}:{})});renderHd()}
function onClick(e){
 const b=e.target.closest('button');
 if(!b){if(G.ph==='end'&&!R&&G.st==='play'&&!e.target.closest('#hd-res'))doAct({t:'skip',gid:G.gid});return}   // practice: tap to deal the next hand
 if(b.id==='hd-set'){$('cfgBtn').click();return}
 if(b.id==='hd-auto'){$('auto').click();return}
 if(b.id==='hd-coach'){co.st.on=co.st.on?0:1;co.fb=null;coach.save(co.st);try{sfx('pick')}catch{}renderHd();return}
 if(b.id==='hd-fin'){doAct({t:'fin',gid:G.gid});renderHd();return}
 if(b.hasAttribute('data-hd-next')){doAct({t:'next'});renderHd();return}
 if(b.hasAttribute('data-hd-leave')){leaveRoom();return}
 if(b.hasAttribute('data-hd-prof')){openProf(chr(+b.dataset.hdProf));return}
 if(!canAct())return;const{L}=myView();if(!L)return;
 if(b.id==='hd-fold'){if(L.call)send('fold');else{ui.note=Date.now()+2200;renderHd()}return}
 if(b.id==='hd-call'){send(L.call?'call':'check');return}
 if(b.id==='hd-raise'&&L.canRaise){ui.rp=!ui.rp;ui.note=0;if(ui.rp){const o=coachCan()&&co.st.on?coachAdv():null;ui.amt=o&&o.top==='raise'&&o.amt?Math.max(L.minTo,Math.min(L.maxTo,o.amt)):L.minTo}try{sfx('pick')}catch{}renderHd();return}
 if(b.hasAttribute('data-hd-pre')){ui.amt=Math.max(L.minTo,Math.min(L.maxTo,rpAmt(b.dataset.hdPre)));renderHd();return}
 const step=H().bb;
 if(b.id==='hd-minus'){ui.amt=Math.max(L.minTo,ui.amt-step);renderHd();return}
 if(b.id==='hd-plus'){ui.amt=Math.min(L.maxTo,ui.amt+step);renderHd();return}
 if(b.id==='hd-go'&&ui.rp){send('raise',Math.max(L.minTo,Math.min(L.maxTo,ui.amt)))}}
