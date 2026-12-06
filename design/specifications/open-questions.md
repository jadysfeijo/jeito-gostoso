# Pendências técnicas e decisões em aberto

Cada item abaixo aparece no protótipo como etiqueta roxa “Pendência técnica”. **Não implementar uma suposição para fechar estes pontos.** O coordenador deve abrir uma tarefa de alinhamento com o backend ou com o responsável de produto.

| ID | Tema | Onde aparece | O que o design assume hoje | Precisa de |
|---|---|---|---|---|
| OQ-01 | API de listagem de funcionários (campos, ordenação, filtros, paginação) | A03 | Lista com nome, status, papéis e PIN; filtros no cliente; 8 por página | Endpoint e contrato |
| OQ-02 | Edição do nome do funcionário | A04 | Botão “Editar nome” desabilitado | Endpoint |
| OQ-03 | Outros campos de cadastro do funcionário | A04 | Só nome | Definição de produto |
| OQ-04 | Status inicial do funcionário criado | A04 | Nasce **Ativo** | Confirmação no backend |
| OQ-05 | Funções de cada papel; papéis cumulativos ou exclusivos | A05 | Cumulativos, sem hierarquia (um interruptor por papel) | Regra de negócio |
| OQ-06 | Política do PIN: tamanho, tentativas, bloqueio, redefinição | A06, T03 | De 4 a 6 dígitos numéricos; sem bloqueio desenhado | Contrato do backend |
| OQ-07 | API de listagem e detalhe de terminais | A07, A08 | Nome, status e identificação resumida | Endpoint |
| OQ-08 | Status “Aguardando ativação” do terminal | A07, A08, A02 | Existe entre “criado” e “ativo” | Confirmação no backend |
| OQ-09 | Formato, validade e reemissão do código de ativação | A08, T01 | 64 caracteres hexadecimais, exibidos uma única vez, sem reemissão (se o código se perder, é preciso revogar e recadastrar) | Contrato HTTP |
| OQ-10 | Endereço do app do terminal | A08 | Texto genérico “Jeito Gostoso Terminal” | URL definitiva |
| OQ-11 | Edição de nome e datas de uso de terminal | A08 | Não exibidos | Decisão de produto |
| OQ-12 | Identidade visual: marca do restaurante ou do software | todas | Identidade própria; troca só por tokens e SVG | Decisão de produto |
| OQ-13 | Recuperação de senha no login | A01 | Fora do escopo até o fluxo existir | Decisão de produto |

## Propostas fora do escopo do briefing (aguardando aprovação)

| ID | Proposta | Motivo |
|---|---|---|
| PR-01 | QR code com o código de ativação, lido pela câmera do terminal | Digitar 64 caracteres num tablet de cozinha é lento e sujeito a erro |
