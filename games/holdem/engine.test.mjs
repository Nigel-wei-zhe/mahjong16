import assert from 'node:assert/strict';
import {score,catOf,handName,best5,classOf,className,startName,newHand,legal,apply,dealStreet,showdown,settleAuto,pots,chipsAfter,bustOrder,PRIZE,levelOf,LEVELS,redact,nextButton} from './engine.mjs';
import {decide,profileFor,newNotes,noteHand,rates,equity,callPrice,cantLose} from './ai.mjs';
import {PF} from './tables.mjs';
// c('A','h'): rank as printed, suit c d h s = ♣ ♦ ♥ ♠
const RK=['2','3','4','5','6','7','8','9','10','J','Q','K','A'],c=(r,s)=>RK.indexOf(String(r))*4+'cdhs'.indexOf(s);
const cs=str=>str.split(' ').map(x=>c(x.slice(0,-1),x.slice(-1)));
const sc=str=>score(cs(str)),cat=str=>catOf(sc(str));
// ---------- seven-card values ----------
assert.equal(cat('Ah Kh Qh Jh 10h 2c 3d'),8);assert.equal(handName(sc('Ah Kh Qh Jh 10h 2c 3d')),'皇家同花順');
assert.equal(cat('Ac 2c 3c 4c 5c Kd Qh'),8,'steel wheel');assert.equal(handName(sc('Ac 2c 3c 4c 5c Kd Qh')),'同花順到 5');
assert.equal(cat('9c 9d 9h 9s Ks 2c 3d'),7);assert.equal(handName(sc('9c 9d 9h 9s Ks 2c 3d')),'鐵支 9');
assert.equal(cat('8c 8d 8h 5c 5d 5h 2s'),6,'two trips make a full house');assert.equal(handName(sc('8c 8d 8h 5c 5d 5h 2s')),'葫蘆 8 帶 5');
assert.equal(cat('Ah 9h 7h 4h 2h 3h Kc'),5);assert.equal(handName(sc('Ah 9h 7h 4h 2h 3h Kc')),'同花 A 大');
assert.equal(cat('Ac 2d 3h 4s 5c Kd Qh'),4,'A2345');assert.equal(handName(sc('Ac 2d 3h 4s 5c Kd Qh')),'順子到 5');
assert.equal(cat('10c Jd Qh Ks Ac 2d 3h'),4);assert.equal(cat('7c 7d 7h Ks 2c 4d 9h'),3);assert.equal(cat('7c 7d Kh Ks 2c 2d 9h'),2);
assert.equal(cat('7c 7d Kh 5s 2c 4d 9h'),1);assert.equal(cat('7c 3d Kh 5s 2c 4d 9h'),0,'2345 + 7 is no straight');
// order
const gt=(a,b)=>assert(sc(a)>sc(b),a+' > '+b);
gt('Ah Kh Qh Jh 10h 2c 3d','Ac 2c 3c 4c 5c Kd Qh');gt('Ac 2c 3c 4c 5c Kd Qh','9c 9d 9h 9s Ks 2c 3d');gt('9c 9d 9h 9s Ks 2c 3d','8c 8d 8h 5c 5d 5h 2s');
gt('8c 8d 8h 5c 5d 5h 2s','Ah 9h 7h 4h 2h 3h Kc');gt('Ah 9h 7h 4h 2h 3h Kc','10c Jd Qh Ks Ac 2d 3h');gt('2c 3d 4h 5s 6c Kd Qh','Ac 2d 3h 4s 5c Kd Qh');
gt('10c Jd Qh Ks Ac 2d 3h','7c 7d 7h Ks 2c 4d 9h');gt('7c 7d 7h Ks 2c 4d 9h','7c 7d Kh Ks 2c 2d 9h');gt('7c 7d Kh Ks 2c 2d 9h','7c 7d Kh 5s 2c 4d 9h');
gt('Ac Ad 9h 8s 2c 4d 6h','Kc Kd Qh Js 9c 4d 6h');gt('Ac Ad Kh 8s 2c 4d 6h','Ac Ad Qh 8s 2c 4d 6h');   // pair: kicker
gt('Kc Kd 7h 7s 2c 2d Ah','Kc Kd 7h 7s 2c 2d Qh');   // three pairs: best two + kicker
assert.equal(sc('Kc Kd 7h 7s 2c 2d Ah'),sc('Kc Kd 7h 7s 3c 3d Ah'),'the third pair does not count');
assert.equal(sc('Ah Kh Qh Jh 10h 2c 3d'),sc('Ah Kh Qh Jh 10h 4c 5d'),'board plays');
gt('Ah Ks 9d 7c 4h 3s 2d','Ah Qs 9d 7c 4h 3s 2d');
assert.deepEqual(best5(cs('Ac 2d 3h 4s 5c Kd Qh')).sort((a,b)=>a-b),cs('Ac 2d 3h 4s 5c').sort((a,b)=>a-b));
assert.equal(className(classOf(c('A','s'),c('K','s'))),'AKs');assert.equal(className(classOf(c('7','d'),c('2','h'))),'72o');assert.equal(className(classOf(c('9','d'),c('9','h'))),'99');
assert.equal(startName(c('K','s'),c('K','h')),'口袋對子 K');assert.equal(startName(c('9','s'),c('8','s')),'同花連張');assert.equal(startName(c('9','d'),c('2','h')),'雜牌');
// ---------- a fixed deck: hole cards and board per seat (pops from the end) ----------
function deckFor(btn,holes,board){const seq=[];for(let i=1;i<=4;i++){const s=(btn+i)%4;if(holes[s])seq.push(...cs(holes[s]))}seq.push(...cs(board));
 const rest=Array.from({length:52},(_,i)=>i).filter(x=>!seq.includes(x));return [...rest,...seq.reverse()]}
