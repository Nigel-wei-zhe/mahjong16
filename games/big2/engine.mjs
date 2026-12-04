// 大老二 rules, no DOM. Card id = rank * 4 + suit, rank 0..12 = 3 4 5 6 7 8 9 10 J Q K A 2, suit 0..3 = ♣ ♦ ♥ ♠,
// so a bigger id is a bigger single card and id 0 is ♣3 (the first lead of every hand).
export const RANKS=['3','4','5','6','7','8','9','10','J','Q','K','A','2'];
export const SUITS=['♣','♦','♥','♠'];
export const NAMES={single:'單張',pair:'對子',straight:'順子',full:'葫蘆',quad:'鐵支',sf:'同花順'};
const FIVE={straight:1,full:2,quad:3,sf:4};
export const label=c=>SUITS[c&3]+RANKS[c>>2];
// games/c13/cards.mjs numbers cards 2..A: map a big2 id onto it to reuse the faces.
export const faceId=c=>(((c>>2)+1)%13)*4+(c&3);
const okCards=cards=>Array.isArray(cards)&&new Set(cards).size===cards.length&&cards.every(c=>Number.isInteger(c)&&c>=0&&c<52);
// Straight shapes: 34567=0 … 10JQKA=7, A2345=8, 23456=9 (no wrapping: JQKA2 is not a straight). The key compares the shape, then the suit of
// the biggest card by big2 order (the 2 in A2345 / 23456).
function straightKey(a){
 const nat=a.map(c=>(c>>2)+3),set=new Set(nat);if(set.size!==5)return -1;const s=[...set].sort((x,y)=>x-y),top=a.reduce((m,c)=>c>m?c:m,-1);
 if(s[4]-s[0]===4&&s[4]<=14)return (s[4]-7)*4+(a.find(c=>(c>>2)+3===s[4])&3);
 const k=s.join();if(k==='3,4,5,14,15')return 8*4+(top&3);if(k==='3,4,5,6,15')return 9*4+(top&3);return -1}
// What a set of cards is, or null. Three of a kind, four cards and plain flushes are not played in this version.
export function classify(cards){
 if(!okCards(cards))return null;const n=cards.length,a=cards.slice().sort((x,y)=>x-y),r=a.map(c=>c>>2);
 if(n===1)return{t:'single',n,k:a[0]};
 if(n===2)return r[0]===r[1]?{t:'pair',n,k:a[1]}:null;
 if(n!==5)return null;
 const cnt=new Map();for(const x of r)cnt.set(x,(cnt.get(x)||0)+1);const g=[...cnt].sort((p,q)=>q[1]-p[1]);
 if(g[0][1]===4)return{t:'quad',n,k:g[0][0],bomb:1};
 if(g[0][1]===3&&g[1][1]===2)return{t:'full',n,k:g[0][0]};
 const st=straightKey(a);if(st<0)return null;
 return a.every(c=>(c&3)===(a[0]&3))?{t:'sf',n,k:st,bomb:1}:{t:'straight',n,k:st}}
// a beats b (b = the hand on the table, null = free lead). 鐵支 and 同花順 are bombs over anything; 同花順 > 鐵支.
export function beats(a,b){
 if(!a)return false;if(!b)return true;
 if(a.t==='sf')return b.t!=='sf'||a.k>b.k;
 if(a.t==='quad')return b.t==='sf'?false:b.t==='quad'?a.k>b.k:true;
 if(a.n!==b.n)return false;
 if(a.n===5&&FIVE[a.t]!==FIVE[b.t])return FIVE[a.t]>FIVE[b.t];
 return a.k>b.k}
// Why a selection cannot be played right now ('' = it can).
export function whyNot(hand,cards,top,first){
 if(!cards.length)return'先選牌';
 if(!okCards(cards)||!cards.every(c=>hand.includes(c)))return'不是你的牌';
 const c=classify(cards);
 if(!c){const n=cards.length,r=new Set(cards.map(x=>x>>2));
  if(n===3&&r.size===1)return'不能出三條';if(n===2)return'對子要同點數';if(n===3||n===4)return`不能出 ${n} 張`;
  if(n===5&&cards.every(x=>(x&3)===(cards[0]&3)))return'不能出同花';return n>5?'最多出 5 張':'牌型不成立'}
 if(first&&!cards.includes(0))return'第一手要有梅花 3';
 if(top&&!beats(c,top))return c.n!==top.n&&!c.bomb?`要出 ${top.n} 張`:'壓不過';
 return''}
