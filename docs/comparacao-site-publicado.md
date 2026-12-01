# Comparação com o painel publicado

Comparação realizada em 01/12/2026 entre o site `https://producao.usezavero.com.br` e a base corporativa deste repositório.

## Referências verificadas

- Site publicado: versão 75, implantação concluída, fonte `e78263b0196e63457bdf0b11e9107f7e991c9319`.
- GitHub original `klisrander/painel-producao`: mesma revisão do site publicado.
- Base corporativa usada na comparação: `2502c91ac0a63917c4713e78c463c91a55ed02d4`.

O site publicado e o GitHub original já estavam sincronizados. Esta atualização aproxima a experiência da base corporativa ao painel em operação.

## Ajustes incorporados à base corporativa

| Recurso           | Resultado                                                                                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identidade visual | Cabeçalho, marca, Roboto local, ícones, tons de azul, alinhamento e espaçamentos compatíveis com os recursos WEG já utilizados pelo projeto.                                             |
| Entrada           | Layout ocupa a área disponível no computador, tablet e celular; autenticação continua pela conta corporativa.                                                                            |
| Motor             | A animação WebP já era idêntica nas duas bases. O arquivo foi preservado; seu enquadramento foi ajustado e há um poster estático para redução de movimento.                              |
| Navegação         | Menu lateral organizado por operação, gestão, administração e suporte; abertura e fechamento no celular; transições respeitam redução de movimento.                                      |
| Seleção do local  | Unidade, fábrica e área em um resumo compacto com seleção expansível. Filtros operacionais continuam disponíveis.                                                                        |
| Ajuda             | Guia com busca, tutoriais e perguntas frequentes em português, inglês e espanhol, disponível em `/help`; `/ajuda` encaminha para a mesma página.                                         |
| Marca na ajuda    | Após autenticação, a marca volta ao painel sem passar pelo login. Sem autenticação, a marca mantém a página de ajuda e existe uma ação explícita para voltar à entrada.                  |
| Acompanhamento    | Quadro por dia, linha e turno, com etapas separadas, cores de atingimento e representação distinta de ausência de registro e zero. Em celular, os dados aparecem em cartões expansíveis. |
| Evolução          | Gráficos dos turnos separados por etapa, com seleção de dia e consulta dos detalhes. Etapas consecutivas não são somadas em um único volume produzido.                                   |
| Indicadores       | Atingimento e eficiência usam somente a produção com a respectiva base definida. Quantidades sem meta/CAP continuam visíveis e são sinalizadas.                                          |
| CAP e metas       | Visão conjunta das configurações por linha, etapa e turno, com acesso ao editor e manutenção da data de vigência após salvar.                                                            |
| Relatórios        | Excel e CSV de produção, paradas e resumo, em três idiomas, exportando todos os registros do filtro até o limite de 50.000.                                                              |

## Adaptações corporativas preservadas

O painel em operação usa autenticação própria e acompanhamentos públicos. A base corporativa usa Keycloak/WBS: o novo acompanhamento exige autenticação e permissão de leitura da unidade. A ajuda é pública, mas não consulta dados operacionais.

A autorização de edição, administração e exportação continua validada no servidor a partir de roles, grupos e escopos externos. O modelo normalizado PostgreSQL, o Prisma, a auditoria, as sessões Redis, os arquivos Docker e a esteira GitLab/Kubernetes permanecem na arquitetura corporativa. Esta atualização não cria tabelas de identidade ou concessões locais.

As configurações de metas seguem a regra corporativa de versões imutáveis: novos valores não reescrevem a referência histórica dos lançamentos já salvos. O resumo sinaliza versões diferentes em vez de inventar uma capacidade comum.

## Validação e continuidade

A verificação usa dados sintéticos. Os testes incluem relatórios com mais de uma página, autorização e isolamento de unidade, valores ausentes e zero, etapas com nomes iguais, formulários, ajuda, idiomas e telas de celular, tablet e computador.

O repositório público não recebe banco, registros reais, configurações privadas ou credenciais do painel em operação. O importador offline continua sendo o caminho para a migração dos dados no ambiente aprovado pela TI.

O padrão visual utiliza os recursos WEG já presentes no projeto. A homologação dos templates oficiais, do Keycloak/WBS e da infraestrutura real depende da TI da WEG.

Para levar o código atualizado do GitHub ao GitLab corporativo, na cópia que possui `github` apontando para o GitHub e `origin` para o GitLab, com a árvore de trabalho limpa:

```powershell
git switch main
git pull --ff-only github main
git push origin main
```

Esses comandos fazem atualização normal, sem sobrescrever histórico divergente. Após o envio, conferir a pipeline do GitLab e seus jobs `verify` e `package` antes da homologação.