const act=(h,s,a,amt)=>assert(apply(h,s,a,amt),`seat ${s} ${a} ${amt??''} should be legal`);
const no=(h,s,a,amt,why)=>{const before=JSON.stringify(h);assert(!apply(h,s,a,amt),why);assert.equal(JSON.stringify(h),before,'refused action leaves the hand untouched')};
// heads-up: the button is the small blind, acts first before the flop and second after
{const {h,holes,deck}=newHand({chips:[1000,0,1000,0],btn:0,sb:25,bb:50,deck:deckFor(0,['As Ks',null,'2c 7d',null],'Qh Jd 3c 4s 9h')});
 assert.equal(h.sbS,0);assert.equal(h.bbS,2);assert.equal(h.turn,0,'button acts first preflop');assert.deepEqual(h.bet,[25,0,50,0]);
 no(h,2,'check',undefined,'not your turn');act(h,0,'call');assert.equal(h.turn,2,'big blind has the option');act(h,2,'check');
 assert.equal(h.phase,'deal');dealStreet(h,deck);assert.equal(h.board.length,3);assert.equal(h.turn,2,'big blind acts first after the flop');
 act(h,2,'check');act(h,0,'check');dealStreet(h,deck);act(h,2,'check');act(h,0,'check');dealStreet(h,deck);act(h,2,'check');act(h,0,'check');
 assert.equal(h.phase,'show');showdown(h,holes);assert.deepEqual(h.res.w,[0]);assert.deepEqual(h.res.d,[50,0,-50,0]);assert.deepEqual(chipsAfter(h),[1050,0,950,0])}
// three or four handed: small blind left of the button, first to act left of the big blind; after the flop the first live seat left of the button
{const {h,deck}=newHand({chips:[500,500,500,500],btn:1,sb:5,bb:10});assert.equal(h.sbS,2);assert.equal(h.bbS,3);assert.equal(h.turn,0);
 act(h,0,'call');act(h,1,'call');act(h,2,'call');act(h,3,'check');dealStreet(h,deck);assert.equal(h.turn,2)}
