/* =========================================================
   NOXIFY — activity.js
   "Atividade dos amigos": mostra o que quem você segue está ouvindo
   agora e a última música que ouviu, e publica o que VOCÊ ouve.

   - Publica no seu perfil público (campo "np"): música, artista, capa,
     se está tocando agora e a hora. Só enquanto "Atividade" estiver ativada.
   - Mostra só pessoas que você segue (em tempo real, via Firestore).
   - Desativar apaga o seu "np" e você também deixa de aparecer para os outros.
   - Quem fecha o app tocando: sem sinal por 5 min deixa de contar como "ouvindo agora".
========================================================= */

const Activity = (() => {

  const KEY = "noxActivityOn";        /* "0" = desativada; o padrão é ativada */
  const LIVE_MS = 5 * 60 * 1000;      /* sem sinal por 5 min: deixa de ser "agora" */
  const BEAT_MS = 2 * 60 * 1000;      /* enquanto toca, renova o sinal a cada 2 min */
  const MAX_PEOPLE = 60;

  const A = { map: {}, unsub: null, key: "", sent: "", sentAt: 0, timer: 0 };

  const db = () => window.NoxDB;
  const uid = () => (window.auth && window.auth.currentUser) ? window.auth.currentUser.uid : null;

  const isOn = () => { try{ return localStorage.getItem(KEY) !== "0"; }catch(e){ return true; } };
  const setOn = (v) => { try{ localStorage.setItem(KEY, v ? "1" : "0"); }catch(e){} };

  /* só caminho relativo ou https; nada de javascript:, data: etc. */
  const safeCover = (c) => {
    c = String(c || "");
    if (!c || c.length > 400) return "";
    if (/^https:\/\//i.test(c)) return c;
    if (/^[a-z][a-z0-9+.-]*:/i.test(c) || c.indexOf("..") >= 0) return "";
    return c;
  };

  const clip = (s, n) => String(s || "").slice(0, n);

  function ago(ms){
    const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (m < 1) return "agora";
    if (m < 60) return "há " + m + " min";
    const h = Math.round(m / 60);
    if (h < 24) return "há " + h + " h";
    return "há " + Math.round(h / 24) + " d";
  }

  const isLive = (np) => !!np.live && Date.now() - (np.at || 0) < LIVE_MS;

  /* ---------- publicar o que eu ouço ---------- */
  function snapshot(){
    if (typeof current === "undefined" || !current) return null;
    const playing = !!(typeof audio !== "undefined" && audio && !audio.paused && !audio.ended);
    return {
      src: current.src,
      name: clip(current.name, 80),
      artist: clip(current.artist, 80),
      cover: current.cloud ? "" : safeCover(current.cover),
      live: playing
    };
  }

  async function publish(np){
    const u = uid();
    if (!u || !db() || !db().setActivity) return;
    try{
      await db().setActivity(u, np ? Object.assign({}, np, { at: Date.now() }) : null);
    }catch(e){
      console.warn("[atividade] não consegui publicar:", e && (e.code || e.message));
    }
  }

  function tick(){
    if (!isOn() || !uid()) return;
    const np = snapshot();
    if (!np) return;
    const sig = np.src + "|" + np.live;
    const stale = np.live && Date.now() - A.sentAt > BEAT_MS;
    if (sig === A.sent && !stale) return;
    A.sent = sig;
    A.sentAt = Date.now();
    publish(np);
  }

  function startPublisher(){
    if (A.timer) return;
    A.timer = setInterval(tick, 4000);
  }

  /* fechando o app: marca como "não está tocando" (melhor esforço) */
  function goingAway(){
    if (!isOn() || !uid()) return;
    const np = snapshot();
    if (np && np.live){ np.live = false; A.sent = np.src + "|false"; publish(np); }
  }
  window.addEventListener("pagehide", goingAway);

  /* ---------- amigos ---------- */
  function friends(){
    const ids = new Set(Social.activityApi.following() || []);
    return Object.keys(A.map)
      .filter((id) => ids.has(id) && A.map[id] && A.map[id].src)
      .map((id) => A.map[id])
      .sort((a, b) => (isLive(b) - isLive(a)) || ((b.at || 0) - (a.at || 0)));
  }

  function subscribe(){
    const api = Social.activityApi;
    const ids = Array.from(api.following() || []).slice(0, MAX_PEOPLE);
    const key = ids.slice().sort().join(",");
    if (key === A.key) return;
    A.key = key;
    if (A.unsub){ A.unsub(); A.unsub = null; }
    A.map = {};
    if (!ids.length || !db() || !db().subscribeActivity){ paint(); return; }
    A.unsub = db().subscribeActivity(ids, (m) => { A.map = m; paint(); }, () => { paint(); });
  }

  /* ---------- desenho ---------- */
  function coverStyleOf(np){
    const c = safeCover(np.cover);
    return (c ? cssUrl(c) + " center/cover no-repeat," : "") + "linear-gradient(135deg,#3b1e5c,#1d1033)";
  }

  function paint(){
    const box = document.getElementById("actStrip");
    if (!box) return;
    const api = Social.activityApi;
    const on = isOn();

    const list = on ? friends() : [];

    let html =
      '<button class="act-item act-me' + (on ? " on" : "") + '" data-act="toggle">' +
        '<span class="act-av" id="actMeAv"></span>' +
        '<b>Atividade</b><small>' + (on ? "Ativado" : "Desativado") + '</small></button>';

    html += list.map((np) => {
      const live = isLive(np);
      return '<button class="act-item' + (live ? " live" : "") + '" data-uid="' + esc(np.uid) + '">' +
        '<span class="act-av" data-av="' + esc(np.uid) + '">' +
          '<i class="act-cover" style="background:' + coverStyleOf(np).replace(/"/g, "&quot;") + '"></i></span>' +
        '<b data-nm="' + esc(np.uid) + '">…</b>' +
        '<small>' + esc(clip(np.name, 60)) + '</small>' +
        '<em>' + (live ? "Ouvindo agora" : "Última · " + ago(np.at || 0)) + '</em></button>';
    }).join("");

    box.innerHTML = html;
    box.hidden = false;

    api.userInfo(api.me()).then((u) => {
      const el = document.getElementById("actMeAv");
      if (el) api.paintAvatar(el, Object.assign({ uid: api.me() }, u, { cos: null }));
    });

    list.forEach((np) => {
      api.userInfo(np.uid).then((u) => {
        const av = box.querySelector('[data-av="' + CSS.escape(np.uid) + '"]');
        const nm = box.querySelector('[data-nm="' + CSS.escape(np.uid) + '"]');
        if (nm) nm.textContent = u.name || "Usuário";
        if (av){
          const cover = av.querySelector(".act-cover");
          api.paintAvatar(av, Object.assign({}, u, { cos: null }));
          if (cover) av.appendChild(cover);      /* o paintAvatar mexe no texto: recoloca a capa */
        }
      });
    });

    const hint = document.getElementById("actHint");
    if (hint){
      hint.hidden = !on || list.length > 0;
      hint.textContent = "Quando alguém que você segue estiver ouvindo algo, aparece aqui.";
    }
  }

  function toggle(){
    const next = !isOn();
    setOn(next);
    if (next){
      A.sent = "";
      tick();
      showToast("Atividade ativada: quem te segue vê o que você ouve");
    }else{
      A.sent = "";
      publish(null);
      showToast("Atividade desativada: você não aparece para os outros");
    }
    paint();
  }

  document.addEventListener("click", (e) => {
    const it = e.target.closest("#actStrip .act-item");
    if (!it) return;
    if (it.dataset.act === "toggle"){ toggle(); return; }
    if (it.dataset.uid) Social.activityApi.openUser(it.dataset.uid);
  });

  /* ---------- tela Social ---------- */
  async function mount(){
    const api = Social.activityApi;
    startPublisher();
    if (!api.following()) await api.loadFollowing();
    subscribe();
    paint();
  }

  /* ---------- perfil de outra pessoa ---------- */
  function paintUser(u){
    const box = document.getElementById("userActivity");
    if (!box) return;
    const np = u && u.np;
    if (!np || !np.src){ box.hidden = true; return; }
    const live = isLive(np);
    box.hidden = false;
    box.innerHTML =
      '<span class="ua-cover" style="background:' + coverStyleOf(np).replace(/"/g, "&quot;") + '"></span>' +
      '<span class="ua-text"><small>' + (live ? "Ouvindo agora" : "Última música · " + ago(np.at || 0)) + '</small>' +
      '<b>' + esc(clip(np.name, 80)) + '</b><span>' + esc(clip(np.artist, 80)) + '</span></span>' +
      (live ? '<i class="ua-eq"></i>' : "");
    box.classList.toggle("live", live);
  }

  function stop(){
    if (A.unsub){ A.unsub(); A.unsub = null; }
    A.map = {}; A.key = ""; A.sent = "";
  }

  /* o publicador também roda fora da tela Social */
  window.addEventListener("nox-db-ready", startPublisher);
  setTimeout(startPublisher, 3000);

  /* de tempos em tempos redesenha os "há X min" e o "agora" que expira */
  setInterval(() => { if (typeof currentView !== "undefined" && currentView === "social") paint(); }, 60000);

  return { mount, paint, paintUser, stop, isOn };
})();
