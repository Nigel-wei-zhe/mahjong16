import {NAMES,RANKS,classify,whyNot,legalPlays,smallest,deal as dealCards,scoreHand,redact as privateView,choose,profileFor,faceId,label} from './engine.mjs';
import {cardFace} from '../c13/cards.mjs';
import {MEASURED} from './stats.mjs';
const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);document.head.appendChild(css);
const B=GAMES.big2,ids=[0,1,2,3];
const ai=TRAIT.map((t,i)=>({...profileFor(t),g:MEASURED[i].grade}));
GAME_AI.big2={name:'大老二',ai,stat:MEASURED.map(x=>[x.win,x.big]),lab:['出完率','大輸率'],styd:{
 穩健:'照牌型一組一組出，不輕易拆牌，也不急著丟老二。',控場:'老二和炸彈留到最後，先把小牌走掉再收尾。',搶先:'看到能壓就壓，必要時拆牌也要搶回出牌權。',
 強攻:'拆牌、丟老二、炸彈都不手軟，搶著先出完。',敢衝:'老二和炸彈出得早，先把場面壓下來。',隨性:'偶爾不照最好的打，讓牌局多一點變數。'}};
function rules(c){return{b:[20,50,100].includes(+c?.b)?+c.b:20,r:[4,8].includes(+c?.r)?+c.r:4,s:[15,20,30].includes(+c?.s)?+c.s:20}}
function quick(){return(typeof SPEED!=='undefined'&&SPEED>50)||AUTO}
function calm(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}
const topOf=()=>G.b2Top?classify(G.b2Top.cards):null;
/* ---------- host ---------- */
function turnStart(extra=0){const now=Date.now();G.b2Deadline=now+extra+cfg().s*1000;G.b2ClockAt=now;G.b2BotAt=now+extra+(650+Math.random()*450)*SPEED}
function deal(){
 const d=dealCards();G.b2Hands=d.hands;G.b2Turn=G.b2Lead=d.lead;G.b2Top=G.b2Prev=null;G.b2Pass=[0,0,0,0];G.b2First=true;G.b2Out=[];
 G.res=null;G.rdy=[0,0,0,0];G.ph='play';G.b2NextAt=0;turnStart(quick()?0:900);bump({s:d.lead,t:'b2:deal'})}
// A turn that was frozen (pause, background tab) gets a full clock again when it resumes.
// The deadline is absolute. Only a real pause (G.pz, then resumed) or one long freeze (> 5 s between host ticks: background tab,
// frozen page) gives the turn a full clock again; ordinary slow ticks do not, or a throttled host would never time anyone out.
const FREEZE=5000;let pzSeen=false;
function clock(){if(G.ph!=='play')return;const now=Date.now();if(G.pz){pzSeen=true;G.b2ClockAt=now;return}
 if(pzSeen||now-(G.b2ClockAt||now)>FREEZE){pzSeen=false;G.b2Deadline=now+cfg().s*1000;G.b2BotAt=Math.max(G.b2BotAt||0,now+600)}G.b2ClockAt=now}
// Cards in an action: an array of 1–5 distinct integers 0–51, checked as sent (no coercion: null is not ♣3).
const cardsOK=c=>Array.isArray(c)&&c.length>=1&&c.length<=5&&c.every(x=>typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<52)&&new Set(c).size===c.length;
function move(s,cards){
 if(G.st!=='play'||G.ph!=='play'||s!==G.b2Turn)return false;
 const hand=G.b2Hands[s];
 if(cards==null){if(!G.b2Top)return false;   // a free lead cannot pass
  G.b2Pass[s]=1;const nx=(s+1)%4;G.b2Turn=nx;
  if(nx===G.b2Top.s){G.b2Prev=G.b2Top;G.b2Top=null;G.b2Pass=[0,0,0,0];G.b2Lead=nx}   // the other three passed: free lead
  turnStart();bump({s,t:'b2:pass'});return true}
 if(!Array.isArray(cards)||whyNot(hand,cards,topOf(),G.b2First))return false;
 const c=classify(cards);G.b2Hands[s]=hand.filter(x=>!cards.includes(x));G.b2Out.push(...cards);
 G.b2Prev=G.b2Top;G.b2Top={s,cards:cards.slice().sort((a,b)=>a-b),t:c.t};G.b2Pass=[0,0,0,0];G.b2First=false;if(c.bomb)G.stat[s][1]++;
 if(!G.b2Hands[s].length){finish(s,c);return true}
 G.b2Turn=(s+1)%4;turnStart();bump({s,t:c.bomb?'b2:bomb':'b2:play'});return true}
