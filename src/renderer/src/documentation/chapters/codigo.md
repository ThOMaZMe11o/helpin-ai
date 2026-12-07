Use o código-fonte para desenvolver, testar ou rodar o projeto antes de ter acesso a um instalador. Os comandos abaixo são para o PowerShell no Windows.

### 1. Preparar o ambiente

Instale **Git** e uma versão LTS do **Node.js** a partir da versão 22.12, com npm. Abra um novo PowerShell após a instalação e confira as versões. [Git para Windows](https://git-scm.com/install/windows) · [Download do Node.js](https://nodejs.org/en/download)

```powershell
git --version
node --version
npm.cmd --version
```

### 2. Baixar o código e instalar as dependências

Se o GitHub solicitar autenticação, entre com uma conta que tenha acesso ao repositório. Se já tiver uma cópia local do projeto, abra a pasta que contém o `package.json`.

```powershell
git clone https://github.com/ThOMaZMe11o/help-ai.git
Set-Location help-ai
npm.cmd ci
```

### 3. Configurar o Supabase do app

Na primeira configuração, copie o arquivo de exemplo. Se já existir um `.env.local`, abra-o para conferir os valores.

```powershell
Copy-Item .env.example .env.local
```

No painel do seu projeto Supabase, use **Connect** para obter a URL do projeto e a chave publicável. Substitua os exemplos em `.env.local`. Mantenha chaves privadas, credenciais SMTP e segredos de pagamento no servidor.

```dotenv
MAIN_VITE_SUPABASE_URL=https://SEU_PROJETO.supabase.co
MAIN_VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Para um projeto Supabase novo, siga também a seção **Configuração do servidor**. Depois de alterar o `.env.local`, encerre e reinicie o processo de desenvolvimento.

### 4. Abrir o app ou o site

O comando do app abre uma janela do Electron. Faça o login na janela e configure sua chave Gemini no primeiro acesso.

```powershell
npm.cmd run dev
```

Para abrir o site localmente, rode o comando abaixo em outro terminal, na raiz do projeto. Abra a URL que o Vite exibir e acesse **Documentação** no menu.

```powershell
npm.cmd run web:dev
```

### Gerar e conferir os builds

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run web:build
```

O build do app fica em `out/` e pode ser aberto com `npm.cmd start`. O site estático fica em `web/dist/` e inclui a página `documentacao/index.html`. Para gerar um instalador de teste no Windows, execute `npm.cmd run dist`.
