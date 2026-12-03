# Keycloak, WBS e autenticação corporativa

Esta implementação usa OIDC padrão para Keycloak. **Ainda não foi comparada aos templates privados do WEG Developers Portal**, nem conectada ao realm real. A aprovação final e eventuais ajustes ao padrão oficial dependem da TI.

## Contrato com o provedor

A TI deve fornecer issuer/realm, client ID Web confidencial, segredo no cofre, audience da API, client de introspecção, URLs permitidas e certificado/cadeia corporativa. Registrar:

- Redirect URI exata: `https://DOMINIO_WEG/api/auth/callback`.
- Post logout redirect URI: `https://DOMINIO_WEG/` (mesma origem de `APP_URL`).
- Backchannel logout: `https://DOMINIO_WEG/api/auth/backchannel`, com logout por sessão habilitado.
- Fluxo Authorization Code; PKCE S256 obrigatório; sem fluxo implícito ou password grant na aplicação.
- Scopes utilizados: `openid profile`. E-mail não é necessário para identificar/autenticar usuários.
- Audience específica da API presente no access token. Não aceitar o ID token como credencial da API.

`OIDC_ISSUER` identifica o realm que emite os tokens. `OIDC_API_AUDIENCE` identifica o serviço destinatário e deve corresponder a uma entrada de `aud` do **access token**. A URL do realm, a redirect URI e o Client ID do frontend não substituem a confirmação desse contrato: o Keycloak precisa emitir a audience aprovada para a API, por mapper Audience/Audience Resolve ou pelo padrão corporativo equivalente. O Client ID do frontend pode aparecer no ID token sem aparecer na audience do access token. Solicitar à TI o identificador destinado à API e o vínculo no token; não aceitar uma audience de outro serviço para contornar um 401.

A autenticação Windows/AD/Kerberos é realizada pela federação já existente no Keycloak WEG. A aplicação não coleta senha Windows e não implementa validação própria de AD.

## Entrada automática com SSO

`OIDC_AUTO_SSO=true` habilita a tentativa automática de autenticação ao abrir a página inicial. O padrão em `.env.example` e no ConfigMap Kubernetes é `false`; habilitar por ambiente após configurar e homologar Keycloak e Redis. A variável é lida em runtime, inclusive quando a imagem Web foi construída com o recurso desabilitado.

Ao receber uma visita sem sessão local, o servidor redireciona para o mesmo fluxo OIDC com `prompt=none`. Se o navegador já tiver uma sessão utilizável no Keycloak, o código é trocado no servidor e o painel abre sem solicitar credenciais. Há uma navegação de ida e volta ao provedor. A implementação mantém PKCE, state, nonce, assinatura e cookies HttpOnly; tokens continuam cifrados no Redis.

Se o provedor exigir login, seleção de conta, consentimento ou outra interação, a aplicação retorna à tela de entrada e mantém o botão **Entrar com conta corporativa**. Esses resultados só são tratados como retorno esperado depois da validação de state pelo cliente OIDC. Erros de assinatura, nonce, state ou falhas inesperadas continuam sendo falhas de autenticação.

Uma tentativa automática e qualquer falha pausam novas tentativas naquele navegador por dez minutos, por cookie técnico. O botão de entrada continua disponível durante a pausa. Uma autenticação bem-sucedida limpa a pausa. Depois de **Sair**, a entrada automática fica pausada por oito horas naquele navegador, para respeitar a saída explícita mesmo se o logout do provedor estiver indisponível. O usuário pode entrar novamente pelo botão a qualquer momento.

Uma sessão local válida evita nova ida ao provedor. Leituras em segundo plano e expiração da sessão não iniciam SSO automaticamente: a tentativa ocorre na navegação à página inicial. A página de ajuda permanece acessível sem disparar login. O recurso não concede permissões ou substitui as concessões WBS.

A tentativa usa navegação principal; não depende de iframe ou cookies de terceiros. O `silent check-sso` do adaptador JavaScript do Keycloak usa iframe e está sujeito a restrições de privacidade do navegador. Esta aplicação mantém a arquitetura BFF, sem mover tokens ou credenciais do client para o JavaScript do navegador.

Para uma primeira entrada sem formulário usando somente o login do Windows, a TI deve confirmar a configuração de Kerberos/SPNEGO, federação AD e políticas do navegador corporativo. `prompt=none` não cria uma identidade a partir do Windows nem elimina etapas de MFA/consentimento exigidas pelo provedor. Sem sessão SSO utilizável, a aplicação apresenta a entrada corporativa normal.