function finish(w,c){
 const sc=scoreHand(G.b2Hands,w),b=cfg().b,d=sc.pts.map(x=>x*b);
 if(d.reduce((x,y)=>x+y,0)!==0)throw Error('big2 non-zero settlement');
 settle(d);G.stat[w][0]++;for(const s of ids)G.stat[s][2]=Math.max(G.stat[s][2]||0,d[s]);
 G.res={w,p:sc.p,pts:sc.pts,d};G.ph='end';G.rdy=[0,0,0,0];G.b2NextAt=Date.now()+(quick()?0:1500)+15000;bump({s:w,t:c.bomb?'b2:endbomb':'b2:end'})}
const view=s=>({hand:G.b2Hands[s],top:topOf(),first:G.b2First,counts:G.b2Hands.map(h=>h.length),seat:s,out:G.b2Out});
Object.assign(B,{
 cfg0:{b:20,r:4,s:20},cfgKey:'big2Cfg',loadCfg(){try{return rules(JSON.parse(localStorage.getItem('big2Cfg')||'null'))}catch{return rules()}},cfgFix(c){Object.assign(c,rules(c))},
 cfgPill:c=>`<span>大老二</span><i>·</i><b>${c.r}</b><span>局</span><i>·</i><span>底</span><b>${c.b}</b><i>·</i><b>${c.s}</b><span>秒</span>`,
 cfgSheet:()=>`<div class="opt"><span>局數</span>${seg('r',[[4,'小局','4 局'],[8,'續攤','8 局']])}</div><div class="opt"><span>底</span>${seg('b',[[20,'小玩','20'],[50,'中注','50'],[100,'豪賭','100']])}</div><div class="opt"><span>出牌</span>${seg('s',[[15,'快手','15 秒'],[20,'標準','20 秒'],[30,'悠閒','30 秒']])}</div>`,
 buyIn:c=>c.b*60,
 // The public presence of an old claude.ai room cannot keep hands private.
 newGame(){if(R&&!R.setG){G.st='lobby';flashMsg('大老二需要私密連線，請使用網路或 TURN 包廂。',true);bump();return}G.hand=0;G.stat=ids.map(()=>[0,0,0]);deal()},
 act(s,a){if(!a||a.gid!==G.gid||a.hand!==G.hand)return;if(a.t==='play'){if(cardsOK(a.cards))move(s,a.cards.slice())}else if(a.t==='pass')move(s,null)},
 timers:clock,
 hostTick(){
  const before=G.b2Deadline;clock();if(before!==G.b2Deadline)bump();const now=Date.now();
  if(G.ph==='play'){const s=G.b2Turn;
   if(isBot(s)){if(now>=G.b2BotAt&&!move(s,choose(view(s),ai[chr(s)])))move(s,G.b2Top?null:smallest(G.b2Hands[s],G.b2First))}
   else if(now>=G.b2Deadline)move(s,G.b2Top?null:smallest(G.b2Hands[s],G.b2First))}   // time is up: pass, or the smallest single on a free lead
  else if(G.ph==='end'&&((R&&allReady())||((R||myAuto||AUTO)&&now>=G.b2NextAt)))B.nextHand()},
 ended:()=>G.ph==='end',
 nextHand(){if(G.ph!=='end')return;G.hand++;if(G.hand>=cfg().r){G.st='over';G.ph='';G.rdy=[0,0,0,0];bump();return}assignSeats();deal()},
 redact:privateView,
 // A guest's play goes out in its presence; a refused one would show cards still in hand, so other recipients never see it.
 // The host keeps the raw action; accepted plays reach everyone through b2Top / b2Prev / b2Out.
 redactPresence(p,sender,recipient){if(sender===recipient||p?.a?.t!=='play')return p;const copy={...p};delete copy.a;return copy},
 handKey:()=>(G.gid||'x')+':big2:'+G.hand,delta:()=>G.res?.d||null,
 histCfg:c=>[c.b,c.r,c.s],histStats:s=>(G.stat?.[s]||[0,0,0]).slice(),
 histRow:e=>({rule:`${e.c?.[1]||4} 局・底 ${e.c?.[0]||20}`,stats:`出完<b>${e.s?.[0]||0}</b>局・炸彈<b>${e.s?.[1]||0}</b>次・單局最多贏<b>${money(e.s?.[2]||0)}</b>`}),
 render:renderB2,frame:frameB2
});
/* ---------- screen ---------- */
// Selection, hint position, sort order and effect timing stay in this module, never in G.
const ui={key:'',sel:new Set(),bySuit:false,hint:-1,note:'',ev:-1,pass:[0,0,0,0],endKey:'',endAt:0,seen:'',land:'',pend:false,edge:{k:'',v:40,b:20}};
function mount(){let el=$('b2-game');if(el)return el;el=document.createElement('div');el.id='b2-game';
 el.innerHTML=`<div class="b2-felt"></div><header class="b2-head"><div><b>大老二</b><small id="b2-round"></small></div><div class="b2-tools"><button id="b2-auto">託管</button><button id="b2-set">設定</button></div></header><div id="b2-seats"></div><section id="b2-mid"><div id="b2-top"></div></section><div id="b2-bar"><div id="b2-me"></div><div id="b2-status" role="status"></div><div id="b2-btns"><button id="b2-sort">依花色</button><button id="b2-hint">提示</button><button id="b2-pass">PASS</button><button id="b2-play" class="b2-primary">出牌</button></div></div><div id="b2-hand"></div><div id="b2-fx"></div><section id="b2-res" hidden></section>`;
 root.appendChild(el);el.addEventListener('click',onClick);return el}
