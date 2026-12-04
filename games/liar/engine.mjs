// 吹牛 (骰盅喊點數) rules, no DOM. Four players, five dice each; only your own are visible.
// Table state lives on G (or any object) under lr-prefixed keys; these functions only read and write those keys:
//   lrPh 'bid' | 'reveal'   lrDice [[5 faces 1..6] × 4] (a hidden die is 0 in a redacted view)   lrTurn seat to act   lrStart who opened
//   lrBid {s,c,f} the standing bid (null before the first)   lrBids [{s,c,f}…] every bid this hand   lrWild 1s still wild (no bid of 1s yet)
//   lrRes the call: {caller,bidder,c,f,wild,per[4],kind[4],total,held,loser,winner}   lrD the hand in 底 per seat (sums to 0)
export const DICE=5,MAXC=20,MINOPEN=5;
export const UP=[2,3,4,5,6,1];                 // faces from small to big: 2 < 3 < 4 < 5 < 6 < 1
export const rankOf=f=>f===1?6:f-1;           // 1..6
export const higher=(a,b)=>!b||a.c>b.c||(a.c===b.c&&rankOf(a.f)>rankOf(b.f));
const S4=[0,1,2,3];
export const next=s=>(s+1)%4;                  // clockwise, like the shell's seats (下家 = +1)
export function roll(rng=Math.random){return Array.from({length:DICE},()=>1+(rng()*6|0))}
// one hand's five dice: 'str' 順子 (all different: counts 0), 'leo' 豹子 (all the same face: one more), '' plain
export function handKind(d){const s=new Set(d);return s.size===DICE?'str':s.size===1?'leo':''}
// How many of face f this hand adds. wild: 1s count as any face (until someone has bid 1s). A 豹子 counts 6 for its own face — and five 1s
// count 6 for any face while 1s are wild; a 豹子 is only five real equal dice (1s do not make one).
export function countHand(d,f,wild){const k=handKind(d);if(k==='str')return 0;
 if(k==='leo')return d[0]===f||(wild&&d[0]===1)?DICE+1:0;
 let n=0;for(const x of d)if(x===f||(wild&&f!==1&&x===1))n++;return n}
// which of the five dice light up when counting face f (a 1 lit as wild is 2, a plain match 1)
export function litOf(d,f,wild){const k=handKind(d);if(k==='str')return d.map(()=>0);
 if(k==='leo')return d.map(()=>d[0]===f?1:wild&&d[0]===1?2:0);
 return d.map(x=>x===f?1:wild&&f!==1&&x===1?2:0)}
export const countAll=(dice,f,wild)=>dice.reduce((a,d)=>a+countHand(d,f,wild),0);
// legality: N up to 20, faces 1..6, bigger than the standing bid; the opening bid is at least 5
export function validBid(t,c,f){return Number.isInteger(c)&&Number.isInteger(f)&&f>=1&&f<=6&&c>=1&&c<=MAXC&&(t.lrBid?higher({c,f},t.lrBid):c>=MINOPEN)}
// the smallest count face f can be bid at now (null: none)
export function minCount(t,f){const b=t.lrBid;if(!b)return MINOPEN;const c=rankOf(f)>rankOf(b.f)?b.c:b.c+1;return c<=MAXC?c:null}
// the smallest legal raise (null before the first bid or after 20 個 1)
export function minRaise(t){const b=t.lrBid;if(!b)return null;const r=rankOf(b.f);if(r<6)return{c:b.c,f:UP[r]};return b.c<MAXC?{c:b.c+1,f:2}:null}
// her best face for an opening (most dice; a tie goes to the bigger face, 1s only when strictly more)
export function bestFace(d,wild=true){let bf=2,bn=-1;for(const f of UP){const n=countHand(d,f,wild&&f!==1);if(n>bn||(n===bn&&f!==1)){if(f===1&&n===bn)continue;bf=f;bn=n}}return bf}
export function startHand(t,starter,rng=Math.random){Object.assign(t,{lrPh:'bid',lrDice:S4.map(()=>roll(rng)),lrTurn:starter,lrStart:starter,lrBid:null,lrBids:[],lrWild:1,lrRes:null,lrD:null});return t}
export const canCall=(t,s)=>t.lrPh==='bid'&&s===t.lrTurn&&!!t.lrBid;
export function bid(t,s,c,f){if(t.lrPh!=='bid'||s!==t.lrTurn||!validBid(t,c,f))return false;
 const b={s,c,f};t.lrBids.push(b);t.lrBid=b;if(f===1)t.lrWild=0;t.lrTurn=next(s);return true}
