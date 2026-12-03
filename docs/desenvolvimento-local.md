# Iniciar a interface local no Windows

Na pasta principal do projeto, atualize o código com a árvore Git limpa e execute:

```powershell
git pull --ff-only
npm.cmd run dev:web
```

O inicializador carrega o `.env` da raiz e abre o Next.js na porta 3000. Acesse `http://localhost:3000`. Para apenas conferir a tela de login, os serviços de banco e identidade podem ainda estar pendentes. O acesso autenticado depende de PostgreSQL, Redis e Keycloak/WBS configurados.

Se ainda não preparou as dependências, siga o README: instalar com `npm.cmd ci --ignore-scripts`, gerar o Prisma e compilar o projeto. O arquivo `.env` pode ser criado a partir de `.env.example` preservando configurações locais já existentes.

## Login retorna `auth=unavailable` e `session_store_unavailable`

`session_store_unavailable` indica uma falha de conexão, TLS, autenticação ou comando no Redis. O fluxo de login guarda state, nonce e PKCE no Redis antes de redirecionar ao Keycloak, e depois mantém as sessões cifradas nesse serviço. Apenas preencher `REDIS_URL` não instala nem inicia o Redis. Uma resposta 401 de `/api/auth/session` é esperada enquanto não houver sessão autenticada.

Se `REDIS_URL=redis://localhost:6379`, deve haver um Redis na máquina que executa o Next.js. Se o Docker estiver instalado, em execução e autorizado pela TI, uma instância exclusiva para o teste local pode ser iniciada com:

```powershell
docker run --name painel-redis-dev -p 127.0.0.1:6379:6379 -d redis:8-alpine
docker exec painel-redis-dev redis-cli ping
```

O segundo comando deve retornar `PONG`. Nesse caso, configurar:

```dotenv
REDIS_URL=redis://127.0.0.1:6379
```

Se esse container já existir e estiver parado, usar `docker start painel-redis-dev`. Em outro momento, `docker stop painel-redis-dev` encerra somente esse container. O comando de criação publica a porta apenas em loopback. Não é necessário iniciar PostgreSQL local quando o banco DEV é fornecido pela WEG.

Se o Docker não estiver liberado, solicitar à TI um Redis DEV acessível pela máquina, com host, porta, usuário/ACL, senha e requisitos de TLS/CA. Preencher a URL do serviço aprovado; para TLS, usar `rediss://`. Codificar caracteres reservados do usuário/senha para URL. Usar o canal seguro da TI para credenciais. Para uma CA privada do Redis/Keycloak em Node.js, configurar a cadeia aprovada no ambiente, por exemplo com `NODE_EXTRA_CA_CERTS`; isso é distinto da configuração de certificados do Prisma.

Confirmar também que `SESSION_ENCRYPTION_KEY` contém 32 bytes aleatórios em base64url. A chave pode ser gerada localmente com:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Copiar o resultado somente para o `.env` privado. Após alterar o arquivo, encerrar a interface com Ctrl+C e executar `npm.cmd run dev:web` novamente. Os próximos erros de autenticação, caso ocorram, devem ser investigados a partir do resultado desse novo teste, sem compartilhar segredos ou tokens.

## Aviso de `eval()` e Content Security Policy

O React usa `eval()` para recursos de depuração no desenvolvimento. A política em `apps/web/proxy.ts` permite `'unsafe-eval'` somente quando `NODE_ENV=development`, mantendo nonce por requisição. O build/servidor com `NODE_ENV=production` não recebe essa permissão. Esse ajuste é independente da disponibilidade do Redis.

`r.eval()` em `apps/web/lib/session.ts` executa Lua no servidor Redis para atualizar a sessão e proteger a renovação de tokens. Esse comando não executa JavaScript no navegador e não é controlado pela CSP. A rota de consulta de sessão usa `getSession(req)` sem renovar a atividade do usuário.

## Login corporativo retorna à tela de entrada com 401

Antes do login, uma resposta 401 de `/api/auth/session` é esperada. Depois do callback, uma resposta 307 apenas indica redirecionamento; confira a sessão e os diagnósticos dos dois terminais. Em desenvolvimento, as falhas agora geram categorias fixas:

