const CACHE="arcade-offline-v328";
const CORE=["./assets/arcade-beach-lounge-gold.jpg?v=328","./assets/manrope/ui.css","./assets/manrope/files/manrope-cyrillic-wght-normal.woff2","./assets/manrope/files/manrope-latin-wght-normal.woff2","./assets/hilo-felt.svg","./assets/hilo-brocade.svg","./hall.css?v=328","./covers.css?v=328","./members.css?v=324","./hilo.css?v=324","./js/hilo.js?v=328","./assets/covers/A.jpg?v=328","./assets/covers/B.jpg?v=328","./assets/covers/C.jpg?v=328","./assets/covers/N.jpg?v=328","./assets/covers/lobby.jpg?v=328","./assets/covers/reels.jpg?v=328","./assets/gold-species.png","./gold-fish.html","./gold-fish.css","./js/gold-fish.js?v=319","./js/gold-ocean.js?v=319","./backend/src/gold-fish-rules.mjs?v=318","./assets/gold-reef.jpg","./assets/gold-fish.jpg","./assets/gold-school.png","./assets/chase-city.svg","./assets/lucky-bike-rider.avif?v=original-20261210","./assets/lucky-bike-police.avif?v=original-20261210","./js/bike-audio.js?v=310","./overheat.html","./overheat.css","./js/overheat.js","./js/turbo-v8.js","./assets/overheat.jpg","./stonks.html","./stonks.css?v=307","./js/stonks.js?v=307","./js/market.js?v=307","./assets/stonks.jpg","./hilo.html","./hilo.css","./js/hilo.js","./assets/hilo.svg","./backend/src/hilo-rules.mjs","./limbo.html","./limbo.css","./js/limbo.js","./assets/limbo.svg","./backend/src/limbo-rules.mjs","./upgrade.html","./upgrade.css?v=301","./js/upgrade.js?v=303","./assets/upgrade.svg","./backend/src/upgrade-rules.mjs?v=302","./arcade-ui.css?v=1","./reel-art.css?v=1","./assets/reels/amethyst.svg","./assets/reels/apple.svg","./assets/reels/cherries.svg","./assets/reels/chest.svg","./assets/reels/citrine.svg","./assets/reels/crown.svg","./assets/reels/diamond.svg","./assets/reels/emerald.svg","./assets/reels/grapes.svg","./assets/reels/hanami.svg","./assets/reels/lemon.svg","./assets/reels/opal.svg","./assets/reels/party.svg","./assets/reels/pineapple.svg","./assets/reels/ruby.svg","./assets/reels/sapphire.svg","./assets/reels/vault.svg","./assets/reels/watermelon.svg","./js/crash-controls.js?v=288","./backend/src/catalog.mjs","./expedition-art.css?v=1","./assets/frontier-reels.png","./assets/frontier-horizon.jpg","./assets/atlantis-reels.png","./assets/atlantis-horizon.jpg","./assets/nova-reels.png","./assets/nova-horizon.jpg","./expedition.html?game=frontier","./expedition.html?game=atlantis","./expedition.html?game=nova","./js/expedition.js?v=297","./backend/src/frontier-rules.mjs?v=5","./assets/sun-sky.jpg","./assets/deep-sky.jpg","./assets/orbit-sky.jpg","./crash-meter.css?v=1","./assets/wave-offshore.png","./js/bridge.js?v=2","./assets/bridge-ravine.jpg","./assets/alpine-sky.jpg","./doors.html","./crossing.html?mode=doors","./crossing.html?mode=bridge","./doors.css?v=5","./js/doors.js?v=287","./backend/src/doors-rules.mjs?v=1","./assets/doors-valley.svg?v=1","./js/crash-covers.js?v=3","./js/scenery.js?v=5","./assets/drift-gt3.png","./assets/orbit-ship.png","./assets/deep-ship.png","./assets/sun-ship.png","./assets/wave-ship.png","./assets/alpine-ship.png","./flight.html?mode=drift","./flight.html?mode=wave","./flight.html?mode=alpine","./flight.css?v=6","./js/flight.js?v=287","./flight.html?mode=orbit","./flight.html?mode=deep","./flight.html?mode=sun","./mrmines.html","./mines.css?v=1","./js/mrmines.js?v=287","./backend/src/mines-rules.mjs","./assets/mines-vault.svg","./assets/coin_flip_750x450.webp","./assets/mr_mines.webp","./assets/lucky_bike.webp","./assets/roulette-bg.webp","./assets/crash-preview.webp","./assets/crash-preview-combined.webp","./assets/roulette-preview.webp","./assets/altr-preview.webp","./assets/dice-preview.webp","./assets/plinko-preview.webp","./assets/slots-preview.webp","./assets/cases-preview.webp","./assets/altr/21.webp","./assets/altr/22.webp","./assets/altr/01.webp","./assets/altr/02.webp","./assets/altr/03.webp","./assets/altr/04.webp","./assets/altr/05.webp","./assets/altr/06.webp","./assets/altr/07.webp","./assets/altr/08.webp","./assets/altr/09.webp","./assets/altr/10.webp","./assets/altr/11.webp","./assets/altr/12.webp","./assets/altr/13.webp","./assets/altr/14.webp","./assets/altr/15.webp","./assets/altr/16.webp","./assets/altr/17.webp","./assets/altr/18.webp","./assets/altr/19.webp","./assets/altr/20.webp","./altr.html","./altr.css?v=6","./js/altr.js?v=287","./","./index.html","./crash.html","./snowcrash.html","./crash-premium.css?v=287","./assets/crash-rider.png","./lucky-bike.html","./lucky-bike.css?v=311","./assets/lucky-bike-road-portrait.svg?v=1","./assets/lucky-bike-road-seamless.svg?v=4","./js/lucky-bike.js?v=310","./assets/lucky-bike-rider.svg","./assets/lucky-bike-police.svg","./assets/lucky-bike-village.svg","./dice.html","./coin-flip.html","./coin-flip.css?v=313","./js/coin-flip.js?v=313","./js/coin-flip-physics.js?v=313","./js/coin-model.js?v=313","./assets/flip-heads.webp?v=313","./assets/flip-tails.webp?v=313","./roulette.html","./plinko.html","./account.html","./account.css","./js/account.js?v=287","./admin.html","./admin.css","./admin.css?v=19","./js/admin.js?v=287","./account.css?v=20","./lobby-redesign.css?v=11","./lobby-redesign.css?v=16","./js/telegram.js?v=287","./slots.html","./sakura-x-slots.html","./js/sakura-x-slots.js?v=289","./classic.css?v=291","./classic-logo.svg","./classic.svg","./dog-slots.html","./fruit-slots.html","./sakura-slots.html","./sakura-slots.html?v=1","./sakura-slots.css?v=1","./sakura-slots.css?v=2","./sakura-slots.css?v=4","./sakura-slots.css?v=5","./sakura-slots.css?v=6","./sakura-slots.css?v=7","./js/sakura-slots.js?v=287","./assets/sakura-temple.svg?v=1","./assets/dogs/corgi.svg?v=1","./assets/dogs/husky.svg?v=1","./assets/dogs/golden.svg?v=1","./assets/dogs/shiba.svg?v=1","./assets/dogs/bulldog.svg?v=1","./assets/dogs/wild.svg?v=1","./assets/dogs/scatter.svg?v=1","./slots.css","./slots.css?v=32","./slots.css?v=33","./slots.css?v=34","./slots.css?v=37","./slots.css?v=38","./slots.css?v=39","./slots.css?v=40","./js/slots.js?v=290","./js/fruit-slots.js?v=290","./roulette.css?v=31","./roulette.css?v=35","./roulette.css?v=37","./roulette.css?v=42","./roulette-rotor.svg","./plinko.css?v=47","./plinko.css?v=37","./js/roulette.js?v=294","./js/plinko.js?v=287","./hub.css","./design-system.css","./arcade-premium.css","./lobby-redesign.css","./lobby-redesign.css?v=10","./assets/porsche-911-gt3rs-waterfront.webp","./assets/arcade-cards-strip.webp","./lobby-redesign.css?v=3","./dice.css","./styles.css","./manifest.webmanifest","./js/app.js?v=328","./js/engine.js?v=288","./js/ui.js?v=328","./js/game-account.js?v=288","./js/math.js","./js/dice.js?v=287","./js/dice3d.js","./roulette.css?v=34","./assets/icon.svg","./assets/plinko-aura.svg?v=3","./assets/arcade-game-cards.webp","./assets/crash-snowboarder-active.webp","./assets/crash-snowboarder-fallen.webp","./assets/alpine-sunset-background.png","./assets/alpine-round-panorama.png","./assets/crash-fall-scene.png","./dice.css?v=55","./dice.css?v=56","./dice.css?v=58","./dice.css?v=59","./dice.css?v=60","./dice.css?v=61","./dice.css?v=62","./js/dice3d.js?v=4","./towers.html","./assets/towers-crystal.svg?v=5","./towers.css?v=7","./js/towers.js?v=287","./assets/towers-preview.svg?v=4","./backend/src/towers-rules.mjs?v=6","./lobby-redesign.css?v=17"];

