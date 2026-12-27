// ============================================================
// SERVIÇO DE DADOS — OneDrive (arquivos JSON)
// Requer consentimento de administrador para Files.ReadWrite.All
// ============================================================
class GraphService {
  constructor(msalInstance) {
    this.msal = msalInstance;
    this.BASE = 'https://graph.microsoft.com/v1.0';
    // Quantos registros cada arquivo (coleção) tinha na última leitura/gravação
    // bem-sucedida desta sessão. Usado como trava de segurança contra gravações
    // que apagariam quase tudo (ex.: uma leitura que falhou e voltou vazia).
    this._contagens = {};
    // V6.29: leituras do mesmo arquivo feitas ao mesmo tempo compartilham um único download
    this._leiturasEmAndamento = {};
    this._tokenPendente = null;
    // V6.30: última versão conhecida de cada arquivo (lida ou gravada nesta sessão), para as telas
    // que só MOSTRAM dados. A atualização automática (a cada 45 s) apaga a cópia quando o arquivo muda.
    this._recentes = {};
    this._gerRec = {};
    this._etagGravado = {};   // eTag que o OneDrive devolveu na última gravação deste computador
  }

  // V6.29: pedidos de token ao mesmo tempo esperam o mesmo pedido (e nunca abrem 2 janelas de login)
  getToken() {
    if (!this._tokenPendente) {
      const ini = Date.now();
      this._tokenPendente = this._obterToken()
        .then(t => { const ms = Date.now() - ini; if (ms > 4000) this._diag({ tipo: 'token', nome: 'login Microsoft', ms, ok: true }); return t; })
        .finally(() => { this._tokenPendente = null; });
    }
    return this._tokenPendente;
  }

  async _obterToken() {
    const accounts = this.msal.getAllAccounts();
    if (!accounts.length) throw new Error('Usuário não autenticado.');
    try {
      const r = await this.msal.acquireTokenSilent({ scopes: ['Files.ReadWrite.All', 'User.Read'], account: accounts[0] });
      return r.accessToken;
    } catch {
      const r = await this.msal.acquireTokenPopup({ scopes: ['Files.ReadWrite.All', 'User.Read'] });
      return r.accessToken;
    }
  }

  // Retorna a base da URL do drive compartilhado (OneDrive do proprietário dos dados)
  _driveBase() {
    const upn = CONFIG.dataOwnerUpn;
    if (!upn) return `${this.BASE}/me/drive/root:`;
    return `${this.BASE}/users/${encodeURIComponent(upn)}/drive/root:`;
  }

  // Aguarda N milissegundos
  _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // V6.29: registra leituras/gravações lentas ou com falha (diagnóstico de lentidão)
  _diag(ev) { try { if (typeof window !== 'undefined' && typeof window.registrarLentidao === 'function') window.registrarLentidao(ev); } catch (e) {} }

