# Changelog

Todas as mudanças relevantes do projeto.

## [3.14.0]
### Melhorado
- **Velocidade:** respostas em streaming (o texto aparece enquanto a IA escreve), pedido ~46% menor (regras condensadas, 2 exemplos, descrição limitada), tamanho de resposta limitado e pré-carregamento do modelo e do cache ao abrir o GLPI.
- O limite fixo de 120 s foi trocado por um limite para a IA começar (90 s) e outro de inatividade (45 s), o que elimina as reescritas que "não voltavam".
### Adicionado
- **⏹ Parar** no botão do editor, com contador de segundos durante a geração.

## [3.13.0]
### Adicionado
- **🧹 Limpar** por chamado e **🧹 Limpar todos** (com confirmação) para apagar rascunhos e textos finais do painel em lote.

## [3.12.0]
### Adicionado
- Botão **⏹ Parar geração** no painel em lote: interrompe a IA na hora, mantendo os textos já gerados.

## [3.11.0]
### Adicionado
- **⧉ Repetir último**: copia o último acompanhamento para o texto final, sem IA, para chamados repetitivos.

## [3.10.x]
### Adicionado
- Troca automática para um modelo menor quando o atual não cabe na memória (erro 500), com memória de 7 dias.
### Alterado
- `gemma3:4b` definido como modelo padrão. O instalador só usa outro modelo em computadores com menos de 8 GB de RAM.
- O instalador mostra a mensagem real de erro do Ollama e testa um modelo menor quando necessário.

## [3.9.0]
### Alterado
- Seção "Resultado" substituída por **Andamento/Pendências**. Nova regra: a IA não declara o chamado resolvido sem que o técnico diga.

## [3.8.0]
### Adicionado
- Seção **Chamados que você removeu**, com restauração. Removidos não voltam ao atualizar a fila.

## [3.7.0]
### Adicionado
- **Gerar** por linha e **Gerar todos (N)** só para os pendentes, com os selos "Texto gerado" e "Rascunho mudou".

## [3.6.0]
### Adicionado
- Seleção de quais chamados publicar (caixa por linha e "Publicar (todos)").

## [3.5.0]
### Adicionado
- **🔄 Atualizar fila**: sincroniza com o GLPI, com o selo "Novo na fila" e o tratamento de chamados que saíram da fila.

## [3.4.0]
### Adicionado
- Selo **✔ Já atualizado**, contador do dia e filtro para ocultar os já atualizados.

## [3.3.0]
### Adicionado
- **↪ Puxar último acompanhamento** para escrever acompanhamentos de continuidade.

## [3.2.0]
### Adicionado
- Escolha automática do modelo, atualização automática do script e instalador para Windows.

## [3.1.0]
### Adicionado
- Formato **Detalhado** com seções, contexto do chamado (título e descrição) e opção Detalhado/Curto.

## [3.0.0]
### Adicionado
- Painel **📋 Lote IA** para atualizar vários chamados de uma vez, sem usar a API do GLPI.

## [2.0.0]
### Alterado
- A IA passou a rodar localmente com o Ollama (gratuita e privada).

## [1.0.0]
### Adicionado
- Primeira versão: botão **✨ Melhorar texto** no editor de acompanhamento.
