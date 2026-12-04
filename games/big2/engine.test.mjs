import assert from 'node:assert/strict';
import {classify,beats,whyNot,legalPlays,combos,deal,penalty,scoreHand,redact,choose,partition,profileFor,smallest,faceId} from './engine.mjs';
// c(rank,suit): rank as printed ('3'..'2'), suit 0..3 = ♣♦♥♠
const R=['3','4','5','6','7','8','9','10','J','Q','K','A','2'],c=(r,s=0)=>R.indexOf(String(r))*4+s,t=cs=>classify(cs)?.t;
// types
assert.equal(t([c(3)]),'single');assert.equal(t([c(7),c(7,3)]),'pair');assert.equal(t([c(7),c(8)]),undefined);
assert.equal(t([c(7),c(7,1),c(7,2)]),undefined,'no three of a kind');assert.equal(t([c(7),c(7,1),c(7,2),c(7,3)]),undefined,'no bare four');
assert.equal(t([c(3),c(4,1),c(5),c(6),c(7)]),'straight');assert.equal(t([c(10),c('J',1),c('Q'),c('K'),c('A')]),'straight');
assert.equal(t([c('A'),c(2,1),c(3),c(4),c(5)]),'straight','A2345');assert.equal(t([c(2),c(3,1),c(4),c(5),c(6)]),'straight','23456');
assert.equal(t([c('J'),c('Q',1),c('K'),c('A'),c(2)]),undefined,'JQKA2 does not wrap');assert.equal(t([c('Q'),c('K',1),c('A'),c(2),c(3)]),undefined);
assert.equal(t([c(3),c(5),c(7),c(9),c('J')]),undefined,'no plain flush');
assert.equal(t([c(3,2),c(4,2),c(5,2),c(6,2),c(7,2)]),'sf');assert.equal(t([c(9),c(9,1),c(9,2),c(4),c(4,1)]),'full');assert.equal(t([c(9),c(9,1),c(9,2),c(9,3),c(4)]),'quad');
assert.equal(classify([c(3),c(3)]),null,'duplicates');assert.equal(classify([60]),null);
// ordering
const b=(x,y)=>beats(classify(x),classify(y));
assert(b([c(2)],[c('A',3)]));assert(b([c(3,3)],[c(3,2)]),'suit decides');assert(!b([c(3,2)],[c(3,3)]));
assert(b([c(8),c(8,3)],[c(8,1),c(8,2)]),'pair: bigger top suit');assert(!b([c(9),c(9,1)],[c(8),c(8,3)])===false);
assert(!b([c(2),c(2,1)],[c(3)]),'pair cannot beat a single');
const st=(lo,s=0)=>[0,1,2,3,4].map(i=>(lo+i)*4+(i?(s+1)%4:s));   // lo = rank index of the lowest card, mixed suits
const A2345=[c('A'),c(2,1),c(3),c(4),c(5)],s23456=[c(2),c(3,1),c(4),c(5),c(6)],TJQKA=[c(10),c('J',1),c('Q'),c('K'),c('A',3)];
assert(b(s23456,A2345)&&b(A2345,TJQKA)&&b(TJQKA,st(4)),'23456 > A2345 > 10JQKA > 7-J');
assert(b([c(2,3),c(3,1),c(4),c(5),c(6)],[c(2,2),c(3,3),c(4,3),c(5,3),c(6,1)]),'same straight: suit of the 2');
assert(b([c(3),c(4),c(5),c(6),c(7,3)],[c(3,3),c(4,3),c(5,3),c(6,3),c(7,2)]),'same straight: suit of the top card');
const full=[c(4),c(4,1),c(4,2),c(3),c(3,1)],quad=[c(3),c(3,1),c(3,2),c(3,3),c(4)],sf=[c(3,2),c(4,2),c(5,2),c(6,2),c(7,2)];
assert(b(full,s23456)&&!b(s23456,full),'full house over any straight');
assert(b(quad,full)&&b(quad,[c(2,3)])&&b(quad,[c(2),c(2,3)]),'four of a kind bombs singles and pairs');
assert(b(sf,quad)&&b(sf,[c(2,3)])&&!b(quad,sf),'straight flush > four of a kind');
assert(b([c(5),c(5,1),c(5,2),c(5,3),c(3)],quad)&&b([c(4,3),c(5,3),c(6,3),c(7,3),c(8,3)],sf));
assert(b([c(2,3)],null),'free lead');
// reasons
const hand=[c(3),c(3,1),c(3,2),c(5),c(6),c(7),c(8),c(9,1),c(2)];
assert.equal(whyNot(hand,[c(3),c(3,1),c(3,2)],null,false),'不能出三條');assert.equal(whyNot(hand,[c(5)],null,true),'第一手要有梅花 3');
assert.equal(whyNot(hand,[c(5)],classify([c(9),c(9,1)]),false),'要出 2 張');assert.equal(whyNot(hand,[c(5)],classify([c(6,2)]),false),'壓不過');
assert.equal(whyNot(hand,[c(5),c(6),c(7),c(8),c(9,1)],null,false),'');assert.equal(whyNot(hand,[c('K')],null,false),'不是你的牌');
// enumeration: every legal play is valid, beats the top, and includes ♣3 on the first lead
for(let n=0;n<200;n++){
 const {hands,lead}=deal();assert(hands[lead].includes(0));assert.equal(new Set(hands.flat()).size,52);
 const all=combos(hands[n%4]);for(const cs of all)assert(classify(cs),cs);
 const first=legalPlays(hands[lead],null,true);assert(first.length&&first.every(cs=>cs.includes(0)));
 const top=classify([hands[(n+1)%4][0]]),fol=legalPlays(hands[n%4],top,false);for(const cs of fol)assert(beats(classify(cs),top));
 assert.deepEqual(partition(hands[n%4]).flat().sort((a,b)=>a-b),hands[n%4].slice().sort((a,b)=>a-b),'partition keeps every card');
 for(const p of [{agg:0,risk:0,pat:2},{agg:2,risk:2,pat:0},{whim:2}]){const P=profileFor(p);
  const lead1=choose({hand:hands[lead],top:null,first:true,counts:[13,13,13,13],seat:lead,out:[]},P);assert(lead1&&lead1.includes(0)&&!whyNot(hands[lead],lead1,null,true),lead1);
  const f=choose({hand:hands[n%4],top,first:false,counts:[13,13,13,13],seat:n%4,out:[]},P);assert(f===null||!whyNot(hands[n%4],f,top,false))}
}
assert.deepEqual(smallest([c(5),c(3),c(9)],true),[0]);assert.deepEqual(smallest([c(5),c(4,1)],false),[c(4,1)]);
// AI basics: out in one go; someone on one card: biggest single
assert.deepEqual(choose({hand:[c(9),c(9,1)],top:classify([c(8),c(8,1)]),first:false,counts:[2,5,5,5],seat:0},profileFor()).sort(),[c(9),c(9,1)].sort());
assert.deepEqual(choose({hand:[c(4),c(9),c('K'),c(2)],top:classify([c(3)]),first:false,counts:[4,1,5,5],seat:0},profileFor({risk:0})),[c(2)]);
assert.deepEqual(choose({hand:[c(4),c(9),c('K'),c(2,1)],top:null,first:false,counts:[4,1,5,5],seat:0},profileFor()),[c(2,1)]);
// L2: an off move never skips the one-card defence (rng 0 would pick the first play)
assert.deepEqual(choose({hand:[4,12,48],top:classify([0]),first:false,counts:[3,1,13,13],seat:0,out:[0]},profileFor({whim:2}),()=>0),[48]);
assert.deepEqual(choose({hand:[4,12,48],top:null,first:false,counts:[3,13,1,13],seat:0,out:[0]},profileFor({whim:2}),()=>0),[48]);
// scoring
assert.deepEqual(penalty([c(3),c(4)]),{n:2,m:1,two:false,pts:2});assert.equal(penalty(Array(8).fill(0).map((_,i)=>i)).pts,16);
assert.equal(penalty(Array(10).fill(0).map((_,i)=>i)).pts,30);assert.equal(penalty([...Array(12).fill(0).map((_,i)=>i),48]).pts,104,'13 cards ×4, a 2 ×2');
const sc=scoreHand([[],[c(3)],[c(2),c(4)],Array(13).fill(0).map((_,i)=>i)],0);assert.deepEqual(sc.pts,[1+4+52,-1,-4,-52]);assert.equal(sc.pts.reduce((a,b)=>a+b),0);
assert.equal(faceId(c(2)),0);assert.equal(faceId(c('A',3)),51);assert.equal(faceId(c(3,1)),5);
// redaction: other hands are counts only until the hand is over; unknown fields never leave the host
const g={st:'play',game:'big2',ph:'play',b2Hands:[[0,1],[2,3,4],[5],[6,7,8,9]],b2Top:{s:1,cards:[10],t:'single'},b2Out:[10],secret:{x:1},res:{w:0}};
for(let s=-1;s<4;s++){const v=redact(g,s);assert(!v.secret&&!v.res);for(let i=0;i<4;i++)assert.deepEqual(v.b2Hands[i],i===s?g.b2Hands[i]:g.b2Hands[i].map(()=>-1));assert.deepEqual(v.b2Out,[10])}
const op=redact({...g,ph:'end'},2);assert.deepEqual(op.b2Hands,g.b2Hands);assert.deepEqual(op.res,{w:0});
console.log('PASS: types, ordering (straights, bombs), reasons, 200 deals of enumeration/partition/AI legality, scoring, redaction');