// the call: open every cup and count. total ≥ N: the caller loses, else the bidder loses; the loser pays the winner 1 底.
export function call(t,s){if(!canCall(t,s))return false;const{c,f,s:bidder}=t.lrBid,wild=!!t.lrWild;
 const per=t.lrDice.map(d=>countHand(d,f,wild)),kind=t.lrDice.map(handKind),total=per.reduce((a,b)=>a+b,0),held=total>=c;
 const loser=held?s:bidder,winner=held?bidder:s,d=[0,0,0,0];d[loser]=-1;d[winner]=1;
 t.lrRes={caller:s,bidder,c,f,wild,per,kind,total,held,loser,winner};t.lrD=d;t.lrPh='reveal';t.lrTurn=-1;return true}
// time is up: the smallest legal raise (the opening: 5 of her best face); with none left, a call
export function autoMove(t,s){if(!t.lrBid)return{a:'bid',c:MINOPEN,f:bestFace(t.lrDice[s])};const m=minRaise(t);return m?{a:'bid',c:m.c,f:m.f}:{a:'call'}}
// reveal order: from the bidder's next seat round to the bidder (the bidder opens last)
export const revealOrder=r=>[1,2,3,4].map(i=>(r.bidder+i)%4);

/* ---------- what one seat may see (whitelist; unknown fields never leave the host) ----------
   Before the cups open: only your own five dice (the others' are five zeros = "five dice, unseen"). The bids are public. After the call: all. */
const KEEP=['st','game','v','gid','seats','nm','cfg','score','bk','bkv','chs','lchs','rdy','pz','sub','co','ph','stat',
 'lrPh','lrTurn','lrStart','lrBid','lrBids','lrWild','lrRes','lrD','lrHandNo','lrDeadline','lrNextAt','lrFast','lrNow'];
const EVK=['n','s','t','f'];
const pick=(o,keys)=>{const r={};for(const k of keys)if(o[k]!==undefined)r[k]=JSON.parse(JSON.stringify(o[k]));return r};
export function redact(g,seat){const out=pick(g,KEEP);if(g.ev)out.ev=pick(g.ev,EVK);
 const open=g.lrPh==='reveal'&&!!g.lrRes;
 if(Array.isArray(g.lrDice))out.lrDice=g.lrDice.map((d,s)=>open||s===seat?d.slice():d.map(()=>0));
 if(!open){out.lrRes=null;out.lrD=null}
 if(out.lrBid)out.lrBid={s:out.lrBid.s,c:out.lrBid.c,f:out.lrBid.f};
 if(Array.isArray(out.lrBids))out.lrBids=out.lrBids.map(b=>({s:b.s,c:b.c,f:b.f}));
 return out}

/* ---------- AI: sees its own dice and the public bids (plus notes the host keeps from public events: calls and opened cups) ----------
   The odds: each unseen hand of five is enumerated exactly (7776 ways) for "how many of face f does it add" — 順子, 豹子 and wild 1s included —
   and the three unseen hands are convolved. A seat that bid face f is taken to hold ≥ 2 of it with a weight that depends on how often her
   bids were backed when cups opened (a bluffer's claims count for less). Then:
   bluff = bids faces she does not hold, now and then; risk = bigger jumps, slower to call; pat = close to the odds, plain +1 raises;
   agg = pushes the count early, quicker to call; whim = an odd move now and then. */
export function profileFor(tr={}){const agg=tr.agg??1,risk=tr.risk??1,pat=tr.pat??1,bluff=tr.bluff??1,whim=tr.whim||0;
 return{agg,risk,pat,bluff,whim,st:whim>=2?'隨性':bluff>=2&&pat>=2?'老狐狸':bluff>=2?'愛唬':agg>=2&&risk>=2?'猛衝':agg>=2?'愛抓':pat>=2?'穩紮':'均衡'}}
const HD={};
export function handDist(f,wild){const key=f+':'+(wild?1:0);if(HD[key])return HD[key];const a=new Array(DICE+2).fill(0),d=[0,0,0,0,0];
 for(let i=0;i<7776;i++){let x=i;for(let j=0;j<5;j++){d[j]=x%6+1;x=x/6|0}a[countHand(d,f,wild)]++}
 for(let i=0;i<a.length;i++)a[i]/=7776;return HD[key]=a}
function condAtLeast(a,m){const r=a.map((p,i)=>i>=m?p:0),s=r.reduce((x,y)=>x+y,0);return s>0?r.map(p=>p/s):a}
function conv(a,b){const r=new Array(a.length+b.length-1).fill(0);for(let i=0;i<a.length;i++)if(a[i])for(let j=0;j<b.length;j++)r[i+j]+=a[i]*b[j];return r}
// notes the host keeps per seat (public facts only): bids made, bids backed (≥ 2 of the face when cups opened), chances to call, calls
export const newNotes=()=>S4.map(()=>({bids:0,backed:0,opp:0,calls:0}));
export function noteHand(notes,t){if(!notes||!t.lrRes)return;const last=[null,null,null,null];
 for(const b of t.lrBids){last[b.s]=b;notes[b.s].bids++}
 // chances to call: every turn with a standing bid; a call is the last move
 t.lrBids.forEach((b,i)=>{if(i>0)notes[b.s].opp++});notes[t.lrRes.caller].opp++;notes[t.lrRes.caller].calls++;
 for(let s=0;s<4;s++)if(last[s]&&countHand(t.lrDice[s],last[s].f,true)>=2)notes[s].backed++}