Referências: [OpenID Connect, parâmetro prompt](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest), [limitações do adaptador JavaScript Keycloak](https://www.keycloak.org/securing-apps/javascript-adapter) e [Kerberos no Keycloak](https://www.keycloak.org/docs/latest/server_admin/#_kerberos).

Homologar em QA: sessão Keycloak existente; navegador sem sessão; MFA/consentimento pendente; state adulterado; falha do Redis/provedor; saída explícita; sessão local expirada; ajuda pública; e acesso recusado por falta de roles/grupos/escopos. Os testes locais com provedor simulado não comprovam a configuração WEG.

## Concessão pelo WBS

Copiar o contrato vazio de `config/access-mapping.example.json` para arquivo privado ou ConfigMap. `config/access-mapping.synthetic.json` contém apenas exemplos fictícios para demonstrar o formato; **não são nomes de roles/grupos WEG**.

Cada concessão exige o papel em `realm_access.roles` ou `resource_access[clientId].roles` **e todos os grupos** listados na regra. Grupos e escopos de unidade são arrays de strings em claims cujo caminho é configurável. A claim de unidades deve corresponder a `Unit.accessKey`. Não confundir essa claim com o scope OAuth textual.

Para administrar a estrutura global, são necessários simultaneamente:

1. Role e grupos externos aprovados com `organization.manage` e `global: true` no mapeamento de configuração.
2. Escopo externo `*` emitido pelo provedor.

Somente o caractere `*`, somente um grupo, somente uma role ou apenas um registro `Actor` no banco não conferem administração. O arquivo de mapeamento traduz permissões técnicas; não contém lista de usuários. A inclusão/remoção de pessoas em roles/grupos e escopos ocorre no WBS, por chamado, fora desta aplicação.

Permissões disponíveis estão em `packages/contracts/src/index.ts`. A TI deve aprovar a matriz correspondente a operador, analista, gestor, gerente e administrador; os nomes dos cargos não são inferidos de texto enviado pelo navegador. `targets.manage` controla CAP/metas, `plans.manage` controla cenários, e `production.backdate` controla lançamento fora do turno atual. A API valida o escopo novamente, mesmo que alguém modifique a interface.

## Sessões e revogação

- Cookie opaco aleatório, HttpOnly, SameSite=Lax, `__Host-` e Secure em produção; não há tokens em localStorage ou respostas para a interface.
- Redis compartilhado entre réplicas; TLS obrigatório em produção. Tokens são cifrados com AES-256-GCM por chave do cofre.
- Fluxos OIDC duram 10 minutos, usam binding de navegador e são consumidos uma vez. Validação de state, nonce, PKCE e assinatura de ID token é explícita.
- Inatividade de 15 minutos e duração máxima de 8 horas. Atualizações de dados e refresh de tokens não contam como interação. Eventos reais de teclado/toque/clique/rolagem renovam a atividade com frequência limitada.
- Refresh usa lock distribuído no Redis para evitar reutilizar refresh tokens rotacionados em duas réplicas.
- Logout local elimina a sessão e inicia o logout do provedor. Backchannel valida assinatura, issuer, audience, idade, eventos e replay antes de invalidar sessões correspondentes.
- A API verifica assinatura/issuer/audience/expiração do JWT. Em produção também exige introspecção no Keycloak para rejeitar tokens revogados. A TI deve confirmar como mudanças WBS passam a constar nos tokens e o SLA de revogação; introspecção não reescreve claims antigas por si só.
- Nenhum caminho permite login local emergencial. Falhas de Keycloak/Redis bloqueiam o acesso.

`OIDC_ALLOW_HTTP_TEST` só é considerado com `NODE_ENV=test` e issuer em loopback, para testes locais. Produção exige HTTPS. Nunca desative validação de certificado. Caso a WEG use CA privada, instale a cadeia aprovada na imagem/ambiente, por exemplo via `NODE_EXTRA_CA_CERTS`.

## Homologação obrigatória

Testar login Windows, MFA se aplicável, criação/remoção de acesso por chamado, scopes de unidades, operador sem permissão de edição ampla, administrador global, logout local/SSO/backchannel, múltiplas réplicas, inatividade, rotação de segredo e indisponibilidade do provedor. Os testes com provedor simulado não comprovam esses fluxos na WEG.
