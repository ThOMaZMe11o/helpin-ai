# helpin.ai

Assistente de ajuda em uma janela flutuante, sempre acima das outras, que olha a sua tela
quando você faz uma pergunta e responde com o Gemini.

## Como rodar (Windows)

1. Instale o **Node.js 22 ou mais novo** (https://nodejs.org).
2. Abra um terminal na pasta do projeto e rode:
   ```
   npm install
   npm run dev
   ```
3. Na primeira vez a tela de configurações abre sozinha. Cole a **chave da API do Gemini**
   (crie em https://aistudio.google.com/apikey) e clique em Salvar.
4. Confirme no AI Studio qual modelo Flash está liberado no plano gratuito e, se precisar,
   troque o campo "Modelo do Gemini" (o padrão é `gemini-3.7-flash`).

Outros comandos: `npm run build` (compila), `npm start` (roda a versão compilada),
`npm run typecheck` (checa os tipos) e `npm run dist` (gera o instalador .exe em `dist/`).

## Landing page

A landing page usa React com Vite e fica em `web/`. Execute `npm run web:dev` na raiz para abrir a prévia local.
O comando `npm run web:build` gera o site estático em `web/dist/`.

### Instalador para distribuição

Configure no Electron Builder uma credencial Authenticode de um emissor confiável pelo Windows.
Execute esta sequência no Windows para gerar a versão assinada e preparar o download da landing page.

```powershell
npm run dist:release
npm run web:prepare-download
npm run web:build
```

`dist:release` exige assinatura. A preparação do download e o build do site validam a assinatura
do instalador antes de disponibilizá-lo. `npm run dist` continua disponível para testes locais.
O SmartScreen também considera a reputação do arquivo e do editor ao avaliar o download.

## Atalhos

| Atalho | O que faz |
|---|---|
| `Ctrl+Shift+Espaço` | Mostra e foca a janela; se já estiver em foco, esconde |
| `Ctrl+Alt+P` | Pausa / retoma o envio da tela |

Para trocar, edite `SHORTCUTS` em `src/shared/types.ts`.

## Como funciona

- **Tela só quando você pergunta:** ao enviar, o app captura o monitor onde a janela está,
  reduz para no máximo 1600 px de largura (JPEG) e manda junto com a pergunta.
  Com o ícone de tela pausado, só o texto vai.
- **Ditado por voz** começa desativado. Em Configurações, marque **Ativar ditado por voz** e salve.
  Clique no microfone ao lado da mensagem para gravar e clique novamente para transcrever.
  O áudio é enviado ao Gemini e a transcrição entra no rascunho para você revisar e enviar.
- **Janela fora do print:** a janela do helpin.ai é excluída da captura
  (`setContentProtection`). Efeito colateral: ela também não aparece em gravações e
  compartilhamentos de tela. Dá para desligar nas configurações.
- **Chave de API:** guardada criptografada pelo Windows (safeStorage, ligada ao seu usuário),
  nunca em texto puro. Se a criptografia não estiver disponível, a chave é recusada.
- **Histórico (só em memória, cada sessão começa do zero):**
  - prints nunca ficam no histórico, só o texto (com a marca de que havia print);
  - o histórico só cresce no fim, para o cache automático do Gemini funcionar;
  - quando o prompt passa de ~25 mil tokens (valor real informado pela API), as mensagens
    antigas viram um resumo e as últimas 6 continuam completas
    (`src/main/history.ts` e `src/main/chat.ts`);
  - o contexto fixo que você escreve nas configurações fica no início do prompt e não é resumido.
- **Limite do plano gratuito (erro 429):** tenta de novo 2 vezes com espera. Se continuar e
  houver uma chave do OpenRouter configurada, usa o provedor reserva e avisa no chat
  (nesse caso a tela vai para o OpenRouter).

## Privacidade

No plano gratuito da API do Gemini, o conteúdo enviado (incluindo prints) pode ser usado
pelo Google para melhorar seus produtos. Evite deixar senhas, tokens, `.env` ou código
sigiloso visíveis na tela ao perguntar, ou pause o envio da tela nesses momentos.

## Estrutura

```
src/main/       processo principal: janela, atalhos, captura, chave, IA
  chat.ts         orquestra pergunta, retry, reserva e compactação
  providers.ts    Gemini (streaming) e OpenRouter
  history.ts      histórico em texto e regras de compactação
  prompt.ts       instruções do assistente e pedido de resumo
src/preload/    ponte segura entre a interface e o processo principal
src/renderer/   interface em React (chat, barra de título, configurações)
src/shared/     tipos e constantes compartilhados
```
