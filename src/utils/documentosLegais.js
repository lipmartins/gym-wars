// Textos legais publicados do Gym Wars (17 dez 2026).
//
// Fonte única da Política de Privacidade e dos Termos de Uso exibidos
// nas rotas públicas /privacidade e /termos. Ao alterar um texto,
// atualize também a versão/data e os arquivos de referência em
// ~/workspace/goals/gym-wars-rpg-fitness-app/files/.
//
// Controlador: Filipe Manoel Martins de Souza (pessoa física).
// Encarregado de dados: o próprio controlador, pelo mesmo e-mail.

export const EMAIL_CONTATO = 'gymwars.app@gmail.com'

export const POLITICA_PRIVACIDADE = {
  titulo: 'Política de Privacidade',
  versao: 'Versão 1.1 — vigente desde 17 de dezembro de 2026',
  intro:
    'O Gym Wars é um aplicativo de treino em formato de jogo: você registra treinos, cumpre metas, ganha XP e moedas virtuais, compra itens na loja e interage com amigos em rankings, clãs, duelos e chats. Esta política explica quais dados coletamos, para que usamos, com quem compartilhamos e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).',
  secoes: [
    {
      titulo: '1. Quem é o controlador dos dados',
      paragrafos: [
        'Controlador: Filipe Manoel Martins de Souza, pessoa física, responsável pelo Gym Wars.',
        'Encarregado de dados (DPO): o próprio controlador. Para qualquer assunto de privacidade, escreva para gymwars.app@gmail.com.',
      ],
    },
    {
      titulo: '2. Dados que coletamos',
      paragrafos: [
        'Dados da conta: nome/apelido (nickname), e-mail e senha. A senha é armazenada de forma criptografada pelo Firebase Authentication e nunca é visível para nós em texto claro. Se você entrar com o Google, recebemos do Google o seu nome, e-mail e foto de perfil da conta Google.',
        'Dados do perfil: objetivo de treino, peso e histórico de peso, foto de perfil e fotos de evolução (frente, costas e lado), quando você decide informar ou enviar.',
        'Dados de atividade: check-ins de treino (incluindo a foto do check-in), metas cumpridas, treinos registrados, XP, nível, moedas virtuais, itens da loja, conquistas, participação em clãs, duelos e desafios, e as mensagens que você envia nos chats do aplicativo.',
        'Localização do check-in: quando você permite, o aplicativo usa a localização do aparelho para verificar se o check-in foi feito na academia cadastrada e guarda o resultado dessa verificação. Sem a sua permissão, o check-in continua funcionando sem verificação de localização.',
        'Dados do dispositivo: identificadores necessários para enviar notificações (tokens de notificação push, somente se você ativar) e dados técnicos básicos de funcionamento e segurança do aplicativo.',
        'Dados de pagamento: as compras de moedas são processadas pelo Mercado Pago. Não armazenamos dados do seu cartão, conta bancária ou Pix. O Mercado Pago nos informa apenas a confirmação do pagamento e os dados mínimos necessários para creditar as moedas.',
        'Dados de suporte: informações que você nos enviar ao pedir ajuda ou relatar um problema.',
        'Não coletamos dados sensíveis como origem racial, religião, opiniões políticas, dados genéticos ou biométricos para identificação. Peso e fotos de evolução são dados que você fornece voluntariamente para acompanhar o seu progresso.',
      ],
    },
    {
      titulo: '3. Para que usamos os seus dados e a base legal',
      paragrafos: [
        'Criar e manter a sua conta e permitir o login; exibir seu perfil, ranking, XP, moedas e itens; registrar check-ins, metas, duelos e clãs; processar compras de moedas e creditar o saldo — base legal: execução de contrato (art. 7º, V, da LGPD).',
        'Enviar notificações sobre o aplicativo, como o lembrete de check-in — base legal: consentimento (art. 7º, I), que você pode retirar desativando as notificações.',
        'Prevenir fraudes e abusos, como manipulação de XP, moedas e compras, e melhorar o aplicativo e corrigir erros — base legal: legítimo interesse (art. 7º, IX).',
        'Cumprir obrigações legais e responder a autoridades — base legal: cumprimento de obrigação legal (art. 7º, II).',
        'Não usamos os seus dados para publicidade de terceiros e não vendemos os seus dados.',
      ],
    },
    {
      titulo: '4. O que outros usuários veem',
      paragrafos: [
        'Alguns dados do seu perfil são visíveis para outros usuários do aplicativo: apelido, foto de perfil, nível, XP, posição nos rankings, itens equipados e conquistas. As fotos de check-in publicadas no feed semanal — e as curtidas e comentários nelas — são visíveis apenas para você e para os seus amigos confirmados no aplicativo.',
        'Seu e-mail, peso, objetivo de treino e fotos de evolução não são exibidos para outros usuários. As mensagens dos chats são visíveis apenas para os participantes da conversa (e, no chat de clã, para os membros do clã).',
      ],
    },
    {
      titulo: '5. Com quem compartilhamos',
      paragrafos: [
        'Firebase / Google: autenticação (login com e-mail/senha e com Google), banco de dados, notificações push e verificação de segurança do aplicativo (App Check).',
        'Google (Gemini): o assistente "Mestre da IA" envia o texto da sua conversa e dados básicos do seu progresso (como objetivo principal, nível, XP, sequência de check-ins, treinos da semana e peso mais recente) para o serviço de inteligência artificial do Google gerar a resposta. Não envie dados sensíveis nas conversas com a IA.',
        'Vercel: hospedagem do aplicativo.',
        'Mercado Pago: processamento dos pagamentos de moedas.',
        'Autoridades: somente quando exigido por lei ou ordem judicial.',
        'Não vendemos, alugamos ou compartilhamos os seus dados para publicidade de terceiros.',
        'Alguns desses fornecedores armazenam dados em servidores fora do Brasil. Ao usar o aplicativo, você está ciente dessa transferência internacional, feita com fornecedores que adotam medidas de segurança reconhecidas.',
      ],
    },
    {
      titulo: '6. Segurança',
      paragrafos: [
        'Aplicamos medidas como: comunicação criptografada (HTTPS), senhas gerenciadas pelo Firebase Authentication, regras de acesso no banco de dados que limitam cada usuário aos próprios dados, verificação de integridade do aplicativo (App Check), limites automáticos contra manipulação de XP e moedas e monitoramento de abusos.',
        'Nenhum sistema é 100% seguro. Se você suspeitar de acesso indevido à sua conta, troque a senha e nos avise pelo e-mail de contato.',
      ],
    },
    {
      titulo: '7. Por quanto tempo guardamos',
      paragrafos: [
        'Guardamos os seus dados enquanto a sua conta estiver ativa. Você pode excluir a sua conta a qualquer momento pelo botão "Excluir minha conta", na tela de Perfil do aplicativo, com confirmação da sua identidade. A exclusão apaga na hora o seu perfil, check-ins, fotos, metas, mensagens, amizades, duelos e a sua participação em clãs, e não pode ser desfeita. Registros de compras são mantidos de forma anonimizada, sem identificar você, por obrigação legal. Cópias de segurança já geradas são eliminadas no ciclo normal de renovação dos backups.',
      ],
    },
    {
      titulo: '8. Os seus direitos (LGPD, art. 18)',
      paragrafos: [
        'Você pode, a qualquer momento: confirmar se tratamos os seus dados e pedir acesso a eles; corrigir dados incompletos ou desatualizados; pedir a anonimização, o bloqueio ou a exclusão de dados desnecessários ou tratados em desconformidade com a LGPD; pedir a portabilidade dos dados; pedir a exclusão dos dados tratados com o seu consentimento; revogar o consentimento; e pedir informações sobre com quem compartilhamos os dados.',
        'Para excluir a conta, use o botão "Excluir minha conta" na tela de Perfil. Para exercer qualquer outro direito — ou se não conseguir acessar a conta —, escreva para gymwars.app@gmail.com a partir do e-mail da sua conta. Responderemos em até 15 dias. Podemos pedir uma confirmação de identidade antes de atender ao pedido, para proteger a sua conta.',
        'Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).',
      ],
    },
    {
      titulo: '9. Crianças e adolescentes',
      paragrafos: [
        'O Gym Wars é destinado a maiores de 18 anos. Menores de 18 anos só devem usar o aplicativo com autorização e acompanhamento de um responsável legal. Se identificarmos uma conta de menor sem autorização, poderemos excluí-la.',
      ],
    },
    {
      titulo: '10. Cookies e armazenamento local',
      paragrafos: [
        'O aplicativo usa apenas tecnologias essenciais ao funcionamento: manter a sua sessão de login, guardar preferências e uma cópia local de dados da tela inicial para o aplicativo abrir mais rápido no seu aparelho. Não usamos cookies de publicidade de terceiros. Se isso mudar, esta política será atualizada.',
      ],
    },
    {
      titulo: '11. Alterações desta política',
      paragrafos: [
        'Podemos atualizar esta política. Quando houver mudança relevante, avisaremos dentro do aplicativo. A versão vigente é sempre a publicada nesta página, com a data indicada no topo.',
      ],
    },
    {
      titulo: '12. Contato',
      paragrafos: [
        'Dúvidas sobre privacidade ou pedidos sobre os seus dados: gymwars.app@gmail.com.',
      ],
    },
  ],
}

