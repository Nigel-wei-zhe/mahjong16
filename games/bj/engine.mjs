// 二十一點 rules, no DOM. Card id = rank * 4 + suit, the numbering of games/c13/cards.mjs (rank 0..12 = 2 … 10 J Q K A, suit ♣♦♥♠ = 0..3),
// so cardFace(id) draws it as it is. One deck, shuffled every hand. A = 1 or 11, J Q K = 10.
// Table state lives on G (or any object) under bj-prefixed keys; these functions only read and write those keys:
//   bjPh 'bet' | 'act' | 'dealer' | 'end'   bjDealer seat   bjBets [units of 底, doubled after 加倍]   bjHands [[cards]…] (the dealer's: face-up cards only)
//   bjHole the dealer's face-down card (host only; null once turned)   bjDeck (host only)   bjDone [seat finished]   bjDbl [doubled]
//   bjOut [null | {k,m}] k = bj 黑傑克 | five 過五關 | bust 爆 | win 勝 | lose 負 | push 和, m = net in 底 (signed)   bjTurn   bjAt (actions taken)
//   bjDbj dealer had blackjack   bjD the hand's result in 底 per seat (sums to 0)
export const RANKS=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export const SUITS=['♣','♦','♥','♠'];
export const label=c=>SUITS[c&3]+RANKS[c>>2];
export const BETS=[1,2,3];
const S4=[0,1,2,3];
export const isAce=c=>(c>>2)===12;
export const tenOrAce=c=>(c>>2)>=8;   // 10 J Q K A: the dealer peeks
// Points: t = best total, soft = an ace still counts 11, lo = every ace as 1.
export function score(cards){let lo=0,a=0;for(const c of cards){const r=c>>2;if(r===12){a++;lo+=1}else lo+=r>=8?10:r+2}
 const soft=a>0&&lo+10<=21;return{t:soft?lo+10:lo,soft,lo}}
export const isBJ=cs=>cs.length===2&&score(cs).t===21;
export const busted=cs=>score(cs).t>21;
// How a total reads on the table: soft below 21 as "7／17".
export function showScore(cs){if(!cs||!cs.length)return'';const s=score(cs);return s.soft&&s.t<21?`${s.lo}／${s.t}`:String(s.t)}
// The three players in acting order: from the dealer's next seat, going round.
export const players=d=>[1,2,3].map(i=>(d+i)%4);
export function shuffle(rng=Math.random){const d=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=rng()*(i+1)|0;[d[i],d[j]]=[d[j],d[i]]}return d}
// A new hand: betting.
export function startHand(t,dealer){Object.assign(t,{bjPh:'bet',bjDealer:dealer,bjBets:[0,0,0,0],bjHands:[[],[],[],[]],bjHole:null,bjDeck:null,bjDone:[0,0,0,0],bjDbl:[0,0,0,0],bjOut:[null,null,null,null],bjTurn:-1,bjAt:0,bjDbj:0,bjD:null});return t}
export function canBet(t,s,x){return t.bjPh==='bet'&&Number.isInteger(s)&&s>=0&&s<4&&s!==t.bjDealer&&!t.bjBets[s]&&BETS.includes(x)}
export function bet(t,s,x){if(!canBet(t,s,x))return false;t.bjBets[s]=x;return true}
export const allBet=t=>players(t.bjDealer).every(s=>t.bjBets[s]>0);
// Deal two cards each (dealer: one up, one down). A dealer showing A or a 10-card peeks: blackjack ends the hand at once (a player blackjack
// pushes, everyone else loses the bet). Otherwise a player blackjack is paid 1.5× on the spot and does not act.
// deck: optional fixed order (tests); cards are taken from the end, one round at a time like a real deal.
export function deal(t,rng=Math.random,deck){
 if(t.bjPh!=='bet'||!allBet(t))return false;
 const d=deck?deck.slice():shuffle(rng),D=t.bjDealer,order=[...players(D),D];t.bjHands=[[],[],[],[]];
 for(let r=0;r<2;r++)for(const s of order){const c=d.pop();if(s===D&&r===1)t.bjHole=c;else t.bjHands[s].push(c)}
 t.bjDeck=d;t.bjPh='act';
 const up=t.bjHands[D][0];
 if(tenOrAce(up)&&isBJ([up,t.bjHole])){reveal(t);t.bjDbj=1;
  for(const s of players(D)){t.bjDone[s]=1;t.bjOut[s]=isBJ(t.bjHands[s])?{k:'push',m:0}:{k:'lose',m:-t.bjBets[s]}}
  return finish(t)}
 for(const s of players(D))if(isBJ(t.bjHands[s])){t.bjDone[s]=1;t.bjOut[s]={k:'bj',m:t.bjBets[s]*1.5}}
 t.bjTurn=-1;advance(t);return true}