function put(id,html){const e=$(id);if(e&&e._h!==html){e._h=html;e.innerHTML=html}}
function portrait(s,key='n'){const a=window.AVATARS?.[chr(s)]||{};if(!a[key])key='n';const wide=(a.nx||[]).includes(key);return `<div class="b2-win ${wide?'b2-wide':''}">${a[key]?`<img alt="${esc(BOTS[chr(s)]||'')}" src="${a[key]}" draggable="false">`:''}</div>`}
const face=(c,mode)=>`<img alt="${label(c)}" src="${cardFace(faceId(c),mode)}" draggable="false">`;
const who=s=>s===mySeat()?'你':esc(nameOf(s));
// signed amount with thousands, from the shell's fmt() (± without $; the $ form is money())
const sgn=n=>fmt(n).replace(/\d+/,d=>(+d).toLocaleString('en-US'));
// the key card of a hand in words: 對子 8, 單張 ♦8, 葫蘆 K, 順子 9 (A2345 / 23456 spelled out)
function keyOf(c){if(!c)return'';const k=c.k;return c.t==='single'?label(k):c.t==='pair'?RANKS[k>>2]:c.t==='full'||c.t==='quad'?RANKS[k]:(k>>2)<8?RANKS[(k>>2)+4]:(k>>2)===8?'A2345':'23456'}
const handTxt=c=>c?NAMES[c.t]+' '+keyOf(c):'';
// the same key as HTML: a single's suit in its own colour (♠♣ light, ♥♦ red), the number amber
const suitHTML=c=>`<s class="b2-su${(c&3)===1||(c&3)===2?' b2-red':''}">${label(c)[0]}</s>${RANKS[c>>2]}`;
const keyHTML=c=>c?(c.t==='single'?suitHTML(c.k):keyOf(c)):'';
const beatTxt=handTxt;
const left=s=>(G.b2Hands?.[s]||[]).length;
function secs(){return Math.max(0,Math.ceil(((G.b2Deadline||0)-Date.now())/1000))}
const passing=s=>!!G.b2Pass?.[s]||Date.now()-ui.pass[s]<1300;
/* the 64px table (proto/m0big2): one card size everywhere, cardFace(id,0) even under overlap; every position from the logical
   window (RW×RH), the 755×395 numbers measured from the bottom: hand 20 above the edge, the bar 8 above a lifted card */