// minimum raise: the last raise's size, at least a big blind
{const {h}=newHand({chips:[1000,1000,1000,1000],btn:0,sb:5,bb:10});assert.equal(h.turn,3);
 no(h,3,'raise',15,'raise below the minimum');no(h,3,'raise',19.5,'not an integer');no(h,3,'raise','20','a string is not coerced');no(h,3,'raise',1001,'more than the stack');
 act(h,3,'raise',20);no(h,0,'raise',29,'re-raise must add at least 10');act(h,0,'raise',30);act(h,1,'raise',70);
 assert.equal(legal(h,2).minTo,110,'after a raise of 40, the next one is to 110');no(h,2,'raise',109);act(h,2,'raise',110);
 assert.equal(legal(h,3).maxTo,1000);act(h,3,'raise',1000);assert.equal(h.allin[3],1)}
// a short all-in does not reopen the betting for seats that already acted
{const {h}=newHand({chips:[1000,1000,35,0],btn:0,sb:10,bb:20});assert.equal(h.turn,0);
 act(h,0,'raise',50);act(h,1,'call');act(h,2,'call');   // big blind has 35 in all: calling 50 puts it all in for less
 assert.equal(h.allin[2],1);assert.equal(h.phase,'deal','all in for less: nothing to answer')}
{const {h}=newHand({chips:[1000,1000,65,0],btn:0,sb:10,bb:20});
 act(h,0,'raise',50);act(h,1,'call');assert.equal(h.turn,2);act(h,2,'raise',65);   // +15 over 50, less than the 30 minimum raise
 assert.equal(h.turn,0);const L=legal(h,0);assert.equal(L.canRaise,false,'short all-in: no re-raise for the opener');assert.equal(L.toCall,15);
 no(h,0,'raise',200,'no reopening');act(h,0,'call');assert.equal(legal(h,1).canRaise,false);act(h,1,'call');assert.equal(h.phase,'deal')}
{const {h}=newHand({chips:[1000,1000,90,1000],btn:0,sb:10,bb:20});   // a full-size all-in raise does reopen
 act(h,3,'raise',50);act(h,0,'call');act(h,1,'fold');act(h,2,'raise',90);assert.equal(legal(h,3).canRaise,true,'+40 ≥ 30: a full raise')}
// split pot with an odd chip: it goes to the first winner left of the button
{const {h,holes,deck}=newHand({chips:[100,100,100,0],btn:0,sb:5,bb:10,deck:deckFor(0,['2c 3d','4c 5d','2d 3c',null],'Ah Kh Qh Jh 10h')});
 act(h,0,'call');act(h,1,'fold');act(h,2,'check');settleAuto(h,deck,holes);for(let i=0;i<3;i++){act(h,h.turn,'check');act(h,h.turn,'check');settleAuto(h,deck,holes)}
 assert.equal(h.phase,'done');assert.deepEqual(h.res.w.sort(),[0,2]);assert.equal(h.res.won[0]+h.res.won[2],25);assert.equal(h.res.won[2],13,'odd chip to seat 2 (left of the button)');assert.equal(h.res.won[0],12);
 assert.equal(h.res.d.reduce((a,b)=>a+b),0)}
// three unequal all-ins: main pot and side pot
{const {h,holes,deck}=newHand({chips:[100,300,500,0],btn:0,sb:5,bb:10,deck:deckFor(0,['Ac Ad','Kc Kd','Qc Qd',null],'2h 7s 9d 3c 4h')});
 act(h,0,'raise',100);act(h,1,'raise',300);act(h,2,'call');assert.equal(h.phase,'run','all in: the rest of the board comes out');assert.deepEqual(h.show.sort(),[0,1,2]);
 settleAuto(h,deck,holes);assert.equal(h.board.length,5);assert.deepEqual(h.res.pots.map(p=>[p.amt,p.el.sort().join(),p.w.join()]),[[300,'0,1,2','0'],[400,'1,2','1']]);
 assert.deepEqual(h.res.won,[300,400,0,0]);assert.deepEqual(chipsAfter(h),[300,400,200,0])}
