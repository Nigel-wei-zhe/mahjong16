// 撲克牌面（2026-12-05 定案 E 版，小樣 proto/cards2/cards6.mjs，畫法與間距照搬，不要改）。
// 牌號 id = rank*4 + suit（rank 0..12 = 2…10 J Q K A，suit 0..3 = ♣♦♥♠），四款撲克共用。
// cardFace(id)   = 完整牌面（框線人頭、點數排列、左上右下索引），牌寬 ≥64px（大老二桌面那一手）用；
// cardFace(id,3) = 小尺寸完整牌面（牌寬 < 64px：手牌、墩、底牌、公牌）：左上大索引、沒有右下索引，人頭框與點數往右收；
// cardFace(id,1) = 迷你（36px 以下）：只有大數字＋大花色；
// cardFace(id,2) = 被擋住／疊放用：只有左上大索引（數字＋花色），不畫人頭與其他花色（牌縫不露碎片）。
// cardFace(id,4) = mode 0 的索引版（2026-12-05 二十一點半圓桌）：牌紙與左上／右下小索引跟 mode 0 完全相同，不畫中央點數與人頭；給 64px 牌重疊時被蓋住的牌用。
// fullMode(w) = 完整露出、寬 w px 的牌該用 0 還是 3。
// 瀏覽器裡回傳 blob: 網址（每張牌只做一次），重畫時寫進 innerHTML 的只有一小段網址；沒有 Blob（node 測試）就回 data: 網址。
// 四色花色：setFour(true) 可切換（這版沒有開關，保留給之後）。
import {RANKS,SUITS} from './engine.mjs';
import {FR6,PIP6,COURT6} from './courts.mjs';
export {RANKS,SUITS};
export const fullMode=w=>w<64?3:0;
const W=70,H=98; // D 的格子；E 用同一個座標（viewBox 70×98）
const PAPER='#fbf8f1',RED='#dd3b2a',INK='#1b2340';
const FOURC=['#2f9a52','#1f8fd0',RED,INK];
let FOUR=false;const caches=[];
export function setFour(v){FOUR=!!v;caches.forEach(m=>{m.forEach(u=>{if(u.startsWith('blob:'))URL.revokeObjectURL(u)});m.clear()})}
const colOf=s=>FOUR?FOURC[s]:(s===1||s===2?RED:INK);
const SK='CDHS'; // suit 索引 → 來源檔名
const RK={9:'J',10:'Q',11:'K'};

// ---------- 像素字 3×5（10 是 5×5，Q 是 4×5） ----------
const PX={
 '2':['XXX','..X','XXX','X..','XXX'],'3':['XXX','..X','.XX','..X','XXX'],'4':['X.X','X.X','XXX','..X','..X'],
 '5':['XXX','X..','XXX','..X','XXX'],'6':['XXX','X..','XXX','X.X','XXX'],'7':['XXX','..X','..X','.X.','.X.'],
 '8':['XXX','X.X','XXX','X.X','XXX'],'9':['XXX','X.X','XXX','..X','XXX'],'10':['X.XXX','X.X.X','X.X.X','X.X.X','X.XXX'],
 'J':['.XX','..X','..X','X.X','.X.'],'Q':['.XX.','X..X','X..X','X.X.','.X.X'],'K':['X.X','X.X','XX.','X.X','X.X'],'A':['.X.','X.X','XXX','X.X','X.X']
};
const S7=[
 ['..XXX..','..XXX..','XXXXXXX','XXXXXXX','XX.X.XX','...X...','..XXX..'],
 ['...X...','..XXX..','.XXXXX.','XXXXXXX','.XXXXX.','..XXX..','...X...'],
 ['.XX.XX.','XXXXXXX','XXXXXXX','XXXXXXX','.XXXXX.','..XXX..','...X...'],
 ['...X...','..XXX..','.XXXXX.','XXXXXXX','XXXXXXX','...X...','..XXX..']
];
const SV=[ // 花色形狀（0..100）
 {c:[[50,27,20],[28,58,20],[72,58,20],[50,50,10]],p:[[[44,55],[56,55],[64,96],[36,96]]]},
 {c:[],p:[[[50,3],[86,50],[50,97],[14,50]]]},
 {c:[[30,33,22],[70,33,22]],p:[[[9,40],[50,92],[91,40],[50,28]]]},
 {c:[[30,58,21],[70,58,21]],p:[[[10,51],[50,6],[90,51],[50,70]],[[44,62],[56,62],[64,96],[36,96]]]}
];
// ---------- 版面（70×98 格；索引左上 6 格留白≈8.6% 牌寬） ----------
const IX=5.6,IY=5.6;      // 索引左上角（≈牌寬 8%）
const GH=8.2,GSW=2,SS=6.3,SG=2; // 字高、筆畫、小花色大小、字與花色間距
const PS=13;              // 點數花色大小
const L=23,M=35,R=47,T=22,B=76,C=49; // 點數格心；左右欄離牌邊 16.5 格
const ROW=o=>Math.round(49+(o+.5-24.5)*1.93); // 第二輪 35×49 的列換算
const LAY={2:[[M,T],[M,B]],3:[[M,T],[M,C],[M,B]],4:[[L,T],[R,T],[L,B],[R,B]],5:[[L,T],[R,T],[M,C],[L,B],[R,B]],
 6:[[L,T],[R,T],[L,C],[R,C],[L,B],[R,B]],7:[[L,T],[R,T],[M,ROW(17)],[L,C],[R,C],[L,B],[R,B]],
 8:[[L,T],[R,T],[M,ROW(17)],[L,C],[R,C],[M,ROW(31)],[L,B],[R,B]],9:[[L,T],[R,T],[L,ROW(19)],[R,ROW(19)],[M,C],[L,ROW(29)],[R,ROW(29)],[L,B],[R,B]],
 10:[[L,T],[R,T],[M,ROW(14)],[L,ROW(19)],[R,ROW(19)],[L,ROW(29)],[R,ROW(29)],[M,ROW(34)],[L,B],[R,B]]};