const CW=64,CH=CW*98/70,LIFT=14,GAP=4,FT=58;
// the --edge variable and the bottom safe area, in logical px (cached per window size)
function edgePx(el){const k=RW+'x'+RH;if(ui.edge.k!==k){const p=document.createElement('i');p.style.cssText='position:absolute;visibility:hidden;width:var(--edge);height:max(20px,env(safe-area-inset-bottom,0px))';el.appendChild(p);ui.edge={k,v:p.offsetWidth||40,b:Math.max(20,p.offsetHeight||20)};p.remove()}return ui.edge}
function geo(el){const ed=edgePx(el),W=RW,H=RH,E=ed.v,BOT=H-ed.b,HT=BOT-CH,BAR=Math.floor(HT-LIFT-8-44),FB=BAR-6,PY=Math.round((FT+FB)/2-(CH+22)/2);
 const g={W,H,E,HT,BAR,FB,PY,SY:PY-4},k=Object.values(g).join();
 if(el._geo!==k){el._geo=k;for(const[n,v]of[['edge',E],['ht',HT],['bar',BAR],['fb',FB],['py',PY],['sy',PY-4]])el.style.setProperty('--b2-'+n,v+'px')}
 return g}
// my hand: step = min(68, (room − 64)/(n − 1)); a step of 52–59 would show half of the bottom-right index, so it closes to 51 (hand centred)
const snap=st=>st>51&&st<60?51:st;
function stepOf(n,room){return n<2?0:snap(Math.min(CW+GAP,(room-CW)/(n-1)))}
const clockTag=s=>`<em class="b2-clock" id="b2-clock${s}"></em>`,passTag='<em class="b2-pass">PASS</em>';
// seats: 上家 left, 對家 on top (sideways: window left, plate right), 下家 right. The clock or PASS sits at the right end of the plate's first line.
function seats(){const me=mySeat(),pov=Math.max(0,me);return [1,2,3].map(rel=>{const s=(pov+rel)%4,n=left(s),on=G.ph==='play'&&G.b2Turn===s;
 return `<div class="b2-seat b2-pos${rel}${on?' b2-on':''}" data-b2-seat="${s}">${portrait(s,n<=3?'n3':'n')}<div class="b2-plate"><span class="b2-pl1"><b>${esc(nameOf(s))}</b>${on?clockTag(s):passing(s)?passTag:''}</span>${n?`<span class="b2-left${n<=3?' b2-low':''}">剩<i>${n}</i>張</span>`:'<span class="b2-out">出完！</span>'}</div></div>`}).join('')}
// the hand on top: 64px side by side; under it one line "who type key | 上一手 who type key" (the hand before is words only)
function playHTML(p,prev){if(!p)return'';const cl=classify(p.cards),bomb=cl?.bomb,pc=prev&&classify(prev.cards);
 return `<div class="b2-play b2-now${bomb?' b2-bombp':''}"><div class="b2-cards">${p.cards.map(c=>`<span>${face(c,0)}</span>`).join('')}</div><div class="b2-lab"><b>${who(p.s)}</b>${bomb?'<em class="b2-btag">炸彈</em>':''}<span>${NAMES[p.t]||''}</span>${cl?`<i class="b2-k">${keyHTML(cl)}</i>`:''}${pc?`<em class="b2-pv">上一手 ${who(prev.s)} ${NAMES[pc.t]} <i>${keyHTML(pc)}</i></em>`:''}</div></div>`}
