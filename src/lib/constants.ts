export const BANCO_EXERCICIOS: Record<string, string[]> = {
  cardio: [
    'Esteira (Corrida/Caminhada)',
    'Bicicleta Ergométrica',
    'Elíptico / Transport',
    'Pular Corda',
    'Simulador de Escada',
    'Outro Cardio',
  ],
  bracos: [
    'Bíceps: Rosca Direta na Barra',
    'Bíceps: Rosca Alternada com Halteres',
    'Bíceps: Rosca Scott',
    'Bíceps: Rosca Concentrada',
    'Bíceps: Rosca Martelo',
    'Bíceps: Rosca 21',
    'Bíceps: Rosca na Polia Alta',
    'Tríceps: Tríceps Testa',
    'Tríceps: Tríceps Pulley / Corda',
    'Tríceps: Tríceps Francês',
    'Tríceps: Tríceps Coice / Kickback',
    'Tríceps: Paralelas (Dips)',
    'Tríceps: Tríceps Banco / Mergulho',
    'Antebraço: Rosca Inversa',
    'Antebraço: Flexão de Punho com Barra',
    'Antebraço: Extensão de Punho',
  ],
  peito: [
    'Supino Reto com Barra',
    'Supino Reto com Halteres',
    'Supino Inclinado com Barra',
    'Supino Inclinado com Halteres',
    'Supino Declinado',
    'Crucifixo Reto com Halteres',
    'Crucifixo Inclinado',
    'Peck Deck / Voador',
    'Crossover na Polia Alta',
    'Crossover na Polia Baixa',
    'Flexão de Braços (Solo)',
    'Dips / Paralelas para Peito',
  ],
  costas: [
    'Puxada Alta Frontal',
    'Puxada Alta com Pegada Triângulo',
    'Remada Curvada com Barra',
    'Remada Unilateral com Halter (Serrote)',
    'Remada Baixa no Cabo',
    'Pulldown na Polia',
    'Barra Fixa (Pronada)',
    'Barra Fixa (Supinada / Graviton)',
    'Remada Articulada',
    'Levantamento Terra',
  ],
  perna: [
    'Agachamento Livre com Barra',
    'Agachamento Hack',
    'Leg Press 45º',
    'Cadeira Extensora',
    'Mesa Flexora',
    'Cadeira Flexora',
    'Stiff com Halteres ou Barra',
    'Afundo / Passada',
    'Agachamento Búlgaro',
    'Cadeira Abdutora',
    'Cadeira Adutora',
    'Elevação de Gêmeos em Pé (Panturrilha)',
    'Elevação de Gêmeos Sentado',
  ],
  ombro: [
    'Desenvolvimento com Halteres',
    'Desenvolvimento Militar com Barra',
    'Desenvolvimento na Máquina',
    'Elevação Lateral com Halteres',
    'Elevação Lateral na Polia',
    'Elevação Frontal com Halteres',
    'Elevação Frontal com Anilha / Barra',
    'Crucifixo Invertido com Halteres',
    'Crucifixo Invertido no Peck Deck',
  ],
  trapezio: [
    'Encolhimento com Halteres',
    'Encolhimento com Barra pela Frente',
    'Encolhimento com Barra por Trás',
    'Remada Alta com Barra / Polia',
    'Encolhimento no Crossover',
  ],
};