// ================= E 平滑粗塊（同一套 70×98 座標） =================
const GL={ // 單線筆畫，20×30
 'A':'M0 30L10 0L20 30M3.6 20.5H16.4','2':'M1 7.5C1 2.6 5 0 10 0C15.2 0 19 3 19 8C19 14 13.5 18 1 30H20',
 '3':'M1.2 3.2C3.4 1 6.4 0 10 0C15.2 0 18.6 3 18.6 7.6C18.6 12 15 14.6 9 14.6C16 14.6 19.6 17.8 19.6 22.2C19.6 27 15.6 30 10 30C6 30 2.8 28.8 .4 26.4',
 '4':'M14.5 30V0L0 21.5H20','5':'M18 0H3.4L1.8 13.6C4.2 11.9 7 11.2 10 11.2C16 11.2 19.6 15.2 19.6 20.6C19.6 26.4 15.6 30 10 30C6 30 2.8 28.8 .4 26.4',
 '6':'M17 1.6C15 .5 12.8 0 10.6 0C4 0 .5 6 .5 16C.5 25 4 30 10 30C15.6 30 19.5 26.4 19.5 20.6C19.5 14.7 15.6 11.2 10 11.2C5.6 11.2 2.2 13.6 .7 17',
 '7':'M0 0H20C13 8 8.2 18 7.2 30','8':'M10 14C4.6 14 1.6 11 1.6 7C1.6 2.7 5 0 10 0C15 0 18.4 2.7 18.4 7C18.4 11 15.4 14 10 14C4 14 .5 17.4 .5 22C.5 27 4.5 30 10 30C15.5 30 19.5 27 19.5 22C19.5 17.4 16 14 10 14Z',
 '9':'M3 28.4C5 29.5 7.2 30 9.4 30C16 30 19.5 24 19.5 14C19.5 5 16 0 10 0C4.4 0 .5 3.6 .5 9.4C.5 15.3 4.4 18.8 10 18.8C14.4 18.8 17.8 16.4 19.3 13',
 'J':'M4 0H19.5M15.2 0V20.5C15.2 26.8 12.2 30 7.6 30C3.8 30 1.2 28.2 0 25','Q':'M10 0C4 0 .5 6 .5 15C.5 24 4 30 10 30C16 30 19.5 24 19.5 15C19.5 6 16 0 10 0ZM11.5 21.5L19.5 29.8',
 'K':'M2 0V30M19 0L2 19.5M8.2 12.8L20 30','10':'M0 4.6L4 0V30M22 0C17.5 0 15 6 15 15C15 24 17.5 30 22 30C26.5 30 29 24 29 15C29 6 26.5 0 22 0Z'
};
function eGlyph(r,cx,top,h,sw,col){const s=h/30,w=r==='10'?29:20,sx=r==='10'?s*.8:s;
 return `<path d="${GL[r]}" transform="translate(${(cx-w*sx/2).toFixed(3)} ${top}) scale(${sx.toFixed(4)} ${s.toFixed(4)})" fill="none" stroke="${col}" stroke-width="${(sw/s).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"/>`}
function eSuit(s,cx,cy,size,col,flip){const sh=SV[s],k=size/100;
 const body=sh.c.map(([a,b,r])=>`<circle cx="${a}" cy="${b}" r="${r}"/>`).join('')+sh.p.map(p=>`<path d="M${p.map(q=>q.join(' ')).join('L')}Z" stroke="${col}" stroke-width="6" stroke-linejoin="round"/>`).join('');
 return `<g fill="${col}" transform="translate(${(cx-size/2).toFixed(3)} ${(cy-size/2).toFixed(3)}) scale(${k.toFixed(4)})${flip?' rotate(180 50 50)':''}">${body}</g>`}