// GitHub Pages serves the same static stylesheet or script for each numeric
// cache-busting version. Store a single copy per code file. Preserve query
// strings on game routes and graphical assets.
function cacheKey(request){
 const path=typeof request==="string"?request:request.url;
 return path.replace(/(\.(?:css|m?js))\?v=\d+$/, "$1");
}

self.addEventListener("install",event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 const essentials=["./hall.css?v=328","./covers.css?v=328","./index.html","./js/telegram.js?v=287"].map(cacheKey);
 await cache.addAll(essentials);
 const essentialSet=new Set(essentials);
 const optional=[...new Set(CORE.map(cacheKey))].filter(path=>!essentialSet.has(path));
 // Keep the existing offline coverage while giving foreground loads room.
 await Promise.all(Array.from({length:3},async()=>{
  while(optional.length){
   const path=optional.pop();
   try{await cache.add(path)}catch{console.warn("Skipped offline asset",path)}
  }
 }));
 await self.skipWaiting();
})()));

self.addEventListener("activate",event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith("arcade-offline-")&&key!==CACHE).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));

self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET")return;
 const url=new URL(event.request.url);
 if(url.origin!==location.origin||url.pathname.includes("/api/"))return;
 const refresh=event.request.mode==="navigate"||/\.(?:css|m?js)$/.test(url.pathname);
 const key=cacheKey(event.request);
 let write=Promise.resolve();
 const responsePromise=(async()=>{
  const cache=await caches.open(CACHE);
  if(!refresh){
   const cached=await cache.match(key);
   if(cached)return cached;
  }
  let response;
  try{
   response=await fetch(event.request,refresh?{cache:"no-store"}:undefined);
  }catch{
   const cached=await cache.match(key);
   if(cached)return cached;
   if(event.request.mode==="navigate"){
    const fallback=await cache.match(cacheKey("./index.html"));
    if(fallback)return fallback;
   }
   return new Response("",{status:503,statusText:"Offline"});
  }
  if(response.ok){
   // A slow cache write or storage quota error must not delay the response
   // used by the app. Keep the worker alive until the write settles.
   write=cache.put(key,response.clone()).catch(()=>{});
  }
  return response;
 })();
 event.respondWith(responsePromise);
 event.waitUntil(responsePromise.then(()=>write).catch(()=>{}));
});