function myView(){const me=mySeat(),hand=(G.b2Hands?.[me]||[]).filter(c=>c>=0),top=topOf(),turn=G.st==='play'&&G.ph==='play'&&G.b2Turn===me&&!G.pz;return{me,hand,top,turn}}
function canAct(){const v=myView();return v.turn&&v.me>=0&&!pending&&!myAuto&&!AUTO}
function sorted(hand){return hand.slice().sort((a,b)=>ui.bySuit?((a&3)-(b&3))||a-b:a-b)}
function hints(){const{hand,top}=myView(),o=p=>{const c=classify(p);return(c.bomb?5e3:0)+({single:0,pair:1,straight:2,full:3,quad:4,sf:5}[c.t])*1e3+c.k};return legalPlays(hand,top,G.b2First).sort((a,b)=>o(a)-o(b))}
// my plate (or seat 0's for a spectator): face, name, clock / PASS; under it cards left and balance (the shell's ledger)
function plateMe(s,watch){const fa=window.AVATARS?.[chr(s)]?.a,n=left(s),on=G.ph==='play'&&G.b2Turn===s&&!G.pz;
 return `<span class="b2-mface">${fa?`<img alt="${esc(BOTS[chr(s)]||'')}" src="${fa}" draggable="false">`:''}</span><div class="b2-mtxt"><span class="b2-pl1"><b>${esc(nameOf(s))}</b>${on?`<em class="b2-clock" id="${watch?'b2-clock'+s:'b2-clockme'}"></em>`:passing(s)?passTag:''}</span><span class="b2-ml2">${n||G.ph==='play'?`<span class="b2-left${n<=3?' b2-low':''}">剩<i>${n}</i>張</span>`:'<span class="b2-out">出完！</span>'}${watch?'<em class="b2-wtag">你旁觀中</em>':`<span class="b2-bal">餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i></span>`}</span></div>`}