export const EXERCICIO_CATEGORIAS: Record<string, { label: string; icon: string; color: string }> = Object.fromEntries(
  Object.keys(BANCO_EXERCICIOS).map((chave) => {
    const meta: Record<string, { label: string; icon: string; color: string }> = {
      cardio: { label: 'Cardio', icon: 'fa-heart-pulse', color: 'text-red-400' },
      peito: { label: 'Peito', icon: 'fa-person-running', color: 'text-blue-400' },
      costas: { label: 'Costas', icon: 'fa-child', color: 'text-green-400' },
      perna: { label: 'Pernas', icon: 'fa-person-walking', color: 'text-yellow-400' },
      ombro: { label: 'Ombros', icon: 'fa-user-ninja', color: 'text-purple-400' },
      bracos: { label: 'Braços', icon: 'fa-dumbbell', color: 'text-pink-400' },
      trapezio: { label: 'Trapézio', icon: 'fa-person-pulling', color: 'text-orange-400' },
    };
    return [chave, meta[chave] ?? { label: chave, icon: 'fa-dumbbell', color: 'text-gray-400' }];
  })
) as Record<string, { label: string; icon: string; color: string }>;

export const DIAS_SEMANA_CHAVES = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'] as const;
export type DiaKey = (typeof DIAS_SEMANA_CHAVES)[number];

export const DIAS_SEMANA_NOMES: Record<string, string> = {
  segunda: 'Segunda-feira',
  terca: 'Terça-feira',
  quarta: 'Quarta-feira',
  quinta: 'Quinta-feira',
  sexta: 'Sexta-feira',
  sabado: 'Sábado',
  domingo: 'Domingo (Descanso)',
};

export type MetaAttrs = { forca?: number; resistencia?: number; disciplina?: number };

export const METAS = [
  { id: 'agua',    nome: 'Beber 2L de água',            xp: 10, frequencia: 'diaria',  attrs: { disciplina: 2 }  as MetaAttrs, icon: 'fa-droplet',        iconColor: 'text-blue-400'   },
  { id: 'frutas',  nome: 'Comer duas frutas',           xp: 10, frequencia: 'diaria',  attrs: { resistencia: 2 } as MetaAttrs, icon: 'fa-apple',          iconColor: 'text-red-400'    },
  { id: 'esteira', nome: '20 min de esteira / caminhada', xp: 20, frequencia: 'diaria', attrs: { resistencia: 5 } as MetaAttrs, icon: 'fa-footprints',     iconColor: 'text-yellow-400' },
  { id: 'abdomen', nome: 'Treinar abdômen',             xp: 10, frequencia: 'diaria',  attrs: { forca: 3 }       as MetaAttrs, icon: 'fa-dumbbell',       iconColor: 'text-purple-400' },
  { id: 'salada',  nome: 'Comer salada',                xp: 10, frequencia: 'diaria',  attrs: { disciplina: 2 }  as MetaAttrs, icon: 'fa-leaf',           iconColor: 'text-green-400'  },
  { id: 'treino_dia',   nome: 'Completar o treino do dia', xp: 10, frequencia: 'diaria',  attrs: { forca: 2 }       as MetaAttrs, icon: 'fa-person-running', iconColor: 'text-orange-400' },
  { id: 'sono_7h',      nome: 'Dormir 7h ou mais',        xp: 10, frequencia: 'diaria',  attrs: { disciplina: 2 }  as MetaAttrs, icon: 'fa-moon',           iconColor: 'text-indigo-400' },
  { id: 'passos_10k',   nome: '10.000 passos no dia',     xp: 10, frequencia: 'diaria',  attrs: { resistencia: 3 } as MetaAttrs, icon: 'fa-person-walking', iconColor: 'text-emerald-400' },
  { id: 'alongamento',  nome: 'Alongamento 5 min',        xp: 5,  frequencia: 'diaria',  attrs: { resistencia: 2 } as MetaAttrs, icon: 'fa-spa',            iconColor: 'text-teal-400'    },
  { id: 'peso_semana',  nome: 'Registrar o peso da semana', xp: 5, frequencia: 'semanal', attrs: { disciplina: 1 }  as MetaAttrs, icon: 'fa-weight-scale',   iconColor: 'text-cyan-400'    },
] as const;

// Metas que contam para o bônus "Dia perfeito": só as diárias (a semanal não conta).
export const METAS_DIARIAS = METAS.filter((m) => m.frequencia !== 'semanal');