  // V6.29: faz o pedido e baixa a resposta inteira com PRAZO. Sem prazo, uma conexão "travada"
  // deixava a tela de carregando aberta por minutos. Estourou o prazo -> erro TimeoutError (tenta de novo).
  async _fetchComPrazo(url, opcoes, prazoMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), prazoMs);
    try {
      const t0 = Date.now();
      const res = await fetch(url, { ...opcoes, signal: ctrl.signal });
      const t1 = Date.now();
      const texto = await res.text();
      // V6.30: resp = espera até o OneDrive começar a responder; dl = tempo baixando o conteúdo
      return { ok: res.ok, status: res.status, texto, retryAfter: Number(res.headers.get('Retry-After')) || 0, resp: t1 - t0, dl: Date.now() - t1 };
    } catch (e) {
      if (e && e.name === 'AbortError') { const t = new Error(`tempo esgotado (${Math.round(prazoMs / 1000)} s)`); t.name = 'TimeoutError'; throw t; }
      throw e;
    } finally { clearTimeout(timer); }
  }
  // Quanto esperar antes de tentar de novo quando o OneDrive pede calma (429) ou está instável (5xx)
  _esperaRetry(r, tentativa) { return Math.min(10000, r && r.retryAfter ? r.retryAfter * 1000 : 1500 * tentativa); }
  // Arquivos sendo baixados agora (mostrado na tela de carregando quando demora)
  arquivosEmLeitura() { return Object.keys(this._leiturasEmAndamento); }

  // Memoriza quantos registros a coleção tem agora (apenas para listas/arrays).
  _registrarContagem(nome, dados) {
    if (Array.isArray(dados)) this._contagens[nome] = dados.length;
  }

  // TRAVA DE SEGURANÇA: impede substituir uma lista cheia por uma lista
  // drasticamente menor (o que normalmente é sinal de falha de leitura).
  // Não se aplica a arquivos de configuração (que são objetos, não listas).
  _checarReducaoPerigosa(nome, dados, forcar) {
    if (forcar) return;                    // gravação explicitamente autorizada
    if (!Array.isArray(dados)) return;     // config (objeto): não se aplica
    const conhecida = this._contagens[nome];
    if (conhecida == null) return;         // nunca lida nesta sessão: sem comparação
    const nova = dados.length;
    const quedaGrande = nova < Math.ceil(conhecida * 0.5) && (conhecida - nova) >= 5;
    if (conhecida >= 8 && quedaGrande) {
      throw new Error(
        `Gravação de "${nome}" BLOQUEADA por segurança: o arquivo tinha ${conhecida} ` +
        `registro(s) e a operação tentou salvar apenas ${nova}. Isso costuma indicar ` +
        `uma falha de leitura. Nenhum dado foi alterado — recarregue a página (Ctrl+F5) ` +
        `e tente novamente.`
      );
    }
  }

  // Lê um arquivo JSON do OneDrive (com prazo e novas tentativas).
  // V6.29: se o mesmo arquivo já está sendo baixado, espera esse download em vez de baixar de novo;
  // cada chamada recebe a sua própria cópia dos dados (ninguém mexe na lista do outro).
  async _readFile(nome) {
    let pend = this._leiturasEmAndamento[nome];
    if (!pend) {
      const ger = this._gerRec[nome] || 0;
      pend = this._lerTexto(nome)
        .then(r => { if ((this._gerRec[nome] || 0) === ger) this._recentes[nome] = { texto: r.vazio ? '[]' : r.texto, em: Date.now() }; return r; })
        .finally(() => { if (this._leiturasEmAndamento[nome] === pend) delete this._leiturasEmAndamento[nome]; });
      this._leiturasEmAndamento[nome] = pend;
    }
    const r = await pend;
    if (r.vazio) return [];
    let dados;
    try {
      dados = JSON.parse(r.texto);
    } catch (eParse) {
      // Conteúdo corrompido/incompleto: NÃO devolver [] (isso poderia fazer a
      // gravação seguinte apagar o arquivo). Tratar como falha de leitura.
      throw new Error(`Arquivo de dados "${nome}" veio corrompido/incompleto na leitura. Recarregue a página (Ctrl+F5).`);
    }
    this._registrarContagem(nome, dados);
    return dados;
  }

  async _lerTexto(nome, tentativa = 1, inicio = Date.now()) {
    try {
      const tTk = Date.now();
      const token = await this.getToken();
      const tk = Date.now() - tTk;
      const url = `${this._driveBase()}/${CONFIG.dataFolderPath}/${nome}.json:/content`;
      // sempre a versão mais nova (outros operadores)
      const res = await this._fetchComPrazo(url, { headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store' }, GraphService.PRAZO_LEITURA_MS);
      if (res.status === 404) {
        // Se já conhecíamos este arquivo com registros nesta sessão, um 404 agora
        // é falha transitória (não "arquivo novo"): não devolver [] para não
        // arriscar uma gravação seguinte apagar tudo.
        if (this._contagens[nome] > 0) {
          // V6.30: o OneDrive às vezes devolve 404 por um instante; tenta de novo antes de desistir
          if (tentativa < 3) {
            this._diag({ tipo: 'leitura', nome, ms: Date.now() - inicio, ok: false, erro: 'HTTP 404 inesperado (tentando de novo)', tentativa });
            await this._sleep(1500 * tentativa);
            return this._lerTexto(nome, tentativa + 1, inicio);
          }
          throw new Error(`Falha ao ler "${nome}" (HTTP 404 inesperado). Recarregue a página (Ctrl+F5).`);
        }
        return { vazio: true };
      }
      if (res.status === 401 && tentativa < 3) {
        await this._sleep(500 * tentativa);
        return this._lerTexto(nome, tentativa + 1, inicio);
      }
      if ((res.status === 429 || res.status >= 500) && tentativa < 4) {
        this._diag({ tipo: 'leitura', nome, ms: Date.now() - inicio, ok: false, erro: 'HTTP ' + res.status + ' (tentando de novo)', tentativa });
        await this._sleep(this._esperaRetry(res, tentativa));
        return this._lerTexto(nome, tentativa + 1, inicio);
      }
      if (!res.ok) throw new Error(`Erro ao ler ${nome}: HTTP ${res.status}`);
      const ms = Date.now() - inicio;
      if (ms > GraphService.LENTO_MS || tentativa > 1) this._diag({ tipo: 'leitura', nome, ms, ok: true, tentativa, kb: Math.round(res.texto.length / 1024), tk, resp: res.resp, dl: res.dl });
      return { texto: res.texto };
    } catch (e) {
      if ((e.name === 'TypeError' || e.name === 'TimeoutError') && tentativa < 3) {
        this._diag({ tipo: 'leitura', nome, ms: Date.now() - inicio, ok: false, erro: e.message + ' (tentando de novo)', tentativa });
        await this._sleep(1000 * tentativa);
        return this._lerTexto(nome, tentativa + 1, inicio);
      }
      this._diag({ tipo: 'leitura', nome, ms: Date.now() - inicio, ok: false, erro: e.message, tentativa });
      if (e.name === 'TimeoutError') throw new Error(`O OneDrive não respondeu a tempo ao ler "${nome}" (${tentativa} tentativas). Verifique a internet e tente de novo.`);
      throw e;
    }
  }

  // Salva um arquivo JSON no OneDrive (3 tentativas com backoff)
  async _writeFile(nome, dados, tentativa = 1, opcoes = {}) {
    // Trava de segurança: roda antes de gravar (só na 1ª tentativa).
    if (tentativa === 1) this._checarReducaoPerigosa(nome, dados, opcoes.forcar);
    // Anota a gravação feita por este operador (a atualização automática não precisa recarregar por ela)
    (window._gravacoesLocais = window._gravacoesLocais || {})[nome] = Date.now();
    // Uma leitura deste arquivo que começou ANTES da gravação não pode ser reaproveitada depois dela
    delete this._leiturasEmAndamento[nome];
    this._gerRec[nome] = (this._gerRec[nome] || 0) + 1;
    const inicio = opcoes._inicio || Date.now();
    try {
      const token = await this.getToken();
      const url = `${this._driveBase()}/${CONFIG.dataFolderPath}/${nome}.json:/content`;
      // Gravar o arquivo inteiro de novo é seguro de repetir (o resultado é o mesmo)
      const corpo = JSON.stringify(dados);
      const res = await this._fetchComPrazo(url, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', ...(opcoes.versao ? { 'If-Match': opcoes.versao } : {}) },
        body: corpo
      }, GraphService.PRAZO_GRAVACAO_MS);
      if (!res.ok) {
        if (opcoes.versao && (res.status === 412 || res.status === 409)) throw Object.assign(new Error('Outra pessoa salvou ao mesmo tempo.'), { conflito: true });
        if (res.status === 401 && tentativa < 3) {
          await this._sleep(500 * tentativa);
          return this._writeFile(nome, dados, tentativa + 1, { ...opcoes, _inicio: inicio });
        }
        if ((res.status === 429 || res.status === 423 || res.status >= 500) && tentativa < 4) {
          this._diag({ tipo: 'gravacao', nome, ms: Date.now() - inicio, ok: false, erro: 'HTTP ' + res.status + ' (tentando de novo)', tentativa });
          await this._sleep(this._esperaRetry(res, tentativa));
          return this._writeFile(nome, dados, tentativa + 1, { ...opcoes, _inicio: inicio });
        }
        let err = {}; try { err = JSON.parse(res.texto); } catch (e) {}
        throw new Error(err?.error?.message || `Erro ao salvar ${nome}`);
      }
      // Gravou com sucesso: atualiza a contagem conhecida desta coleção.
      this._registrarContagem(nome, dados);
      this._gerRec[nome] = (this._gerRec[nome] || 0) + 1;
      this._recentes[nome] = { texto: corpo, em: Date.now() };
      try { const j = JSON.parse(res.texto); if (j && j.eTag) this._etagGravado[nome] = j.eTag; } catch (e) {}
      try { if (typeof window !== 'undefined' && typeof window.aoGravarArquivo === 'function') window.aoGravarArquivo(nome); } catch (e) {}
      const ms = Date.now() - inicio;
      if (ms > GraphService.LENTO_MS || tentativa > 1) this._diag({ tipo: 'gravacao', nome, ms, ok: true, tentativa });
    } catch (e) {
      if ((e.name === 'TypeError' || e.name === 'TimeoutError') && tentativa < 3) {
        this._diag({ tipo: 'gravacao', nome, ms: Date.now() - inicio, ok: false, erro: e.message + ' (tentando de novo)', tentativa });
        // O navegador recusou o pedido (e não foi demora): deixa de conferir a versão, para nunca impedir de salvar
        if (opcoes.versao && e.name === 'TypeError') { this._semConferencia = true; opcoes = { ...opcoes, versao: null }; }
        await this._sleep(1000 * tentativa);
        return this._writeFile(nome, dados, tentativa + 1, { ...opcoes, _inicio: inicio });
      }
      if (e.name === 'TimeoutError') {
        this._diag({ tipo: 'gravacao', nome, ms: Date.now() - inicio, ok: false, erro: e.message, tentativa });
        throw new Error(`O OneDrive não respondeu a tempo ao salvar "${nome}". Confira se a alteração foi gravada antes de repetir.`);
      }
      throw e;
    }
  }

  // V6.30: para telas que só MOSTRAM dados. Usa a última versão conhecida do arquivo (lida ou gravada
  // há menos de maxMs); a atualização automática apaga a cópia assim que o arquivo muda no OneDrive.
  // NUNCA usar antes de gravar (ler → alterar → gravar continua com _readFile, sempre atualizado).
  async lerRecente(nome, maxMs = 180000) {
    const r = this._recentes[nome];
    if (r && Date.now() - r.em <= maxMs) {
      try { return JSON.parse(r.texto); } catch (e) {}
    }
    return this._readFile(nome);
  }
  invalidarRecente(nome) {
    delete this._recentes[nome];
    this._gerRec[nome] = (this._gerRec[nome] || 0) + 1;
  }

  // ---- OPERAÇÕES DE DADOS ----

  async getItems(colecao) {
    return await this._readFile(colecao);
  }

  async getItem(colecao, id) {
    const items = await this._readFile(colecao);
    const item = items.find(i => String(i.id) === String(id));
    if (!item) throw new Error(`Registro não encontrado (id: ${id})`);
    return item;
  }

  // V6.34: versão (eTag) atual do arquivo. Falhou ou não existe = null (grava como sempre).
  async _versaoArquivo(nome) {
    try {
      const token = await this.getToken();
      const r = await this._fetchComPrazo(`${this._driveBase()}/${CONFIG.dataFolderPath}/${nome}.json?$select=eTag`, { headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store' }, 8000);
      return r.ok ? (JSON.parse(r.texto).eTag || null) : null;
    } catch (e) { return null; }
  }
  // V6.34: ler → mudar → gravar SEM apagar o que outra pessoa salvou no meio.
  // Anota a versão, lê, muda e grava dizendo "só aceite se ninguém mexeu". Se mexeram, lê de novo e
  // reaplica só esta mudança. mudar(lista) devolve a lista nova e pode rodar mais de uma vez.
  // umaVez: em vez de reaplicar, avisa o usuário (para mudanças que não podem ser repetidas).
  alterarArquivo(nome, mudar, op = {}) {
    if (!CONFIG.gravacaoConferida) return this._alterar(nome, mudar, op);
    // Mudanças no mesmo arquivo feitas por este computador vão uma de cada vez
    const fila = this._filaGravar = this._filaGravar || {};
    const p = (fila[nome] || Promise.resolve()).then(() => this._alterar(nome, mudar, op));
    fila[nome] = p.catch(() => {});
    return p;
  }
  async _alterar(nome, mudar, { umaVez = false } = {}) {
    const MAX = 6;
    let anterior = null;
    for (let tent = 1; tent <= MAX; tent++) {
      const conferir = CONFIG.gravacaoConferida && !this._semConferencia && tent < MAX; // a última grava como antes
      const versao = conferir ? await this._versaoArquivo(nome) : null; // antes da leitura, nunca depois
      // Recusou, mas o arquivo não mudou: a conferência não funciona aqui. Segue sem ela.
      if (versao && versao === anterior) this._semConferencia = true;
      delete this._leiturasEmAndamento[nome]; // uma leitura começada antes da versão não serve
      const nova = mudar(await this._readFile(nome));
      try { return await this._writeFile(nome, nova, 1, { versao: this._semConferencia ? null : versao }); }
      catch (e) {
        if (!e.conflito) throw e;
        anterior = versao;
        this._diag({ tipo: 'gravacao', nome, ms: 0, ok: false, erro: 'outra pessoa salvou no meio (reaplicando a mudança)', tentativa: tent });
        if (umaVez && (await this._versaoArquivo(nome)) !== versao) throw new Error('Outra pessoa salvou neste mesmo momento. Confira na tela se a sua alteração entrou antes de repetir.');
        await this._sleep(250 * tent + Math.random() * 400);
      }
    }
  }

  async createItem(colecao, fields) {
    const novo = { id: `${Date.now()}${Math.random().toString(36).substr(2, 6)}`, ...fields };
    // Se já entrou numa tentativa anterior, não entra de novo
    await this.alterarArquivo(colecao, items => items.some(i => String(i.id) === String(novo.id)) ? items : [...items, novo]);
    return novo;
  }

  async updateItem(colecao, id, fields) {
    await this.alterarArquivo(colecao, items => {
      const idx = items.findIndex(i => String(i.id) === String(id));
      if (idx < 0) throw new Error('Registro não encontrado para atualizar');
      items[idx] = { ...items[idx], ...fields };
      return items;
    });
  }

  async deleteItem(colecao, id) {
    await this.alterarArquivo(colecao, items => items.filter(i => String(i.id) !== String(id)));
  }

  // ---- INICIALIZAÇÃO ----

  async initializeLists(onProgress) {
    const token = await this.getToken();
    const checkRes = await fetch(
      `${this._driveBase()}/${CONFIG.dataFolderPath}`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    if (checkRes.ok) return false;

    if (onProgress) onProgress('Criando pasta de dados no OneDrive...');
    const upn = CONFIG.dataOwnerUpn;
    const rootUrl = upn
      ? `${this.BASE}/users/${encodeURIComponent(upn)}/drive/root/children`
      : `${this.BASE}/me/drive/root/children`;
    const createRes = await fetch(rootUrl, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: CONFIG.dataFolderPath, folder: {}, '@microsoft.graph.conflictBehavior': 'rename' })
    });
    if (!createRes.ok) throw new Error('Não foi possível criar a pasta de dados no OneDrive.');

    for (const col of ['clientes', 'armas', 'documentos', 'processos', 'clubes']) {
      if (onProgress) onProgress(`Inicializando: ${col}...`);
      await this._writeFile(col, []);
    }
    return true;
  }
}

// V6.29: prazos (ms). Leitura: 25 s por tentativa (3 tentativas). Gravação: 45 s por tentativa.
GraphService.PRAZO_LEITURA_MS = 25000;
GraphService.PRAZO_GRAVACAO_MS = 45000;
GraphService.LENTO_MS = 4000;   // acima disso entra no diagnóstico de lentidão