// an uncalled bet goes back
{const {h,holes,deck}=newHand({chips:[100,300,500,0],btn:0,sb:5,bb:10,deck:deckFor(0,['Ac Ad','Kc Kd','Qc Qd',null],'2h 7s 9d 3c 4h')});
 act(h,0,'call');act(h,1,'call');act(h,2,'raise',500);act(h,0,'call');act(h,1,'call');assert.equal(h.refund[2],200,'200 over the biggest call comes back');assert.equal(h.tot[2],300);
 settleAuto(h,deck,holes);assert.deepEqual(chipsAfter(h),[300,400,200,0])}
{const {h}=newHand({chips:[1000,1000,1000,1000],btn:0,sb:5,bb:10});act(h,3,'raise',30);act(h,0,'fold');act(h,1,'fold');act(h,2,'fold');
 assert.equal(h.phase,'done');assert.deepEqual(h.res.show,[],'no showdown, no cards shown');assert.equal(h.refund[3],20);assert.deepEqual(h.res.d,[0,-5,-10,15])}
// blinds bigger than a stack: all in for what is there
{const {h}=newHand({chips:[1000,8,30,0],btn:0,sb:10,bb:20});assert.equal(h.bet[1],8);assert.equal(h.allin[1],1)}
// display pots: caps are the all-in totals
assert.deepEqual(pots([100,300,300,0],[0,0,0,1],[1,0,0,0]),[{amt:300,el:[0,1,2]},{amt:400,el:[1,2]}]);
assert.deepEqual(pots([50,50,50,10],[0,0,0,1],[0,0,0,0]),[{amt:160,el:[0,1,2]}]);
// blind levels and tourney places
assert.deepEqual(LEVELS[levelOf(0)],[25,50]);assert.deepEqual(LEVELS[levelOf(5)],[50,100]);assert.deepEqual(LEVELS[levelOf(99)],[500,1000]);
assert.deepEqual(bustOrder([500,300,0,200],[1000,0,0,0],[0,0,4,0]),[1,2,4,3],'same hand: more chips at the start = the better place');
assert.deepEqual(bustOrder([1000,1000,1000,1000],[2000,0,1000,1000],[0,0,0,0]),[0,4,0,0]);
assert.deepEqual(PRIZE(500).slice(1),[1000,0,-500,-500]);
// ---------- redaction: no deck, no unseen board, no other hole cards, folded hands never ----------
{const {h,holes,deck}=newHand({chips:[1000,1000,1000,1000],btn:0,sb:5,bb:10});
 const G={st:'play',game:'holdem',gid:'x',hand:0,ph:'play',hdH:h,hdHole:holes,hdDeck:deck,hdBotAt:5,hdClockAt:6,hdOpp:newNotes(),secret:1};
 for(let s=-1;s<4;s++){const v=redact(G,s);assert(!('hdDeck' in v)&&!('hdBotAt' in v)&&!('hdClockAt' in v)&&!('hdOpp' in v)&&!('secret' in v));
  for(let o=0;o<4;o++)assert.deepEqual(v.hdHole[o],o===s?holes[o]:null);assert.equal(v.hdH.board.length,0)}
 act(h,3,'raise',1000);act(h,0,'call');act(h,1,'fold');act(h,2,'call');assert.equal(h.phase,'run');
 const v=redact(G,1);assert.equal(v.hdHole[1].length,2);assert.deepEqual(v.hdHole[0],holes[0],'all-in run-out: hole cards up');assert.equal(v.hdH.board.length,0,'board still to come is not sent');
 const fold=redact({...G,hdH:{...h,show:[0,1,2,3]}},2);assert.equal(fold.hdHole[1],null,'a folded hand is never shown');
 settleAuto(h,deck,holes);const end=redact(G,0);assert.equal(end.hdHole[1],null);assert.equal(end.hdH.board.length,5);assert(!JSON.stringify(end).includes('"hdDeck"'))}