export const OBJETIVOS = [
  'Emagrecer & Queimar Gordura',
  'Ganhar Massa Muscular',
  'Definição Muscular',
  'Aumento de Força',
  'Saúde e Qualidade de Vida',
] as const;

// UID do Firebase Auth do dono do app (Filipe, @lipmartins). Só ele vê o
// painel do admin — a checagem é feita no código (tela e navegação) E nas
// regras do Firestore (firestore.rules, isAdmin()), nunca só no botão.
export const ADMIN_UID = 'ewnhjQg1kvb4Qa9FMczCwjayxsA2';

export function isAdminUid(uid: string | null | undefined): boolean {
  return typeof uid === 'string' && uid === ADMIN_UID;
}

export const CHECKIN_XP      = 50;
export const CHECKIN_FORCA   = 10;
export const CHECKIN_RES     = 5;
export const CHECKIN_DISC    = 3;

// Bônus concedido uma única vez por dia quando todas as metas diárias são concluídas.
export const BONUS_DIA_PERFEITO_XP = 15;

// Curva de níveis progressiva (pedido do Filipe, 11 dez 2026): cada
// nível pede 50 XP a mais que o anterior — sair do nível 1 pede 100,
// do 2 pede 150, do 3 pede 200, e assim por diante. Antes era sempre
// 100, então subir de nível nunca ficava mais difícil. O XP total não
// muda; só a régua de conversão XP → nível. Manter em sincronia com
// src/utils/rpg.js (conquistas usam a mesma curva).
export const XP_BASE_NIVEL = 100;
export const XP_ACRESCIMO_NIVEL = 50;

// XP necessário para sair de `nivel` e chegar ao próximo.
export function xpParaProximoNivel(nivel: number): number {
  return XP_BASE_NIVEL + (Math.max(1, nivel) - 1) * XP_ACRESCIMO_NIVEL;
}

// XP total acumulado para ESTAR no `nivel` (nível 1 = 0).
export function xpAcumuladoParaNivel(nivel: number): number {
  const n = Math.max(1, nivel) - 1;
  return n * XP_BASE_NIVEL + (XP_ACRESCIMO_NIVEL / 2) * n * (n - 1);
}

export type RpgProgress = {
  nivel: number;
  xpAtualNivel: number;
  xpNecessarioNivel: number;
  pctNivel: number;
  titulo: string;
  frameColor: string;
  titleColor: string;
};

export function calcularProgressoRPG(xpTotal = 0): RpgProgress {
  const xp = Math.max(0, Number(xpTotal) || 0);
  // Inverte a curva: maior nível cujo XP acumulado cabe no total.
  let nivel = 1;
  while (xpAcumuladoParaNivel(nivel + 1) <= xp) nivel += 1;
  const xpAtualNivel = xp - xpAcumuladoParaNivel(nivel);
  const xpNecessarioNivel = xpParaProximoNivel(nivel);
  const pctNivel = Math.min(100, Math.floor((xpAtualNivel / xpNecessarioNivel) * 100));

  let titulo = '🥉 Novato';
  let frameColor = 'ring-gray-400';
  let titleColor = 'text-gray-400';

  if (nivel >= 5) { titulo = '👑 Lenda da Academia'; frameColor = 'ring-brand shadow-[0_0_12px_#00FF87]'; titleColor = 'text-brand'; }
  else if (nivel === 4) { titulo = '⚔️ Titã';           frameColor = 'ring-purple-500'; titleColor = 'text-purple-400'; }
  else if (nivel === 3) { titulo = '🥇 Gladiador';       frameColor = 'ring-yellow-400'; titleColor = 'text-yellow-400'; }
  else if (nivel === 2) { titulo = '🥈 Guerreiro';       frameColor = 'ring-blue-500';   titleColor = 'text-blue-400';  }

  return { nivel, xpAtualNivel, xpNecessarioNivel, pctNivel, titulo, frameColor, titleColor };
}

