/* Al Rehman Electronics PWA service worker v76.
   Keep beside root index.html. Both / and /web/ use this root-scoped worker. */
'use strict';
const VERSION='v76';
const PREFIX='are-electronics-pwa-';
const SHELL_CACHE=PREFIX+'shell-'+VERSION;
const RUNTIME_CACHE=PREFIX+'runtime-'+VERSION;
const APP_SHELL_URL=new URL('./index.html',self.registration.scope).href;
const DESKTOP_SHELL_URL=new URL('./web/desktop.html',self.registration.scope).href;
const DESKTOP_PATH=new URL('./web/',self.registration.scope).pathname;
const ICON_192_URL=new URL('./icons/are-192.png',self.registration.scope).href;
const ICON_512_URL=new URL('./icons/are-512.png',self.registration.scope).href;
const MAX_RUNTIME_ENTRIES=120;

function isDesktopPath(pathname) {
  return pathname===DESKTOP_PATH ||
    pathname===DESKTOP_PATH.replace(/\/$/,'') ||
    pathname===new URL(DESKTOP_SHELL_URL).pathname;
}
function isStaticAsset(request,url) {
  if(!['style','script','image','font','manifest'].includes(request.destination)) return false;
  if(url.hostname==='api.github.com' || (url.pathname.includes('/repos/') && url.hostname.endsWith('github.com'))) return false;
  return true;
}
async function trimRuntimeCache(cache) {
  const keys=await cache.keys();
  for(const key of keys.slice(0,Math.max(0,keys.length-MAX_RUNTIME_ENTRIES))) await cache.delete(key);
}
async function saveCache(cache,request,response) {
  if(!response) return;
  const valid=response.type==='opaque' || (response.status===200 && (response.type==='basic'||response.type==='cors'));
  if(!valid) return;
  await cache.put(request,response.clone());
  if(cache.name===RUNTIME_CACHE) await trimRuntimeCache(cache);
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(SHELL_CACHE);
    for(const url of [APP_SHELL_URL,DESKTOP_SHELL_URL,ICON_192_URL,ICON_512_URL]) {
      const response=await fetch(new Request(url,{cache:'reload'}));
      if(!response || !response.ok) throw new Error('Could not cache app shell: '+url);
      await cache.put(url,response.clone());
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.map(name=>{
      if((name.startsWith(PREFIX)&&name!==SHELL_CACHE&&name!==RUNTIME_CACHE)||name.startsWith('local-dealer-cache-')) return caches.delete(name);
      return false;
    }));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);

  if(req.mode==='navigate') {
    event.respondWith((async()=>{
      const shellUrl=isDesktopPath(url.pathname)?DESKTOP_SHELL_URL:APP_SHELL_URL;
      try {
        const response=await fetch(new Request(req,{cache:'no-cache'}));
        if(response&&response.ok&&response.type==='basic') {
          const cache=await caches.open(SHELL_CACHE);
          await cache.put(shellUrl,response.clone());
        }
        return response;
      } catch(_) {
        const cache=await caches.open(SHELL_CACHE);
        return (await cache.match(req)) || (await cache.match(shellUrl)) ||
          new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font:16px system-ui;padding:24px;background:#101820;color:#fff"><h2>Al Rehman Electronics</h2><p>Open this view online once so it can be made available offline.</p></body>',{status:503,headers:{'Content-Type':'text/html;charset=utf-8'}});
      }
    })());
    return;
  }

  const isBrandIcon=url.pathname.endsWith('/icons/are-192.png') ||
    url.pathname.endsWith('/icons/are-512.png');
  if(isBrandIcon) {
    event.respondWith((async()=>{
      try {
        const response=await fetch(new Request(req,{cache:'reload'}));
        if(response && response.ok && (response.type==='basic'||response.type==='cors')) {
          const cache=await caches.open(SHELL_CACHE);
          await cache.put(url.href,response.clone());
          return response;
        }
        const cached=await caches.match(req);
        return cached || response || new Response('',{status:504});
      } catch(_) {
        return (await caches.match(req)) || new Response('',{status:504,statusText:'Brand icon unavailable'});
      }
    })());
    return;
  }

  if(isStaticAsset(req,url)) {
    event.respondWith((async()=>{
      const cache=await caches.open(RUNTIME_CACHE);
      const cached=await cache.match(req);
      if(cached) {
        fetch(req).then(response=>saveCache(RUNTIME_CACHE,req,response)).catch(()=>{});
        return cached;
      }
      try {
        const response=await fetch(req);
        await saveCache(RUNTIME_CACHE,req,response);
        return response;
      } catch(_) {
        return new Response('',{status:504,statusText:'Offline resource unavailable'});
      }
    })());
  }
  // GitHub APIs and dynamic cloud sync requests remain network-only.
});
