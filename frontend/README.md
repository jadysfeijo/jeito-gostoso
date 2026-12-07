# Frontend Angular

Use Node.js 22. No diretório `frontend/`, execute `npm install` para instalar as dependências.

| Comando | Uso |
|---|---|
| `npm start` | Rodar a base Angular com as rotas do handoff |
| `npm run start:fixture` | Rodar o piloto local com registros fictícios |
| `npm run build` | Compilar a aplicação padrão |
| `npm run build:fixture` | Compilar a configuração de fixture |
| `npm run typecheck` | Checar TypeScript nas duas configurações |
| `npm test` | Verificar bootstrap, tokens e isolamento da configuração |

O build padrão apresenta a estrutura de navegação. A autenticação, a integração com o backend e as operações das telas ficam para as próximas tarefas. Em fixture, acesse `/login` e selecione **Acessar painel**. Os atalhos mantêm os filtros na URL e as listas permitem abrir detalhes em memória. A configuração Angular substitui a entrada de roteamento no build e carrega a página de fixtures somente nessa configuração. Os registros de leitura vêm de `design/specifications/fixtures.json` e o piloto roda sem chamadas a APIs ou armazenamento persistente.

Os tokens CSS e as fontes OFL vêm de `design/prototypes/`, conforme o handoff. Os estilos de componentes usam essas variáveis. As primitivas em `src/app/ui.ts` oferecem botão nativo (`button[jg-button]`), card com slots, badge, campo ou select nativo (`jg-field` com `options`) e caixa de seleção ou interruptor (`jg-checkbox` com `kind="switch"`).

## Verificação do piloto

1. No modo fixture, abra `/admin` e siga os dois atalhos. Confira os filtros na URL após recarregar a página e abra um detalhe de cada lista.
2. Em largura mobile, abra o menu, feche com Esc e confira se o foco volta ao botão. Abra novamente e navegue para outra seção.
3. Compare `dist/jeito-gostoso/browser` e `dist/jeito-gostoso-fixture/browser`. O nome fictício “Câmara fria” deve aparecer apenas nos arquivos do build fixture.