export const NOMES_MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const;

export function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function diasAtrasISO(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayDiaKey(): string {
  const dias = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  return dias[new Date().getDay()];
}

export function gerarNickname(nome: string, uid: string): string {
  // B-17 (scan 10/12/2026): base limitada a 15 caracteres — 15 + '_' + 4
  // (sufixo do UID) = no máximo 20, consistente com a regra de troca de
  // nickname (3–20 caracteres). Antes a base ia até 50 e o nickname
  // gerado podia passar de 20 caracteres. O `_` final é removido: sem
  // isso, uma base de 15 chars terminada em `_` geraria 21 caracteres
  // (base + '_' do separador + 4 do sufixo).
  const base = (nome || 'atleta')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 15)
    .replace(/_+$/, '');
  // O sufixo do UID PRECISA ser minúsculo: UIDs do Firebase Auth contêm
  // letras maiúsculas e a regra de criação do perfil só aceita
  // ^[a-z0-9_]{3,60}$ — sem o toLowerCase, o setDoc do perfil é negado
  // (permission-denied), o listener de auth faz signOut e o login volta
  // silenciosamente para a tela inicial. Foi o bug da Rosa.
  const sufixo = (uid || '').substring(0, 4).toLowerCase();
  return `${base}_${sufixo}`;
}

export function gerarChatPrivadoId(nick1: string, nick2: string): string {
  return [nick1, nick2].sort().join('_chat_');
}

// Missão surpresa do dia (item 4 da 4ª rodada): uma missão por dia, sorteada
// de forma determinística (a mesma para todos os usuários no mesmo dia),
// valendo XP extra — separada das metas normais, sem duplicar XP com elas.
export const MISSAO_XP = 10;

export type MissaoSurpresa = { id: string; nome: string; descricao: string; icone: string };

export const MISSOES_SURPRESA: MissaoSurpresa[] = [
  { id: 'agachamentos_30',  nome: '30 agachamentos',          descricao: 'Complete 30 agachamentos (com ou sem peso) em qualquer momento do dia.', icone: 'fa-person-squatting' },
  { id: 'agua_3l',          nome: '3 litros de água',         descricao: 'Beba 3 litros de água ao longo do dia e mantenha a hidratação em dia.',   icone: 'fa-glass-water' },
  { id: 'alongamento_15min', nome: '15 min de alongamento',   descricao: 'Dedique 15 minutos a alongar o corpo inteiro, com calma e respiração.',    icone: 'fa-spa' },
  { id: 'passos_8k',        nome: '8.000 passos',             descricao: 'Caminhe até somar 8.000 passos no dia — vale escada, rua e esteira.',      icone: 'fa-person-walking' },
  { id: 'flexoes_20',       nome: '20 flexões',               descricao: 'Faça 20 flexões de braço (pode dividir em séries ao longo do dia).',      icone: 'fa-dumbbell' },
  { id: 'meditacao_10min',  nome: '10 min de meditação',      descricao: 'Pare por 10 minutos, respire fundo e medite — mente forte, corpo forte.',  icone: 'fa-brain' },
  { id: 'bike_5km',         nome: '5 km de bicicleta',        descricao: 'Pedale 5 km — na rua, na ergométrica ou no spinning da academia.',       icone: 'fa-bicycle' },
  { id: 'abdominais_100',   nome: '100 abdominais',           descricao: 'Some 100 abdominais no dia, divididos em quantas séries precisar.',       icone: 'fa-fire' },
  { id: 'agua_fruta',       nome: '2 litros de água + 1 fruta', descricao: 'Beba 2 litros de água e coma pelo menos 1 fruta ao longo do dia.',      icone: 'fa-apple-whole' },
  { id: 'treino_30min',     nome: '30 min de treino',         descricao: 'Treine por pelo menos 30 minutos — qualquer modalidade conta.',            icone: 'fa-person-running' },
];
