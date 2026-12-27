// ============================================================
// ARIA — botão ao lado do sino e janela dentro do Gestão.
// Só aparece para administradores (Matheus e Simone). No computador abre nesta janela; no
// celular abre a página /aria, feita para tela pequena. A conversa e a voz ficam em
// aria/aria-app.js (o mesmo arquivo da página do celular, /aria); quem pensa é o servidor.
// ============================================================
(function () {
  'use strict';
  const VERSAO = '3';
  const CSS = `
    #btn-aria { margin-left:auto; position:relative; transition:transform .15s, filter .2s; }
    #btn-aria img { filter:drop-shadow(0 0 3px rgba(56,189,248,.5)); }
    #btn-aria:hover { transform:scale(1.08); }
    #btn-aria:hover img { filter:drop-shadow(0 0 7px rgba(56,189,248,.9)); }
    #aria-backdrop { position:fixed; inset:0; z-index:4000; background:rgba(2,6,23,.45); opacity:0; pointer-events:none; transition:opacity .2s; }
    #aria-backdrop.aberto { opacity:1; pointer-events:auto; }
    #aria-popup { position:fixed; z-index:4001; top:64px; right:18px; width:420px; max-width:calc(100vw - 24px); height:640px; max-height:calc(100vh - 86px);
      background:#0f172a; border:1px solid #334155; border-radius:16px; box-shadow:0 18px 60px rgba(0,0,0,.55); display:none; overflow:hidden; transform-origin:top right; }
    #aria-popup.aberto { display:block; animation:aria-expandir .28s cubic-bezier(.16,1,.3,1); }
    @keyframes aria-expandir { from { opacity:0; transform:scale(.12) translate(40px,-40px); } to { opacity:1; transform:none; } }
    @media (prefers-reduced-motion:reduce) { #aria-popup.aberto { animation:none; } }
    @media (max-width:520px) { #aria-popup { top:56px; right:8px; left:8px; width:auto; height:calc(100vh - 72px); } }`;
  const st = document.createElement('style'); st.id = 'aria-css'; st.textContent = CSS; document.head.appendChild(st);

  const url = () => ((typeof CONFIG !== 'undefined' && CONFIG && CONFIG.ariaUrl) || '');
  const liberado = () => typeof isAdminUser === 'function' && isAdminUser() && !!url();

  // Lista branca: só estas funções do sistema podem ser chamadas pela Aria.
  const FUNCOES_OK = new Set(['imprimirDadosCliente', 'imprimirArmasCliente', 'acessarPortalCliente', 'novoOrcamentoComVerificacao', 'abrirModalBloquearPortal', 'inativarCliente']);
  function executarAcao(a) {
    try {
      if (a.tipo === 'navegar' && typeof navigate === 'function') navigate(a.rota, a.params || {});
      else if (a.tipo === 'chamar' && FUNCOES_OK.has(a.fn) && typeof window[a.fn] === 'function') window[a.fn].apply(null, a.args || []);
    } catch (e) { console.warn('[aria] ação não executada:', e); }
  }

  let aria = null, montando = null;
  // ---- Durante o teste: a nova está no ar e com a chave do Claude? Senão, abre a antiga. ----
  let situacao = null, vistaEm = 0;
  function novaPronta() {
    if (situacao && Date.now() - vistaEm < 60000) return situacao;
    vistaEm = Date.now();
    situacao = fetch(url().replace(/\/+$/, '') + '/saude', { signal: AbortSignal.timeout(4000) })
      .then((r) => (r.ok ? r.json() : {})).then((j) => !!j.pronta).catch(() => false).then((v) => { respondeu = v; if (!v) vistaEm = 0; return v; });
    return situacao;
  }
  let respondeu = null; // última resposta: true, false ou null (ainda não sei)
  const noCelular = () => matchMedia('(max-width:700px)').matches || (matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700);
  async function abrirAntiga() {
    fecharAria();
    try { if (!window.AriaAntiga) await arquivo('aria-antiga.js?v=' + VERSAO); AriaAntiga.abrir(); }
    catch (e) { if (typeof toast === 'function') toast('A Aria não está disponível agora.', 'error'); }
  }

  function arquivo(src) {
    return new Promise((ok, erro) => {
      const s = document.createElement('script'); s.src = src;
      s.onload = ok; s.onerror = () => { s.remove(); erro(new Error('Não consegui carregar a Aria.')); }; document.head.appendChild(s);
    });
  }
  function carregar() {
    if (window.AriaApp) return Promise.resolve();
    return arquivo(`aria/aria-app.js?v=${VERSAO}`);
  }
  function montar() {
    if (aria) return Promise.resolve();
    if (montando) return montando;
    if (!document.getElementById('aria-popup')) {
      const f = document.createElement('div'); f.id = 'aria-backdrop'; f.onclick = fecharAria;
      const p = document.createElement('div'); p.id = 'aria-popup'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Aria');
      document.body.append(f, p);
    }
    montando = carregar().then(() => {
      aria = AriaApp.criar({ raiz: document.getElementById('aria-popup'), url: url(), base: 'aria/', token: () => waIdToken(), acao: executarAcao, aoFechar: fecharAria,
        ...(CONFIG.ariaUrlAntiga ? { antiga: abrirAntiga } : {}) });
    }).finally(() => { montando = null; });
    return montando;
  }
  async function abrirAria() {
    if (!liberado()) return;
    // Já se sabe que está no ar: abre a página na hora (depois de esperar, o celular bloqueia a aba).
    if (noCelular() && respondeu) { window.open('aria/', '_blank'); return; }
    if (!(await novaPronta())) { abrirAntiga(); return; }
    if (noCelular()) { location.href = 'aria/'; return; }
    const m = montar();
    document.getElementById('aria-backdrop').classList.add('aberto'); document.getElementById('aria-popup').classList.add('aberto');
    try { await m; aria.abrir(); setTimeout(() => aria.focar(), 200); }
    catch (e) { fecharAria(); if (typeof toast === 'function') toast(e.message, 'error'); }
  }
  function fecharAria() {
    for (const id of ['aria-backdrop', 'aria-popup']) { const el = document.getElementById(id); if (el) el.classList.remove('aberto'); }
    if (aria) aria.fechar();
  }

  function ariaAplicarVisibilidade() {
    const btn = document.getElementById('btn-aria'); if (!btn) return;
    btn.style.display = liberado() ? '' : 'none';
    if (liberado()) novaPronta();
    if (liberado() && /(?:^|[?&])app=aria(?:&|$)/.test(location.search)) novaPronta().then((v) => (v ? location.replace('aria/') : abrirAntiga())); // link antigo do celular
  }
  Object.assign(window, { abrirAria, fecharAria, ariaAplicarVisibilidade });

  // Confere sozinho até o login acontecer (não depende da ordem em que os arquivos carregam).
  const olho = setInterval(() => {
    try { ariaAplicarVisibilidade(); } catch (e) {}
    const b = document.getElementById('btn-aria'); if (b && b.style.display !== 'none') clearInterval(olho);
  }, 800);
  setTimeout(() => clearInterval(olho), 90000);
})();
