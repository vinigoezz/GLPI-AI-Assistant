# GLPI AI Assistant

**Assistente de IA para o Help Desk que transforma anotações rápidas em acompanhamentos completos e profissionais no GLPI, com a IA rodando localmente no computador do técnico.**

![Versão](https://img.shields.io/badge/vers%C3%A3o-3.14.0-5b2be0)
![GLPI](https://img.shields.io/badge/GLPI-10.x-0b6ec5)
![IA local](https://img.shields.io/badge/IA-Ollama%20%2B%20Gemma%203-222)
![Tampermonkey](https://img.shields.io/badge/userscript-Tampermonkey-00485b)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)

O técnico escreve só os fatos, do jeito que vier, por exemplo `recebi os adaptadores, falta instalar no note da usuária`. A ferramenta lê o contexto do chamado e devolve um acompanhamento padronizado, pronto para revisar e publicar. Funciona chamado por chamado ou em lote, para a fila inteira de uma vez.

---

## Sumário

- [Para que serve](#para-que-serve)
- [Problemas que resolve](#problemas-que-resolve)
- [Como ajuda no dia a dia](#como-ajuda-no-dia-a-dia)
- [Funcionalidades](#funcionalidades)
- [Como funciona](#como-funciona)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Como usar](#como-usar)
- [Configuração](#configuração)
- [Privacidade e segurança](#privacidade-e-segurança)
- [Solução de problemas](#solução-de-problemas)
- [Desenvolvimento](#desenvolvimento)
- [Roadmap](#roadmap)
- [Licença](#licença)

---

## Para que serve

No suporte técnico, **atualizar chamados** é uma parte obrigatória do trabalho, mas que consome tempo: cada atendimento precisa de um acompanhamento claro, com o que foi feito, em que pé está e o que falta. Com dezenas de chamados abertos, a tarefa vira horas de digitação por semana, e a qualidade dos registros varia de técnico para técnico.

O **GLPI AI Assistant** automatiza a escrita desses acompanhamentos:

- o técnico informa **os fatos** em poucas palavras;
- a IA **organiza, corrige e completa o texto** num formato padrão, usando o título e a descrição do chamado como contexto;
- o técnico **revisa e publica**, um chamado por vez ou vários de uma vez.

A IA roda no próprio computador, com o [Ollama](https://ollama.com) e o modelo **Gemma 3 (4B)**. Por isso não há custo por uso, não é preciso conta em serviço de IA e o conteúdo dos chamados não sai da máquina.

---

## Problemas que resolve

| Problema | Como o GLPI AI Assistant resolve |
| --- | --- |
| **Tempo gasto escrevendo acompanhamentos** todos os dias | O técnico escreve uma linha de rascunho e recebe o texto completo em segundos. O painel em lote atualiza a fila inteira de uma vez |
| **Registros curtos e vagos** ("resolvido", "aguardando") | Formato padrão com Solicitação, Ações realizadas, Andamento/Pendências e Próximos passos |
| **Falta de padrão** entre técnicos | Todos usam as mesmas regras e o mesmo formato, configurados num único script |
| **Texto técnico demais para o usuário final** | Opção de tom "Para o usuário": cordial, sem jargão, dizendo claramente o que se espera dele |
| **Perder o fio da meada** em chamados longos | "Puxar último acompanhamento" dá continuidade ao registro anterior, sem repetir tudo |
| **Chamados repetitivos** (mesmo status todo dia) | "Repetir último" republica o acompanhamento anterior, sem IA, em um clique |
| **Saber o que já foi atualizado hoje** | Selos "✔ Já atualizado", contador do dia e filtro para ver só os pendentes |
| **Preocupação com dados sensíveis** ao usar IA | A IA roda localmente: nenhum texto de chamado é enviado para serviços externos |
| **Custo de ferramentas de IA** | Gratuito: Ollama e Gemma são livres para uso |

---

## Como ajuda no dia a dia

### Antes e depois

**O que o técnico digita:**

```text
recebi os adaptadores de rede, falta instalar no note da usuaria, vou agendar com ela
```

**O que vai para o GLPI (tom técnico, formato detalhado):**

> **Solicitação:** desconexões frequentes do e-mail, com impacto em ligações e compromissos da agenda.
>
> **Ações realizadas:**
> - Recebidos os adaptadores de rede para o equipamento da usuária.
>
> **Andamento/Pendências:** pendente a instalação dos adaptadores de rede no notebook da usuária.
>
> **Próximos passos:** agendar com a usuária a instalação dos adaptadores.

### Uma rotina típica

1. **Durante o dia**, o técnico usa o botão **✨ Melhorar texto** dentro do chamado que está atendendo.
2. **No fim do turno**, abre o painel **📋 Lote IA**, que já traz a fila de chamados abertos atribuídos a ele.
3. Escreve uma linha em cada chamado que avançou, usa **⧉ repetir último** nos que não mudaram e clica em **✨ Gerar todos**.
4. Revisa os textos na própria tabela, desmarca o que não quer enviar e clica em **📤 Publicar selecionados**.
5. O painel mostra o que já foi atualizado no dia. O que ficou para trás aparece como pendente.

O que antes levava de 30 a 60 minutos de digitação passa a levar poucos minutos de revisão, com registros mais completos e padronizados.

---

## Funcionalidades

### No chamado
- **✨ Melhorar texto**: reescreve o rascunho do editor de Acompanhamento, Tarefa ou Solução (atalho **Ctrl+Shift+M**). O texto aparece enquanto a IA escreve, com contador de segundos; clicar de novo (**⏹ Parar**) interrompe e mantém o rascunho.
- **↪ Puxar último acompanhamento**: cola o registro anterior (`Anterior: … / Novo: …`) para a IA escrever um acompanhamento de continuidade.
- **↩ Desfazer / Ctrl+Z**: volta ao rascunho original.
- **Tom** (técnico ou para o usuário) e **tamanho** (detalhado ou curto), com a escolha salva.

### Painel em lote (📋 Lote IA)
- **Fila automática**: chamados abertos atribuídos ao técnico, com **🔄 Atualizar fila** (novos entram no topo; resolvidos saem).
- **Gerar um a um ou todos**: **✨ Gerar** por linha ou **✨ Gerar todos (N)**, que só processa os pendentes.
- **⏹ Parar geração**: interrompe na hora, sem perder o que já foi gerado.
- **🧹 Limpar**: apaga o rascunho e o texto final de um chamado, ou de todos com **🧹 Limpar todos** (com confirmação). Os chamados continuam na lista.
- **⧉ Repetir último**: publica o último acompanhamento de novo, sem IA, para chamados repetitivos.
- **Seleção de publicação**: caixa **Publicar** por chamado e **Publicar (todos)**, com confirmação antes de enviar.
- **Selos de controle**: 🆕 Novo na fila · ✨ Texto gerado · ⚠ Rascunho mudou · ✔ Já atualizado hoje · ⚠ Saiu da sua fila.
- **Chamados que você removeu**: seção própria, ignorada ao gerar e publicar, com **↩ Restaurar**.
- **Rascunhos persistentes**: nada se perde ao fechar o painel ou a página.

### Desempenho e robustez
- **Streaming:** o texto aparece palavra por palavra, sem esperar a resposta inteira.
- **Pré-carregamento:** ao abrir o GLPI, o modelo é carregado em segundo plano e as regras e exemplos ficam no cache da IA; cada clique processa só a parte que muda.
- **Pedido enxuto:** cerca de 1.000 tokens por pedido, com descrição e histórico limitados e tamanho de resposta controlado.
- **Limite inteligente de tempo:** só cancela se a IA demorar a começar ou parar de escrever no meio, nunca por um tempo total fixo.
- Confere se cada acompanhamento entrou de fato no chamado depois de publicar.
- Escolhe automaticamente o modelo instalado e passa para um menor se o atual não couber na memória.
- Não usa a API do GLPI: trabalha com a sessão e as permissões do próprio técnico.

---

## Como funciona

```mermaid
flowchart LR
    T[Técnico] -->|rascunho| S[Userscript<br/>Tampermonkey]
    G[(GLPI<br/>sessão do técnico)] -->|título, descrição,<br/>último acompanhamento| S
    S -->|prompt + contexto| O[Ollama<br/>localhost:11434]
    O -->|texto gerado| S
    S -->|revisão do técnico| T
    S -->|publica o acompanhamento<br/>formulário padrão do GLPI| G
```

1. O **userscript** roda dentro das páginas do GLPI, no navegador do técnico, e adiciona os botões e o painel.
2. Ele lê o **contexto do chamado** (título, descrição e, se pedido, o último acompanhamento) usando a sessão já logada.
3. Envia o rascunho e o contexto ao **Ollama**, que roda o modelo de IA no próprio computador (`localhost`).
4. O texto volta para o editor ou para o painel, onde o técnico **revisa**.
5. Ao publicar, o script usa o **mesmo formulário de acompanhamento do GLPI**, com token CSRF novo a cada envio, e confirma que o texto entrou na timeline.

As regras de escrita (não inventar fatos, não declarar o chamado resolvido sem que o técnico diga, formato das seções) e os exemplos que orientam o modelo ficam no próprio script, em `SYSTEM_PROMPT`, `TAMANHOS` e `EXEMPLOS`.

---

## Requisitos

| Item | Mínimo | Recomendado |
| --- | --- | --- |
| Sistema operacional | Windows 10 | Windows 11 |
| Navegador | Chrome ou Edge atualizado | Chrome |
| Extensão | [Tampermonkey](https://www.tampermonkey.net/) | — |
| Memória RAM | 8 GB | 16 GB |
| Disco livre | 6 GB | 10 GB |
| Placa de vídeo | Não obrigatória | Qualquer dedicada (respostas mais rápidas) |
| GLPI | 10.x | 10.x |
| Permissão de administrador | Não é necessária | — |

> O script foi construído e testado com base na estrutura de páginas do **GLPI 10**. Outras versões podem exigir ajustes na detecção dos formulários.

---

## Instalação

### Opção A: instalador automático (Windows)

1. Baixe a pasta [`installer/`](installer/) (ou o repositório inteiro em **Code → Download ZIP**).
2. Dê dois cliques em **`INSTALAR.bat`**. Se o Windows exibir "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
3. Informe o **endereço do seu GLPI** quando for pedido (ex.: `https://glpi.suaempresa.com.br`).
4. Aguarde as etapas: o instalador confere a memória, instala o Ollama, libera o GLPI (`OLLAMA_ORIGINS`), reinicia o Ollama, baixa o modelo `gemma3:4b` e faz um teste.
5. No fim, instale o **Tampermonkey**, ative **Permitir scripts de usuário** em `chrome://extensions` → Tampermonkey → Detalhes e clique em **Instalar** na página do script que abrir.
6. [Configure o endereço do GLPI no Tampermonkey](#configurar-o-endereço-do-glpi).

### Opção B: instalação manual

```powershell
# 1. Instale o Ollama: https://ollama.com/download

# 2. Baixe e teste o modelo de IA
ollama pull gemma3:4b
ollama run gemma3:4b "Responda apenas OK"

# 3. Libere o seu GLPI no Ollama (troque pelo seu endereço, sem barra no final)
setx OLLAMA_ORIGINS "https://glpi.suaempresa.com.br"

# 4. Feche o Ollama (ícone perto do relógio → Quit Ollama) e abra de novo

# 5. Teste a liberação: a primeira linha deve ser "HTTP/1.1 204 No Content"
curl.exe -i -X OPTIONS http://localhost:11434/api/chat -H "Origin: https://glpi.suaempresa.com.br" -H "Access-Control-Request-Method: POST"
```

Depois, instale o [Tampermonkey](https://www.tampermonkey.net/), ative **Permitir scripts de usuário** e abra o link do script para instalar:

**https://raw.githubusercontent.com/vinigoezz/GLPI-AI-Assistant/main/src/glpi-ai-assistant.user.js**

### Configurar o endereço do GLPI

O script vem configurado para `https://glpi.suaempresa.com.br/*`. Para usar no seu GLPI **sem perder a configuração nas atualizações automáticas**:

1. Tampermonkey → **Painel de opções** → clique no script **GLPI AI Assistant**.
2. Abra a aba **Configurações**.
3. Em **Correspondências do usuário** (*User matches*), adicione o endereço do seu GLPI seguido de `/*`, por exemplo `https://glpi.minhaempresa.com.br/*`.
4. Salve e recarregue o GLPI. Devem aparecer o botão **📋 Lote IA** no canto inferior direito e o **✨ Melhorar texto** acima do editor de acompanhamento.

---

## Como usar

### Em um chamado
1. Abra o chamado e clique em **Acompanhamento** (também funciona em Tarefa e Solução).
2. Escreva o rascunho com os fatos.
3. Escolha o tom e o tamanho e clique em **✨ Melhorar texto**.
4. Revise e clique em **Adicionar**.

Para continuar de onde parou, clique em **↪ Puxar último acompanhamento**, escreva a novidade depois de `Novo:` e clique em Melhorar texto.

### Vários chamados (📋 Lote IA)
1. Clique em **📋 Lote IA**. A fila carrega sozinha; use **🔄 Atualizar fila** para buscar mudanças.
2. Escreva o rascunho só nos chamados que avançaram. Use **↪ último** para dar continuidade ou **⧉ repetir último** para republicar o anterior sem IA.
3. Clique em **✨ Gerar todos (N)** ou em **✨ Gerar** em uma linha. **⏹ Parar geração** interrompe a qualquer momento.
4. Revise e edite os textos na tabela. Desmarque **Publicar** no que não quiser enviar. Para recomeçar, use **🧹 Limpar** na linha ou **🧹 Limpar todos**.
5. Clique em **📤 Publicar selecionados (N)** e confirme.

### Opções de texto

| Opção | Resultado |
| --- | --- |
| **Tom técnico** | Registro interno, voz impessoal ("Realizado...", "Verificado...") |
| **Para o usuário** | Mensagem cordial e sem jargão, falando com o solicitante |
| **Detalhado** | 6 a 12 linhas: Solicitação, Ações realizadas, Andamento/Pendências, Próximos passos |
| **Curto** | 2 a 5 frases |

### Boas práticas
- **Sempre revise antes de publicar.** Quem assina o acompanhamento é o técnico.
- Escreva rascunhos **específicos**: equipamento, sistema, código de erro e o que está pendente.
- Só diga que resolveu quando resolveu: a IA não declara um chamado como resolvido por conta própria.

---

## Configuração

As opções ficam no bloco `CONFIG`, no início de [`src/glpi-ai-assistant.user.js`](src/glpi-ai-assistant.user.js):

| Opção | Padrão | Descrição |
| --- | --- | --- |
| `ollamaUrl` | `http://localhost:11434` | Endereço do Ollama |
| `modelo` | `auto` | `auto` usa o `gemma3:4b` (ou o melhor instalado); ou fixe um nome, ex.: `'gemma3:4b'` |
| `tomPadrao` | `tecnico` | `tecnico` ou `usuario` |
| `tamanhoPadrao` | `detalhado` | `detalhado` ou `curto` |
| `usarDescricao` | `true` | Envia título e descrição do chamado como contexto |
| `somenteTimeline` | `true` | Botão só nos editores de acompanhamento, tarefa e solução |
| `timeoutMs` | `90000` | Tempo máximo para a IA **começar** a responder (ms) |
| `inatividadeMs` | `45000` | Depois que começou, cancela só se a IA ficar este tempo sem escrever (ms) |
| `manterCarregado` | `60m` | Tempo que o modelo fica na memória após o uso |
| `preaquecer` | `true` | Carrega o modelo em segundo plano ao abrir o GLPI |
| `painelLote` | `true` | Mostra o botão 📋 Lote IA |
| `privadoPadraoLote` | `false` | Acompanhamentos do lote nascem privados |

**Modelos suportados**

| Modelo | Download | Uso |
| --- | --- | --- |
| `gemma3:4b` | 3,3 GB | **Padrão.** Computadores com 8 GB de RAM ou mais |
| `gemma3:1b` | 0,8 GB | Computadores com menos de 8 GB de RAM (texto mais simples) |
| `gemma3:12b` | 8,1 GB | Só com 32 GB de RAM ou mais |

Para adaptar o estilo à sua equipe, troque os pares de `EXEMPLOS` por acompanhamentos reais bem escritos. É o ajuste que mais melhora o resultado.

---

## Privacidade e segurança

- **Processamento local:** o conteúdo dos chamados vai apenas para o Ollama em `localhost`. Nada é enviado para serviços externos de IA.
- **Sem credenciais extras:** o script usa a sessão do técnico no GLPI, com as mesmas permissões que ele já tem. Não usa a API nem tokens.
- **Acesso restrito ao Ollama:** o Ollama só aceita pedidos das origens listadas em `OLLAMA_ORIGINS`.
- **Nada é publicado sem confirmação:** a publicação em lote exige um segundo clique de confirmação.
- **Dados do navegador:** rascunhos e preferências ficam no `localStorage` do próprio navegador.

> Antes de usar em ambiente corporativo, alinhe com a TI o uso de extensões de navegador e da IA local.

---

## Solução de problemas

| Sintoma | Solução |
| --- | --- |
| Nenhum botão aparece | Ative **Permitir scripts de usuário** no Tampermonkey e confira as **Correspondências do usuário** |
| "Não consegui falar com o Ollama" | Abra `http://localhost:11434`; deve aparecer `Ollama is running`. Se não, abra o Ollama pelo menu Iniciar |
| "O Ollama recusou o GLPI" | Configure `OLLAMA_ORIGINS` com o endereço do GLPI e reinicie o Ollama |
| Erro 500 / falta de memória | Use o `gemma3:4b`: `ollama rm gemma3:12b` e feche programas pesados |
| Demora para reescrever | Veja a velocidade real com `ollama run gemma3:4b --verbose "teste"` (linha *eval rate*). Abaixo de ~5 tokens/s, feche programas pesados ou use o `gemma3:1b` |
| "A IA demorou mais de 90 s para começar" | O modelo estava sendo carregado ou o PC está sem memória livre; tente de novo em seguida |
| Navegador pergunta sobre "rede local" | Clique em **Permitir** (é o GLPI acessando a IA do seu computador) |

Diagnóstico avançado:

```powershell
ollama list                                                   # modelos instalados
ollama ps                                                     # modelo carregado e uso de CPU/GPU
Get-Content "$env:LOCALAPPDATA\Ollama\server.log" -Tail 40     # registro de erros do Ollama
```

No navegador, aperte **F12 → Console** e filtre por `GLPI IA` para ver o que o script está fazendo.

---

## Desenvolvimento

### Estrutura do repositório

```text
GLPI-AI-Assistant/
├── src/
│   └── glpi-ai-assistant.user.js   # userscript (botão, painel, regras de escrita, integração com Ollama)
├── installer/
│   ├── INSTALAR.bat                # atalho de duplo clique
│   └── instalar-ia-glpi.ps1        # instalador: Ollama, modelo, OLLAMA_ORIGINS e testes
├── tests/
│   ├── run-all.js                  # executa todas as suítes
│   └── *.test.js                   # testes com jsdom simulando o GLPI 10 e o Ollama
├── CHANGELOG.md
├── LICENSE
└── package.json
```

### Testes

Os testes simulam as páginas do GLPI 10 (timeline, abas via AJAX, formulário de acompanhamento com token CSRF de uso único) e as respostas do Ollama, usando [jsdom](https://github.com/jsdom/jsdom).

```bash
npm install
npm test
```

### Tecnologias
- **JavaScript** (userscript, sem dependências em tempo de execução)
- **Tampermonkey** para injetar o script nas páginas do GLPI
- **Ollama** + **Gemma 3** para a IA local
- **PowerShell** para o instalador
- **jsdom** para os testes automatizados

---

## Roadmap

- [ ] Servidor de IA central para a equipe (dispensa o Ollama em cada computador)
- [ ] Extensão própria do Chrome, distribuível por política da empresa
- [ ] Suporte validado ao GLPI 11
- [ ] Modelos de texto por categoria de chamado

---

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE).

Desenvolvido por [vinigoezz](https://github.com/vinigoezz).