// What seat s may do now: hit / stand / dbl (double only on the first two cards).
export function legal(t,s){const ok=t.bjPh==='act'&&s===t.bjTurn&&!t.bjDone[s]&&s!==t.bjDealer;return{hit:ok,stand:ok,dbl:ok&&t.bjHands[s].length===2&&!t.bjDbl[s]}}
const draw=t=>t.bjDeck.pop();
// After a card: bust loses now (whatever the dealer does later), five cards not bust (過五關) win 2× now and stop.
function check(t,s){const h=t.bjHands[s];
 if(busted(h)){t.bjDone[s]=1;t.bjOut[s]={k:'bust',m:-t.bjBets[s]};return}
 if(h.length>=5){t.bjDone[s]=1;t.bjOut[s]={k:'five',m:t.bjBets[s]*2};return}
 const sc=score(h);if(sc.t===21&&!(sc.soft&&h.length===4))t.bjDone[s]=1}   // 21 stands by itself — except a soft 21 in four cards, where one more card is a sure 過五關
export function act(t,s,a){if((a!=='hit'&&a!=='stand'&&a!=='dbl')||!Number.isInteger(s))return false;const L=legal(t,s);if(!L[a])return false;   // only the three moves by name (no inherited keys like 'constructor')
 if(a==='hit'){t.bjHands[s].push(draw(t));check(t,s)}
 else if(a==='stand')t.bjDone[s]=1;
 else if(a==='dbl'){t.bjBets[s]*=2;t.bjDbl[s]=1;t.bjHands[s].push(draw(t));check(t,s);t.bjDone[s]=1}
 t.bjAt++;if(t.bjDone[s])advance(t);return true}
// Next player who still has to act, or the dealer's turn.
function advance(t){const ps=players(t.bjDealer),i=ps.indexOf(t.bjTurn);
 for(const s of ps.slice(i+1))if(!t.bjDone[s]){t.bjTurn=s;return}
 t.bjTurn=-1;t.bjPh='dealer'}
function reveal(t){if(t.bjHole!=null){t.bjHands[t.bjDealer].push(t.bjHole);t.bjHole=null}}
export const unsettled=t=>players(t.bjDealer).filter(s=>!t.bjOut[s]);
// One dealer step: turn the hole card; then draw while 16 or less (stands on every 17, soft 17 too) — only if a player is still waiting on her;
// then compare. Returns 'flip' | 'draw' | 'end' (false outside the dealer's turn).
export function dealerStep(t){if(t.bjPh!=='dealer')return false;
 if(t.bjHole!=null){reveal(t);return'flip'}
 const h=t.bjHands[t.bjDealer];
 if(unsettled(t).length&&score(h).t<17){h.push(draw(t));return'draw'}
 finish(t);return'end'}
export function dealerRun(t){let k,n=0;while((k=dealerStep(t))&&k!=='end'&&n++<20);return k}
// Compare whoever is still open, then the hand's result in 底: each player against the dealer; the dealer takes the opposite of the three.
function finish(t){const D=t.bjDealer,dh=t.bjHands[D],ds=score(dh).t,dbust=ds>21;
 for(const s of players(D)){if(t.bjOut[s])continue;const p=score(t.bjHands[s]).t,b=t.bjBets[s];
  t.bjOut[s]=dbust||p>ds?{k:'win',m:b}:p<ds?{k:'lose',m:-b}:{k:'push',m:0}}
 const d=[0,0,0,0];for(const s of players(D))d[s]=t.bjOut[s].m;d[D]=-(d[0]+d[1]+d[2]+d[3]);if(d[D]===0)d[D]=0;   // no -0
 t.bjD=d;t.bjPh='end';t.bjTurn=-1;return true}

/* ---------- what one seat may see (whitelist; unknown fields never leave the host) ----------
   Never the deck, never the dealer's face-down card before it is turned — not even to the dealer herself (the peek happens on the host;
   a hand that goes on simply means she had no blackjack). Bets are public, also while the others are still choosing. */
const KEEP=['st','game','v','gid','seats','nm','cfg','score','bk','bkv','chs','lchs','rdy','pz','sub','co','hand','ph','stat',
 'bjPh','bjDealer','bjBets','bjHands','bjDone','bjDbl','bjOut','bjTurn','bjAt','bjDbj','bjD','bjDeadline','bjNextAt','bjFast','bjNow'];
