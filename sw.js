/* offline cache (2026-11-21). tools/swstamp.py (run by deploy-pages.sh) stamps V and FILES at deploy time.
   one cache per version, swapped as a whole (no mixing new index.html with old art); the page asks before switching.
   same-origin GET = cache first; Google Fonts = stale-while-revalidate; everything else (TURN api, PeerJS) untouched. */
const V='2026.1229.0938',FILES=["avatars.js", "tiles.js", "voices.js", "manifest.webmanifest", "lib/three.module.min.js", "lib/RoundedBoxGeometry.js", "lib/peerjs.min.js", "img/gf_boom.webp", "img/gf_ham.webp", "img/gf_kiss.webp", "img/gf_rkt.webp", "img/gf_spk.webp", "img/hero1.webp", "img/hero2.webp", "img/hero3.webp", "img/icon-180.png", "img/icon-192.png", "img/icon-512.png", "img/plate.webp", "img/plate_top.webp", "img/road_enter.webp", "img/road_room.webp", "img/road_solo.webp", "img/room.webp", "img/serin.webp", "games/safe/engine.mjs", "games/safe/game.mjs", "games/safe/style.css", "games/safe/img/vault_alarm.webp", "games/safe/img/vault_closed.webp", "games/safe/img/vault_open.webp", "games/holdem/ai.mjs", "games/holdem/coach.mjs", "games/holdem/engine.mjs", "games/holdem/game.mjs", "games/holdem/stats.mjs", "games/holdem/style.css", "games/holdem/tables.mjs", "games/bj/engine.mjs", "games/bj/game.mjs", "games/bj/stats.mjs", "games/bj/style.css", "games/c13/arranger.mjs", "games/c13/cards.mjs", "games/c13/courts.mjs", "games/c13/engine.mjs", "games/c13/game.mjs", "games/c13/stats.mjs", "games/c13/style.css", "games/c13/voices.js", "games/liar/engine.mjs", "games/liar/game.mjs", "games/liar/stats.mjs", "games/liar/style.css", "games/mahjong/table3d.js", "games/big2/engine.mjs", "games/big2/game.mjs", "games/big2/stats.mjs", "games/big2/style.css"],C='mj-'+V,FONT='mj-font';
const SCOPE=new URL('./',self.location).pathname;
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./',...FILES].map(u=>new Request(u,{cache:'no-cache'})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('mj-')&&k!==C&&k!==FONT).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin===self.location.origin){
    if(u.pathname===SCOPE+'sw.js')return;
    const page=r.mode==='navigate'&&(u.pathname===SCOPE||u.pathname===SCOPE+'index.html');
    e.respondWith(caches.open(C).then(c=>c.match(page?'./':r,{ignoreSearch:true})).then(h=>h||fetch(r)));return}
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com')
    e.respondWith(caches.open(FONT).then(c=>c.match(r).then(h=>{const n=fetch(r).then(x=>{if(x.ok||x.type==='opaque')c.put(r,x.clone());return x}).catch(()=>h||Response.error());return h||n})))});