// Every playable set in a hand: singles, pairs, straights (incl. straight flushes), full houses, four of a kind + 1.
export function combos(hand){
 const by=Array.from({length:13},()=>[]),out=[];for(const c of hand.slice().sort((x,y)=>x-y))by[c>>2].push(c);
 for(const c of hand)out.push([c]);
 for(const b of by)for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++)out.push([b[i],b[j]]);
 const shapes=[];for(let lo=0;lo<=7;lo++)shapes.push([lo,lo+1,lo+2,lo+3,lo+4]);shapes.push([11,12,0,1,2],[12,0,1,2,3]);
 for(const sh of shapes){if(!sh.every(r=>by[r].length))continue;const rec=(i,cs)=>{if(i===5){out.push(cs.slice());return}for(const c of by[sh[i]]){cs.push(c);rec(i+1,cs);cs.pop()}};rec(0,[])}
 const trips=[];for(const b of by){if(b.length<3)continue;for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++)for(let k=j+1;k<b.length;k++)trips.push([b[i],b[j],b[k]])}
 for(const t of trips)for(let r=0;r<13;r++){if(r===t[0]>>2)continue;const b=by[r];for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++)out.push([...t,b[i],b[j]])}
 for(const b of by)if(b.length===4)for(const c of hand)if(c>>2!==b[0]>>2)out.push([...b,c]);
 return out}
export function legalPlays(hand,top,first){return combos(hand).filter(cs=>(!first||cs.includes(0))&&beats(classify(cs),top))}
// The smallest single (♣3 on the first lead): what a timed-out free lead plays.
export function smallest(hand,first){return first&&hand.includes(0)?[0]:[Math.min(...hand)]}
export function deal(rng=Math.random){
 const deck=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=rng()*(i+1)|0;[deck[i],deck[j]]=[deck[j],deck[i]]}
 const hands=[0,1,2,3].map(s=>deck.slice(s*13,s*13+13).sort((a,b)=>a-b));return{hands,lead:hands.findIndex(h=>h.includes(0))}}
// A loser pays 1 per card left; 8–9 left ×2, 10–12 ×3, all 13 ×4; still holding any 2 ×2 more. The winner takes the sum.
export function penalty(hand){const n=hand.length,m=n>=13?4:n>=10?3:n>=8?2:1,two=hand.some(c=>c>>2===12);return{n,m,two,pts:n?n*m*(two?2:1):0}}
export function scoreHand(hands,w){
 const p=hands.map((h,s)=>s===w?{n:0,m:1,two:false,pts:0}:penalty(h)),pts=p.map((x,s)=>s===w?0:-x.pts);pts[w]=-pts.reduce((a,b)=>a+b,0);return{w,p,pts}}
// Whitelist projection for one seat: other hands only keep their size until the hand is over.
export function redact(g,seat){
 const out={};for(const k of ['st','game','v','ev','gid','seats','nm','cfg','score','bk','chs','lchs','rdy','pz','sub','co','hand','ph','stat','b2Turn','b2Top','b2Prev','b2Pass','b2First','b2Deadline','b2NextAt','b2Out','b2Lead','b2Bomb'])if(g[k]!==undefined)out[k]=JSON.parse(JSON.stringify(g[k]));
 const open=g.ph==='end'||g.st==='over';
 out.b2Hands=(g.b2Hands||[]).map((h,s)=>open||s===seat?h.slice():h.map(()=>-1));
 if(open&&g.res)out.res=JSON.parse(JSON.stringify(g.res));return out}

/* ---------- AI: sees its own hand, the cards already played (out), each seat's card count ----------
   Profile from the character's TRAIT: agg = how readily it breaks its sets to take the lead, risk = how early 2s and bombs go,
   pat = how long it keeps its control cards (2s, bombs) back, whim = chance of an off move. */
export function profileFor(t={}){const agg=t.agg??1,risk=t.risk??1,pat=t.pat??1,whim=t.whim||0;
 return{agg,risk,pat,whim,st:whim>=2?'隨性':agg>=2&&risk>=2?'強攻':agg>=2?'搶先':pat>=2?'控場':risk>=2?'敢衝':'穩健'}}
const isCtl=cs=>cs.some(c=>c>>2===12)||!!classify(cs)?.bomb;
// Split a hand into sets: at most two 5-card sets, then pairs and singles; fewer sets first, then fewer weak low cards.
function fiveSets(hand){
 const by=Array.from({length:13},()=>[]);for(const c of hand.slice().sort((x,y)=>x-y))by[c>>2].push(c);const out=[];
 const pick=(r,used)=>by[r].find(c=>!used.has(c));
 for(let lo=-2;lo<=7;lo++){const sh=lo===-2?[11,12,0,1,2]:lo===-1?[12,0,1,2,3]:[lo,lo+1,lo+2,lo+3,lo+4];if(!sh.every(r=>by[r].length))continue;
  // plain straight: prefer cards whose rank is alone in the hand
  out.push(sh.map(r=>by[r].slice().sort((a,b)=>(by[a>>2].length-by[b>>2].length)||a-b)[0]));
  for(let s=0;s<4;s++){const cs=sh.map(r=>by[r].find(c=>(c&3)===s));if(cs.every(c=>c!==undefined))out.push(cs)}}
 for(let t=0;t<13;t++){if(by[t].length<3)continue;
  if(by[t].length===4){const k=hand.filter(c=>c>>2!==t).sort((a,b)=>(by[a>>2].length-by[b>>2].length)||a-b)[0];if(k!==undefined)out.push([...by[t],k])}
  for(let p=0;p<13;p++)if(p!==t&&by[p].length>=2&&by[p].length<4)out.push([...by[t].slice(0,3),...by[p].slice(0,2)])}
 return out.filter(cs=>classify(cs))}