- `auth_session_failed` com `local_session_missing`: não foi obtida uma sessão local utilizável. Conferir o cookie da origem usada no navegador, `APP_URL`, Redis, validade da sessão e a chave de cifragem.
- `auth_session_failed` com `api_rejected` e status 401: a sessão local existe, mas o `/me` da API recusou o token. Conferir o diagnóstico no terminal da API.
- `auth_token_rejected` com `audience_mismatch` ou `issuer_mismatch`: conferir os valores públicos `OIDC_API_AUDIENCE` e `OIDC_ISSUER` e os mappers aprovados no Keycloak. Audience identifica a API; a URI de redirecionamento com `/*` não substitui o valor esperado do token.
- `auth_token_rejected` com `issuer_tls_error`, `signing_key_missing`, `jwks_unavailable` ou `token_expired`: conferir respectivamente a CA do provedor, chave de assinatura, acesso ao JWKS ou validade/horário do token.
- `api_unavailable` ou `local_session_unavailable`, com status 503: conferir a disponibilidade/configuração da API ou do armazenamento local de sessão.

As categorias não incluem tokens, cookies, códigos OIDC, perfis, grupos, segredos nem mensagens completas de exceção. Esses logs adicionais só são emitidos com `NODE_ENV=development`; as respostas públicas e as verificações de autenticação continuam iguais. Ao compartilhar logs, ocultar `code`, `state`, tokens e cookies das URLs de callback.

## Erro `--env-file= is not allowed in NODE_OPTIONS`

Na versão do Next.js utilizada, o comando direto `node --env-file=.env ... next dev ...` pode causar o erro mesmo sem `NODE_OPTIONS` nas variáveis de usuário ou de sistema do Windows. O Next combina os argumentos do Node e encaminha a opção ao processo filho por `NODE_OPTIONS`, onde `--env-file` é proibido.

Use `npm.cmd run dev:web`. O inicializador lê o arquivo pela API `process.loadEnvFile()` e inicia outro processo Node com as variáveis carregadas, sem encaminhar o argumento `--env-file`. Outras opções legítimas de `NODE_OPTIONS` são preservadas. Não é necessário procurar ou excluir variáveis globais quando o erro vem dessa propagação do Next.

Os comandos diretos do Prisma e da API compilada continuam usando `node --env-file=.env`, conforme suas instruções. Essa correção é específica da inicialização de desenvolvimento da interface.

## Erro `failed to canonicalize path /C:/Users/...` no Windows

A configuração antiga usava `.pathname` de uma URL de arquivo como caminho do sistema. Isso produzia `/C:/...` no Windows e mantinha caracteres codificados em nomes de pastas. A configuração atual usa `fileURLToPath()` para converter corretamente tanto a unidade do Windows quanto espaços e acentos.

Atualize o projeto com `git pull --ff-only` e execute `npm.cmd run dev:web`. O início do log atualizado mostra `node scripts/v2/dev-web.mjs`; se aparecer `npm run dev -w apps/web`, a cópia local ainda usa o script antigo. Não é necessário mudar a pasta do projeto ou as variáveis globais do Windows para corrigir esse caminho.

## Arquivo de ambiente alternativo

Para uma configuração local específica, o inicializador aceita um caminho alternativo:

```powershell
$env:PANEL_DEV_ENV_FILE = "private/minha-configuracao.env"
npm.cmd run dev:web
```

O caminho relativo parte da raiz do projeto. Variáveis já definidas no processo têm precedência. Reinicie a interface após editar o arquivo. O arquivo não é enviado ao navegador; os segredos continuam no servidor.

## Verificação automatizada

`npm run test:dev-web` inicia o Next.js com Webpack e Turbopack em portas locais temporárias, verifica rotas HTTP e confirma que uma variável de um arquivo temporário chega ao processo da interface. Os testes usam configuração sintética e não acessam o Keycloak corporativo. A CI executa também no Windows, com o projeto em uma pasta com espaço e acento.
