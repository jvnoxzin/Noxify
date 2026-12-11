/* Noxify - guia de instalação no iPhone
   - Detecta se o link abriu no Safari, no Chrome/Firefox/Edge do iPhone ou dentro de
     outro app (WhatsApp, Instagram, TikTok...), e mostra o passo certo para cada caso.
   - No iPhone a Apple NÃO deixa nenhum site se instalar sozinho: o único caminho é
     Safari > Compartilhar > Adicionar à Tela de Início. Este guia só leva a pessoa até lá.
   - Já instalado (tela inicial) ou fora do iPhone: não aparece nada. */

(function(){
  "use strict";

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/.test(ua) ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isIOS) return;

  const standalone = () =>
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  if (standalone()) return;

  const isIPad = /iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua);
  /* WebView de outros apps (WhatsApp, Instagram...) não tem o token "Safari/" */
  const inApp = !otherBrowser && !/Safari\//.test(ua);
  /* kind: "safari" | "other" (Chrome etc.) | "inapp" */
  const kind = inApp ? "inapp" : otherBrowser ? "other" : "safari";

  const KEY = "noxify-ios-guide-dismissed";
  const store = {
    get(){ try{ return localStorage.getItem(KEY); }catch(e){ return null; } },
    set(v){ try{ localStorage.setItem(KEY, v); }catch(e){} }
  };

  const css = `
  .ig-back{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center;
    animation:igFade .2s ease}
  .ig-sheet{width:100%;max-width:480px;background:#16101f;color:#fff;border-radius:22px 22px 0 0;
    padding:22px 20px calc(22px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.5);
    animation:igUp .25s ease;font-family:inherit}
  .ig-sheet h2{margin:0 0 6px;font-size:19px}
  .ig-sheet p{margin:0 0 14px;font-size:14px;line-height:1.45;opacity:.8}
  .ig-steps{list-style:none;margin:0 0 16px;padding:0;display:flex;flex-direction:column;gap:10px}
  .ig-steps li{display:flex;gap:12px;align-items:center;font-size:15px;line-height:1.35}
  .ig-n{flex:0 0 28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#c084fc,#6d28d9);
    display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px}
  .ig-ico{display:inline-block;vertical-align:-4px;width:20px;height:20px}
  .ig-btn{display:block;width:100%;border:0;border-radius:14px;padding:14px;font-size:16px;font-weight:600;
    color:#fff;background:linear-gradient(135deg,#c084fc,#6d28d9);cursor:pointer;margin-bottom:8px}
  .ig-btn.ghost{background:transparent;color:#c084fc;font-weight:500;font-size:14px;margin:0}
  .ig-arrow{text-align:center;font-size:30px;line-height:1;color:#c084fc;animation:igBounce 1s infinite;margin:2px 0 -2px}
  @keyframes igFade{from{opacity:0}to{opacity:1}}
  @keyframes igUp{from{transform:translateY(40px)}to{transform:none}}
  @keyframes igBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(6px)}}`;

  const shareIcon = '<svg class="ig-ico" viewBox="0 0 24 24" fill="none" stroke="#c084fc" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4"/>' +
    '<path d="M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"/></svg>';

  function content(){
    if (kind === "inapp") return {
      title: "Abra no Safari para instalar",
      text: "Você está dentro de outro app. O iPhone só instala o Noxify pelo Safari.",
      steps: [
        "Toque nos <b>três pontinhos</b> ou no ícone de <b>compartilhar</b> " + shareIcon + " do app",
        "Escolha <b>Abrir no Safari</b>",
        "Lá, siga as instruções para adicionar à tela de início"
      ],
      copy: true
    };
    if (kind === "other") return {
      title: "Instale pelo Safari",
      text: "No iPhone, o Chrome e outros navegadores não instalam o Noxify. Use o Safari:",
      steps: [
        "Toque em <b>Copiar link</b> abaixo",
        "Abra o <b>Safari</b> e cole o link na barra de endereço",
        "Lá, siga as instruções para adicionar à tela de início"
      ],
      copy: true
    };
    return {
      title: "Instale o Noxify no iPhone",
      text: "Fica com ícone na tela inicial e abre em tela cheia, como um app.",
      steps: [
        "Toque em <b>Compartilhar</b> " + shareIcon + (isIPad ? " (no topo)" : " (na barra de baixo)"),
        "Role e toque em <b>Adicionar à Tela de Início</b>",
        "Toque em <b>Adicionar</b> no canto de cima"
      ],
      arrow: !isIPad
    };
  }

  function close(remember){
    const el = document.getElementById("igBack");
    if (el) el.remove();
    if (remember) store.set(String(Date.now()));
  }

  async function copyLink(btn){
    const url = location.origin + location.pathname.replace(/index\.html$/, "");
    let ok = false;
    try{ await navigator.clipboard.writeText(url); ok = true; }catch(e){
      try{
        const t = document.createElement("textarea");
        t.value = url; t.style.position = "fixed"; t.style.opacity = "0";
        document.body.appendChild(t); t.select();
        ok = document.execCommand("copy"); t.remove();
      }catch(e2){}
    }
    btn.textContent = ok ? "Link copiado ✓" : url;
  }

  function open(){
    if (document.getElementById("igBack")) return;
    if (!document.getElementById("igStyle")){
      const s = document.createElement("style");
      s.id = "igStyle"; s.textContent = css; document.head.appendChild(s);
    }
    const c = content();
    const back = document.createElement("div");
    back.className = "ig-back"; back.id = "igBack";
    back.innerHTML =
      '<div class="ig-sheet" role="dialog" aria-modal="true" aria-label="' + c.title + '">' +
        "<h2>" + c.title + "</h2><p>" + c.text + "</p>" +
        '<ol class="ig-steps">' +
          c.steps.map((t, i) => '<li><span class="ig-n">' + (i + 1) + "</span><span>" + t + "</span></li>").join("") +
        "</ol>" +
        (c.copy ? '<button class="ig-btn" id="igCopy">Copiar link</button>' : "") +
        '<button class="ig-btn ghost" id="igLater">' + (c.copy ? "Agora não" : "Entendi") + "</button>" +
        (c.arrow ? '<div class="ig-arrow" aria-hidden="true">⌄</div>' : "") +
      "</div>";
    document.body.appendChild(back);
    back.addEventListener("click", (e) => { if (e.target === back) close(true); });
    back.querySelector("#igLater").addEventListener("click", () => close(true));
    const cp = back.querySelector("#igCopy");
    if (cp) cp.addEventListener("click", () => copyLink(cp));
  }

  window.InstallGuide = { open, kind, isIOS: true };

  /* aparece sozinho na 1ª visita; se a pessoa fechar, só volta depois de 7 dias */
  function maybeAuto(){
    const last = Number(store.get());
    if (last && Date.now() - last < 7 * 24 * 3600 * 1000) return;
    setTimeout(open, 1800);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", maybeAuto);
  else maybeAuto();
})();