function renderB2(){
 const el=mount(),on=G.game==='big2'&&(G.st==='play'||G.st==='over');el.hidden=!on;if(!on)return;
 show('table',false);show('result',false);
 const g=geo(el);
 const key=B.handKey();if(ui.key!==key){ui.key=key;ui.sel=new Set();ui.hint=-1;ui.note='';ui.pass=[0,0,0,0]}
 events();
 const{me,hand,top,turn}=myView(),open=G.ph==='end'||G.st==='over',watch=me<0;
 if(G.ph==='play')ui.seen=key;
 $('b2-round').textContent=`第 ${Math.min(G.hand+1,cfg().r)}／${cfg().r} 局・底 ${cfg().b}`;$('b2-auto').textContent=myAuto?'取消託管':'託管';
 // result: the last play stays on the table for a moment first (only for a tab that watched the hand)
 if(G.ph==='end'&&ui.endKey!==key){ui.endKey=key;ui.endAt=ui.seen===key&&!quick()&&!calm()?Date.now()+1400:0}
 const showRes=G.st==='over'||(G.ph==='end'&&Date.now()>=ui.endAt);
 $('b2-res').hidden=!showRes;el.classList.toggle('b2-resOn',showRes);if(showRes)renderRes();
 put('b2-seats',seats());
 // the table: the hand on top (its label names the hand before); a cleared table says who leads
 const lk=G.b2Top?G.b2Top.s+':'+G.b2Top.cards.join():'';
 const fresh=lk&&ui.land!==lk;ui.land=lk;
 const free=G.ph==='play'&&!G.b2Top?`<div class="b2-say">${G.b2First?`新的一局・${who(G.b2Turn)} 先出`:`三家 PASS・${who(G.b2Turn)} 自由出牌`}</div>`:'';
 const tp=$('b2-top');const th=G.b2Top?playHTML(G.b2Top,G.b2Prev):free;
 if(tp._h!==th){tp._h=th;tp.innerHTML=th;const p=tp.querySelector('.b2-now');if(p&&fresh&&!calm()){const rel=(G.b2Top.s-Math.max(0,me)+4)%4;p.style.setProperty('--fx',[0,140,0,-140][rel]+'px');p.style.setProperty('--fy',[120,0,-110,0][rel]+'px');p.classList.add('b2-land')}}
 // the bar above my hand: my plate · what to do now · buttons. Waiting: only 依花色 and "等 XX 出牌…"
 const n=hand.length,tm=turn&&!watch&&!myAuto&&!AUTO;
 put('b2-me',watch?(G.ph==='play'?plateMe(0,1):''):plateMe(me,0));
 $('b2-me').classList.toggle('b2-on',G.ph==='play'&&!G.pz&&G.b2Turn===(watch?0:me));
 for(const c of [...ui.sel])if(!hand.includes(c))ui.sel.delete(c);
 const cards=[...ui.sel],why=whyNot(hand,cards,top,G.b2First),act=canAct(),ok=act&&!why;
 const stuck=tm&&!!top&&!hints().length;   // nothing beats the table: PASS is the one lit button
 $('b2-play').disabled=!ok;$('b2-pass').disabled=!act||!top;$('b2-hint').disabled=!act;$('b2-sort').disabled=watch||!n;$('b2-sort').textContent=ui.bySuit?'依點數':'依花色';
 $('b2-pass').classList.toggle('b2-primary',stuck);
 for(const id of ['b2-hint','b2-pass','b2-play'])$(id).hidden=!tm;
 // a hand that just ended keeps my plate (出完！) and hand on the table until the result comes up; the buttons go
 const over=G.st==='over';
 $('b2-btns').hidden=open||(watch&&!tm);$('b2-hand').hidden=watch||over;$('b2-me').hidden=over;$('b2-status').hidden=over;
 $('b2-hint').classList.toggle('b2-sub',act&&!cards.length&&!stuck);   // nothing picked yet: 提示 is the way in (thin pink, no glow)
 const nm=esc(nameOf(G.b2Turn)),nm0=s=>esc(nameOf(s))+' ';
 let status=tm?ui.note||(pending?'送出中…':!cards.length?(stuck?'沒有牌壓得過':top?`要壓過 ${beatTxt(top)}`:G.b2First?'第一手要有梅花 3':''):why?why:`${handTxt(classify(cards))} ${top?'壓得過':'可以出'}・按出牌`)
  :G.ph==='end'&&G.res?`${G.res.w===me?'你':nm0(G.res.w)}出完了・結算中…`:G.ph!=='play'?'':G.pz?'牌局暫停':myAuto||AUTO?(G.b2Turn===me?'託管中':`託管中・等 ${nm} 出牌…`):`等 ${nm} 出牌…`;
 const st=$('b2-status');st.textContent=status;st.classList.toggle('b2-bad',!!(tm&&cards.length&&why));st.classList.toggle('b2-wait',!tm);
 // hand: one row of 64px cards, full faces even under overlap (the index shows at both corners)
 const room=g.W-2*g.E,step=stepOf(n,room),x0=(room-(CW+step*(n-1)))/2;
 const sh=sorted(hand),c3=tm&&G.b2First;$('b2-hand').style.setProperty('--b2-st',Math.min(CW,step)+'px');
 put('b2-hand',sh.map((c,i)=>`<button class="b2-card${ui.sel.has(c)?' b2-sel':''}${c3&&c===0?' b2-c3':''}${step<=CW-4&&!ui.sel.has(c)&&ui.sel.has(sh[i+1])?' b2-cov':''}" style="left:${Math.round((x0+i*step)*10)/10}px;z-index:${i+1}" data-b2-card="${c}" aria-label="${label(c)}" aria-pressed="${ui.sel.has(c)}">${face(c,0)}</button>`).join(''));
 frameB2();
}
// Sounds and the bomb cut-in follow the host's events (G.ev); a tab that missed events just draws the latest state.
function events(){const e=G.ev;if(!e){return}if(ui.ev<0||e.n<ui.ev){ui.ev=e.n;return}if(e.n===ui.ev)return;const skip=e.n>ui.ev+1;ui.ev=e.n;if(skip)return;
 const me=mySeat(),snd=k=>{try{sfx(k)}catch{}};
 if(e.t==='b2:pass'){ui.pass[e.s]=Date.now();snd('pick')}
 else if(e.t==='b2:play'||e.t==='b2:end')snd('clack');
 else if(e.t==='b2:bomb'||e.t==='b2:endbomb'){snd('kan');bombFx(e.s)}
 else if(e.t==='b2:deal')snd('clack');
 if(e.t!=='b2:pass')ui.pass=[0,0,0,0];   // a new hand on the table ends every PASS of the round before it
 if(G.ph==='play'&&G.b2Turn===me&&me>=0&&e.s!==me)setTimeout(()=>snd('turn'),e.t==='b2:pass'?120:220);
 if(e.t==='b2:end'||e.t==='b2:endbomb')setTimeout(()=>snd(G.res?.w===me?'win':me>=0&&G.res?.d?.[me]<0?'lose':'other'),quick()?0:1400)}
