# Testar as telas enquanto a audience aguarda confirmação

A demonstração abre o frontend real em uma **janela separada do Edge/Chrome**, com uma organização e dados fictícios. É possível navegar e experimentar os formulários de produção, paradas, CAP/metas, Zero Atraso, cadastros, traduções, destinatários e auditoria, além dos filtros e downloads CSV/Excel.

As respostas são simuladas somente dentro dessa janela, pelo Playwright. A API NestJS, o Keycloak, o PostgreSQL e o Redis não são usados. A autenticação das rotas normais permanece intacta. Não é necessário alterar `.env`, audience, Prisma ou permissões WBS.

Para usar os nomes de linhas e equipamentos do site atual em vez do catálogo fictício padrão, siga a [extração privada dos cadastros](catalogo-do-site.md). O arquivo é carregado por `PANEL_DEMO_CATALOG`; produção, CAP e planos da janela continuam simulados.

## Executar no computador WEG

No PowerShell do VS Code, na pasta do projeto:

```powershell
Set-Location "C:\Users\klisrander\painel-producao-weg-postgres"
npm.cmd run dev:demo
```

Antes, encerre `dev:web` com Ctrl+C no terminal correspondente: os dois usam a mesma pasta de compilação do Next.js. A API e o Docker podem ficar parados para a demonstração. O comando compila somente os pacotes compartilhados, inicia o frontend em loopback na porta 3100 e abre uma janela nova do navegador.

No Windows, tenta usar o Edge instalado, depois Chrome e o Chromium do Playwright. Se nenhum estiver disponível, instale apenas o navegador de testes:

```powershell
npx.cmd playwright install chromium
npm.cmd run dev:demo
```

Se as dependências ainda não estiverem instaladas, use `npm.cmd ci --include=dev --ignore-scripts` antes, com `package.json` e `package-lock.json` alinhados. Não é necessário gerar o Prisma para esta demonstração.

**Use a janela aberta pelo comando.** Colar o endereço em outra janela não ativa a demonstração: o navegador comum continua exigindo a sessão corporativa. A janela de demonstração mostra o aviso “Demonstração local · dados fictícios”. Ela não utiliza seu perfil pessoal do navegador.

## Roteiro de teste

1. **Evolução:** altere De/Até para incluir os últimos sete dias e filtre por etapa, linha e turno.
2. **Acompanhamento:** confira os totais separados por etapa e os três turnos.
3. **Produção:** clique em Novo, escolha uma etapa, informe quantidade/defeitos e salve. Abra o lançamento e experimente Editar. Confira os downloads CSV e Excel identificados como demonstração.
4. **Paradas:** crie uma ocorrência fictícia com equipamento, motivo, duração e comentário.
5. **CAP e metas:** escolha linha/etapa e turno, altere CAP/eficiência e salve uma versão. CAP/eficiência e meta fixa são alternativas; não preencha os dois modos juntos.
6. **Zero Atraso:** selecione “Plano de demonstração”, confira a projeção e experimente editar dias, ações e custos ou criar outro plano.
7. **Cadastros:** experimente criar um motivo ou linha dentro da área de demonstração. Se criar outra organização vazia, ela precisará de unidade/fábrica/área para apresentar produção.
8. **Relatórios por e-mail:** experimente os campos e a fila simulada. **Nenhum e-mail é enviado**, mesmo quando a interface confirma o enfileiramento.
9. **Auditoria:** confira as operações fictícias criadas nesta sessão.
10. **Acessos:** confira a tela informativa; o perfil da demonstração tem menus completos e não representa uma concessão real WBS.
11. **Ajuda e idiomas:** pesquise os tópicos e teste Português/English/Español.

Os lançamentos iniciais usam a data atual e os seis dias anteriores. Alterações ficam na memória do processo: atualizar a página mantém os dados; fechar e executar novamente recomeça com os dados iniciais. Os arquivos CSV/Excel são salvos em `private/demo-downloads`, dentro do projeto; o caminho aparece no terminal. Eles permanecem depois de fechar a demonstração.

Para encerrar, feche a janela da demonstração ou pressione Ctrl+C no terminal. Para voltar ao fluxo corporativo, execute `npm.cmd run dev:api` e `npm.cmd run dev:web` como de costume, com seu `.env` privado.

Se a porta 3100 estiver ocupada por outro programa, escolha outra porta local:

```powershell
$env:PANEL_DEMO_PORT = "3101"
npm.cmd run dev:demo
```

## O que esta demonstração comprova

Ela permite avaliar navegação, aparência e comportamento dos formulários com respostas simuladas. Não homologa conexão com o banco, validações completas da API, concorrência real, autenticação, audience, grupos/roles WBS, entrega de e-mail, SAP ou Kubernetes. Esses testes continuam no ambiente WEG após as configurações correspondentes.

O script recusa iniciar quando `NODE_ENV=production`, vincula o servidor a `127.0.0.1`, não carrega o `.env` da raiz e bloqueia requisições HTTP para outras origens dentro da janela. Não existe opção de desligar a autenticação da API. Não utilize esse comando como serviço de produção.

## Verificação automatizada

Com os pacotes compartilhados compilados, `npm run test:demo` verifica filtros, agregações, criação/edição, revisões de metas/planos, exports e reinício do estado fictício. Depois de gerar o build do frontend e disponibilizar um Chromium, `npm run test:demo:ui` percorre as telas sem abrir janela, testa formulários e confirma que uma consulta comum à rota de sessão continua recebendo 401.

O teste visual aceita `CHROMIUM_PATH` quando o Chromium está instalado em outro caminho. Não exige serviços corporativos ou credenciais.