const credOf=n=>{const r=n?(n.backed+3)/(n.bids+4):.75;return Math.max(0,Math.min(1,(r-.54)/.4))};   // random bids are backed ~54% of the time
const callRateOf=n=>n?(n.calls+1.4)/(n.opp+4):.35;
// P(at least c of face f on the table) for each c, from seat `me`'s view: an array indexed by c (0..21)
export function tailFor(v,f,wild){const me=v.seat,mine=countHand(v.dice,f,wild),claim=[null,null,null,null];
 for(const b of v.bids||[])claim[b.s]=b.f;
 let dist=[1];const base=handDist(f,wild),hi=condAtLeast(base,2);
 for(let s=0;s<4;s++){if(s===me)continue;let h=base;
  if(claim[s]===f){const w=credOf(v.notes?.[s])*(v.trust??1);h=base.map((p,i)=>w*hi[i]+(1-w)*p)}
  dist=conv(dist,h)}
 const S=new Array(dist.length+1).fill(0);for(let k=dist.length-1;k>=0;k--)S[k]=S[k+1]+dist[k];
 const tail=new Array(MAXC+2).fill(0);for(let c=0;c<=MAXC+1;c++){const k=c-mine;tail[c]=k<=0?1:k<dist.length?Math.min(1,S[k]):0}
 return tail}
// v = {seat, dice, bid, bids, wild, notes} → {a:'bid',c,f} | {a:'call'}
export function decide(v,p,rng=Math.random){
 const wild=!!v.wild,T={},tail=f=>T[f]||(T[f]=tailFor(v,f,wild&&f!==1)),noise=()=>(rng()-.5)*[.22,.12,.04][p.pat];
 const nextN=v.notes?.[next(v.seat)],cr=callRateOf(nextN);
 if(p.whim&&rng()<p.whim*.05){const opts=legalNear(v);if(v.bid&&rng()<.35)return{a:'call'};if(opts.length){const o=opts[rng()*opts.length|0];return{a:'bid',c:o.c,f:o.f}}}
 // the opening: her best face at the highest count she is fairly sure of (a bluffer sometimes opens on a face she lacks)
 if(!v.bid){const target=[.8,.7,.6][p.risk]-(p.agg>=2?.05:0);let f=bestFace(v.dice,wild);
  if(p.bluff&&rng()<p.bluff*.12){const lack=UP.filter(x=>x!==1&&countHand(v.dice,x,wild)<=1);if(lack.length)f=lack[rng()*lack.length|0]}
  let c=MINOPEN;while(c<MAXC&&tail(f)[c+1]+noise()>=target)c++;
  if(p.pat>=2&&c>MINOPEN&&rng()<.5)c--;
  return{a:'bid',c:Math.max(MINOPEN,c),f}}
 const L=v.bid,pL=tail(L.f)[L.c]+noise(),cands=[];
 for(const f of UP){const m=minCount(v,f);if(m==null)continue;const jumps=p.risk>=2||p.agg>=2?3:p.pat>=2?1:2;
  for(let c=m;c<=Math.min(MAXC,m+jumps-1);c++){let P=tail(f)[c]+noise(),sc=P;
   if(c>m)sc+=(p.risk>=2?.06:p.agg>=2?.04:-.03)*(c-m)-(cr>.6?.08*(c-m):0);
   if(f===1&&wild)sc-=.02;   // calling off the wilds helps everyone guess
   cands.push({c,f,P,sc})}}
 if(p.bluff&&cands.length&&rng()<p.bluff*.14){const own=f=>countHand(v.dice,f,wild&&f!==1);for(const o of cands)if(own(o.f)<=1&&o.P>.45)o.sc+=.18}
 cands.sort((a,b)=>b.sc-a.sc);const best=cands[0];
 if(!best)return{a:'call'};
 // a raise is safe with P (the next seat may call it); one she rarely calls passes the risk on
 const raiseEff=best.P+(1-cr)*(1-best.P)*.5,margin=.07*(p.risk-1)-.07*(p.agg-1);
 if(1-pL>raiseEff+margin)return{a:'call'};
 return{a:'bid',c:best.c,f:best.f}}
function legalNear(v){const o=[];for(const f of UP){const m=minCount(v,f);if(m!=null){o.push({c:m,f});if(m<MAXC)o.push({c:m+1,f})}}return o}
// shim so decide() can use minCount on the view
export const viewOf=(t,s,notes)=>({seat:s,dice:t.lrDice[s],bid:t.lrBid,lrBid:t.lrBid,bids:t.lrBids,wild:t.lrWild,notes});