// ---------- random hands: chips are conserved, every AI move is legal ----------
{let seed=7;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);const notes=newNotes(),P=[profileFor({}),profileFor({agg:2,risk:2,pat:0,bluff:2}),profileFor({agg:0,risk:0,pat:2,bluff:0}),profileFor({whim:2})];
 let chips=[1000,1000,1000,1000],btn=0,illegal=0;
 for(let n=0;n<400;n++){if(chips.filter(x=>x>0).length<2)chips=[1000,1000,1000,1000];while(!chips[btn])btn=(btn+1)%4;
  const {h,holes,deck}=newHand({chips,btn,sb:10,bb:20,rng});settleAuto(h,deck,holes);
  for(let k=0;k<100&&h.phase!=='done';k++){if(h.phase==='bet'){const s=h.turn,m=decide({seat:s,hole:holes[s],h,notes},P[s],rng,120);if(!apply(h,s,m.a,m.amt)){illegal++;apply(h,s,legal(h,s).check?'check':'fold')}}settleAuto(h,deck,holes)}
  assert.equal(h.phase,'done');assert.equal(h.res.d.reduce((a,b)=>a+b),0);const after=chipsAfter(h);assert.equal(after.reduce((a,b)=>a+b),chips.reduce((a,b)=>a+b));
  for(const s of [0,1,2,3])if(h.res.show.includes(s))assert(!h.fold[s]);noteHand(notes,h);chips=after;btn=(btn+1)%4}
 assert.equal(illegal,0,'AI moves are all legal');assert(rates(notes[0]).vpip>0)}
// AI basics: the nuts calls an all-in, junk folds to one
{const {h,holes}=newHand({chips:[1000,1000,1000,1000],btn:0,sb:10,bb:20,deck:deckFor(0,['Ac Ad','7c 2d','Kc Kd','9h 8h'],'2h 3s 4d 5c 6h')});
 act(h,3,'raise',1000);assert.equal(decide({seat:0,hole:holes[0],h,notes:newNotes()},profileFor(),()=>.5).a,'call');act(h,0,'call');
 assert.equal(decide({seat:1,hole:holes[1],h,notes:newNotes()},profileFor(),()=>.5).a,'fold')}

// ---------- review fixes (docs/holdem-review.md) ----------
// M2: two short all-ins that add up to a full raise step reopen the betting for the seat that last faced the old bet (TDA 49)
{const {h}=newHand({chips:[2000,2000,2000,2000],btn:3,sb:10,bb:20});   // sb 0, bb 1, first 2
 h.stack[3]=65;h.start[3]=65;   // seat 3: 65 behind
 act(h,2,'raise',50);              // opener: to 50, step 30
 act(h,3,'raise',65);              // short all in (+15)
 act(h,0,'call');                  // the small blind calls 65 (it faced 65)
 assert.equal(h.turn,1);h.stack[1]=80-h.bet[1];act(h,1,'raise',80);   // the big blind short all in to 80 (+15)
 const L2=legal(h,2);assert.equal(L2.toCall,30);assert(L2.canRaise,'+15 +15 = a full step for the opener: reopened');assert.equal(L2.minTo,110);
 act(h,2,'call');const L0=legal(h,0);assert.equal(L0.toCall,15);assert(!L0.canRaise,'the seat that called 65 faces only +15: call or fold');}
