# helpin.ai

Assistente de ajuda em uma janela flutuante, sempre acima das outras, que olha a sua tela
quando você faz uma pergunta e responde com o Gemini.

## Como rodar (Windows)

1. Instale uma versão LTS do **Node.js** a partir da versão 22.12 (https://nodejs.org).
2. Copie `.env.example` para `.env.local` e preencha a URL e a chave publicável (`sb_publishable_`)
   do projeto Supabase. Obtenha os valores pelo botão **Connect** no painel do Supabase.
3. Abra um terminal na pasta do projeto e rode:
   ```
   npm install
   npm run dev
   ```
4. Entre com seu e-mail e senha ou use **Criar conta**. Se o Supabase exigir confirmação,
   abra o link recebido por e-mail e volte ao aplicativo para entrar.
5. Na primeira vez a tela de configurações abre sozinha. Cole a **chave da API do Gemini**
   (crie em https://aistudio.google.com/apikey) e clique em Salvar.
6. Selecione o **Modelo do Gemini** entre as opções liberadas no plano da sua conta. A escolha é
   salva na hora e vale para a próxima mensagem. A chave precisa ter acesso ao modelo na API do Gemini.

Outros comandos: `npm run build` (compila), `npm start` (roda a versão compilada),
`npm run typecheck` (checa os tipos) e `npm run dist` (gera o instalador .exe em `dist/`).

## Autenticação desktop

O aplicativo restaura a sessão ao reabrir por até sete dias após o último login. A credencial de
renovação fica criptografada pelo sistema neste computador. Use **Configurações → Conta → Sair**
para encerrar a sessão imediatamente.
Configurações e chaves do Gemini ficam neste computador, separadas por conta. A primeira conta usada no
perfil do Windows recebe as configurações e chaves da instalação anterior.

No Supabase, mantenha o provedor de e-mail habilitado. Para cadastro público com confirmação,
configure o endereço de retorno do projeto e um serviço SMTP. O envio padrão do Supabase é limitado
a endereços da equipe do projeto. [Configuração de redirecionamento](https://supabase.com/docs/guides/auth/redirect-urls) · [Configuração de SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

Para habilitar **Esqueci minha senha**, cole o [modelo de recuperação](supabase/templates/reset-password.html)
em **Authentication → Email → Reset password** no painel do Supabase. Use o assunto **Redefina sua senha
do helpin.ai**. O aplicativo verifica o código `{{ .Token }}` recebido por e-mail antes de permitir a troca.

O cartão **Conta** mostra o nome de exibição e o plano da conta. Contas sem `app_metadata.plan`
começam no Free. **Ver planos** abre a tela de assinaturas dentro do app.

## Assinaturas com AbacatePay

O app oferece **Free**, **Standard por R$ 49/mês** e **Premium por R$ 99/mês**. O checkout de assinatura
por cartão da AbacatePay abre em uma janela de pagamento do app. A conta recebe o plano depois da
confirmação do primeiro pagamento. Trocas entre planos pagos são aplicadas na próxima cobrança.
Em **Ver planos → Cancelar assinatura**, o cliente interrompe a renovação e mantém o acesso até o
fim do período pago.
No Modo Teste, a conta volta ao Free assim que o cancelamento é confirmado.

1. No painel da AbacatePay, em **Sua Loja → Produtos**, crie os produtos **Standard** e **Premium** com
   ciclo **Mensal**, valores de **R$ 49,00** e **R$ 99,00**, moeda BRL e sem período de teste. Copie os IDs
   `prod_...`. Crie a chave da API v2 com permissões de leitura de produtos e de leitura, criação,
   alteração e exclusão de checkouts/assinaturas. [Documentação de assinaturas](https://docs.abacatepay.com/pages/cobrar/assinaturas)
2. No Supabase, salve estas variáveis em **Edge Functions → Secrets**. Use um projeto Supabase separado
   para o modo de teste da AbacatePay.

   | Nome | Valor |
   | --- | --- |
   | `ABACATEPAY_API_KEY` | Chave v2 da AbacatePay para o ambiente escolhido |
   | `ABACATEPAY_STANDARD_PRODUCT_ID` | ID do produto mensal Standard |
   | `ABACATEPAY_PREMIUM_PRODUCT_ID` | ID do produto mensal Premium |
   | `ABACATEPAY_WEBHOOK_SECRET` | Segredo aleatório de pelo menos 32 caracteres, igual ao cadastrado no webhook |
   | `ABACATEPAY_MODE` | `test` no Modo Teste ou `live` em produção |

3. Autentique a CLI e publique a migração e as funções no mesmo projeto Supabase usado pelo app.

   ```powershell
   supabase login
   supabase link --project-ref SEU_PROJECT_REF
   supabase db push
   supabase functions deploy billing --use-api
   supabase functions deploy abacatepay-webhook --use-api
   ```

4. No painel da AbacatePay, em **Integração → Webhooks**, crie um webhook **v2** para
   `https://SEU_PROJECT_REF.supabase.co/functions/v1/abacatepay-webhook`. Use o mesmo secret do passo 2.
   Assine `subscription.completed`, `subscription.renewed`, `subscription.plan_changed` e
   `subscription.cancelled`. [Configuração de webhooks](https://docs.abacatepay.com/pages/notificacoes/webhooks)
5. Abra **Configurações → Conta → Ver planos** e faça uma assinatura no Modo Teste com um cartão de
   teste da AbacatePay. Volte ao app para confirmar a atualização do plano e a liberação dos modelos.
   [Como testar assinaturas](https://docs.abacatepay.com/pages/cobrar/assinaturas#testar-no-modo-teste)

## Suporte no app

Clique no ícone **Suporte** para abrir a documentação antes ou depois do login.
A mesma documentação fica em `/documentacao/` no site, com manuais de instalação e dúvidas pesquisáveis.

Em **Falar com o suporte**, usuários conectados podem enviar dúvidas e consultar respostas.
As solicitações ficam na tabela `support_requests` do Supabase. Para responder, abra a tabela no
**Table Editor**, localize a
solicitação e preencha o campo `response`. A resposta aparece quando o usuário atualiza o painel.

## Landing page

A landing page usa React com Vite e fica em `web/`. Execute `npm run web:dev` na raiz para abrir a prévia local.
O comando `npm run web:build` gera o site estático em `web/dist/`.
Os botões de download do site abrem a listagem do helpin.ai na Microsoft Store.

### Instalador para distribuição

Configure no Electron Builder uma credencial Authenticode de um emissor confiável pelo Windows.
Execute esta sequência no Windows para gerar a versão assinada e preparar um instalador para distribuição direta.

```powershell
npm run dist:release
npm run web:prepare-download
npm run web:build
```

`dist:release` exige assinatura. A preparação do download e o build do site validam a assinatura
do instalador antes de disponibilizá-lo. `npm run dist` continua disponível para testes locais.
O SmartScreen também considera a reputação do arquivo e do editor ao avaliar o download.

### Microsoft Store

No [Partner Center](https://partner.microsoft.com/dashboard), reserve o nome em **Apps and games → New product → MSIX or PWA app**. Abra **Product management → Product identity** e copie os valores do produto para a sessão do PowerShell.

| Variável de ambiente | Campo no Partner Center |
|---|---|
| `HELPIN_STORE_IDENTITY_NAME` | `Package/Identity/Name` |
| `HELPIN_STORE_PUBLISHER` | `Package/Identity/Publisher` |
| `HELPIN_STORE_PUBLISHER_DISPLAY_NAME` | `Package/Properties/PublisherDisplayName` |

```powershell
$env:HELPIN_STORE_IDENTITY_NAME = '<Package/Identity/Name>'
$env:HELPIN_STORE_PUBLISHER = '<Package/Identity/Publisher>'
$env:HELPIN_STORE_PUBLISHER_DISPLAY_NAME = '<Package/Properties/PublisherDisplayName>'
npm.cmd run dist:store
```

O pacote Windows x64 fica em `dist/store/`. Envie o arquivo `.appx` na seção **Packages** da submissão. A Microsoft assina o pacote após a aprovação. A configuração do Supabase precisa estar presente no ambiente de build para que o login funcione na versão publicada.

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
- **Limite da API Gemini (erro 429):** se o OpenRouter estiver configurado, o app avisa no chat e
  usa o provedor reserva, inclusive para a captura anexada. Caso contrário, tenta o Gemini mais uma vez.
- **Gemini 3.8 Flash indisponível:** se houver erro 503 ou o primeiro trecho demorar mais de 15 segundos,
  o app tenta uma vez com o Gemini 3.5 Flash-Lite, usando a mesma chave e a captura da pergunta.
  A preferência de modelo continua valendo para as próximas perguntas.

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