const EVK=['n','s','t','f'];
const pick=(o,keys)=>{const r={};for(const k of keys)if(o[k]!==undefined)r[k]=JSON.parse(JSON.stringify(o[k]));return r};
export function redact(g,seat){const out=pick(g,KEEP);if(g.ev)out.ev=pick(g.ev,EVK);
 out.bjHole=g.bjHole==null?null:-1;   // only "there is a face-down card"
 if(Array.isArray(out.bjOut))out.bjOut=out.bjOut.map(o=>o?{k:o.k,m:o.m}:null);
 return out}

/* ---------- AI: sees its own cards and the dealer's face-up card only ----------
   Basic strategy for this table (one deck, dealer stands on soft 17, double on any first two, no split / surrender) as the base, plus 過五關:
   four cards not bust are worth hitting on a hard 16 or less (one more safe card wins 2×), and on any soft total (it cannot bust).
   TRAIT: risk = hits more / doubles more; pat = how closely it follows the chart; agg = bet size (and pressing after a win); whim = an off move now and then. */
export function profileFor(tr={}){const agg=tr.agg??1,risk=tr.risk??1,pat=tr.pat??1,whim=tr.whim||0;
 return{agg,risk,pat,whim,st:whim>=2?'隨性':agg>=2&&risk>=2?'豪注':risk>=2?'敢衝':agg>=2?'加碼':pat>=2?'穩健':'均衡'}}
const upVal=c=>{const r=c>>2;return r===12?11:r>=8?10:r+2};   // 2..11 (A = 11)
// The chart: 'H' hit, 'S' stand, 'D' double (if allowed, else hit; soft 18 vs 3–6 doubles else stands).
export function basic(cards,up){const s=score(cards),u=upVal(up),n=cards.length,t=s.t;
 if(n>=4&&!busted(cards))return s.soft||t<=16?'H':'S';   // 過五關 in sight
 if(s.soft){if(t>=19)return'S';if(t===18)return u>=3&&u<=6?'D':u<=8?'S':'H';if(t===17)return u>=3&&u<=6?'D':'H';
  if(t>=15)return u>=4&&u<=6?'D':'H';return u>=5&&u<=6?'D':'H'}
 if(t>=17)return'S';if(t>=13)return u<=6?'S':'H';if(t===12)return u>=4&&u<=6?'S':'H';
 if(t===11)return u<=10?'D':'H';if(t===10)return u<=9?'D':'H';if(t===9)return u>=3&&u<=6?'D':'H';return'H'}
// The move for a seat: {a:'hit'|'stand'|'dbl'}. view = {cards, up, canDbl}.
export function decide(v,p,rng=Math.random){const{cards,up,canDbl}=v,s=score(cards),t=s.t;let m=basic(cards,up);
 if(m==='D'&&!canDbl)m=s.soft&&t===18?'S':'H';
 if(p.whim&&rng()<p.whim*.06){const opts=['hit','stand',...(canDbl?['dbl']:[])];return{a:opts[rng()*opts.length|0]}}
 // the chart, bent by temper: mistakes are rarer the more patient she is; a risky one leans to one more card, a careful one to standing
 const err=[.16,.08,.02][p.pat]??.08;
 if(m==='S'&&!s.soft&&t>=12&&t<=(p.risk>=2?17:16)&&rng()<err+p.risk*.08)m='H';
 else if(m==='H'&&!s.soft&&t>=12&&t<=16&&p.risk===0&&rng()<err+.06)m='S';
 if(m==='D'&&p.risk===0&&t!==11&&rng()<.5)m=s.soft&&t===18?'S':'H';   // a careful one skips the thinner doubles half the time
 if(canDbl&&m!=='D'&&p.risk>=2&&!s.soft&&(t===8||t===9||t===12)&&upVal(up)>=4&&upVal(up)<=6&&rng()<err+.25)m='D';
 return{a:m==='H'?'hit':m==='S'?'stand':'dbl'}}
// The bet in 底 (1–3): agg sets the size; after a win an aggressive one presses, after a loss a careful one drops back to 1. last = previous net (or 0).
export function betFor(p,last=0,rng=Math.random){
 if(p.whim&&rng()<p.whim*.08)return 1+(rng()*3|0);
 let b=[1,2,2][p.agg]??1;if(p.agg>=2&&rng()<.35)b=3;
 if(last>0&&p.agg>=1)b++;if(last<0&&p.agg===0)b=1;
 return Math.max(1,Math.min(3,b))}
