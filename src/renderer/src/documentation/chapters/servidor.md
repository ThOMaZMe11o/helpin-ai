Esta seção é para quem mantém uma instalação própria do helpin.ai. Use um ambiente Supabase de teste para validar conta, recuperação de senha e cobranças antes da publicação.

### Banco de dados e autenticação

Com a CLI do Supabase instalada, execute os comandos na raiz do repositório. Use a referência do projeto correspondente à URL que está no `.env.local`. `supabase db push` aplica as migrações desse repositório ao banco remoto do projeto vinculado. [CLI e migrações do Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started)

```powershell
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase db push
```

No painel do Supabase, habilite a autenticação por e-mail. Em **Authentication → Emails**, configure o SMTP para enviar mensagens aos usuários e coloque o conteúdo de `supabase/templates/reset-password.html` no template **Reset password**. O template deve imprimir `{{ .Token }}` para que o usuário digite o código no app. Confirme que o e-mail chega e que o fluxo volta ao login após salvar a nova senha. [SMTP do Supabase](https://supabase.com/docs/guides/auth/auth-smtp)

### Cobrança pela AbacatePay

1. Crie os produtos Standard e Premium com ciclo mensal em BRL no painel da AbacatePay. Use os valores que aparecem no app e copie os IDs `prod_…`.
2. Em **Edge Functions → Secrets**, configure `ABACATEPAY_API_KEY`, `ABACATEPAY_STANDARD_PRODUCT_ID`, `ABACATEPAY_PREMIUM_PRODUCT_ID`, `ABACATEPAY_WEBHOOK_SECRET` e `ABACATEPAY_MODE`. Use `test` para simular cobranças ou `live` em produção. Use as credenciais do ambiente correspondente. [Segredos de Edge Functions](https://supabase.com/docs/guides/functions/secrets)
3. Publique as funções `billing` e `abacatepay-webhook` com os comandos abaixo.
4. Cadastre um webhook v2 da AbacatePay em `https://SEU_PROJECT_REF.supabase.co/functions/v1/abacatepay-webhook`, com o mesmo segredo do Supabase. Habilite `subscription.completed`, `subscription.renewed`, `subscription.plan_changed` e `subscription.cancelled`. [Webhooks da AbacatePay](https://docs.abacatepay.com/pages/notificacoes/webhooks)
5. Abra **Ver planos** no app e valide uma assinatura de teste. Confira pagamento, liberação do modelo, troca de plano e cancelamento.

```powershell
supabase functions deploy billing --use-api
supabase functions deploy abacatepay-webhook --use-api
```

### Atendimento e distribuição do app

As mensagens de suporte chegam à tabela `support_requests`. Para responder, use o **Table Editor** do Supabase, localize a solicitação e preencha `response`. O usuário vê a resposta ao atualizar o painel de suporte.

Para disponibilizar o instalador no site, configure uma credencial Authenticode no Electron Builder. Os comandos abaixo geram e verificam a versão assinada, preparam o arquivo de download e compilam o site. Publique o conteúdo de `web/dist/` no serviço que hospeda o site.

```powershell
npm.cmd run dist:release
npm.cmd run web:prepare-download
npm.cmd run web:build
```