function bombFx(s){if(quick())return;const fx=$('b2-fx'),t=G.b2Top?.t,a=window.AVATARS?.[chr(s)]||{};
 const d=document.createElement('div');d.className='b2-bomb'+(t==='sf'?' b2-sf':'');d.innerHTML=`${a.p?`<img alt="" src="${a.p}">`:''}<b>${t==='sf'?'同花順！':'鐵支！'}</b><span>${who(s)} 炸彈</span>`;
 fx.appendChild(d);const g=$('b2-game');g.classList.add('b2-bombing');clearTimeout(ui.bt);ui.bt=setTimeout(()=>{d.remove();g.classList.remove('b2-bombing')},calm()?900:1500)}
function renderRes(){
 const el=$('b2-res'),k=G.gid+':'+G.hand+':'+G.st+':'+(G.rdy||[]).join('')+':'+myAuto;if(el.dataset.key===k)return;el.dataset.key=k;
 const me=mySeat(),res=G.res,over=G.st==='over',hum=R&&humans().length>1;
 const ready=hum?`<span class="b2-ready">${humans().filter(s=>G.rdy?.[s]).length}／${humans().length} 人準備</span>`:'';
 const title=over?'今晚的勝負':res.w===me?'你出完了！':`${esc(nameOf(res.w))} 出完了`;
 const head=`<header class="b2-rh"><div><small>${over?`整場結束・共 ${cfg().r} 局`:`第 ${G.hand+1} 局結算`}</small><h2>${title}</h2></div><div><span class="b2-hbal">你的餘額 <i>${money(G.bk?.[meId()]??W.bal)}</i></span>${ready}<small class="b2-nx" id="b2-next-clock"></small><button data-b2-next class="b2-primary" ${R&&G.rdy?.[me]?'disabled':''}>${R&&G.rdy?.[me]?'已準備':over?'再來一場':'下一局'}</button><button data-b2-leave>離開</button></div></header>`;
 const person=(s,note)=>`<button class="b2-person" data-b2-prof="${s}">${portrait(s)}<b>${esc(nameOf(s))}${s===me?'<s>你</s>':''}</b><small>${note}</small></button>`;
 const star=over?ids.slice().sort((a,b)=>G.score[b]-G.score[a])[0]:res.w,art=window.AVATARS?.[chr(star)]||{},wsrc=art.W||(art.Wp&&art.Wp[0])||art.n||'';
 let rows;
 if(over){const order=ids.slice().sort((a,b)=>G.score[b]-G.score[a]);
  rows=order.map(s=>{const rank=order.findIndex(p=>G.score[p]===G.score[s])+1,st=G.stat?.[s]||[0,0,0];
   return `<div class="b2-row b2-orow${s===me?' b2-mine':''}"><span class="b2-rank">${rank}</span>${person(s,hum&&G.rdy?.[s]?'已準備':'')}<div class="b2-ostat">出完 <i>${st[0]}</i> 局・炸彈 <i>${st[1]}</i> 次</div><strong class="${G.score[s]<0?'b2-neg':''}">${sgn(G.score[s])}</strong></div>`}).join('')}
 else{const order=[res.w,...ids.filter(s=>s!==res.w)];
  rows=order.map(s=>{const p=res.p[s],h=(G.b2Hands[s]||[]).filter(c=>c>=0),win=s===res.w;
   // count once (剩 N 張), tags only the multiplier and why, and the sum beside the amount: 13張×4×2×20
   const why_=p.n>=13?'沒出牌':p.n>=10?'剩很多':'剩牌多',tags=win?'':[p.m>1?`<i class="b2-tag">×${p.m} ${why_}</i>`:'',p.two?'<i class="b2-tag">×2 有老二</i>':''].join('');
   const sum=win||!p.n?'':`${p.n} 張${p.m>1?' × '+p.m:''}${p.two?' × 2':''} × ${cfg().b}`;
   return `<div class="b2-row${s===me?' b2-mine':''}">${person(s,hum&&G.rdy?.[s]?'已準備':'')}<span class="b2-wl b2-wl-${win?'w':'l'}">${win?'勝':'負'}</span><div class="b2-rest">${win?'<em class="b2-done">出完</em>':`<div class="b2-mini">${h.map(c=>face(c,1)).join('')}</div><small>剩 <i class="b2-n">${p.n}</i> 張${tags}</small>`}</div><div class="b2-amt"><strong class="${res.d[s]<0?'b2-neg':''}">${sgn(res.d[s])}</strong>${sum?`<small>${sum}</small>`:''}</div></div>`}).join('')}
 el.classList.toggle('b2-over',over);
 el.innerHTML=head+`<div class="b2-rbody"><div class="b2-rart">${wsrc?`<img alt="" src="${wsrc}">`:''}</div><div class="b2-rows">${rows}</div></div>`}
