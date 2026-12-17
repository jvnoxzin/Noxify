/* =========================================================
   NOXIFY — settings.js
   Preferências do usuário + tela de Configurações.
========================================================= */

/* ganhos em dB para 5 faixas: graves (80 Hz), médio-graves (250 Hz), médios (1 kHz),
   médio-agudos (4 kHz) e agudos (12 kHz) */
const EQ_PRESETS = {
  normal:     { label: "Normal",     gains: [0, 0, 0, 0, 0] },
  graves:     { label: "Graves",     gains: [6, 3, 0, -1, -1] },
  vocal:      { label: "Vocal",      gains: [-2, 0, 3, 3, 1] },
  agudos:     { label: "Agudos",     gains: [-2, -1, 0, 3, 6] },
  eletronica: { label: "Eletrônica", gains: [5, 2, -2, 2, 4] },
  rock:       { label: "Rock",       gains: [4, 2, -1, 2, 4] },
  acustico:   { label: "Acústico",   gains: [2, 2, 1, 2, 3] }
};

const SETTINGS_DEFAULTS = {
  eq: "normal",
  normalize: false,
  autoplay: true,
  syncedLyrics: true,
  visuals: "high",
  wifiOnly: false,
  fade: "0",

};

const Settings = {
  data: Object.assign({}, SETTINGS_DEFAULTS),

  load(){
    try{
      Object.assign(this.data, JSON.parse(localStorage.getItem("noxSettings") || "{}"));
    }catch(e){}
  },

  get(key){ return this.data[key]; },

  set(key, value){
    this.data[key] = value;
    try{ localStorage.setItem("noxSettings", JSON.stringify(this.data)); }catch(e){}
  }
};

Settings.load();


/* ---------- tela de configurações ---------- */
function renderSettings(){

  const s = Settings.data;

  const seg = (key, options) =>
    '<div class="seg" data-setting="' + key + '">' +
    options.map(([value, label]) =>
      '<button class="seg-btn' + (s[key] === value ? " active" : "") +
      '" data-value="' + value + '">' + label + '</button>'
    ).join("") + '</div>';

  const toggle = (key, title, desc) =>
    '<label class="set-row"><span class="set-text"><b>' + title + '</b><small>' + desc +
    '</small></span><input class="switch" type="checkbox" data-setting="' + key + '"' +
    (s[key] ? " checked" : "") + '></label>';

  const presets = Object.entries(EQ_PRESETS).map(([k, p]) => [k, p.label]);

  $("settingsBody").innerHTML =

    '<h2 class="set-title">App no celular</h2>' +
    installBlock() +

    '<h2 class="set-title">Qualidade de som</h2>' +
    '<div class="set-block"><div class="set-label">Equalizador</div>' + seg("eq", presets) + '</div>' +
    toggle("normalize", "Normalizar volume", "Deixa as músicas num volume mais parecido") +

    '<h2 class="set-title">Reprodução</h2>' +
    toggle("autoplay", "Tocar a próxima automaticamente", "Quando uma música termina, a seguinte começa") +
    '<div class="set-block"><div class="set-label">Transição entre músicas</div>' +
    seg("fade", [["0", "Desligada"], ["3", "3 s"], ["6", "6 s"], ["10", "10 s"]]) +
    '<small class="muted">Crossfade: no fim, a próxima música começa por cima da anterior.</small></div>' +
    toggle("syncedLyrics", "Letra sincronizada", "A letra acompanha a música e rola sozinha") +

    '<h2 class="set-title">Desempenho</h2>' +
    '<div class="set-block"><div class="set-label">Efeitos visuais do player</div>' +
    seg("visuals", [["high", "Alto"], ["low", "Econômico"], ["off", "Desligado"]]) + '</div>' +

    '<h2 class="set-title">Downloads</h2>' +
    toggle("wifiOnly", "Baixar só no Wi-Fi", "Evita gastar seus dados móveis (depende do aparelho)") +
    '<button class="set-action" data-action="clear-downloads">Remover todos os downloads</button>' +

    '<h2 class="set-title">Notificações</h2>' +
    pushBlock() +

    '<h2 class="set-title">Conta e diagnóstico</h2>' +
    '<button class="set-action neutral" data-action="check-account">Testar conexão com a conta</button>' +
    '<div class="diag" id="accountResult" hidden></div>' +
    '<button class="set-action neutral" data-action="check-social">Testar chat e seguidores</button>' +
    '<div class="diag" id="socialResult" hidden></div>' +
    '<button class="set-action neutral" data-action="check-songs">Verificar arquivos de música</button>' +
    '<div class="diag" id="songsResult" hidden></div>' +

    '<h2 class="set-title">Dados</h2>' +
    '<button class="set-action" data-action="reset-stats">Apagar histórico da Cápsula sonora</button>' +

    '<p class="set-about">Noxify 2.0 · Letras fornecidas pelo LRCLIB</p>';
}

