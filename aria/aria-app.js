// ============================================================
// ARIA — janela de conversa (usada no Gestão e na página do celular /aria).
// Aqui fica só o que se vê e se ouve. Quem pensa é o servidor (wa.prbelico.com.br/aria).
//
// Uso: const aria = AriaApp.criar({ raiz, url, token, acao, movel, aoFechar, base });
//   raiz   elemento onde a janela é montada
//   url    endereço do servidor da Aria
//   token  função que devolve o login Microsoft (id_token)
//   acao   função que executa uma ação de tela (abrir página, perfil...)
//   base   pasta deste arquivo (para achar logo e áudios)
// ============================================================
window.AriaApp = (function () {
  'use strict';

  const CSS = `
  .aria-app { display:flex; flex-direction:column; height:100%; background:#0f172a; color:#e2e8f0; position:relative; overflow:hidden;
    font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
  .aria-app * { box-sizing:border-box; }
  .aria-head { display:flex; align-items:center; gap:10px; padding:12px 14px; border-bottom:1px solid #1e293b; }
  .aria-head img { width:30px; height:30px; border-radius:50%; }
  .aria-tit { font-weight:700; letter-spacing:1px; font-size:15px; }
  .aria-sub { font-size:11px; color:#94a3b8; }
  .aria-acoes { margin-left:auto; display:flex; gap:2px; }
  .aria-acoes button { background:none; border:none; color:#94a3b8; cursor:pointer; font-size:16px; min-width:34px; min-height:34px; border-radius:8px; }
  .aria-acoes button:hover { background:#1e293b; color:#e2e8f0; }
  .aria-app button:focus-visible, .aria-app input:focus-visible, .aria-app textarea:focus-visible { outline:2px solid #38bdf8; outline-offset:1px; }
  .aria-gasto { font-size:11px; color:#94a3b8; padding:5px 14px; border-bottom:1px solid #1e293b; display:flex; align-items:center; gap:8px; }
  .aria-gasto i { flex:1; height:3px; border-radius:2px; background:#1e293b; overflow:hidden; }
  .aria-gasto i b { display:block; height:100%; background:#38bdf8; width:0; transition:width .4s; }
  .aria-pg { display:block; width:calc(100% - 24px); margin:8px 12px 0; padding:8px 12px; border:1px solid #166534; border-radius:10px; background:#052e16; color:#bbf7d0; font:inherit; font-size:12.5px; text-align:left; cursor:pointer; }
  .aria-pg[hidden] { display:none; } .aria-pg:hover { background:#14532d; }
  .aria-gasto.alto { color:#fbbf24; } .aria-gasto.alto i b { background:#fbbf24; }
  .aria-conversa { flex:1; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:8px; -webkit-overflow-scrolling:touch; }
  .aria-bolha { max-width:88%; padding:9px 12px; border-radius:13px; line-height:1.42; font-size:14px; overflow-wrap:anywhere; white-space:pre-wrap; }
  .aria-eu { align-self:flex-end; background:#0ea5e9; color:#001018; border-bottom-right-radius:4px; }
  .aria-ia { align-self:flex-start; background:#1e293b; border-bottom-left-radius:4px; }
  .aria-ia.aria-pensando { color:#94a3b8; }
  .aria-det { margin-top:8px; padding-top:8px; border-top:1px solid #334155; font-size:13px; white-space:normal; }
  .aria-det ul { margin:0; padding-left:16px; } .aria-det li { margin:2px 0; } .aria-det p { margin:3px 0; }
  .aria-custo { align-self:flex-start; font-size:10.5px; color:#94a3b8; margin:-4px 0 4px 6px; }
  .aria-ops { align-self:flex-start; display:flex; flex-direction:column; gap:6px; width:88%; }
  .aria-ops button, .aria-link { text-align:left; background:#0b1220; color:#e2e8f0; border:1px solid #38bdf8; border-radius:10px; padding:9px 12px; font-size:14px; cursor:pointer; text-decoration:none; }
  .aria-ops button:disabled { opacity:.45; cursor:default; } .aria-ops button.escolhida { background:#0ea5e9; color:#001018; opacity:1; }
  .aria-ops small { color:#94a3b8; display:block; } .aria-link { align-self:flex-start; }
  .aria-centro { padding:10px 14px 14px; border-top:1px solid #1e293b; display:flex; flex-direction:column; align-items:center; gap:8px; }
  .aria-status { font-size:12px; color:#94a3b8; min-height:16px; text-align:center; }
  .aria-mic { width:92px; height:92px; border-radius:50%; border:none; padding:0; background:none; cursor:pointer; position:relative; transition:transform .1s; }
  .aria-mic img { width:92px; height:92px; border-radius:50%; display:block; filter:drop-shadow(0 0 8px rgba(56,189,248,.45)); transition:filter .2s; }
  .aria-mic:active { transform:scale(.95); }
  /* Enquanto escuta: o LOGO fica parado; só os anéis pulsam ao redor + um brilho mais forte. */
  .aria-mic.ouvindo img { filter:drop-shadow(0 0 18px rgba(56,189,248,1)); }
  .aria-mic.ouvindo::before, .aria-mic.ouvindo::after { content:""; position:absolute; inset:-6px; border-radius:50%; border:2px solid rgba(56,189,248,.6); animation:aria-pulso 1.1s ease-out infinite; }
  .aria-mic.ouvindo::before { animation-delay:.55s; }
  @keyframes aria-pulso { 0%{transform:scale(1);opacity:.75} 100%{transform:scale(1.4);opacity:0} }
  .aria-linha { width:100%; display:flex; gap:6px; }
  /* 16px: com letra menor o iPhone dá zoom sozinho ao tocar no campo */
  .aria-linha input { flex:1; min-width:0; padding:9px 11px; border-radius:10px; border:1px solid #334155; background:#0b1220; color:#e2e8f0; font-size:16px; }
  .aria-linha button, .aria-mem button.pri { padding:9px 12px; border-radius:10px; border:none; background:#38bdf8; color:#001018; font-weight:600; cursor:pointer; }
  .aria-mem { position:absolute; inset:0; background:#0f172a; display:none; flex-direction:column; z-index:2; }
  .aria-mem.aberta { display:flex; }
  .aria-mem .lista { flex:1; overflow-y:auto; padding:12px 14px; display:flex; flex-direction:column; gap:8px; }
  .aria-regra { background:#1e293b; border-radius:10px; padding:9px 11px; font-size:14px; }
  .aria-regra small { color:#7dd3fc; display:block; margin-bottom:2px; } .aria-regra textarea { width:100%; background:#0b1220; color:#e2e8f0; border:1px solid #334155; border-radius:8px; padding:7px; font:inherit; font-size:16px; }
  .aria-regra .bt { display:flex; gap:12px; margin-top:6px; } .aria-regra .bt button { background:none; border:none; color:#94a3b8; cursor:pointer; padding:4px 0; font-size:12.5px; }
  .aria-regra .bt button:hover { color:#e2e8f0; }
  .aria-org { display:flex; flex-direction:column; align-items:flex-start; gap:6px; }
  .aria-desfazer { background:none; border:1px solid #475569; color:#cbd5e1; border-radius:8px; padding:8px 12px; min-height:36px; font:inherit; font-size:13px; cursor:pointer; }
  .aria-desfazer:hover { background:#1e293b; } .aria-desfazer:disabled { opacity:.7; cursor:default; }
  /* Emissão de documentos: cartão com a conferência do número antes de enviar */
  .aria-emi { align-self:stretch; background:#0b1220; border:1px solid #334155; border-radius:12px; padding:12px; display:flex; flex-direction:column; gap:10px; font-size:14px; }
  .aria-emi b { overflow-wrap:anywhere; } .aria-emi small { color:#94a3b8; display:block; font-size:12px; line-height:1.35; }
  .aria-emi .docs { display:flex; flex-direction:column; gap:6px; }
  .aria-emi .doc { display:flex; align-items:center; gap:8px; } .aria-emi .doc span { flex:1; min-width:0; }
  .aria-emi label.op { display:flex; gap:9px; align-items:flex-start; padding:9px 10px; border:1px solid #334155; border-radius:9px; cursor:pointer; }
  .aria-emi label.op.sel { border-color:#38bdf8; background:#0c2233; } .aria-emi label.op input { margin-top:2px; width:17px; height:17px; accent-color:#38bdf8; flex:none; }
  .aria-emi .campo { display:flex; flex-direction:column; gap:4px; }
  .aria-emi input[type=text], .aria-emi input[type=tel], .aria-emi input[type=date] { width:100%; min-width:0; padding:8px 10px; border-radius:9px; border:1px solid #334155; background:#0f172a; color:#e2e8f0; font:inherit; font-size:16px; color-scheme:dark; }
  .aria-emi .lin { display:flex; gap:8px; flex-wrap:wrap; } .aria-emi .lin input { flex:1; }
  .aria-emi button { background:none; border:1px solid #475569; color:#cbd5e1; border-radius:9px; padding:9px 12px; min-height:38px; font:inherit; font-size:13.5px; cursor:pointer; }
  .aria-emi button:hover { background:#1e293b; } .aria-emi button:disabled { opacity:.5; cursor:default; }
  .aria-emi button.pri { background:#38bdf8; border-color:#38bdf8; color:#001018; font-weight:600; flex:1; }
  .aria-emi .erro { color:#fca5a5; } .aria-emi .bom { color:#86efac; }
  @media (prefers-reduced-motion:reduce){ .aria-mic.ouvindo::before,.aria-mic.ouvindo::after{animation:none;opacity:.7} }`;

  const ESPERAS = ['Deixa eu verificar…', 'Só um instante…', 'Analisando os dados…', 'Já te respondo…',
    'Deixa eu conferir aqui…', 'Um momentinho…', 'Certo, consultando…'];
  const SDK_FALA = 'https://cdn.jsdelivr.net/npm/microsoft-cognitiveservices-speech-sdk@1.53.0/distrib/browser/microsoft.cognitiveservices.speech.sdk.bundle-min.js';
  const SDK_FALA_HASH = 'sha384-YG0CfpDhvvBF6YvDNHgeAPtRBdnkEnbLtXyPhAfT+dB7uCoCZgcIruOnhmQhJQqv';
  const PARADO = 'Toque no logo e fale.';
  const SEM_VOZ = 'A voz falhou agora. A resposta completa está na tela.';
  const PRAZO_VOZ = 20000; // quanto esperar a Francisca antes de desistir de falar

  // Siglas da área que o reconhecedor de voz não conhece. Vale só para o que foi falado, não para o digitado.
  const SIGLAS = [
    [/\b(?:jews?|jeu|jiu|guru|grus?|g\.? ?r\.? ?u\.?|g[eê] erre u|gr[uú]s?)(?![\p{L}\p{N}])/giu, 'GRU'],
    [/\b((?:taxas?|guias?|pagamentos?|boletos?) d[eoa]s? )(?:cru|dru|gelo|geo|drew|grew|true)(?![\p{L}\p{N}])/giu, '$1GRU'],
    [/\b(?:crafs?|crafes?|crafis?|crafts?|cracks?|krafs?|crefs?|grafs?|c[eê] r[aá] f[eé]?)(?![\p{L}\p{N}])/giu, 'CRAF'],
    [/\b(?:si|ci|see) ?ma[fv]e?(?![\p{L}\p{N}])/giu, 'SIMAF'],
    [/\bsin ?arme?(?![\p{L}\p{N}])/giu, 'SINARM'],
    [/\b(?:c ?t ?f|c[eê] t[eê] [eé]fe)(?![\p{L}\p{N}])/giu, 'CTF'],
    [/\bc[eê] erre(?![\p{L}\p{N}])/giu, 'CR'],
    [/\banexo (?:c|c[eê]|se|ser|s[eé])(?![\p{L}\p{N}])/giu, 'Anexo C'],
    [/\b(?:d\.? ?s\.? ?a|d[eê] [eé]sse [aá])(?![\p{L}\p{N}])/giu, 'DSA'],
  ];
  const corrigir = (t) => SIGLAS.reduce((s, [re, por]) => s.replace(re, por), String(t || ''));
  // O navegador dá mais de um palpite: fica com o que tem mais termos da área (empate: o primeiro).
  const TERMOS = /\b(?:GRU|CRAF|SIMAF|SINARM|SIGMA|CTF|CR|Anexo C|DSA|procura[cç][aã]o|guias? de tr[aá]fego|acervo|or[cç]amentos?|demandas?|processos?|protocolos?)(?![\p{L}\p{N}])/giu;
  const melhorPalpite = (alts) => { let m = '', n = -1; for (const a of alts) { const c = corrigir(a), q = (c.match(TERMOS) || []).length; if (q > n) { n = q; m = c; } } return m; };
  // iPhone/iPad e Safari só tocam áudio que veio inteiro; os outros tocam enquanto baixa.
  const AUDIO_INTEIRO = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent)) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const reais = (v) => (v > 0 && v < 0.01 ? 'menos de R$ 0,01' : Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
  const html = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const negrito = (s) => html(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const lido = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  // Um som vazio, só para o celular liberar o áudio no primeiro toque.
  const SILENCIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

  function criar(op) {
    const base = op.base || '', URLB = String(op.url || '').replace(/\/+$/, '');
    if (!document.getElementById('aria-app-css')) {
      const st = document.createElement('style'); st.id = 'aria-app-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    const app = document.createElement('div');
    app.className = 'aria-app';
    app.innerHTML = `
      <div class="aria-head"><img src="${base}logo-192.png" alt=""><div><div class="aria-tit">ARIA</div><div class="aria-sub">Assistente virtual P&amp;R</div></div>
        <div class="aria-acoes">
          ${op.antiga ? '<button data-b="antiga" title="Usar a Aria antiga" aria-label="Usar a Aria antiga"><i class="bi bi-arrow-counterclockwise"></i></button>' : ''}
          <button data-b="mudo"></button>
          <button data-b="memoria" title="O que a Aria aprendeu" aria-label="Memória"><i class="bi bi-journal-bookmark"></i></button>
          <button data-b="limpar" title="Começar outra conversa" aria-label="Começar outra conversa"><i class="bi bi-trash"></i></button>
          ${op.aoFechar ? '<button data-b="fechar" title="Fechar" aria-label="Fechar"><i class="bi bi-x-lg"></i></button>' : ''}
        </div></div>
      <div class="aria-gasto" hidden><span></span><i><b></b></i></div>
      <button class="aria-pg" data-b="pagamentos" hidden></button>
      <div class="aria-conversa" aria-live="polite"></div>
      <div class="aria-centro">
        <div class="aria-status">${PARADO}</div>
        <button class="aria-mic" title="Falar com a Aria" aria-label="Falar com a Aria"><img src="${base}logo-192.png" alt=""></button>
        <div class="aria-linha"><input placeholder="…ou digite e aperte Enter" aria-label="Mensagem para a Aria" enterkeyhint="send" autocomplete="off"><button data-b="enviar">Enviar</button></div>
      </div>
      <div class="aria-mem"><div class="aria-head"><div class="aria-tit">O que eu aprendi</div><div class="aria-acoes"><button data-b="mem-fechar" title="Voltar" aria-label="Voltar"><i class="bi bi-x-lg"></i></button></div></div>
        <div class="lista"></div>
        <div class="aria-centro"><div class="aria-linha"><input placeholder="Nova regra geral" aria-label="Nova regra"><button class="pri" data-b="mem-nova">Guardar</button></div></div></div>`;
    op.raiz.appendChild(app);
    const $ = (s) => app.querySelector(s);
    const conversa = $('.aria-conversa'), status = $('.aria-status'), mic = $('.aria-mic'), campo = $('.aria-centro .aria-linha input'), mem = $('.aria-mem');
    const botao = (n, fn) => { const b = $(`[data-b="${n}"]`); if (b) b.onclick = fn; return b; };
    const dizerStatus = (t) => { status.textContent = t; };

    // ---- Servidor ----
    async function pedirApi(caminho, opt = {}) {
      const { corpo, ...resto } = opt;
      const r = await fetch(URLB + caminho, { ...resto, headers: { Authorization: 'Bearer ' + await op.token(), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
      if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) {} throw Object.assign(new Error(m || `Erro ${r.status}`), { status: r.status }); }
      return r;
    }
    const json = async (c, o) => (await pedirApi(c, o)).json();

    // ---- Voz: uma fila de áudios num único tocador (o iPhone só libera um) ----
    let mudo = lido('aria_mudo') === '1', liberado = false, tocando = false, vez = 0, fila = [], falou = false, semVoz = false;
    const som = new Audio(); som.preload = 'auto';
    function liberarAudio() {
      if (liberado) return; liberado = true;
      som.src = SILENCIO; som.play().catch(() => { liberado = false; });
    }
    function calar() {
      vez++; fila = []; tocando = false; falou = false; semVoz = false;
      try { som.pause(); } catch (e) {}
    }
    // Toca um áudio. Devolve false se ele não veio (nunca troca pela voz do navegador: ficava estranho).
    function tocarUrl(f, minha) {
      return new Promise((resolve) => {
        let feito = false, blob = null, prazo = null;
        const fim = (ok) => { if (feito) return; feito = true; clearTimeout(prazo); som.onplaying = som.onended = som.onerror = som.onpause = som.ontimeupdate = null; if (blob) URL.revokeObjectURL(blob); resolve(ok); };
        const vigiar = (ms) => { clearTimeout(prazo); prazo = setTimeout(() => { fim(minha !== vez); if (minha === vez) try { som.pause(); } catch (e) {} }, ms); };
        vigiar(PRAZO_VOZ);
        som.onplaying = () => { vigiar(10000); if (app.dataset.t0 && !app.dataset.som) app.dataset.som = Date.now() - app.dataset.t0; };
        som.ontimeupdate = () => vigiar(10000);
        som.onended = () => fim(true); som.onerror = () => fim(minha !== vez);
        som.onpause = () => { if (minha !== vez) fim(true); };
        const ir = (src) => { if (feito) return; if (minha !== vez) return fim(true); som.src = src; som.play().catch(() => fim(minha !== vez)); };
        if (f.inteiro) f.inteiro.then((b) => { if (feito) return; blob = URL.createObjectURL(b); ir(blob); }).catch(() => fim(minha !== vez)); else ir(f.src);
      });
    }
    async function andarFila() {
      if (tocando) return; tocando = true;
      const minha = vez;
      while (fila.length && minha === vez) {
        const f = fila.shift();
        // Falhou um trecho: para de falar e avisa. A resposta completa continua na tela.
        if (!(await tocarUrl(f, minha)) && minha === vez && !f.espera) { semVoz = true; fila = []; if (!ocupado) dizerStatus(SEM_VOZ); }
      }
      if (minha === vez) tocando = false;
    }
    // O primeiro trecho toca enquanto baixa; os seguintes já vão sendo baixados inteiros, para não engasgar.
    function falar(src, espera) {
      if (mudo || semVoz) return;
      const f = { src, espera };
      if (AUDIO_INTEIRO || (!espera && falou)) { f.inteiro = fetch(src).then((r) => { if (!r.ok) throw 0; return r.blob(); }); f.inteiro.catch(() => {}); }
      if (!espera) falou = true;
      fila.push(f); andarFila();
    }
    const btMudo = botao('mudo', () => { mudo = !mudo; guardar('aria_mudo', mudo ? '1' : '0'); if (mudo) calar(); pintarMudo(); });
    function pintarMudo() {
      btMudo.innerHTML = `<i class="bi bi-volume-${mudo ? 'mute' : 'up'}-fill"></i>`; btMudo.style.color = mudo ? '#f87171' : '';
      btMudo.title = mudo ? 'Ligar a voz' : 'Desligar a voz'; btMudo.setAttribute('aria-label', btMudo.title);
    }
    pintarMudo();

    // Frases de espera já gravadas: usa todas antes de repetir.
    let sacola = [], ultima = -1;
    function espera() {
      if (!sacola.length) {
        sacola = ESPERAS.map((_, i) => i).sort(() => Math.random() - 0.5);
        if (sacola[0] === ultima) sacola.push(sacola.shift());
      }
      ultima = sacola.shift(); return ultima;
    }

    // ---- Conversa ----
    const rolar = () => { conversa.scrollTop = conversa.scrollHeight; };
    function bolha(quem, texto) {
      const d = document.createElement('div'); d.className = 'aria-bolha aria-' + quem;
      if (texto != null) (quem === 'ia' ? pintar(d, texto) : (d.textContent = texto));
      conversa.appendChild(d); rolar(); return d;
    }
    // Antes de "---" é o que ela fala; depois é o detalhe, mostrado como lista.
    function pintar(d, texto) {
      const m = texto.match(/(?:^|\n)\s*-{2,}\s*(?:\n|$)/);
      const fala = (m ? texto.slice(0, m.index) : texto.replace(/\n\s*-{1,}\s*$/, '')).trim(), det = m ? texto.slice(m.index + m[0].length).trim() : '';
      let h = negrito(fala);
      if (det) {
        let lista = false; h += '<div class="aria-det">';
        for (const l of det.split('\n')) {
          const it = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
          if (it && !lista) { h += '<ul>'; lista = true; } if (!it && lista) { h += '</ul>'; lista = false; }
          if (it) h += `<li>${negrito(it[1])}</li>`; else if (l.trim()) h += `<p>${negrito(l.replace(/^#+\s*/, ''))}</p>`;
        }
        h += (lista ? '</ul>' : '') + '</div>';
      }
      d.innerHTML = h;
    }
    function linhaCusto(brl) {
      const d = document.createElement('div'); d.className = 'aria-custo'; d.textContent = brl > 0 ? reais(brl) : 'sem custo';
      conversa.appendChild(d); rolar();
    }
    function mostrarGasto(g) {
      if (!g) return;
      const el = $('.aria-gasto'); el.hidden = false; el.classList.toggle('alto', !!g.aviso);
      el.querySelector('span').textContent = `mês: ${reais(g.mes)} de ${reais(g.limite)}${g.aviso === 'limite' ? ' · limite atingido' : g.aviso ? ' · já passou de 70%' : ''}`;
      el.querySelector('b').style.width = Math.min(100, g.mes / g.limite * 100) + '%';
    }
    // Comprovantes que o script reconheceu e ainda não foram registrados. Contar não gasta; conversar sobre eles, sim.
    const btPg = botao('pagamentos', () => enviar('Quais pagamentos chegaram para registrar?'));
    function mostrarPagamentos(n) { btPg.hidden = !(n > 0); btPg.textContent = n === 1 ? '1 pagamento recebido para registrar' : `${n} pagamentos recebidos para registrar`; }
    function mostrarOpcoes(o) {
      const d = document.createElement('div'); d.className = 'aria-ops';
      for (const x of o.lista) {
        const b = document.createElement('button'); b.innerHTML = html(x.nome) + (x.cidade ? `<small>${html(x.cidade)}</small>` : '');
        b.onclick = () => { if (ocupado) return; d.querySelectorAll('button').forEach((y) => { y.disabled = true; }); b.classList.add('escolhida'); enviar(x.nome, { clienteId: x.id, ouvido: o.ouvido }); };
        d.appendChild(b);
      }
      return d;
    }

    // Pastas onde os documentos foram guardados + botão de desfazer (com confirmação).
    function mostrarOrganizacao(o) {
      const d = document.createElement('div'); d.className = 'aria-org';
      for (const p of o.pastas) if (/^https:\/\//.test(p.url || '')) { const a = document.createElement('a'); a.className = 'aria-link'; a.href = p.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `Abrir pasta: ${p.nome}`; d.appendChild(a); }
      const b = document.createElement('button'); b.className = 'aria-desfazer'; b.textContent = 'Desfazer esta organização'; d.appendChild(b);
      b.onclick = async () => {
        if (!b.dataset.sim) { b.dataset.sim = 1; b.textContent = 'Toque de novo para desfazer'; setTimeout(() => { if (!b.disabled) { delete b.dataset.sim; b.textContent = 'Desfazer esta organização'; } }, 6000); return; }
        b.disabled = true; b.textContent = 'Desfazendo…';
        try {
          const r = await json('/desfazer', { method: 'POST', corpo: { acao: o.acao } }), ck = r.checklist_desmarcado.reduce((n, c) => n + c.itens.length, 0);
          b.remove(); bolha('ia', `Desfeito: ${r.retirados} arquivo${r.retirados === 1 ? '' : 's'} retirado${r.retirados === 1 ? '' : 's'} e ${ck} ${ck === 1 ? 'item desmarcado' : 'itens desmarcados'} no checklist. ${r.mantidos.length ? 'Mantive, porque alguém alterou depois: ' + r.mantidos.join('; ') + '. ' : ''}Os originais continuam em "Recebidos Whatsapp".`);
        } catch (e) { b.disabled = e.status === 409; b.textContent = e.status ? e.message : 'Não consegui falar com o servidor. Toque de novo.'; }
      };
      return d;
    }

    // ---- Emissão de documentos: o cartão mostra o que falta, o PDF e o número. Só envia com o toque em "Enviar". ----
    let cartaoEmi = null;
    function mostrarEmissao(c) {
      if (cartaoEmi && cartaoEmi.dataset.id === c.id) cartaoEmi.remove();   // o mesmo documento: fica só o cartão novo
      const d = document.createElement('div'); d.className = 'aria-emi'; d.dataset.id = c.id; cartaoEmi = d;
      desenharEmissao(d, c); conversa.appendChild(d); rolar();
    }
    function desenharEmissao(d, c) {
      const cria = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
      const bt = (txt, fn, cls) => { const b = cria('button', cls, txt); b.type = 'button'; b.onclick = fn; return b; };
      const nota = cria('div'); nota.setAttribute('role', 'status');
      const avisar = (txt, cls) => { nota.className = cls || 'erro'; nota.textContent = txt; };
      // Redesenha o cartão como estava (sem perder o que foi digitado) e mostra o motivo.
      const voltar = (msg, corpo) => {
        if (corpo && corpo.campos) c.perguntas.forEach((p) => { if (corpo.campos[p.campo] !== undefined) p.valor = corpo.campos[p.campo]; });
        desenharEmissao(d, c); const n = d.querySelector('[role=status]'); n.className = 'erro'; n.textContent = msg;
      };
      async function agir(corpo, esperando) {
        if (ocupado) return voltar('Espere a Aria terminar de responder e toque de novo.', corpo);
        d.querySelectorAll('button,input').forEach((x) => { x.disabled = true; }); avisar(esperando || 'Um instante…', 'espera');
        try { const r = await json('/emissao/' + c.id, { method: 'POST', corpo }); desenharEmissao(d, r.cartao); dizerStatus(PARADO); rolar(); }
        catch (e) {
          if (e.status) return voltar(e.message, corpo);
          // Sem resposta no meio de um envio: não dá para saber se saiu, então não oferece enviar de novo.
          if (corpo.acao === 'enviar') { d.querySelectorAll('.pri').forEach((x) => x.remove()); avisar('A conexão caiu durante o envio. Confira na conversa do WhatsApp se o documento chegou antes de pedir de novo.'); }
          else voltar('Não consegui falar com o servidor. Tente de novo.', corpo);
        }
      }
      // Abre o PDF em outra aba. A aba abre no toque (senão o celular bloqueia) e recebe o arquivo em seguida.
      async function verDoc(x, b) {
        const w = window.open('', '_blank'); b.disabled = true;
        try { const u = URL.createObjectURL(await (await pedirApi(`/emissao/${c.id}/${x.n}.pdf`)).blob()); if (w) w.location.href = u; else location.href = u; setTimeout(() => URL.revokeObjectURL(u), 300000); }
        catch (e) { if (w) w.close(); avisar(e.status ? e.message : 'Não consegui abrir o documento. Tente de novo.'); }
        b.disabled = false;
      }
      d.innerHTML = '';
      const topo = cria('div'); topo.append(cria('b', '', c.cliente ? c.cliente.nome : 'Documento')); d.append(topo);
      const docs = cria('div', 'docs');
      for (const x of c.docs) {
        const l = cria('div', 'doc'); l.append(cria('span', '', (x.enviado ? '✓ ' : '') + x.nome));
        if (x.pronto) { const b = bt('Ver', () => verDoc(x, b)); b.setAttribute('aria-label', 'Ver ' + x.nome); l.append(b); }
        docs.append(l);
      }
      d.append(docs);
      const cancelar = () => bt('Cancelar', () => agir({ acao: 'cancelar' }));
      const linha = (...b) => { const l = cria('div', 'lin'); l.append(...b); return l; };
      const opcao = (grupo, marcado, tit, det, fn) => {
        const l = cria('label', 'op' + (marcado ? ' sel' : '')), i = cria('input'); i.type = 'radio'; i.name = grupo + c.id; i.checked = marcado; i.onchange = () => fn(i, l);
        const t = cria('div'); t.append(tit); if (det) t.append(cria('small', '', det)); l.append(i, t); return l;
      };

      if (c.situacao === 'perguntas') {
        const campos = {};
        for (const p of c.perguntas) {
          const g = cria('div', 'campo'), id = `emi-${p.campo}-${c.id}`;
          const r = cria(p.tipo === 'escolha' ? 'div' : 'label', '', p.rotulo); if (p.tipo !== 'escolha') r.htmlFor = id; g.append(r);
          if (p.detalhe) g.append(cria('small', '', p.detalhe));
          if (p.tipo === 'escolha' && p.valor) campos[p.campo] = p.valor;
          if (p.tipo === 'escolha') for (const o of p.opcoes) g.append(opcao(p.campo, o.valor === p.valor, o.texto, o.detalhe, (i, l) => {
            campos[p.campo] = o.valor; g.querySelectorAll('.op').forEach((y) => y.classList.toggle('sel', y === l));
            if (c.perguntas.length === 1) agir({ acao: 'responder', campos }, 'Gerando o documento…');   // só uma pergunta: já segue
          }));
          else {
            const i = cria('input'); i.id = id; i.type = p.tipo === 'data' ? 'date' : 'text'; i.value = campos[p.campo] = p.valor || '';
            if (p.tipo === 'ano') { i.inputMode = 'numeric'; i.maxLength = 4; i.placeholder = 'ex.: 2021'; }
            i.oninput = () => { campos[p.campo] = i.value.trim(); }; g.append(i);
          }
          d.append(g);
        }
        d.append(nota, c.perguntas.length === 1 && c.perguntas[0].tipo === 'escolha' ? linha(cancelar()) : linha(bt('Continuar', () => agir({ acao: 'responder', campos }, 'Gerando o documento…'), 'pri'), cancelar()));
      } else if (c.situacao === 'falta') {
        for (const f of c.falta) d.append(cria('div', '', `Falta no cadastro: ${f.itens.join(', ')}${c.falta.length > 1 ? ` (${f.doc})` : ''}`));
        const ab = bt('Abrir o cadastro', () => { const l = op.acao && op.acao({ tipo: 'navegar', rota: 'clientes/editar', params: { id: c.cliente.id } }); if (l) window.open(l.href, '_blank', 'noopener'); });
        const l = linha(ab, bt('Já completei', () => agir({ acao: 'tentar' }, 'Conferindo o cadastro…')));
        if (!c.trava) l.append(bt('Gerar com espaço em branco', () => agir({ acao: 'mesmo_assim' }, 'Gerando o documento…')));
        l.append(cancelar()); d.append(nota, l);
      } else if (c.situacao === 'pronto') {
        for (const t of c.detalhes || []) d.append(cria('small', '', t));
        d.append(cria('div', '', c.numeros.length ? 'Enviar para qual WhatsApp?' : 'Para qual WhatsApp?'));
        for (const n of c.numeros) d.append(opcao('num', n.fone === c.numero, n.texto, n.quem, () => agir({ acao: 'numero', numero: n.fone })));
        const i = cria('input'); i.type = 'tel'; i.placeholder = 'Outro número com DDD'; i.setAttribute('aria-label', 'Outro número com DDD');
        const usar = () => { if (i.value.trim()) agir({ acao: 'numero', numero: i.value }); }; i.onkeydown = (e) => { if (e.key === 'Enter') usar(); };
        d.append(linha(i, bt('Usar', usar)), nota);
        if (c.erro) avisar(c.erro); else if (c.dica) avisar(c.dica, 'espera');
        const sel = c.numeros.find((n) => n.fone === c.numero);
        const env = bt(sel ? `Enviar para ${sel.texto}` : 'Escolha o número', () => agir({ acao: 'enviar', numero: c.numero }, 'Enviando…'), 'pri'); env.disabled = !sel;
        d.append(linha(env, cancelar()));
      } else {
        const sel = c.numeros.find((n) => n.fone === c.numero);
        d.append(nota);
        if (c.situacao === 'enviado') avisar(`Enviado para ${sel ? `${sel.texto} · ${sel.quem.split(' · ')[0]}` : 'o número escolhido'}.`, 'bom');
        else if (c.situacao === 'incerto') avisar('O WhatsApp não confirmou o envio. Confira na conversa antes de pedir de novo.');
        else avisar('Cancelado. Nada foi enviado.', 'espera');
      }
    }

    // ---- Um pedido ----
    let ocupado = false, corte = null;
    async function enviar(texto, escolha) {
      texto = String(texto || '').trim();
      if (!texto || ocupado) return;
      ocupado = true; pararEscuta(true); calar(); liberarAudio(); clearTimeout(tEnvio);
      campo.value = ''; bolha('eu', texto);
      const b = bolha('ia', '…'); b.classList.add('aria-pensando');
      const n = espera(); dizerStatus(ESPERAS[n]);
      app.dataset.t0 = Date.now(); delete app.dataset.som;
      // Atalho (abrir página) responde na hora: aí a frase de espera nem toca.
      const tEspera = setTimeout(() => { if (ocupado) falar(`${base}voz/espera-${n + 1}.mp3`, true); }, 250);
      let resp = '', ops = null, comecou = false, fim = null, emi = null; const links = [], orgs = [];
      corte = new AbortController();
      const eventos = {
        inicio() { comecou = true; },
        andamento(d) { dizerStatus(d.texto + '…'); },
        texto(d) { resp += d.d; b.classList.remove('aria-pensando'); pintar(b, resp); rolar(); },
        fala(d) { clearTimeout(tEspera); falar(`${URLB}/voz/${d.id}.mp3`); },
        opcoes(d) { ops = d; },
        acao(d) { clearTimeout(tEspera); const l = op.acao && op.acao(d); if (l) links.push(l); },
        organizacao(d) { orgs.push(d); },
        emissao(d) { emi = d; },
        custo(d) { fim = { ...fim, custo: d }; },
        pagamentos(d) { mostrarPagamentos(d.n); },
        fim(d) { fim = { ...fim, situacao: d.situacao }; },
      };
      try {
        const r = await pedirApi('/pedido', { method: 'POST', corpo: { texto, escolha, mudo }, signal: corte.signal });
        const leitor = r.body.getReader(), dec = new TextDecoder(); let resto = '';
        for (;;) {
          const { done, value } = await leitor.read(); if (done) break;
          resto += dec.decode(value, { stream: true });
          let i; while ((i = resto.indexOf('\n\n')) >= 0) {
            const bl = resto.slice(0, i); resto = resto.slice(i + 2);
            const ev = bl.match(/^event: (.+)$/m), da = bl.match(/^data: (.+)$/m);
            if (ev && da && eventos[ev[1]]) eventos[ev[1]](JSON.parse(da[1]));
          }
        }
        if (!fim || !fim.situacao) throw new Error('queda');
      } catch (e) {
        clearTimeout(tEspera);
        if (corte.signal.aborted) fim = { ...fim, situacao: 'cancelado' };
        else if (comecou) {   // a internet caiu, mas o servidor continua: busca a resposta quando ficar pronta
          dizerStatus('A conexão caiu. Buscando a resposta…');
          const h = await recuperar();
          if (h) { resp = h.resposta || ''; fim = { situacao: h.situacao, custo: { pedido: h.custo } }; emi = h.emissao || emi; } else resp = resp || 'A conexão caiu e não consegui a resposta. Pergunte de novo.';
          pintar(b, resp);
        } else { resp = e.status ? e.message : 'Não consegui falar com o servidor da Aria. Confira a internet e tente de novo.'; pintar(b, resp); }
      }
      clearTimeout(tEspera); b.classList.remove('aria-pensando');
      if (fim && fim.situacao === 'cancelado') pintar(b, (resp ? resp + '\n' : '') + '(cancelado)');
      else if (!resp) pintar(b, 'Não consegui responder. Tente de novo.');
      if (ops && !(fim && fim.situacao === 'cancelado')) conversa.appendChild(mostrarOpcoes(ops));
      links.forEach((l) => { const a = document.createElement('a'); a.className = 'aria-link'; a.href = l.href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = l.texto; conversa.appendChild(a); });
      orgs.forEach((o) => conversa.appendChild(mostrarOrganizacao(o)));
      if (emi) mostrarEmissao(emi);
      if (fim && fim.custo) { linhaCusto(fim.custo.pedido); if (fim.custo.limite) mostrarGasto(fim.custo); }
      rolar(); dizerStatus(semVoz ? SEM_VOZ : PARADO); ocupado = false; corte = null;
    }
    async function recuperar() {
      // Organizar documentos pode levar minutos: espera enquanto o servidor disser que está trabalhando.
      for (let i = 0, falhas = 0; i < 250 && falhas < 20; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        try { const e = await json('/estado'); falhas = 0; mostrarGasto(e.gasto); if (!e.ocupado) { const h = e.historico[e.historico.length - 1]; return h && { ...h, emissao: e.emissao }; } } catch (e) { falhas++; }
      }
      return null;
    }
    function cancelarPedido() {
      calar(); if (!corte) return;
      pedirApi('/cancelar', { method: 'POST', corpo: {} }).catch(() => {});
      corte.abort();
    }

    // ---- Ouvir ----
    let escuta = null, tEnvio = null, cred = null, credAte = 0, credIndo = null;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    function carregarSdk() {
      if (window.SpeechSDK) return Promise.resolve();
      return new Promise((ok, erro) => {
        const s = document.createElement('script'); s.src = SDK_FALA; s.integrity = SDK_FALA_HASH; s.crossOrigin = 'anonymous';
        s.onload = ok; s.onerror = () => { s.remove(); erro(new Error('sdk')); }; document.head.appendChild(s);
      });
    }
    // Deixa a senha temporária e a lista de nomes prontas antes do toque no microfone.
    function prepararEscuta() {
      if (credIndo) return credIndo;
      if (Date.now() < credAte) return Promise.resolve();
      credIndo = json('/ouvir/credencial').then(async (c) => { if (c.azure) await carregarSdk(); cred = c; credAte = Date.now() + (c.azure ? 7 : 10) * 60000; })
        .catch(() => { cred = null; credAte = Date.now() + 30000; }).finally(() => { credIndo = null; });
      return credIndo;
    }
    function ouviu(texto) {
      pararEscuta(false);
      texto = corrigir(texto).trim();
      if (!texto) { dizerStatus('Não ouvi nada. Toque no logo e fale.'); return; }
      campo.value = texto; dizerStatus('Toque no texto para corrigir.');
      // Uma pausa curta para dar tempo de corrigir; tocar no campo segura o envio.
      tEnvio = setTimeout(() => { if (document.activeElement !== campo) enviar(campo.value); }, 700);
    }
    function pararEscuta(descartar) {
      const e = escuta; if (!e) return; escuta = null; mic.classList.remove('ouvindo');
      if (descartar) { e.descartar(); campo.value = ''; }
    }
    function escutarAzure() {
      const S = window.SpeechSDK, cfg = S.SpeechConfig.fromAuthorizationToken(cred.token, cred.regiao);
      cfg.speechRecognitionLanguage = 'pt-BR'; cfg.setProperty(S.PropertyId.Speech_SegmentationSilenceTimeoutMs, '1100');
      const rec = new S.SpeechRecognizer(cfg, S.AudioConfig.fromDefaultMicrophoneInput());
      const lista = S.PhraseListGrammar.fromRecognizer(rec); lista.addPhrases(cred.frases || []);
      const t0 = Date.now(); let vivo = true;
      const fechar = () => { if (!vivo) return; vivo = false; try { rec.close(); } catch (e) {} pedirApi('/ouvir/uso', { method: 'POST', corpo: { segundos: Math.ceil((Date.now() - t0) / 1000) } }).catch(() => {}); };
      rec.recognizing = (_, e) => { if (vivo) campo.value = e.result.text; };
      rec.recognizeOnceAsync((r) => {
        if (!vivo) return; fechar();
        if (r.reason === S.ResultReason.RecognizedSpeech) return ouviu(r.text);
        if (r.reason === S.ResultReason.Canceled) { credAte = 0; cred = null; pararEscuta(true); dizerStatus('Não consegui usar o microfone. Confira a permissão e toque de novo.'); return; }
        ouviu('');
      }, () => { if (vivo) { fechar(); credAte = 0; cred = null; pararEscuta(true); dizerStatus('Falhou ao ouvir. Toque de novo.'); } });
      return { descartar: fechar };
    }
    function escutarNavegador() {
      const rec = new SR(); let vivo = true, texto = '';
      rec.lang = 'pt-BR'; rec.interimResults = true; rec.maxAlternatives = 5;
      rec.onresult = (ev) => { if (!vivo) return; texto = Array.from(ev.results).map((r) => melhorPalpite(Array.from(r).map((x) => x.transcript))).join(' ').replace(/\s+/g, ' '); campo.value = texto; };
      rec.onerror = (ev) => { if (!vivo || ev.error === 'no-speech') return; vivo = false; pararEscuta(true); dizerStatus(ev.error === 'not-allowed' ? 'Libere o microfone para este site e toque de novo.' : 'Não consegui ouvir. Toque de novo.'); };
      rec.onend = () => { if (vivo) { vivo = false; ouviu(texto); } };
      rec.start();
      return { descartar() { vivo = false; try { rec.abort(); } catch (e) {} } };
    }
    mic.onclick = () => {
      liberarAudio(); clearTimeout(tEnvio);
      if (ocupado) { cancelarPedido(); return; }               // clicou de novo: cancela o pedido
      if (escuta) { pararEscuta(true); dizerStatus('Cancelado.'); return; }
      calar();
      const azure = cred && cred.azure && window.SpeechSDK && Date.now() < credAte + 60000;
      if (!azure && !SR) { dizerStatus('Este navegador não ouve. Digite abaixo.'); campo.focus(); return; }
      campo.value = '';
      try { escuta = azure ? escutarAzure() : escutarNavegador(); mic.classList.add('ouvindo'); dizerStatus('Ouvindo… fale agora.'); }
      catch (e) { escuta = null; dizerStatus('Não consegui ouvir. Toque de novo.'); }
      prepararEscuta();
    };
    campo.onfocus = () => clearTimeout(tEnvio);
    campo.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) enviar(campo.value); };
    botao('enviar', () => enviar(campo.value));
    botao('limpar', async () => {
      if (ocupado) cancelarPedido(); calar(); conversa.innerHTML = ''; dizerStatus('Conversa nova.');
      try { await pedirApi('/nova-conversa', { method: 'POST', corpo: {} }); } catch (e) {}
    });
    botao('antiga', () => { pararEscuta(true); calar(); op.antiga(); });
    botao('fechar', () => { pararEscuta(true); calar(); op.aoFechar(); });

    // ---- Memória ----
    const lista = mem.querySelector('.lista');
    async function abrirMemoria() {
      mem.classList.add('aberta'); lista.textContent = 'Carregando…';
      try {
        const { regras } = await json('/memoria'); lista.innerHTML = '';
        if (!regras.length) lista.textContent = 'Ainda não aprendi nenhuma regra. Diga "Aria, lembra que…" ou escreva abaixo.';
        for (const r of regras) {
          const d = document.createElement('div'); d.className = 'aria-regra';
          const ler = () => {
            d.innerHTML = `<small>${r.cliente_nome ? html(r.cliente_nome) : 'Regra geral'}</small><div>${html(r.texto)}</div><div class="bt"><button>Editar</button><button>Apagar</button></div>`;
            const [ed, ap] = d.querySelectorAll('button');
            ed.onclick = () => {
              d.innerHTML = '<textarea rows="3" maxlength="400"></textarea><div class="bt"><button>Salvar</button><button>Voltar</button></div>';
              const t = d.querySelector('textarea'), [sv, vt] = d.querySelectorAll('button'); t.value = r.texto; t.focus(); vt.onclick = ler;
              sv.onclick = async () => { try { await json('/memoria/' + r.id, { method: 'PUT', corpo: { texto: t.value } }); r.texto = t.value.trim(); ler(); } catch (e) { sv.textContent = e.message; } };
            };
            ap.onclick = async () => {
              if (ap.dataset.sim) { try { await json('/memoria/' + r.id, { method: 'DELETE' }); d.remove(); } catch (e) { ap.textContent = e.message; } } else { ap.dataset.sim = 1; ap.textContent = 'Toque de novo para apagar'; }
            };
          };
          ler(); lista.appendChild(d);
        }
      } catch (e) { lista.textContent = 'Não consegui abrir a memória: ' + e.message; }
    }
    botao('memoria', abrirMemoria); botao('mem-fechar', () => mem.classList.remove('aberta'));
    botao('mem-nova', async () => { const c = mem.querySelector('.aria-linha input'); if (!c.value.trim()) return; try { await json('/memoria', { method: 'POST', corpo: { texto: c.value } }); c.value = ''; abrirMemoria(); } catch (e) { c.value = ''; c.placeholder = e.message; } });

    // ---- Ao abrir a janela ----
    async function abrir() {
      prepararEscuta();
      try {
        const e = await json('/estado'); mostrarGasto(e.gasto); mostrarPagamentos(e.pagamentos);
        if (!conversa.children.length) e.historico.forEach((h) => { if (!h.texto) return; bolha('eu', h.texto); bolha('ia', h.resposta || '(sem resposta)'); linhaCusto(h.custo); });
        if (e.emissao && !ocupado) mostrarEmissao(e.emissao);   // documento que ficou esperando a confirmação
        if (!e.claude) dizerStatus('Falta a chave do Claude no servidor.');
        else if (e.disco) dizerStatus(`Atenção: o disco do servidor está ${e.disco}% cheio.`);
      } catch (e) { dizerStatus(e.status ? e.message : 'Sem conexão com o servidor da Aria.'); }
    }
    return { abrir, enviar, fechar: () => { pararEscuta(true); calar(); }, focar: () => campo.focus(), el: app };
  }
  return { criar, corrigir, melhorPalpite };
})();