function frameB2(){
 const el=$('b2-game');if(!el||el.hidden)return;
 if(G.pz&&G.ph==='play'&&isHost)clock();   // host: note the pause so the turn restarts with a full clock
 if(pending!==ui.pend){ui.pend=pending;renderB2();return}   // the shell drops pending after 2.5 s without telling the game: redraw the controls
 if(G.ph==='end'&&$('b2-res').hidden&&Date.now()>=ui.endAt){renderB2();return}
 if(G.ph==='play'){put('b2-seats',seats());const m=$('b2-me').querySelector('.b2-pass');if(m&&!passing(Math.max(0,mySeat())))m.remove()}
 const t=secs(),hot=t<=5&&!G.pz,h=G.pz?'暫停':`${Math.min(99,t)}<small>秒</small>`;   // one clock look on every plate: number + 秒 in a small box, red for the last 5 s
 for(const c of el.querySelectorAll('.b2-clock'))if(c._v!==h){c._v=h;c.innerHTML=h;c.classList.toggle('b2-hot',hot)}
 // only when the next hand really starts by itself (network room, or 託管): "N 秒後下一局"
 const nx=$('b2-next-clock');if(nx){const v=G.st!=='over'&&G.ph==='end'&&(R||myAuto||AUTO)?`<i>${Math.max(0,Math.ceil(((G.b2NextAt||0)-Date.now())/1000))}</i> 秒後${G.hand>=cfg().r-1?'看總結':'下一局'}`:'';if(nx._v!==v){nx._v=v;nx.innerHTML=v}}}
function onClick(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='b2-set'){$('cfgBtn').click();return}
 if(b.id==='b2-auto'){$('auto').click();return}
 if(b.hasAttribute('data-b2-next')){doAct({t:'next'});renderB2();return}
 if(b.hasAttribute('data-b2-leave')){leaveRoom();return}
 if(b.hasAttribute('data-b2-prof')){openProf(chr(+b.dataset.b2Prof));return}
 if(b.hasAttribute('data-b2-card')){if(G.ph!=='play')return;const c=+b.dataset.b2Card;ui.sel.has(c)?ui.sel.delete(c):ui.sel.add(c);ui.note='';ui.hint=-1;try{sfx('pick')}catch{}renderB2();return}
 if(b.id==='b2-sort'){ui.bySuit=!ui.bySuit;renderB2();return}
 if(!canAct())return;
 if(b.id==='b2-hint'){const l=hints();if(!l.length){ui.sel=new Set();ui.note='壓不過・只能 PASS'}else{ui.hint=(ui.hint+1)%l.length;ui.sel=new Set(l[ui.hint]);ui.note=''}renderB2();return}
 if(b.id==='b2-pass'&&G.b2Top){ui.sel=new Set();doAct({t:'pass',gid:G.gid,hand:G.hand});renderB2();return}
 if(b.id==='b2-play'){const{hand,top}=myView(),cards=[...ui.sel];if(whyNot(hand,cards,top,G.b2First))return;doAct({t:'play',gid:G.gid,hand:G.hand,cards});renderB2()}}
