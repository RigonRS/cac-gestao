// ============================================================
// ARIA no celular (gestao.prbelico.com.br/aria): login e abertura da janela.
// O login volta para a página principal do Gestão (único endereço cadastrado na Microsoft);
// o index.html de lá percebe o aviso "aria_login" e devolve o retorno para cá.
// ============================================================
(async function () {
  'use strict';
  const URL_ARIA = 'https://wa.prbelico.com.br/aria';
  const $ = (id) => document.getElementById(id);
  const recado = (t, botao) => { $('entrar').hidden = false; $('janela').hidden = true; $('recado').textContent = t; $('bt').hidden = !botao; };
  if (!window.msal) return recado('Não consegui carregar a página de login. Confira a internet e abra de novo.');

  const app = new msal.PublicClientApplication({
    auth: {
      clientId: 'b9e4b955-b4e0-498c-b1c1-e996cc91dcf0',
      authority: 'https://login.microsoftonline.com/be520b86-b5ad-44dd-acd2-b6a56d438ca5',
      redirectUri: location.origin + '/', navigateToLoginRequestUrl: false,
    },
    cache: { cacheLocation: 'localStorage' },   // continua logado ao fechar o navegador
  });
  const PEDIDO = { scopes: ['openid', 'profile'] };
  const entrar = () => {
    try { sessionStorage.setItem('aria_login', String(Date.now())); } catch (e) {}
    const c = app.getAllAccounts()[0];
    return app.loginRedirect({ ...PEDIDO, ...(c ? { loginHint: c.username } : { prompt: 'select_account' }) });
  };
  const resta = (r) => (r.idTokenClaims && r.idTokenClaims.exp ? r.idTokenClaims.exp - Date.now() / 1000 : 0);

  async function token() {
    const req = { ...PEDIDO, account: app.getActiveAccount() };
    try {
      let r = await app.acquireTokenSilent(req);
      if (resta(r) < 300) r = await app.acquireTokenSilent({ ...req, forceRefresh: true });
      return r.idToken;
    } catch (e) {
      if (e instanceof msal.InteractionRequiredAuthError) recado('Seu login venceu. Entre de novo para continuar.', true);
      throw e;
    }
  }
  $('bt').onclick = () => entrar().catch((e) => recado('Não consegui abrir o login: ' + (e.errorCode || e.message), true));

  try {
    await app.initialize();
    const volta = await app.handleRedirectPromise();
    if (location.hash) history.replaceState(null, '', location.pathname);
    const conta = (volta && volta.account) || app.getActiveAccount() || app.getAllAccounts()[0];
    if (!conta) return recado('Entre com a mesma conta que você usa no Gestão.', true);
    app.setActiveAccount(conta);
    await token();
  } catch (e) {
    if ($('bt').hidden) recado('Não consegui confirmar seu login. Tente entrar de novo.', true);
    return;
  }

  // No celular as ações de tela viram um link para o Gestão.
  const acao = (a) => (a && a.tipo ? { href: '../', texto: 'Abrir o Gestão para ver isso' } : null);
  const aria = AriaApp.criar({ raiz: $('janela'), url: URL_ARIA, token, acao, movel: true });
  $('entrar').hidden = true; $('janela').hidden = false;
  aria.abrir();
})();