/* ---------- notificações push ---------- */
function pushBlock(){

  const st = (typeof NoxPush !== "undefined") ? NoxPush.state() : "unsupported";

  if (st === "ios-install")
    return '<div class="diag warn"><b>No iPhone, instale o app primeiro</b><span>Abra no Safari, toque em Compartilhar e em ' +
           '<b>Adicionar à Tela de Início</b>. Depois abra o Noxify por lá e volte aqui.</span></div>';

  if (st === "unsupported")
    return '<div class="diag warn"><b>Notificações indisponíveis</b><span>Este navegador não suporta notificações push. Abra o Noxify no <b>Google Chrome</b> (ou instalado na tela inicial) e tente de novo. ' +
           'Faltando: ' + ["serviceWorker" in navigator ? "" : "serviceWorker", "PushManager" in window ? "" : "PushManager", "Notification" in window ? "" : "Notification"].filter(Boolean).join(", ") + '</span></div>';

  if (st === "denied")
    return '<div class="diag bad"><b>Notificações bloqueadas</b><span>Libere nas configurações do navegador ' +
           '(ícone de cadeado ao lado do endereço, ou Configurações do site) e volte aqui.</span></div>';

  if (st === "on")
    return '<div class="diag ok"><b>Notificações ativadas neste aparelho</b><span>Você recebe aviso de chamadas e mensagens com o app fechado.</span></div>' +
           '<button class="set-action neutral" data-action="push-test">Enviar notificação de teste</button>' +
           '<div class="diag" id="pushResult" hidden></div>' +
           '<button class="set-action" data-action="push-off">Desativar neste aparelho</button>';

  return '<div class="set-block"><span class="muted">Receba aviso de chamadas e mensagens mesmo com o app fechado.</span></div>' +
         '<button class="set-action neutral" data-action="push-on">Ativar notificações</button>' +
         '<div class="diag" id="pushResult" hidden></div>';
}

function onSettingChanged(key){
  applyAudioSettings();
  syncVisuals();
  if (typeof Particles !== "undefined") Particles.sync();
  if (key === "syncedLyrics") Lyrics.rerender();
}

/* ---------- instalar o app (controles na tela de bloqueio e nos fones) ---------- */
let deferredInstall = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
  if ($("view-settings") && !$("view-settings").hidden) renderSettings();
});

window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  showToast("Noxify instalado");
  if ($("view-settings") && !$("view-settings").hidden) renderSettings();
});

const isInstalledApp = () =>
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

function installBlock(){

  const why = "Instalado, o Noxify mostra os controles de música na tela de bloqueio e no painel de notificações, " +
              "e responde aos botões do fone.";

  if (isInstalledApp()){
    return '<div class="diag ok"><b>Você está usando o app instalado</b><span>' + why + '</span></div>';
  }

  if (deferredInstall){
    return '<div class="set-block"><span class="muted">' + why + '</span></div>' +
           '<button class="set-action neutral" data-action="install">Instalar o Noxify</button>';
  }

  if (window.InstallGuide){
    return '<div class="set-block"><span class="muted">' + why + '</span></div>' +
           '<button class="set-action neutral" onclick="InstallGuide.open()">Como instalar no iPhone</button>';
  }

  return '<div class="diag warn"><b>Para ter os controles na tela de bloqueio</b><span>' +
         'Abra este site no <b>Chrome</b> do celular, toque no menu ⋮ e escolha <b>Instalar app</b> ' +
         '(ou Adicionar à tela inicial). ' + why + '</span></div>';
}

async function runInstall(){
  if (!deferredInstall) return;
  deferredInstall.prompt();
  try{ await deferredInstall.userChoice; }catch(e){}
  deferredInstall = null;
  renderSettings();
}

/* ---------- diagnóstico ---------- */
function diag(box, kind, title, detail){
  box.hidden = false;
  box.className = "diag " + kind;
  box.innerHTML = "<b>" + esc(title) + "</b>" + (detail ? "<span>" + detail + "</span>" : "");
}

