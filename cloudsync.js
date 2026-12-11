/* =========================================================
   NOXIFY — cloudsync.js
   Guarda na CONTA (Firestore) o que antes ficava só neste aparelho:
   playlists, estatísticas (Cápsula sonora), ajustes e "tocadas recentemente".
   Também recupera foto, banner e bio do perfil público num aparelho novo.

   Como funciona
   - Escuta as gravações no localStorage nas chaves abaixo e envia uma cópia
     para userData/{uid}/items/{chave} (com espera de alguns segundos).
   - Ao entrar na conta, compara a cópia da nuvem com a do aparelho:
       * aparelho sem dados  -> baixa da nuvem
       * nuvem mais nova     -> baixa da nuvem
       * aparelho mais novo  -> envia para a nuvem
       * playlists, 1ª vez que os dois têm dados -> junta as duas (nada se perde)
   - Sem internet, tudo continua funcionando pelo aparelho e é enviado depois.
   Regras de segurança: firestore.rules (bloco userData).
========================================================= */

(function(){
  "use strict";

  /* chave local -> nome na nuvem */
  const MAP = [
    { prefix: "noxPlaylists:", name: "playlists", delay: 3000 },
    { prefix: "noxStats:",     name: "stats",     delay: 30000 },
    { exact:  "noxSettings",   name: "settings",  delay: 3000 },
    { exact:  "noxRecent",     name: "recent",    delay: 10000 }
  ];

  const MAX_BYTES = 900 * 1024;           /* limite do Firestore é 1 MB por documento */
  const META = "noxSyncAt:";              /* quando cada item foi sincronizado neste aparelho */

  const db   = () => window.NoxDB;
  const uid  = () => (window.auth && window.auth.currentUser) ? window.auth.currentUser.uid : null;
  const lget = (k) => { try{ return localStorage.getItem(k); }catch(e){ return null; } };

  const rawSet = Storage.prototype.setItem;
  const rawRemove = Storage.prototype.removeItem;
  const lset = (k, v) => { try{ rawSet.call(localStorage, k, v); return true; }catch(e){ return false; } };

  let readyResolve;
  const readyPromise = new Promise((r) => { readyResolve = r; });

  let applying = false;                    /* true enquanto baixamos: não reenviar o que acabou de chegar */
  const timers = {};
  let started = false;

  const localKey = (item, u) => item.exact || (item.prefix + u);
  const metaKey  = (item, u) => META + item.name + ":" + u;

  function findItem(key){
    for (const it of MAP){
      if (it.exact === key) return it;
      if (it.prefix && key.indexOf(it.prefix) === 0) return it;
    }
    return null;
  }

  /* ---------- enviar ---------- */
  /* "throttle": se já há um envio marcado, mantém; assim, gravações contínuas
     (como as estatísticas, a cada 5 s) não adiam o envio para sempre */
  function schedule(item, ms){
    if (timers[item.name]) return;
    timers[item.name] = setTimeout(() => { timers[item.name] = 0; push(item); }, ms == null ? item.delay : ms);
  }

  async function push(item){
    const u = uid();
    if (!u || !db() || !db().setPrivate) return;
    let json = lget(localKey(item, u));
    if (json == null) return;

    /* playlists grandes: tira as fotos da cópia da nuvem (a local não muda) */
    if (json.length > MAX_BYTES && item.name === "playlists"){
      try{
        const list = JSON.parse(json).map((p) => Object.assign({}, p, { cover: /^data:/.test(p.cover || "") ? "" : p.cover }));
        json = JSON.stringify(list);
      }catch(e){}
    }
    if (json.length > MAX_BYTES){
      console.warn("[sync] " + item.name + " grande demais para a nuvem; mantido só neste aparelho.");
      return;
    }

    const at = Date.now();
    try{
      await db().setPrivate(u, item.name, { json, at });
      lset(metaKey(item, u), String(at));
    }catch(e){
      console.warn("[sync] não consegui enviar " + item.name + ":", e && (e.code || e.message));
    }
  }

  /* ---------- juntar playlists (1ª vez com dados nos dois lados) ---------- */
  function mergePlaylists(localJson, cloudJson){
    let a = [], b = [];
    try{ a = JSON.parse(localJson) || []; }catch(e){}
    try{ b = JSON.parse(cloudJson) || []; }catch(e){}
    const out = a.slice();
    const ids = new Set(a.map((p) => p.id));
    b.forEach((p) => {
      if (!ids.has(p.id)){ out.push(p); return; }
      /* mesma playlist nos dois: junta as músicas sem repetir */
      const mine = out.find((x) => x.id === p.id);
      if (mine && Array.isArray(mine.songs) && Array.isArray(p.songs))
        p.songs.forEach((s) => { if (!mine.songs.includes(s)) mine.songs.push(s); });
      if (mine && !mine.cover && p.cover) mine.cover = p.cover;
    });
    return JSON.stringify(out);
  }

  const statsWeight = (json) => { try{ return (JSON.parse(json).total || {}).sec || 0; }catch(e){ return 0; } };

  /* ---------- baixar ---------- */
  async function pullOne(item, u){
    let cloud = null;
    try{ cloud = await db().getPrivate(u, item.name); }
    catch(e){ console.warn("[sync] não consegui ler " + item.name + ":", e && (e.code || e.message)); return false; }

    const lk = localKey(item, u);
    const local = lget(lk);
    const hasLocal = local != null && local !== "" && local !== "[]" && local !== "{}";
    const syncedAt = Number(lget(metaKey(item, u))) || 0;

    /* nada na nuvem: sobe o que tem aqui */
    if (!cloud || typeof cloud.json !== "string"){
      if (hasLocal) schedule(item, 500);
      return false;
    }

    /* este aparelho já sincronizou antes */
    if (syncedAt){
      if (cloud.at > syncedAt){                 /* a nuvem mudou depois: baixa */
        if (local === cloud.json){ lset(metaKey(item, u), String(cloud.at)); return false; }
        applying = true; lset(lk, cloud.json); applying = false;
        lset(metaKey(item, u), String(cloud.at));
        return true;
      }
      if (local !== cloud.json) schedule(item, 500);   /* mudou só aqui: envia */
      return false;
    }

    /* nunca sincronizou neste aparelho */
    if (!hasLocal){                             /* aparelho vazio: baixa */
      applying = true; lset(lk, cloud.json); applying = false;
      lset(metaKey(item, u), String(cloud.at));
      return true;
    }

    /* os dois têm dados: junta (playlists) ou escolhe o mais completo */
    let merged = local;
    if (item.name === "playlists") merged = mergePlaylists(local, cloud.json);
    else if (item.name === "stats") merged = statsWeight(cloud.json) > statsWeight(local) ? cloud.json : local;
    else merged = cloud.json;
    const changed = merged !== local;
    if (changed){ applying = true; lset(lk, merged); applying = false; }
    lset(metaKey(item, u), String(cloud.at));
    if (merged !== cloud.json) schedule(item, 500);
    return changed;
  }

  /* foto, banner e bio vêm do perfil público quando o aparelho está sem eles */
  async function pullProfile(u){
    try{
      if (typeof Profile === "undefined" || !db() || !db().getUser) return false;
      const cur = Profile.get();
      const hasLocal = !!(cur.photo || cur.bio || (cur.banner && cur.banner.t === "img"));
      if (hasLocal) return false;
      const me = await db().getUser(u);
      if (!me) return false;
      const patch = {};
      if (me.photo) patch.photo = me.photo;
      if (me.bio) patch.bio = me.bio;
      if (me.bannerImg) patch.banner = { t: "img", data: me.bannerImg };
      else if (me.bannerId) patch.banner = { t: "preset", id: me.bannerId };
      if (!Object.keys(patch).length) return false;
      const next = Object.assign(cur, patch);
      applying = true;
      lset(Profile.key(), JSON.stringify(next));
      applying = false;
      return true;
    }catch(e){ applying = false; return false; }
  }

  async function pullAll(){
    const u = uid();
    if (!u || !db() || !db().getPrivate) return;
    let changed = false;
    for (const it of MAP){
      try{ if (await pullOne(it, u)) changed = true; }catch(e){}
    }
    try{ if (await pullProfile(u)) changed = true; }catch(e){}

    readyResolve();                              /* libera o Social (veja social.js) */

    if (changed){
      /* recarrega uma vez por sessão para a tela mostrar os dados novos */
      let done = false;
      try{ done = sessionStorage.getItem("noxSyncReloaded") === u; }catch(e){}
      if (!done){
        try{ sessionStorage.setItem("noxSyncReloaded", u); }catch(e){}
        location.reload();
      }
    }
  }

  /* ---------- ouvir gravações ---------- */
  Storage.prototype.setItem = function(k, v){
    rawSet.call(this, k, v);
    if (applying || this !== localStorage) return;
    const it = findItem(String(k));
    if (it && uid()) schedule(it);
  };

  /* ao fechar a página ou trocar de aba, tenta enviar o que estiver pendente */
  function flushPending(){
    MAP.forEach((it) => { if (timers[it.name]){ clearTimeout(timers[it.name]); timers[it.name] = 0; push(it); } });
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushPending(); });
  window.addEventListener("pagehide", flushPending);
  window.addEventListener("online", () => { if (started) pullAll(); });

  /* ---------- começar quando a conta e o banco estiverem prontos ---------- */
  function start(){
    if (started) return;
    if (!uid() || !db()) return;
    started = true;
    pullAll();
  }

  function waitForAuth(){
    if (!window.auth || !window.auth.onAuthStateChanged){ setTimeout(waitForAuth, 400); return; }
    window.auth.onAuthStateChanged((user) => {
      if (user){
        if (db()) start();
        else window.addEventListener("nox-db-ready", start, { once: true });
      } else {
        started = false;
      }
    });
  }
  waitForAuth();

  window.CloudSync = { pullAll, flushPending, whenReady: () => readyPromise };
})();
