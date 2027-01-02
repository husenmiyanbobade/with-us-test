/* One service worker for the whole site: index.html (sign-in), admin.html and app.html (member). */
var PRE = 'withus-test-', CACHE = PRE + 'V40.6-8453ab5b18', PAGES = ['index.html', 'admin.html', 'app.html'];
var SHELL = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'logo-128.png'], EXTRA = ['vendor/xlsx.full.min.js'];
// The address of the site before the repository was renamed. Its saved pages are in the same browser storage.
var OLD = '/WithUsLoanEligiblity_Checker/';
var HERE = new URL('./', self.location.href).pathname;

function isHtml(r){ return r && r.ok && !r.redirected && /text\/html/i.test(r.headers.get('content-type') || ''); }
function fresh(u){ return fetch(new Request(u, { cache:'reload' })); }

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(PAGES.map(function(p){ return fresh(p).then(function(r){ if(!isHtml(r)) throw new Error(p); return c.put(p, r); }); }).concat(SHELL.map(function(p){ return fresh(p).then(function(r){ if(!r.ok) throw new Error(p); return c.put(p, r); }); }), EXTRA.map(function(p){ return fresh(p).then(function(r){ return r.ok ? c.put(p, r) : null; }).catch(function(){}); })));
  }).then(function(){ return self.skipWaiting(); }));
});

// The old address keeps its own worker, which would open the old version from its saved copy for ever.
// Its saved page is replaced by a short one that leads here. If the old site is ever put back, its worker saves the real page again.
function oldIcon(keys){
  if(true) return Promise.resolve();      // only the real site may do this, never a trial site beside it
  var html = '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WITH US Foundation</title><body style="font:17px/1.5 system-ui,sans-serif;margin:0;padding:32px 20px;background:#F2F7F7;color:#14323A"><h1 style="font-size:24px">WITH US has a new address</h1><p>Please use the new app and remove this old icon.</p><p lang="mr">WITH US चा पत्ता बदलला आहे. कृपया नवीन ॲप वापरा आणि हा जुना आयकॉन काढून टाका.</p><p><a style="display:block;background:#0F5C63;color:#fff;padding:14px;border-radius:12px;text-align:center;text-decoration:none;font-weight:600" href="' + HERE + '">Open WITH US</a></p></body></html>';
  return Promise.all(keys.filter(function(k){ return /^withus-v\d+$/.test(k); }).map(function(k){ return caches.open(k).then(function(c){
    var put = function(u){ return c.match(u).then(function(hit){ return hit ? c.put(u, new Response(html, { headers:{ 'Content-Type':'text/html; charset=utf-8' } })) : null; }); };
    return Promise.all([put(self.location.origin + OLD), put(self.location.origin + OLD + 'index.html')]);
  }); }));
}
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf(PRE) === 0 && k !== CACHE; }).map(function(k){ return caches.delete(k); })).then(function(){ return oldIcon(keys).catch(function(){}); });
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e){
  var req = e.request, url = new URL(req.url);
  if(url.pathname.toLowerCase().slice(-4) === '.apk') return;                      // the app file always comes straight from the website
  if(req.method !== 'GET') return;
  if(url.hostname === 'script.google.com' || url.hostname.slice(-21) === 'googleusercontent.com') return;   // records are never saved here
  var own = url.origin === self.location.origin;
  if(req.mode === 'navigate'){
    if(!own || url.pathname.indexOf(HERE) !== 0) return;
    var name = url.pathname.slice(HERE.length) || 'index.html'; if(PAGES.indexOf(name) < 0) return;
    e.respondWith(caches.open(CACHE).then(function(c){ return c.match(name).then(function(hit){
      var net = fetch(name, { cache:'no-cache' }).then(function(r){
        if(!isHtml(r)) return r;
        var a = r.clone(), b = r.clone(), old = hit && hit.clone(), put = c.put(name, a);
        if(old) Promise.all([old.text(), b.text(), put]).then(function(p){ if(p[0] !== p[1]) self.clients.matchAll().then(function(l){ l.forEach(function(x){ if(new URL(x.url).pathname.slice(HERE.length).replace(/^$/, 'index.html') === name) x.postMessage({ type:'updated' }); }); }); }).catch(function(){});
        return r;
      });
      if(hit){ e.waitUntil(net.catch(function(){})); return hit; }
      return net;
    }); }));
    return;
  }
  if(!own && !/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  e.respondWith(caches.open(CACHE).then(function(c){ return c.match(req).then(function(hit){
    var net = fetch(req).then(function(r){ if(r && (r.ok || r.type === 'opaque') && !(own && isHtml(r))) c.put(req, r.clone()); return r; });
    if(hit){ e.waitUntil(net.catch(function(){})); return hit; }
    return net;
  }); }));
});

/* A message: general words only. The details are in the app, after sign-in. */
self.addEventListener('push', function(e){
  var m = {}; try{ m = e.data.json(); }catch(x){}
  e.waitUntil(self.registration.showNotification(String(m.t || 'WITH US'), { body:String(m.b || ''), icon:'icon-192.png', tag:String(m.g || 'withus'), renotify:true, data:{ page:m.r === 'admin' ? 'admin.html' : 'app.html' } }));
});
self.addEventListener('notificationclick', function(e){
  var page = e.notification.data && e.notification.data.page === 'admin.html' ? 'admin.html' : 'app.html'; e.notification.close();
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(l){
    var open = l.filter(function(c){ return new URL(c.url).pathname === HERE + page; })[0];
    if(open){ open.postMessage({ type:'notes' }); return open.focus(); } return self.clients.openWindow(HERE + page + '#notes');
  }));
});