async function runAccountCheck(){

  const box = $("accountResult");
  diag(box, "", "Verificando…");

  if (!window.auth || !window.firebaseFunctions){
    diag(box, "bad", "O Firebase não carregou",
      "O login online não está disponível agora. Isso acontece sem internet ou quando o endereço do Firebase está bloqueado.");
    return;
  }

  try{
    if (auth.authStateReady) await auth.authStateReady();

    const user = auth.currentUser;

    if (!user){
      diag(box, "warn", "Sem login ativo no servidor",
        "O app está aberto com o login salvo neste aparelho. Toque em Sair e entre de novo, com internet, para reconectar.");
      return;
    }

    await user.reload();   // pergunta ao servidor do Firebase se a conta existe

    diag(box, "ok", "Firebase conectado",
      esc(user.email || "") + "<br>ID da conta: " + esc(String(user.uid).slice(0, 8)) + "…");

  }catch(e){

    const msg = {
      "auth/network-request-failed": "Sem conexão com o servidor. Tente de novo com internet.",
      "auth/user-token-expired":     "Sua sessão expirou. Toque em Sair e entre de novo.",
      "auth/user-not-found":         "Essa conta não existe mais no Firebase.",
      "auth/user-disabled":          "Essa conta foi desativada.",
      "auth/invalid-api-key":        "A chave do Firebase no index.html está inválida."
    }[e.code] || ("Erro: " + (e.code || e.message));

    diag(box, "bad", "Não consegui falar com o Firebase", esc(msg));
  }
}

async function runSongCheck(btn){

  const box = $("songsResult");

  if (!navigator.onLine){
    diag(box, "warn", "Sem internet", "Conecte-se para conferir os arquivos que estão no site.");
    return;
  }

  const label = btn.textContent;
  btn.disabled = true;
  diag(box, "", "Verificando " + PLAYLIST.length + " arquivos…");

  const bad = await checkSongFiles((done, total) => {
    btn.textContent = "Verificando " + done + "/" + total + "…";
  });

  btn.textContent = label;
  btn.disabled = false;

  if (!bad.length){
    diag(box, "ok", "Todos os " + PLAYLIST.length + " arquivos foram encontrados");
    return;
  }

  diag(box, "bad",
    bad.length + (bad.length === 1 ? " arquivo com problema" : " arquivos com problema"),
    bad.map((b) => "• " + esc(b.song.name) + "<br><code>" + esc(b.song.src) + "</code> · " + esc(b.reason)).join("<br>") +
    "<br><br>Compare com o nome do arquivo no seu repositório: maiúsculas, espaços e acentos precisam ser idênticos. " +
    "Pelo site do GitHub, cada arquivo pode ter no máximo 25 MB.");
}

const settingsBody = $("settingsBody");

settingsBody.addEventListener("click", async (e) => {

  const btn = e.target.closest(".seg-btn");
  if (btn){
    const key = btn.parentElement.dataset.setting;
    Settings.set(key, btn.dataset.value);
    onSettingChanged(key);
    renderSettings();
    return;
  }

  const action = e.target.closest("[data-action]");
  if (!action) return;

  if (action.dataset.action === "install")       { runInstall(); return; }
  if (action.dataset.action === "check-account") { runAccountCheck(); return; }
  if (action.dataset.action === "check-songs")   { runSongCheck(action); return; }
  if (action.dataset.action === "check-social")  { Social.check($("socialResult")); return; }

  if (action.dataset.action === "push-on"){
    try{ await NoxPush.enable(); showToast("Notificações ativadas"); }
    catch(err){ renderSettings(); const b = $("pushResult"); if (b) diag(b, "bad", "Não consegui ativar", esc(err.message || "Erro")); return; }
    renderSettings();
    return;
  }
  if (action.dataset.action === "push-off"){ await NoxPush.disable(); showToast("Notificações desativadas"); renderSettings(); return; }
  if (action.dataset.action === "push-test"){
    const b = $("pushResult");
    diag(b, "", "Enviando…");
    try{
      const r = await NoxPush.test();
      diag(b, r.sent ? "ok" : "warn", r.sent ? "Enviada! Ela chega em alguns segundos." : "O servidor respondeu, mas não achou aparelho com notificação ativa.");
    }catch(err){
      diag(b, "bad", "Não funcionou", esc(err.message || "Erro"));
    }
    return;
  }

  if (action.dataset.action === "clear-downloads"){
    if (await askConfirm("Remover todas as músicas baixadas deste aparelho?", "Remover")){
      await removeAllDownloads();
    }
  }

  if (action.dataset.action === "reset-stats"){
    if (await askConfirm("Apagar todo o histórico da sua Cápsula sonora? Isso não pode ser desfeito.", "Apagar")){
      Stats.reset();
      showToast("Histórico apagado");
    }
  }
});

settingsBody.addEventListener("change", (e) => {
  const input = e.target;
  if (!input.classList.contains("switch")) return;
  Settings.set(input.dataset.setting, input.checked);
  onSettingChanged(input.dataset.setting);
});