function restSets(hand){const by=new Map();for(const c of hand.slice().sort((a,b)=>a-b)){const r=c>>2;if(!by.has(r))by.set(r,[]);by.get(r).push(c)}
 const out=[];for(const b of by.values()){if(b.length===1)out.push([b[0]]);else if(b.length===2)out.push(b);else if(b.length===3){out.push([b[0]],[b[1],b[2]])}else out.push([b[0],b[1]],[b[2],b[3]])}return out}
function cost(units){let v=units.length;for(const u of units)if(u.length<=2)v+=(12-(u[u.length-1]>>2))/12*(u.length===1?.6:.3);return v}
export function partition(hand){
 const fives=fiveSets(hand);let best=restSets(hand),bc=cost(best);
 const tryU=u=>{const c=cost(u);if(c<bc){bc=c;best=u}};
 for(let i=0;i<fives.length;i++){const a=fives[i],r1=hand.filter(c=>!a.includes(c));tryU([a,...restSets(r1)]);
  for(let j=i+1;j<fives.length;j++){const b=fives[j];if(b.some(c=>a.includes(c)))continue;tryU([a,b,...restSets(r1.filter(c=>!b.includes(c)))])}}
 return best}
const key=cs=>cs.slice().sort((a,b)=>a-b).join();
// No card still unseen (not in my hand, not played) can make a bigger set of this size: this set keeps the lead.
function boss(u,hand,out){const seen=new Set([...hand,...out]),unseen=[];for(let c=0;c<52;c++)if(!seen.has(c))unseen.push(c);const cl=classify(u);if(!cl)return false;
 if(cl.t==='single')return unseen.every(c=>c<cl.k);
 if(cl.t==='pair'){const by=new Map();for(const c of unseen)by.set(c>>2,[...(by.get(c>>2)||[]),c]);for(const [r,b]of by)if(b.length>=2&&(r>cl.k>>2||(r===cl.k>>2&&Math.max(...b)>cl.k)))return false;return true}
 return cl.t==='sf'}
export function choose(v,P=profileFor(),rng=Math.random){
 const{hand,top,first,counts,seat}=v,out=v.out||[],opp=[1,2,3].map(i=>counts[(seat+i)%4]),danger=Math.min(...opp);
 const whole=classify(hand);if(whole&&(!first||hand.includes(0))&&beats(whole,top))return hand.slice();   // out in one go
 const plays=legalPlays(hand,top,first);if(!plays.length)return null;
 if(P.whim&&danger>1&&rng()<P.whim*.08){const i=rng()*(plays.length+(top?1:0))|0;return i<plays.length?plays[i]:null}   // an off move now and then (never while someone is on one card)
 const units=partition(hand),uk=new Set(units.map(key)),base=cost(units),after=cs=>cost(partition(hand.filter(c=>!cs.includes(c))))-base;
 const low=(a,b)=>classify(a).k-classify(b).k;
 if(!top){
  if(first){const u=units.filter(u=>u.includes(0)).sort((a,b)=>b.length-a.length)[0];return u||[0]}
  if(units.length===2){const b=units.find(u=>boss(u,hand,out));if(b)return b}   // two sets left: cash the one nobody can beat, then the last
  if(danger===1){const multi=units.filter(u=>u.length>1).sort((a,b)=>a[0]-b[0]);if(multi.length)return multi[0];return [Math.max(...hand)]}   // someone on one card: no small single
  const keep=hand.length>4+P.pat*2,pool=units.filter(u=>!(keep&&isCtl(u)));
  const list=(pool.length?pool:units).slice().sort((a,b)=>Math.min(...a)-Math.min(...b));
  // fewer patient players dump a 5-card set first; the rest lead the set with the lowest card
  if(P.pat===0){const f=list.find(u=>u.length===5&&!isCtl(u));if(f)return f}
  return list[0]}
 if(top.t==='single'&&danger===1){const s=plays.filter(p=>p.length===1).sort((a,b)=>b[0]-a[0]);if(s.length)return s[0];const b=plays.filter(p=>classify(p).bomb).sort(low);return b[0]||null}
 const ctlOK=P.risk>=2||danger<=3||hand.length<=4+P.pat*2;
 const bombOK=P.risk>=2?danger<=6:danger<=1+P.risk*2;
 const fit=plays.filter(p=>uk.has(key(p))&&!classify(p).bomb).sort(low);
 for(const p of fit){if(isCtl(p)&&!ctlOK)continue;return p}
 const slack=P.agg*.6+(danger<=3?1:0);
 const brk=plays.filter(p=>!classify(p).bomb&&!(isCtl(p)&&!ctlOK)).map(p=>[p,after(p)]).filter(([,d])=>d<=slack-.3).sort((a,b)=>a[1]-b[1]||low(a[0],b[0]));
 if(brk.length)return brk[0][0];
 if(bombOK){const b=plays.filter(p=>classify(p).bomb).sort(low);if(b.length)return b[0]}
 return null}