// L1: a short big blind all in — the small blind owes only what the big blind put in
{const {h}=newHand({chips:[100,0,35,0],btn:0,sb:25,bb:50});assert.equal(h.turn,0);const L=legal(h,0);
 assert.equal(L.toCall,10,'25 posted, the big blind is all in for 35: 10 more');assert(!L.canRaise);act(h,0,'call');assert.deepEqual(h.tot,[35,0,35,0]);assert.equal(h.log.at(-1).paid,10)}
{const {h}=newHand({chips:[1000,1000,35,1000],btn:0,sb:25,bb:50});   // three others can still bet: the full big blind opens the pot
 assert.equal(h.turn,3);assert.equal(legal(h,3).toCall,50)}
// M3: heads-up begins: the big blind of last hand does not pay it again, whoever busted
for(const [busted,btn] of [[0,2],[1,2],[2,1]]){const chips=[1000,1000,1000,0];chips[busted]=0;const b=nextButton(chips,0,2);   // last hand: btn 0, sb 1, bb 2
 const {h}=newHand({chips,btn:b,sb:25,bb:50});assert.notEqual(h.bbS,2,`seat ${busted} out: seat 2 posted the big blind last hand`);assert.equal(b,btn)}
{const chips=[1000,1000,0,1000];assert.equal(nextButton(chips,0,2),1,'three alive: the button just moves on');assert.equal(nextButton([500,0,500,0],0,2),2,'heads-up: they alternate')}
// L2: unknown fields inside the hand object never leave the host
{const {h,holes,deck}=newHand({chips:[1000,1000,1000,1000],btn:0,sb:25,bb:50});act(h,1+2,'fold');h.secret=1;h.log[0].secret=1;h.last[1].secret=1;
 h.res={fold:1,w:[1],won:[0,75,0,0],d:[-25,25,0,0],show:[],sc:[0,0,0,0],pots:[{amt:75,el:[1],w:[1],secret:1}],secret:1};
 const v=redact({st:'play',hdH:h,hdHole:holes,hdDeck:deck,ev:{n:1,s:0,t:'x',secret:1}},1);assert(!JSON.stringify(v).includes('secret'),'nested whitelist');
 assert.equal(v.hdH.log.length,h.log.length);assert.equal(v.hdH.res.pots[0].amt,75)}
// ---------- AI review fixes ----------
const TR=[{agg:1,risk:1,pat:2,bluff:2,whim:0},{agg:2,risk:2,pat:0,bluff:1,whim:0},{agg:1,risk:2,pat:0,bluff:1,whim:2},{agg:0,risk:0,pat:2,bluff:1,whim:0},{agg:2,risk:1,pat:0,bluff:0,whim:0},{agg:0,risk:0,pat:2,bluff:2,whim:0},{agg:0,risk:0,pat:1,bluff:0,whim:1},{agg:2,risk:2,pat:1,bluff:1,whim:0}];
const seeded=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const allHoles=dead=>{const o=[];for(let a=0;a<52;a++)for(let b=a+1;b<52;b++)if(!dead.includes(a)&&!dead.includes(b))o.push([a,b]);return o};
// M7: chips an opponent bets beyond this seat's stack are not part of the prize — the price and the decisions do not change
{const mk=big=>{const {h}=newHand({chips:[big,0,800,0],btn:0,sb:25,bb:50});act(h,0,'call');act(h,2,'check');
  dealStreet(h,cs('2c 7d Kh Qs 4c'.split(' ').slice(0,3).join(' ')).concat(cs('4c Qs').reverse()));   // flop 2c 7d Kh
  act(h,2,'check');act(h,0,'raise',h.bet[0]+h.stack[0]);return h};
 const a=mk(800),b=mk(3200);assert.equal(callPrice(a,2,legal(a,2).toCall),callPrice(b,2,legal(b,2).toCall));assert.equal(callPrice(a,2,750),750/1600);
 let same=0,n=0;for(const hole of allHoles(cs('2c 7d Kh')).filter((_,i)=>i%37===0)){n++;const x=decide({seat:2,hole,h:a,notes:newNotes()},profileFor(),seeded(n),150).a,y=decide({seat:2,hole,h:b,notes:newNotes()},profileFor(),seeded(n),150).a;if(x===y)same++}
 assert.equal(same,n,'a 800 all-in and a 3,200 all-in against an 800 stack: the same decisions')}