const GX={A:0,'2':1,'3':.4,'4':0,'5':.4,'6':.5,'7':0,'8':.5,'9':.5,'10':0,J:0,Q:.5,K:2}; // 字形最左筆畫（20 寬座標）
function eIndex(rank,s,col){const sc=GH/30,sx=rank==='10'?sc*.8:sc,gw=(rank==='10'?29:20)*sx,left=IX+GSW/2-GX[rank]*sx;
 const top=IY+GSW/2,sy=top+GH+GSW/2+SG,sl=IX-(s===1?.11:.08)*SS;
 const one=eGlyph(rank,left+gw/2,top,GH,GSW,col)+eSuit(s,sl+SS/2,sy+SS/2,SS,col,false);
 return one+`<g transform="rotate(180 35 49)">${one}</g>`}
function eCourt(key,s,col,f=FR6){const x=f.x0+f.inset,y=f.y0+f.inset,w=f.x1-f.x0-2*f.inset,h=f.y1-f.y0-2*f.inset,ps=Math.min(PIP6[key],8.4),cx=(f.x0+f.x1)/2,cy=(f.y0+f.y1)/2;
 const pip=eSuit(s,f.pip[0]+ps/2,f.pip[1]+ps/2,ps,col,false);
 return `<image href="${COURT6[key]}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/>`+pip+`<g transform="rotate(180 ${cx} ${cy})">${pip}</g>`+
  `<rect x="${f.x0+.4}" y="${f.y0+.4}" width="${f.x1-f.x0-.8}" height="${f.y1-f.y0-.8}" rx="2" fill="none" stroke="${INK}" stroke-width=".8"/>`}
// ---------- 小尺寸完整牌面（mode 3，2026-12-05 審查後加）：牌寬 < 64px（手牌、墩、底牌）用 ----------
// 定案的角落索引在 52–60px 的牌上只有 8–9px 高；這版左上索引放大到字高 17 格（52px 牌上約 12.6px），跟疊放簡版（mode 2，20.8 格）接近；
// 右下不再放倒放索引（手牌只看得到左上），人頭框原尺寸往右移到索引右邊（淨空 ≥3 格），點數排列整組往右收、花色略小。
const S3={IX:5,IY:5,GH:17,SW:3.5,SS:12.5,SG:2,PS:12,L:30,M:44,R:58,ACE:26};
const FR3={x0:25,y0:9,x1:63,y1:89,inset:1,pip:[27,11]};
function eIndex3(rank,s,col){const k=S3,sc=k.GH/30,sx=rank==='10'?sc*.8:sc,gw=(rank==='10'?29:20)*sx,left=k.IX+k.SW/2-GX[rank]*sx;
 const top=k.IY+k.SW/2,sy=top+k.GH+k.SW/2+k.SG,sl=k.IX-(s===1?.11:.08)*k.SS;
 return eGlyph(rank,left+gw/2,top,k.GH,k.SW,col)+eSuit(s,sl+k.SS/2,sy+k.SS/2,k.SS,col,false)}
function face3(ri,s,rank,col){const k=S3;let b='';
 if(RK[ri])b+=eCourt(RK[ri]+SK[s],s,col,FR3);
 else if(rank==='A')b+=eSuit(s,k.M,50,s===3?k.ACE+2:k.ACE,col,false);
 else{const X={[L]:k.L,[M]:k.M,[R]:k.R};for(const [x,y] of LAY[+rank])b+=eSuit(s,X[x],y,k.PS,col,y>C)}
 return b+eIndex3(rank,s,col)}
const EC=new Map();caches.push(EC);
const BLOB=typeof Blob!=='undefined'&&typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'&&typeof document!=='undefined';
export function cardFace(id,mode){mode=+mode||0;if(mode<0||mode>4)mode=0;const key=id*8+mode;if(EC.has(key))return EC.get(key);
 const ri=id>>2,s=id%4,rank=RANKS[ri],col=colOf(s);let b='';
 if(mode===1)b=eGlyph(rank,26,7.2,32,6.8,col)+eSuit(s,26,62,29,col,false);
 else if(mode===2)b=eGlyph(rank,11.2,4,20.8,4.6,col)+eSuit(s,11.2,38,17.2,col,false);   // 審查後：拿掉右下大花色（牌縫會露出半顆）
 else if(mode===3)b=face3(ri,s,rank,col);
 else if(mode===4)b=eIndex(rank,s,col);   // mode 0 的索引、不畫中央
 else{
  if(RK[ri])b+=eCourt(RK[ri]+SK[s],s,col);
  else if(rank==='A')b+=eSuit(s,35,49,s===3?34:31,col,false);
  else for(const [x,y] of LAY[+rank])b+=eSuit(s,x,y,PS+.6,col,y>C);
  b+=eIndex(rank,s,col);
 }
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="196" viewBox="0 0 70 98"><rect x=".2" y=".2" width="69.6" height="97.6" rx="5.2" fill="${PAPER}" stroke="#e2dacb" stroke-width=".4"/>${b}</svg>`;
 let url;
 if(BLOB){try{url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))}catch(e){url=null}}
 if(!url)url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 EC.set(key,url);return url}