export const TERMOS_DE_USO = {
  titulo: 'Termos de Uso',
  versao: 'Versão 1.1 — vigente desde 17 de dezembro de 2026',
  intro:
    'O Gym Wars é um aplicativo de treino em formato de jogo: você registra treinos, cumpre metas, ganha XP e moedas virtuais, compra itens na loja e participa de clãs, duelos e rankings com amigos. Ao criar uma conta ou usar o aplicativo, você concorda com estes termos e com a Política de Privacidade.',
  secoes: [
    {
      titulo: '1. Fase de testes',
      paragrafos: [
        'O aplicativo está em fase de testes e evolução contínua. Recursos podem mudar, ficar temporariamente indisponíveis ou apresentar erros. Faremos o possível para preservar o seu progresso, mas não garantimos funcionamento ininterrupto ou livre de erros.',
      ],
    },
    {
      titulo: '2. Conta',
      paragrafos: [
        'Para usar o aplicativo, você cria uma conta com e-mail e senha (com confirmação de e-mail) ou entra com a sua conta Google.',
        'Você é responsável por manter a sua senha em sigilo e por tudo o que acontecer na sua conta. Avise-nos se suspeitar de uso indevido.',
        'Cada pessoa deve ter apenas uma conta. Não crie contas falsas, duplicadas ou para terceiros.',
        'O aplicativo é destinado a maiores de 18 anos. Menores só devem usar com autorização e acompanhamento de um responsável legal.',
      ],
    },
    {
      titulo: '3. Regras de uso e conduta',
      paragrafos: [
        'Ao usar o Gym Wars, você concorda em: não trapacear nem manipular XP, moedas, rankings, check-ins, metas, duelos ou placares; não usar programas, scripts ou meios automatizados para burlar o aplicativo; não ofender, assediar, discriminar ou expor outros usuários nos chats, clãs e feed; não publicar conteúdo ilegal, pornográfico, violento ou que infrinja direitos de terceiros; não tentar acessar contas, dados ou sistemas de outros usuários; e não usar o aplicativo para fins comerciais sem autorização.',
        'O descumprimento pode levar à remoção de conteúdo, perda de XP, moedas e itens, suspensão ou exclusão da conta, sem reembolso de valores pagos por itens virtuais, nos termos da lei.',
      ],
    },
    {
      titulo: '4. Moedas virtuais e loja',
      paragrafos: [
        'As moedas do Gym Wars são virtuais: servem apenas para comprar itens dentro do aplicativo (banners, molduras, títulos, cores de apelido, temas, figurinhas e conjuntos).',
        'Moedas não têm valor em dinheiro, não podem ser sacadas, vendidas, transferidas para fora do aplicativo nem trocadas por dinheiro.',
        'Itens comprados ficam vinculados à sua conta e não podem ser vendidos a outros usuários. Presentear um item a um amigo, quando o aplicativo permitir, transfere o item, não as moedas.',
        'Os preços e os itens da loja podem mudar, e itens podem entrar ou sair de oferta (por exemplo, figurinhas da semana e exclusivos de sábado). Itens já comprados permanecem na sua coleção.',
        'Podemos corrigir erros de crédito de moedas (para mais ou para menos) quando houver falha comprovada ou obtenção indevida.',
      ],
    },
    {
      titulo: '5. Compras e pagamentos',
      paragrafos: [
        'As compras de moedas são processadas pelo Mercado Pago, nas condições de pagamento exibidas no momento da compra (Pix, cartão ou outros meios disponíveis). O pagamento acontece no ambiente do Mercado Pago; não armazenamos dados do seu cartão, conta bancária ou Pix.',
        'Após a confirmação do pagamento, as moedas são creditadas na sua conta. Se houver atraso ou se você pagou e as moedas não foram creditadas, escreva para gymwars.app@gmail.com: corrigiremos o crédito ou devolveremos o valor, conforme o caso.',
        'Moedas já utilizadas não são reembolsáveis, salvo disposição legal em contrário. Em caso de arrependimento em até 7 dias da compra (art. 49 do Código de Defesa do Consumidor), fale conosco antes de gastar as moedas.',
      ],
    },
    {
      titulo: '6. Clãs, chats, feed e conteúdo do usuário',
      paragrafos: [
        'Quem cria um clã é o seu administrador e pode gerenciar os membros. Nos chats, cada usuário pode apagar as próprias mensagens; o administrador do clã pode apagar a conversa inteira do clã.',
        'Você é responsável pelo conteúdo que publica (fotos de check-in e evolução, mensagens e apelido). Ao publicar, você nos autoriza a exibir esse conteúdo dentro do aplicativo, conforme a Política de Privacidade. O conteúdo continua sendo seu.',
        'Podemos remover conteúdos que violem estes termos ou a lei, sem aviso prévio.',
      ],
    },
    {
      titulo: '7. Assistente de IA',
      paragrafos: [
        'O "Mestre da IA" gera sugestões de treino, alimentação e missões usando inteligência artificial. As respostas podem conter erros e não substituem a orientação de profissionais de saúde ou de educação física. Use o bom senso e consulte um profissional antes de seguir qualquer sugestão.',
      ],
    },
    {
      titulo: '8. Disponibilidade e alterações',
      paragrafos: [
        'O aplicativo é oferecido "como está". Podemos alterar, suspender ou encerrar recursos quando necessário, avisando quando possível. Estes termos podem ser atualizados; mudanças relevantes serão avisadas dentro do aplicativo, e a versão vigente é sempre a publicada nesta página.',
      ],
    },
    {
      titulo: '9. Responsabilidades e limites',
      paragrafos: [
        'O Gym Wars não substitui orientação de profissionais de saúde ou de educação física. Consulte um profissional antes de iniciar ou mudar a sua rotina de treinos.',
        'Você treina por sua conta e risco. Não nos responsabilizamos por lesões ou problemas de saúde decorrentes dos treinos.',
        'Nossa responsabilidade, quando houver, limita-se ao valor pago por você nos últimos 12 meses, nos termos da lei e sem prejuízo dos direitos do consumidor.',
      ],
    },
    {
      titulo: '10. Encerramento e exclusão da conta',
      paragrafos: [
        'Você pode excluir a sua conta a qualquer momento pelo botão "Excluir minha conta", na tela de Perfil, com confirmação da sua identidade — ou, se não conseguir acessar a conta, escrevendo para gymwars.app@gmail.com a partir do e-mail da conta. Ao excluir, você perde XP, moedas e itens, que não poderão ser recuperados, conforme a Política de Privacidade.',
        'Podemos suspender ou excluir contas que violem estes termos.',
      ],
    },
    {
      titulo: '11. Lei aplicável e foro',
      paragrafos: [
        'Estes termos são regidos pelas leis do Brasil. Fica eleito o foro da comarca de domicílio do usuário para resolver disputas, conforme o Código de Defesa do Consumidor.',
      ],
    },
    {
      titulo: '12. Contato',
      paragrafos: [
        'Dúvidas, suporte e solicitações: gymwars.app@gmail.com.',
      ],
    },
  ],
}