// M8: the board is the royal flush — nobody can lose, nobody folds
{assert(cantLose(cs('2c 3d'),cs('10s Js Qs Ks As')));assert(!cantLose(cs('2c 3d'),cs('10s Js Qs Ks 4h')));
 const {h,holes,deck}=newHand({chips:[2000,2000,2000,2000],btn:3,sb:10,bb:20,deck:deckFor(3,['2c 3d','4c 5d','6c 7d','8c 9d'],'10s Js Qs Ks As')});
 for(const s of [2,3,0])act(h,s,'call');act(h,1,'check');for(let st=0;st<2;st++){dealStreet(h,deck);for(let i=0;i<4;i++)act(h,h.turn,"check")}
 dealStreet(h,deck);   // the river: the first to act shoves
 assert.equal(h.board.length,5);const sh=h.turn;act(h,sh,'raise',h.bet[sh]+h.stack[sh]);const t=h.turn;
 for(const tr of [TR[4],TR[5],TR[6],{}])for(let k=0;k<30;k++)assert.notEqual(decide({seat:t,hole:holes[t],h,notes:newNotes()},profileFor(tr),seeded(k+1),100).a,'fold','never fold a hand that cannot lose')}
// M9: heads-up, 10 big blinds each, the small blind shoves: the big blind calls about as often as the computed chart
{const {h}=newHand({chips:[500,0,500,0],btn:0,sb:25,bb:50});act(h,0,'raise',500);let w=0,cw=0;
 const t=PF[10],dig=(str,k)=>{const d=+str[k];return d>=9?1:d/10};
 for(const hole of allHoles([])){const k=classOf(hole[0],hole[1]);cw+=dig(t.call,k);let c=0;for(let r=0;r<4;r++)if(decide({seat:2,hole,h,notes:newNotes()},profileFor(),seeded(r*7+hole[0]*53+hole[1]),50).a==='call')c++;w+=c/4}
 const chart=cw/1326,got=w/1326;assert(Math.abs(got-chart)<.03,`big blind call rate ${got.toFixed(3)} vs chart ${chart.toFixed(3)}`)}
// M12: a whim bet is sized like every other bet: 4♣5♦ never shows a size K♣K♦ does not
{const sizes=hole=>{const o=new Map();for(let k=0;k<800;k++){const {h}=newHand({chips:[2000,2000,2000,2000],btn:3,sb:10,bb:20});for(const s of [2,3,0])act(h,s,'call');act(h,1,'check');
   dealStreet(h,cs('2c 7d Kh').reverse().concat([]));const s=h.turn;const m=decide({seat:s,hole:cs(hole),h,notes:newNotes()},profileFor(TR[6]),seeded(k+11),80);if(m.a==='raise')o.set(m.amt,(o.get(m.amt)||0)+1)}return o};
 const weak=sizes('4c 5d'),strong=sizes('Kc Kd'),lo=Math.min(...strong.keys()),hi=Math.max(...strong.keys());
 for(const amt of weak.keys())assert(amt>=lo&&amt<=hi,`4c5d bet ${amt} outside the sizes K-K uses (${lo}–${hi})`)}

console.log('PASS: seven-card values and order (A2345, kickers, board plays), heads-up and 4-handed blinds/order, minimum raise, short all-in (no reopening), split pot + odd chip, side pots, uncalled refund, short blinds, places, redaction (nested whitelist), reopening after short all-ins, short big blind call, heads-up button, AI: call price without returned chips, never fold a hand that cannot lose, heads-up call chart, whim bet sizes, 400 AI hands (legal, chips conserved)');
