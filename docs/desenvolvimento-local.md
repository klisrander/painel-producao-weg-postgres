# Iniciar a interface local no Windows

Na pasta principal do projeto, atualize o código com a árvore Git limpa e execute:

```powershell
git pull --ff-only
npm.cmd run dev:web
```

O inicializador carrega o `.env` da raiz e abre o Next.js na porta 3000. Acesse `http://localhost:3000`. Para apenas conferir a tela de login, os serviços de banco e identidade podem ainda estar pendentes. O acesso autenticado depende de PostgreSQL, Redis e Keycloak/WBS configurados.

Se ainda não preparou as dependências, siga o README: instalar com `npm.cmd ci --ignore-scripts`, gerar o Prisma e compilar o projeto. O arquivo `.env` pode ser criado a partir de `.env.example` preservando configurações locais já existentes.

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
