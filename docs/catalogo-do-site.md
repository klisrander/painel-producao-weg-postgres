# Aproveitar linhas e máquinas do site publicado

O catálogo foi conferido com a versão 75 de `https://producao.usezavero.com.br`, cujo código corresponde ao commit `e78263b0196e63457bdf0b11e9107f7e991c9319` do repositório privado `klisrander/painel-producao`.

| Área de origem | Linhas | Equipamentos |
| -------------- | -----: | -----------: |
| Bobinagem      |      6 |          164 |
| Montagem       |      6 |           76 |
| Montagem IB    |      2 |           27 |
| Total          |     14 |          267 |

Inclui Linha 01 a 06 da Bobinagem; Linha 01 a 05 e Pré Montagem da Montagem; Mini Motor e WT-25 da Montagem IB. O vínculo de etapas é preservado: a Linha 06 de Bobinagem tem apenas Inserção; Mini Motor tem Bobinagem/Montagem e WT-25 tem Estator bobinado/Rotor.

Também há 3 turnos e 18 motivos de parada. A origem possui 12 equipamentos sem código de máquina e 11 sem patrimônio. Há dois grupos de códigos de máquina repetidos dentro da mesma linha. Ausências ficam `null`; equipamentos com código repetido permanecem distintos.

O inventário real fica em `private/`, fora do Git público. Este repositório contém somente os mecanismos genéricos e testes sintéticos. O site publicado é usado como fonte de leitura; não é necessário alterar sua hospedagem.

## Obter sem baixar ZIP

Na raiz da cópia do projeto ligada ao GitLab, no PowerShell, buscar os scripts da demonstração e extração:

```powershell
git fetch https://github.com/klisrander/painel-producao-weg-postgres.git feat/local-screen-demo
git restore --source FETCH_HEAD -- scripts/v2/demo-api.mjs scripts/v2/dev-demo.mjs scripts/v2/catalog.mjs scripts/v2/export-site-catalog.mjs scripts/v2/import-site-catalog.mjs
```

Os arquivos acima são os mecanismos genéricos. Para obter os catálogos, clonar a origem privada em uma pasta ignorada pelo Git; se ela já existir, confira o checkout existente em vez de repetir o clone:

```powershell
git clone --depth 1 https://github.com/klisrander/painel-producao.git private/site-origem
```

Esse repositório é privado: o Git pode solicitar o login do GitHub autorizado. Não use as credenciais do GitLab WEG no GitHub. O `origin` do seu projeto corporativo continua sendo o GitLab.

```powershell
node scripts/v2/export-site-catalog.mjs --source private/site-origem --expected-commit e78263b0196e63457bdf0b11e9107f7e991c9319 --out private/catalogo-site.json
```

O exportador verifica o commit de origem e rejeita alterações locais nos módulos de cadastro. Se a origem estiver em outra revisão, confira a versão antes de retirar a checagem. A saída é `private/catalogo-site.json`, acompanhada do resumo de contagens. Nenhuma senha, usuário, role ou sessão da origem é exportada.

## Ver as máquinas na demonstração agora

Encerre o `dev:web` ou a demonstração anterior com Ctrl+C e execute:

```powershell
npm.cmd run build -w packages/contracts
npm.cmd run build -w packages/domain
$env:PANEL_DEMO_CATALOG = "private/catalogo-site.json"
node scripts/v2/dev-demo.mjs
```

Use a janela aberta automaticamente. Em **Alterar local**, escolha Bobinagem, Montagem ou Montagem IB. No formulário de Paradas, escolha a linha para ver seus equipamentos. Os cadastros vêm da origem; quantidades, CAP, metas e planos da demonstração continuam simulados e não são gravados na WEG. Unidade e fábrica aparecem como “a definir”, pois a origem não estabelece os identificadores corporativos de destino.

Para voltar ao catálogo fictício padrão:

```powershell
Remove-Item Env:PANEL_DEMO_CATALOG -ErrorAction SilentlyContinue
```

## Preparar a carga no PostgreSQL

O importador usa `pg`, já presente nas dependências da API. Não depende do caminho do Prisma gerado e não altera seu schema, `.env`, dependências nem autenticação. A conexão TLS precisa estar funcionando com a CA aprovada.

É necessário indicar uma **fábrica existente no destino para cada área**. A organização, unidade, fábrica e o escopo WBS devem ser os oficiais; esses dados não serão inventados. As três áreas podem apontar para uma fábrica ou para fábricas diferentes, conforme o levantamento WEG.

Crie `private/destinos-catalogo.json` e substitua os placeholders pelos UUIDs reais:

```json
{
  "sections": {
    "bobinagem": { "factoryId": "UUID_FABRICA_BOBINAGEM" },
    "montagem": { "factoryId": "UUID_FABRICA_MONTAGEM" },
    "montagem-ib": { "factoryId": "UUID_FABRICA_MONTAGEM_IB" }
  }
}
```

Simulação no DEV/QAS, com `DATABASE_URL` no `.env` privado:

```powershell
node --env-file=.env scripts/v2/import-site-catalog.mjs --catalog private/catalogo-site.json --destinations private/destinos-catalogo.json
```

A simulação exercita a carga em uma transação e executa `ROLLBACK` no final, inclusive para os cadastros que testou inserir. Não produz um mapeamento reutilizável de UUIDs temporários. Exige as permissões de escrita necessárias ao ensaio e não altera permanentemente o destino.

Depois de conferir destino, backup e resumo, o comando de aplicação no banco DEV/QAS informado é:

```powershell
node --env-file=.env scripts/v2/import-site-catalog.mjs --catalog private/catalogo-site.json --destinations private/destinos-catalogo.json --apply --confirm-database proddb
```

O importador confirma o nome do banco conectado, carrega áreas/etapas/linhas/equipamentos/turnos/motivos e grava a auditoria e `private/catalogo-mapping.json`. Este mapeamento pode ser usado na migração posterior do histórico. Não carrega produção, metas/CAP, planos, usuários ou permissões.

## Preservação e repetições

- Nome, CT e patrimônio são preservados. Códigos originais únicos dentro da linha são usados como `Equipment.code`; quando ausentes/repetidos, usa-se uma chave técnica `LEGACY:ID_ORIGEM`. O código original continua no arquivo privado e no snapshot imutável da auditoria. Essa chave não é apresentada como um código SAP inventado.
- O script guarda a correspondência de origem em `LegacyReference`. Repetir a mesma carga não duplica equipamentos nem sobrescreve complementos manuais. Uma alteração na origem ou conflito com um cadastro existente exige revisão; não é sobrescrita silenciosamente.
- A carga é atômica: qualquer falha desfaz a transação completa. IDs de áreas/linhas com nomes iguais em contextos diferentes continuam separados.
- Os finais dos turnos são convertidos do limite inclusivo da origem (`HH:mm:59`) para o limite exclusivo do modelo novo. Exemplo: 14:17:59 vira 14:18. A regra quinzenal do terceiro turno aos domingos é transportada a partir da âncora existente.
- O histórico operacional deve ser migrado separadamente e reconciliado. Completar máquinas ausentes no catálogo não exige inventar produção ou modificar os registros existentes do site.

## Validação técnica

`node --test scripts/v2/catalog.test.mjs` cobre normalização, vínculos, códigos repetidos, faltas e extração do commit. `node --test scripts/v2/catalog-db.integration.mjs` exige `TEST_DATABASE_URL` apontando para banco exclusivo de testes; valida simulação, rollback, idempotência e preservação de complementos manuais. Não use `proddb` para esse teste de integração.
