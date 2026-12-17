/* Noxify - Service Worker
   - SHELL: arquivos do app (HTML/CSS/JS/Firebase), atualizados em segundo plano
   - MUSIC: músicas e capas que o usuário baixou (servidas sempre do cache) */

const SHELL = "noxify-shell-v33";
const MUSIC = "noxify-music-v1";
const SHELL_FILES = ["./", "index.html", "style.css", "util.js", "playlist.js", "settings.js", "installguide.js", "cloudsync.js", "stats.js", "lyrics.js", "bg.js", "profile.js", "playlists.js", "calls.js", "voice.js", "push.js", "social.js", "activity.js", "groups.js", "gchat.js", "gadmin.js", "gvoice.js", "gdb.js", "groups.css", "store.css", "banners.js", "frames.js", "store.js", "uploads.js", "db.js", "app.js", "manifest.json", "icon-192.png", "icon-512.png", "badge-96.png", "apple-touch-icon.png", "LogoPlayer.jpg"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL).then((c) =>
      Promise.allSettled(SHELL_FILES.map((f) => c.add(f)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("noxify-shell-") && k !== SHELL)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

/* O <audio> pede trechos (Range); o cache guarda o arquivo inteiro,
   então precisamos fatiar a resposta para o player poder buscar/pular. */
async function rangeResponse(req, res) {
  const header = req.headers.get("range");
  if (!header) return res;

  const buf = await res.arrayBuffer();
  const total = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(header);
  if (!m) return res;

  let start, end;
  if (m[1] === "" && m[2] !== "") {
    start = Math.max(0, total - parseInt(m[2], 10));
    end = total - 1;
  } else {
    start = m[1] ? parseInt(m[1], 10) : 0;
    end = m[2] ? parseInt(m[2], 10) : total - 1;
  }
  end = Math.min(end, total - 1);

  if (start >= total) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${total}` },
    });
  }

  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  e.respondWith(
    (async () => {
      /* 1) música/capa baixada? serve do cache */
      const music = await caches.open(MUSIC);
      const hit = await music.match(req.url);
      if (hit && (hit.ok || hit.type === "opaque")) return rangeResponse(req, hit);
      if (hit) music.delete(req.url).catch(() => {});   // entrada ruim (ex.: capa baixada com erro): apaga e busca de novo

      /* 2) só trata o próprio site e os módulos do Firebase (gstatic) */
      const allowed =
        url.origin === self.location.origin || url.hostname === "www.gstatic.com";
      if (!allowed) return fetch(req);

      /* mp3 não baixado: direto da rede */
      if (/\.mp3$/i.test(url.pathname)) return fetch(req);

      /* 3) app: cache primeiro, atualiza em segundo plano */
      const shell = await caches.open(SHELL);
      const cached = await shell.match(req, { ignoreSearch: true });

      const network = fetch(req)
        .then((r) => {
          if (r && r.ok && r.status === 200) {
            shell.put(req, r.clone()).catch(() => {});
          }
          return r;
        })
        .catch(() => null);

      if (cached) return cached;

      const r = await network;
      if (r) return r;

      if (req.mode === "navigate") {
        return (
          (await shell.match("index.html")) ||
          (await shell.match("./")) ||
          Response.error()
        );
      }
      return Response.error();
    })()
  );
});

/* ---------- notificações push ---------- */
self.addEventListener("push", (e) => {
  let d = {};
  try{ d = e.data ? e.data.json() : {}; }
  catch(_){ d = { title: "Noxify", body: e.data ? e.data.text() : "" }; }

  e.waitUntil((async () => {
    /* se o app já está aberto e em primeiro plano, não precisa avisar */
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (d.kind !== "test" && wins.some((w) => w.focused && w.visibilityState === "visible")) return;

    const call = d.kind === "call";
    await self.registration.showNotification(d.title || "Noxify", {
      body: d.body || "",
      icon: "icon-192.png",
      /* o ícone pequeno da barra de status precisa ser branco com fundo transparente;
         com o icon-192 (quadrado preenchido) o Android mostrava só um quadrado */
      badge: "badge-96.png",
      lang: "pt-BR",
      tag: d.tag || d.kind || "noxify",
      renotify: true,
      requireInteraction: call,
      vibrate: call ? [300, 150, 300, 150, 300] : [120],
      timestamp: d.at || Date.now(),
      actions: call
        ? [{ action: "open", title: "Atender" }]
        : (d.kind === "test" ? [] : [{ action: "open", title: "Abrir" }]),
      data: { url: d.url || "./", kind: d.kind || "", from: d.from || "" }
    });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";

  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins){
      if ("focus" in w){ await w.focus(); try{ w.postMessage({ type: "open-url", url }); }catch(_){} return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
