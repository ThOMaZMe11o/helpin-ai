import installer from './chapters/instalador.md?raw'
import source from './chapters/codigo.md?raw'
import gettingStarted from './chapters/primeiro-acesso.md?raw'
import usage from './chapters/uso.md?raw'
import account from './chapters/conta.md?raw'
import plans from './chapters/planos.md?raw'
import privacy from './chapters/privacidade.md?raw'
import support from './chapters/suporte.md?raw'
import server from './chapters/servidor.md?raw'

export const faqId = 'duvidas-frequentes'
export const overviewId = 'visao-geral'
export const supportId = 'suporte'

type Chapter = { id: string; title: string; text?: string }
export const chapterGroups: { label: string; chapters: Chapter[] }[] = [
  {
    label: 'Instalação e uso',
    chapters: [
      { id: 'instalacao-pelo-site', title: 'Instalação pelo site', text: installer },
      { id: 'instalacao-pelo-codigo', title: 'Instalação pelo código', text: source },
      { id: 'primeiro-acesso', title: 'Primeiro acesso', text: gettingStarted },
      { id: 'usar-o-assistente', title: 'Como usar o assistente', text: usage }
    ]
  },
  {
    label: 'Conta e planos',
    chapters: [
      { id: 'conta-e-senha', title: 'Conta e recuperação de senha', text: account },
      { id: 'planos-e-cobranca', title: 'Planos e cobrança', text: plans },
      { id: 'privacidade-e-dados', title: 'Privacidade e dados', text: privacy }
    ]
  },
  {
    label: 'Ajuda e administração',
    chapters: [
      { id: faqId, title: 'Dúvidas frequentes' },
      { id: supportId, title: 'Falar com o suporte', text: support },
      { id: 'configuracao-do-servidor', title: 'Configuração do servidor', text: server }
    ]
  }
]

export const chapters = chapterGroups.flatMap((group) => group.chapters)
export const questionId = (index: number) => `${faqId}-${index + 1}`

export const questions = [
  [
    'Em qual sistema posso instalar o helpin.ai?',
    'O instalador desta versão é para Windows de 64 bits. O guia de instalação pelo código também usa o Windows e o PowerShell.'
  ],
  [
    'O botão Baixar está indisponível. Como começo?',
    'Se o site indicar que o instalador assinado está em preparação, siga o guia de instalação pelo código com acesso ao repositório ou aguarde a publicação do instalador.'
  ],
  [
    'Preciso de uma chave do Gemini no plano Free?',
    'Sim. Crie uma chave no Google AI Studio e salve em **Configurações → Chave da API do Gemini**. A chave também é necessária no Standard e no Premium.'
  ],
  [
    'O app diz que o Supabase ainda precisa ser configurado. O que faço?',
    'Se você executa pelo código, confira as duas variáveis `MAIN_VITE_SUPABASE_…` em `.env.local` e reinicie o processo. Se estiver usando o instalador do site, informe a mensagem ao responsável pela instalação.'
  ],
  [
    'Por que preciso entrar de novo depois de fechar o app?',
    'A sessão fica disponível neste computador por até sete dias desde o login. Você também precisa entrar de novo se usar **Sair**, se a sessão expirar ou se trocar de computador.'
  ],
  [
    'Meu código de recuperação não chegou. Como resolvo?',
    'Confira o e-mail digitado e procure a mensagem no spam ou lixo eletrônico. Solicite um novo código após aguardar um pouco e use a mensagem mais recente. Se você mantém o projeto, confira o template **Reset password**, as credenciais SMTP e o evento de recuperação em **Logs → Auth** no Supabase.'
  ],
  [
    'O e-mail de recuperação mostra um link. Onde está o código?',
    'Para digitar o código no app, o template **Reset password** do Supabase precisa incluir `{{ .Token }}`. Informe isso ao responsável pelo app ou siga o guia de servidor se você mantém o projeto.'
  ],
  [
    'Posso conversar só por texto?',
    'Sim. Pause o envio da tela no ícone do monitor ou com **Ctrl + Alt + P** e digite a pergunta normalmente.'
  ],
  [
    'O que faço se o microfone não aparecer ou a transcrição falhar?',
    'Marque **Ativar ditado por voz** nas configurações e salve. Se o ícone já estiver visível, confira se o Windows permite o uso do microfone por aplicativos da área de trabalho e teste a chave Gemini com uma pergunta por texto.'
  ],
  [
    'Por que a janela não aparece na gravação ou no compartilhamento?',
    'A proteção de captura fica ativa por padrão. Para gravar ou compartilhar a própria janela, desmarque **Esconder a janela do helpin.ai das capturas de tela** em Configurações e salve.'
  ],
  [
    'Por que o atalho para mostrar a janela não funcionou?',
    'Confira se o app está aberto e se aparece o aviso de atalho indisponível. Se outro programa estiver usando **Ctrl + Shift + Espaço**, libere o atalho nesse programa e reabra o helpin.ai.'
  ],
  [
    'Há histórico ao fechar o app?',
    'A conversa fica na memória durante a sessão atual. Se precisar guardar uma instrução ou resposta, copie o texto antes de fechar o app ou iniciar **Nova sessão**.'
  ],
  [
    'O que significa erro 429 ou limite do Gemini?',
    'O projeto associado à chave atingiu um limite da API. O app tenta novamente e pode usar o OpenRouter se você o configurou como reserva. Confira a cota do projeto no Google AI Studio e aguarde a liberação do limite. [Limites da API Gemini](https://ai.google.dev/gemini-api/docs/rate-limits)'
  ],
  [
    'Por que um modelo está bloqueado?',
    'No seletor **Modelo do Gemini**, os modelos de planos superiores aparecem desativados com o nome do plano necessário. Se o modelo estiver selecionável mas a API recusar a solicitação, confira também seu acesso a esse modelo no projeto Google da chave.'
  ],
  [
    'Paguei e meu plano ainda não mudou. O que faço?',
    'Em **Configurações → Conta → Ver planos**, clique em **Atualizar status**. Se o pagamento está em aberto, termine na janela da AbacatePay. Caso a cobrança esteja confirmada e a conta continue no plano anterior, descreva o status pelo painel de suporte.'
  ],
  [
    'O que acontece quando eu cancelo a assinatura?',
    'O app mostra a data até a qual você mantém o plano pago em produção. No **Modo Teste**, a conta volta ao Free assim que o cancelamento é confirmado.'
  ],
  [
    'Onde vejo a resposta de um chamado?',
    'Entre com a conta que enviou a dúvida, abra **Suporte** na barra superior e atualize a lista. A resposta aparece na solicitação correspondente.'
  ]
] as const
