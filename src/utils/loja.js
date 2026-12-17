import { db } from '../firebase'
import { doc, increment, arrayUnion, runTransaction, deleteField } from 'firebase/firestore'
import { buscarItemSabado, ehItemSabado, EMOTES_SABADO } from './itensSabado'
import { figurinhasDaSemanaIds, ehFigurinhaDaSemana } from './figurinhasSemana'

// Itens Exclusivos de Sábado (11 dez 2026): geração determinística em
// src/utils/itensSabado.js. Reexportado daqui para as telas importarem
// tudo da loja num lugar só.
export { gerarItensSabado, sabadoSP, ehItemSabado, PRECOS_SABADO } from './itensSabado'
// Figurinhas da semana (17 dez 2026): rotação semanal determinística
// em src/utils/figurinhasSemana.js; reexportado para as telas.
export { figurinhasDaSemanaIds, ehFigurinhaDaSemana, diasRestantesFigurinhas } from './figurinhasSemana'

// Loja com XP (item 7): cosméticos comprados com "moedas".
//
// REGRA DA MOEDA: 1 XP ganho = 1 moeda ganha (concedida junto com o XP
// em incrementosXp(), em src/utils/xp.js). Comprar gasta SÓ moedas —
// xp e xpTemporada do ranking NUNCA são descontados nem tocados aqui.
//
// Campos no documento users/{uid}:
// - moedas: saldo atual (number)
// - itensComprados: ids dos itens já comprados (array de strings)
// - itensEquipados: mapa tipo -> id do item equipado daquele tipo
//   (ex.: { titulo: 'titulo-lenda-ferro', moldura: 'moldura-ouro' }).
//   Equipar é POR TIPO: título, moldura, tema, banner e cor de nick
//   ficam equipados ao mesmo tempo, cada um no seu tipo.
// - itemEquipado: { tipo, id } LEGADO (um só item por vez, antes da
//   refatoração por tipo). Mantido por compatibilidade: a leitura usa
//   itensEquipados e, se o tipo não estiver lá, cai para itemEquipado.

export const TIPOS_ITEM = {
  titulo: 'Título',
  moldura: 'Moldura',
  tema: 'Tema',
  banner: 'Banner',
  'cor-nick': 'Cor de Nick',
  emote: 'Figurinha',
}

// Tipos que podem ser equipados (um por tipo, ao mesmo tempo).
export const TIPOS_EQUIPAVEIS = ['titulo', 'moldura', 'tema', 'banner', 'cor-nick']

// Rótulo da opção "deixar sem nada" no menu Personalizar: o que volta
// ao original de cada tipo quando nada está equipado (o item comprado
// continua na coleção, só sai do uso).
export const ROTULO_ORIGINAL = {
  titulo: { nome: 'Título original', detalhe: 'o título do seu nível' },
  moldura: { nome: 'Sem moldura', detalhe: 'avatar sem moldura' },
  tema: { nome: 'Tema original', detalhe: 'verde padrão' },
  banner: { nome: 'Banner original', detalhe: 'fundo sólido, sem imagem' },
  'cor-nick': { nome: 'Cor original', detalhe: 'nickname branco' },
}

// Catálogo da loja. Cada item:
// { id, tipo: 'titulo' | 'moldura' | 'tema', nome, descricao, preco,
//   icone (nome do desenho lucide, resolvido em components/Icone.jsx),
//   cor (hex, usada no destaque/moldura) }
export const ITENS_LOJA = [
  // --- Títulos (exibidos no Perfil, no lugar do título de nível) ---
  {
    id: 'titulo-novato-ouro',
    tipo: 'titulo',
    nome: 'Novato de Ouro',
    descricao: 'Para quem começou com tudo e não para mais.',
    preco: 100,
    icone: 'medal',
    cor: '#fbbf24',
  },
  {
    id: 'titulo-guerreiro-academia',
    tipo: 'titulo',
    nome: 'Guerreiro da Academia',
    descricao: 'O treino é batalha e você nunca foge dela.',
    preco: 200,
    icone: 'shield-half',
    cor: '#f97316',
  },
  {
    id: 'titulo-lenda-ferro',
    tipo: 'titulo',
    nome: 'Lenda do Ferro',
    descricao: 'O ferro te respeita. A academia inteira sabe.',
    preco: 350,
    icone: 'dumbbell',
    cor: '#ef4444',
  },
  {
    id: 'titulo-imortal-gym',
    tipo: 'titulo',
    nome: 'Imortal do Gym',
    descricao: 'Disciplina eterna. Ninguém treina mais que você.',
    preco: 500,
    icone: 'crown',
    cor: '#a855f7',
  },

  // --- Títulos femininos ---
  {
    id: 'titulo-rainha-do-ferro',
    tipo: 'titulo',
    nome: 'Rainha do Ferro',
    descricao: 'O ferro te respeita. A academia inteira sabe quem manda.',
    preco: 300,
    icone: 'crown',
    cor: '#ec4899',
  },
  {
    id: 'titulo-deusa-do-gym',
    tipo: 'titulo',
    nome: 'Deusa do Gym',
    descricao: 'Força, leveza e disciplina — tudo no mesmo treino.',
    preco: 450,
    icone: 'star',
    cor: '#c084fc',
  },

  // --- Molduras de avatar (anel colorido ao redor da foto) ---
  {
    id: 'moldura-bronze',
    tipo: 'moldura',
    nome: 'Moldura Bronze',
    descricao: 'Um anel bronze ao redor do seu avatar.',
    preco: 150,
    icone: 'circle',
    cor: '#cd7f32',
  },
  {
    id: 'moldura-prata',
    tipo: 'moldura',
    nome: 'Moldura Prata',
    descricao: 'Um anel prata ao redor do seu avatar.',
    preco: 300,
    icone: 'circle',
    cor: '#c0c0c0',
  },
  {
    id: 'moldura-ouro',
    tipo: 'moldura',
    nome: 'Moldura Ouro',
    descricao: 'Um anel dourado ao redor do seu avatar.',
    preco: 450,
    icone: 'circle',
    cor: '#fbbf24',
  },
  {
    id: 'moldura-diamante',
    tipo: 'moldura',
    nome: 'Moldura Diamante',
    descricao: 'Um anel azul brilhante ao redor do seu avatar.',
    preco: 600,
    icone: 'gem',
    cor: '#38bdf8',
  },

  // --- Molduras femininas ---
  {
    id: 'moldura-rosa',
    tipo: 'moldura',
    nome: 'Moldura Rosa',
    descricao: 'Um anel rosa ao redor do seu avatar.',
    preco: 250,
    icone: 'circle',
    cor: '#ec4899',
  },
  {
    id: 'moldura-lilas',
    tipo: 'moldura',
    nome: 'Moldura Lilás',
    descricao: 'Um anel lilás ao redor do seu avatar.',
    preco: 450,
    icone: 'circle',
    cor: '#c084fc',
  },

  // --- Temas/cores (a cor do tema equipado vira a cor de destaque do app) ---
  {
    id: 'tema-fogo',
    tipo: 'tema',
    nome: 'Tema Fogo',
    descricao: 'Vermelho intenso para o seu perfil.',
    preco: 200,
    icone: 'flame',
    cor: '#ef4444',
  },
  {
    id: 'tema-oceano',
    tipo: 'tema',
    nome: 'Tema Oceano',
    descricao: 'Azul profundo para o seu perfil.',
    preco: 400,
    icone: 'waves',
    cor: '#3b82f6',
  },
  {
    id: 'tema-neon',
    tipo: 'tema',
    nome: 'Tema Neon',
    descricao: 'Roxo neon para o seu perfil.',
    preco: 600,
    icone: 'zap',
    cor: '#a855f7',
  },

  // --- Banners de perfil (fundo/cabeçalho do Perfil e do Perfil Público) ---
  {
    id: 'banner-fogo',
    tipo: 'banner',
    nome: 'Banner Fogo',
    descricao: 'Chamas no topo do seu perfil. Para quem treina pegando fogo.',
    preco: 300,
    icone: 'flame',
    cor: '#ef4444',
    gradiente: 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #f97316 100%)',
  },
  {
    id: 'banner-oceano',
    tipo: 'banner',
    nome: 'Banner Oceano',
    descricao: 'Ondas azuis no topo do seu perfil. Foco profundo.',
    preco: 400,
    icone: 'waves',
    cor: '#3b82f6',
    gradiente: 'linear-gradient(135deg, #172554 0%, #2563eb 55%, #38bdf8 100%)',
  },
  {
    id: 'banner-neon',
    tipo: 'banner',
    nome: 'Banner Neon',
    descricao: 'Roxo neon brilhante no topo do seu perfil.',
    preco: 600,
    icone: 'zap',
    cor: '#a855f7',
    gradiente: 'linear-gradient(135deg, #2e1065 0%, #7c3aed 55%, #d946ef 100%)',
  },

  // --- Banners femininos (só gradiente, sem imagem nova) ---
  {
    id: 'banner-rosa-choque',
    tipo: 'banner',
    nome: 'Banner Rosa Choque',
    descricao: 'Rosa choque no topo do seu perfil. Treino com atitude.',
    preco: 400,
    icone: 'heart',
    cor: '#ec4899',
    gradiente: 'linear-gradient(135deg, #500724 0%, #db2777 55%, #f472b6 100%)',
  },
  {
    id: 'banner-lilas',
    tipo: 'banner',
    nome: 'Banner Lilás',
    descricao: 'Lilás suave no topo do seu perfil. Leve e poderosa.',
    preco: 500,
    icone: 'star',
    cor: '#c084fc',
    gradiente: 'linear-gradient(135deg, #4c1d95 0%, #a855f7 55%, #f0abfc 100%)',
  },
  {
    id: 'banner-stickman-biceps',
    tipo: 'banner',
    nome: 'Banner Stickman',
    descricao: 'Um Stickman musculoso fazendo bíceps — só para os mais fortes.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickman-biceps-faixa.webp',
    miniatura: '/banners/stickman-biceps-mini.webp',
  },
  {
    id: 'banner-stickman-agachamento',
    tipo: 'banner',
    nome: 'Banner Stickman Agachamento',
    descricao: 'Agachamento pesado, estilo Stickman.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickman-agachamento-faixa.webp',
    miniatura: '/banners/stickman-agachamento-mini.webp',
  },
  {
    id: 'banner-stickman-supino',
    tipo: 'banner',
    nome: 'Banner Stickman Supino',
    descricao: 'Supino reto com tudo, estilo Stickman.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickman-supino-faixa.webp',
    miniatura: '/banners/stickman-supino-mini.webp',
  },
  {
    id: 'banner-stickman-terra',
    tipo: 'banner',
    nome: 'Banner Stickman Terra',
    descricao: 'Levantamento terra pesado, estilo Stickman.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickman-terra-faixa.webp',
    miniatura: '/banners/stickman-terra-mini.webp',
  },
  {
    id: 'banner-stickwoman-agachamento',
    tipo: 'banner',
    nome: 'Banner Stickwoman Agachamento',
    descricao: 'Agachamento pesado, estilo Stickwoman.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickwoman-agachamento-faixa.webp',
    miniatura: '/banners/stickwoman-agachamento-mini.webp',
  },
  {
    id: 'banner-stickwoman-barra',
    tipo: 'banner',
    nome: 'Banner Stickwoman Barra',
    descricao: 'Força total na barra, estilo Stickwoman.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickwoman-barra-faixa.webp',
    miniatura: '/banners/stickwoman-barra-mini.webp',
  },
  {
    id: 'banner-stickwoman-desenvolvimento',
    tipo: 'banner',
    nome: 'Banner Stickwoman Desenvolvimento',
    descricao: 'Desenvolvimento com halteres, estilo Stickwoman.',
    preco: 1000,
    icone: 'dumbbell',
    cor: '#00FF87',
    gradiente: 'linear-gradient(135deg, #0D0E15 0%, #14532d 60%, #00FF87 100%)',
    imagem: '/banners/stickwoman-desenvolvimento-faixa.webp',
    miniatura: '/banners/stickwoman-desenvolvimento-mini.webp',
  },

  // --- Cores de nickname (mudam a cor do @nickname em todo o app) ---
  {
    id: 'cor-nick-dourado',
    tipo: 'cor-nick',
    nome: 'Nick Dourado',
    descricao: 'Seu @nickname em dourado em todo o app.',
    preco: 150,
    icone: 'type',
    cor: '#fbbf24',
  },
  {
    id: 'cor-nick-vermelho',
    tipo: 'cor-nick',
    nome: 'Nick Vermelho',
    descricao: 'Seu @nickname em vermelho em todo o app.',
    preco: 250,
    icone: 'type',
    cor: '#ef4444',
  },
  {
    id: 'cor-nick-azul',
    tipo: 'cor-nick',
    nome: 'Nick Azul',
    descricao: 'Seu @nickname em azul em todo o app.',
    preco: 350,
    icone: 'type',
    cor: '#3b82f6',
  },
  {
    id: 'cor-nick-roxo',
    tipo: 'cor-nick',
    nome: 'Nick Roxo',
    descricao: 'Seu @nickname em roxo em todo o app.',
    preco: 500,
    icone: 'type',
    cor: '#a855f7',
  },

  // --- Cores de nickname femininas ---
  {
    id: 'cor-nick-rosa',
    tipo: 'cor-nick',
    nome: 'Nick Rosa',
    descricao: 'Seu @nickname em rosa em todo o app.',
    preco: 200,
    icone: 'type',
    cor: '#ec4899',
  },
  {
    id: 'cor-nick-lilas',
    tipo: 'cor-nick',
    nome: 'Nick Lilás',
    descricao: 'Seu @nickname em lilás em todo o app.',
    preco: 400,
    icone: 'type',
    cor: '#c084fc',
  },

  // --- Figurinhas/emotes para o chat (o `icone` guarda o emoji) ---
  {
    id: 'emote-forca',
    tipo: 'emote',
    nome: 'Força',
    descricao: 'Mostre os músculos no chat.',
    preco: 50,
    icone: '💪',
    cor: '#fbbf24',
  },
  {
    id: 'emote-fogo',
    tipo: 'emote',
    nome: 'Pegando Fogo',
    descricao: 'O treino de hoje foi insano.',
    preco: 75,
    icone: '🔥',
    cor: '#ef4444',
  },
  {
    id: 'emote-raio',
    tipo: 'emote',
    nome: 'Raio',
    descricao: 'Energia máxima, sem parar.',
    preco: 100,
    icone: '⚡',
    cor: '#fbbf24',
  },
  {
    id: 'emote-bravo',
    tipo: 'emote',
    nome: 'Foco Total',
    descricao: 'Cara de quem não desiste.',
    preco: 125,
    icone: '😤',
    cor: '#f97316',
  },
  {
    id: 'emote-trofeu',
    tipo: 'emote',
    nome: 'Troféu',
    descricao: 'Vitória é sua. Comemore no chat.',
    preco: 150,
    icone: '🏆',
    cor: '#fbbf24',
  },
  {
    id: 'emote-coroa',
    tipo: 'emote',
    nome: 'Coroa',
    descricao: 'O rei da academia chegou.',
    preco: 200,
    icone: '👑',
    cor: '#a855f7',
  },

  // --- Figurinhas femininas (o `icone` guarda o emoji) ---
  {
    id: 'emote-coracao',
    tipo: 'emote',
    nome: 'Coração Forte',
    descricao: 'Amor pelo treino, direto no chat.',
    preco: 75,
    icone: '💖',
    cor: '#ec4899',
  },
  {
    id: 'emote-flor',
    tipo: 'emote',
    nome: 'Flor',
    descricao: 'Leve, forte e sempre florescendo.',
    preco: 125,
    icone: '🌸',
    cor: '#f472b6',
  },
  {
    id: 'emote-brilho',
    tipo: 'emote',
    nome: 'Brilho',
    descricao: 'Brilhe em cada treino, em cada conquista.',
    preco: 150,
    icone: '✨',
    cor: '#c084fc',
  },
  // --- Figurinhas novas da rotação semanal (17 dez 2026) ---
  // Junto com as 9 acima, formam os 18 itens dos 3 grupos semanais
  // (src/utils/figurinhasSemana.js). Preços sincronizados nas regras.
  {
    id: 'emote-boxe',
    tipo: 'emote',
    nome: 'Boxe',
    descricao: 'Luta todo dia contra a preguiça.',
    preco: 100,
    icone: '🥊',
    cor: '#ef4444',
  },
  {
    id: 'emote-hidratacao',
    tipo: 'emote',
    nome: 'Hidratação',
    descricao: 'Bebe água, guerreiro.',
    preco: 50,
    icone: '💧',
    cor: '#38bdf8',
  },
  {
    id: 'emote-levantamento',
    tipo: 'emote',
    nome: 'Levantamento',
    descricao: 'Peso pra cima, sem desculpa.',
    preco: 150,
    icone: '🏋️',
    cor: '#f97316',
  },
  {
    id: 'emote-salada',
    tipo: 'emote',
    nome: 'Salada',
    descricao: 'Dieta em dia, foco total.',
    preco: 50,
    icone: '🥗',
    cor: '#22c55e',
  },
  {
    id: 'emote-zen',
    tipo: 'emote',
    nome: 'Zen',
    descricao: 'Mente calma, corpo forte.',
    preco: 75,
    icone: '🧘',
    cor: '#a78bfa',
  },
  {
    id: 'emote-proteina',
    tipo: 'emote',
    nome: 'Proteína',
    descricao: 'Frango de todo dia, sem falhar.',
    preco: 75,
    icone: '🍗',
    cor: '#f59e0b',
  },
  {
    id: 'emote-foguete',
    tipo: 'emote',
    nome: 'Foguete',
    descricao: 'Evolução decolando, ninguém segura.',
    preco: 200,
    icone: '🚀',
    cor: '#60a5fa',
  },
  {
    id: 'emote-braco-robo',
    tipo: 'emote',
    nome: 'Braço Robô',
    descricao: 'Força de máquina, disciplina de ferro.',
    preco: 250,
    icone: '🦾',
    cor: '#94a3b8',
  },
  {
    id: 'emote-fone',
    tipo: 'emote',
    nome: 'Foco no Som',
    descricao: 'Fone no ouvido, mundo desligado.',
    preco: 125,
    icone: '🎧',
    cor: '#ec4899',
  },
  // --- Item vitrine premium (17 dez 2026) ---
  // Ancora o pacote de 5.000 moedas: custa 7.500, entao pede o pacote
  // grande + saldo/jogo (ou dois pacotes). Fica FORA do pool da oferta
  // do dia (sem desconto de 20%) e fora do pool da caixa misteriosa
  // (ver PRECO_MAX_CAIXA). Preco sincronizado nas regras
  // (compraValida, ramo cobranca == 7500).
  {
    id: 'moldura-coroa-campeao',
    tipo: 'moldura',
    nome: 'Coroa do Campeão',
    descricao: 'Moldura dourada exclusiva de quem manda na academia. Item premium.',
    preco: 7500,
    icone: 'crown',
    cor: '#f59e0b',
  },
]

// Conjuntos combinando: vários itens por um preço menor que a soma.
// Comprar o conjunto adiciona todos os itens (só os que ainda não tem)
// e cobra o preço cheio do conjunto.
export const CONJUNTOS_LOJA = [
  {
    id: 'conjunto-lenda-ferro',
    nome: 'Lenda do Ferro',
    descricao: 'Título, moldura e tema combinando para quem vive no ferro.',
    itens: ['titulo-lenda-ferro', 'moldura-ouro', 'tema-fogo'],
    preco: 750,
    cor: '#ef4444',
    icone: 'dumbbell',
  },
  {
    id: 'conjunto-imortal-neon',
    nome: 'Imortal Neon',
    descricao: 'O combo neon completo: título, moldura e tema.',
    itens: ['titulo-imortal-gym', 'moldura-diamante', 'tema-neon'],
    preco: 1300,
    cor: '#a855f7',
    icone: 'zap',
  },
]

/**
 * Soma dos preços dos itens de um conjunto (sem desconto).
 * @param {Object} conjunto - item de CONJUNTOS_LOJA
 * @returns {number}
 */
export function somaConjunto(conjunto) {
  if (!conjunto || !Array.isArray(conjunto.itens)) return 0
  return conjunto.itens.reduce((soma, id) => {
    const item = buscarItemPorId(id)
    return soma + (item?.preco || 0)
  }, 0)
}

/**
 * Economia do conjunto em relação à soma dos itens.
 * @param {Object} conjunto
 * @returns {number}
 */
export function economiaConjunto(conjunto) {
  return Math.max(0, somaConjunto(conjunto) - (conjunto?.preco || 0))
}

/**
 * Busca um item pelo id: catálogo fixo ou, para id sab_*, o item
 * exclusivo daquele sábado reconstruído a partir do ID (funciona em
 * qualquer dia — é o que faz o item comprado renderizar para sempre).
 * @param {string} id
 * @returns {Object|undefined}
 */
export function buscarItemPorId(id) {
  return ITENS_LOJA.find((item) => item.id === id) || buscarItemSabado(id)
}

/**
 * Busca um conjunto do catálogo pelo id.
 * @param {string} id
 * @returns {Object|undefined}
 */
export function buscarConjuntoPorId(id) {
  return CONJUNTOS_LOJA.find((conjunto) => conjunto.id === id)
}

/**
 * Figurinhas à venda nesta semana (6 itens, rotação de
 * src/utils/figurinhasSemana.js). A coleção comprada não some quando
 * a semana vira — só a oferta rotaciona.
 * @param {Date} [data]
 * @returns {Array<Object>}
 */
export function figurinhasDaSemana(data = new Date()) {
  return figurinhasDaSemanaIds(data)
    .map((id) => buscarItemPorId(id))
    .filter(Boolean)
}

// --- Limpeza defensiva da coleção (auto-cura) ---
// As regras validam a lista INTEIRA de itensComprados (só ids do
// catálogo) e o mapa INTEIRO de itensEquipados (chaves nos tipos
// equipáveis, valores comprados) em qualquer escrita que toque um
// dos dois. Uma conta antiga com um id desconhecido na lista (ex.:
// id de conjunto ou item removido do catálogo) ou uma chave estranha
// no mapa fica com TODA compra negada, com erro genérico — foi o que
// aconteceu com a caixa misteriosa em 11/12/2026 (o escudo, que não
// toca itensComprados, comprava normal). Por isso toda escrita da
// loja limpa os dois campos junto: o que não é do catálogo sai da
// lista (a interface nem consegue exibir) e o mapa de equipados fica
// só com entradas válidas e compradas.
const IDS_CATALOGO = new Set(ITENS_LOJA.map((item) => item.id))

function limparComprados(comprados) {
  const limpos = []
  for (const id of comprados) {
    // Catálogo fixo OU item de sábado válido (reconstruível pelo ID):
    // sem o segundo, a limpeza apagaria o exclusivo comprado na
    // próxima compra/equipar do usuário.
    if (typeof id === 'string' && (IDS_CATALOGO.has(id) || buscarItemSabado(id)) && !limpos.includes(id)) {
      limpos.push(id)
    }
  }
  return limpos
}

function limparEquipados(equipados, compradosLimpos) {
  // Ausente: as regras aceitam (mapa nulo). Presente mas inválido:
  // devolve {} para a escrita sobrescrever e curar o campo.
  if (equipados === undefined || equipados === null) return null
  if (typeof equipados !== 'object' || Array.isArray(equipados)) return {}
  const limpo = {}
  for (const [tipo, id] of Object.entries(equipados)) {
    if (TIPOS_EQUIPAVEIS.includes(tipo) && typeof id === 'string' && compradosLimpos.includes(id)) {
      limpo[tipo] = id
    }
  }
  return limpo
}

// Campos extras de limpeza para mesclar numa escrita da loja, ou {}
// quando a conta já está limpa. `compradosNovos` é a lista final
// (já com o item da compra). Quando há sujeira, a escrita grava a
// lista/mapa inteiros limpos em vez de arrayUnion/campo pontual —
// os extras vêm DEPOIS no objeto da escrita e sobrescrevem.
function limpezaColecao(dados, compradosNovos) {
  const brutos = dados?.itensComprados
  const listaLimpa = limparComprados(compradosNovos)
  const listaMudou = (brutos !== undefined && !Array.isArray(brutos))
    || listaLimpa.length !== compradosNovos.length
    || listaLimpa.some((id, i) => id !== compradosNovos[i])
  const equipadosLimpos = limparEquipados(dados?.itensEquipados, listaLimpa)
  const equipadosAtuais = dados?.itensEquipados
  const equipadosMudou = equipadosLimpos !== null && (
    typeof equipadosAtuais !== 'object' || equipadosAtuais === null || Array.isArray(equipadosAtuais)
    || Object.keys(equipadosLimpos).length !== Object.keys(equipadosAtuais).length
    || Object.entries(equipadosLimpos).some(([tipo, id]) => equipadosAtuais[tipo] !== id)
  )
  const extras = {}
  if (listaMudou) extras.itensComprados = listaLimpa
  if (equipadosMudou) extras.itensEquipados = equipadosLimpos
  return extras
}

// SEGURANÇA (CR-2): o preço NUNCA vem do argumento do chamador — ele é
// sempre resolvido no catálogo pelo id. Um objeto forjado com
// `{ id: 'banner-stickman-biceps', preco: 1 }` é rejeitado (ou cobrado
// pelo preço real do catálogo) porque só o id é usado para o lookup e o
// preço usado é o do catálogo. As regras do Firestore também validam
// que só ids do catálogo entram em itensComprados e que a compra cobra
// o preço correspondente.
/**
 * Compra um item: desconta o preço das moedas e adiciona o id em
 * itensComprados. Transação com guarda: só compra se moedas >= preço
 * e o item ainda não foi comprado. NUNCA mexe em xp/xpTemporada.
 * O preço é SEMPRE o do catálogo (buscarItemPorId) — nunca o do
 * argumento.
 * @param {string} uid
 * @param {Object} item - item do catálogo (ITENS_LOJA) ou { id }
 * @returns {Promise<{ sucesso: boolean, jaComprado?: boolean, erro?: string }>}
 */
export async function comprarItem(uid, item) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  const itemCatalogo = buscarItemPorId(item?.id)
  if (!itemCatalogo) {
    return { sucesso: false, erro: 'Item inválido.' }
  }
  // Figurinha só vende na semana dela (rotação semanal); as regras
  // espelham a trava — aqui é para a mensagem ser clara.
  if (itemCatalogo.tipo === 'emote' && !ehFigurinhaDaSemana(itemCatalogo.id)) {
    return { sucesso: false, erro: 'Esta figurinha não está na loja nesta semana. As figurinhas renovam toda segunda!' }
  }
  const preco = itemCatalogo.preco
  const itemId = itemCatalogo.id

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []

      if (comprados.includes(itemId)) {
        return { sucesso: false, jaComprado: true }
      }

      const moedas = dados.moedas || 0
      if (moedas < preco) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      // Só moedas são descontadas — o XP do ranking não é tocado.
      // limpezaColecao: auto-cura de id desconhecido/equipado inválido
      // (sem isso as regras negam a compra inteira).
      txn.update(userRef, {
        moedas: increment(-preco),
        itensComprados: arrayUnion(itemId),
        ...limpezaColecao(dados, [...comprados, itemId]),
      })

      return { sucesso: true }
    })

    return resultado
  } catch (err) {
    console.error('Erro ao comprar item:', err)
    return { sucesso: false, erro: 'Erro ao comprar o item. Tente novamente.' }
  }
}

// --- Escudo de sequência (FUNC-2) ---
// Consumível, NÃO é item de ITENS_LOJA nem entra em itensComprados:
// protege a sequência (streak) quando o usuário perde um dia — o
// consumo acontece dentro da transação do check-in (src/utils/xp.js).
export const PRECO_ESCUDO = 200
export const MAX_ESCUDOS = 3

/**
 * Compra um escudo de sequência: desconta 200 moedas e soma 1 escudo
 * (máximo 3 acumulados). Transação com guardas: escudos < 3 e moedas
 * suficientes. NUNCA mexe em xp/xpTemporada.
 * @param {string} uid
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function comprarEscudo(uid) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      const escudos = dados.escudos || 0
      if (escudos >= MAX_ESCUDOS) {
        return { sucesso: false, erro: `Você já tem o máximo de ${MAX_ESCUDOS} escudos.` }
      }

      const moedas = dados.moedas || 0
      if (moedas < PRECO_ESCUDO) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      txn.update(userRef, {
        moedas: increment(-PRECO_ESCUDO),
        escudos: increment(1),
      })

      return { sucesso: true }
    })

    return resultado
  } catch (err) {
    console.error('Erro ao comprar escudo:', err)
    return { sucesso: false, erro: 'Erro ao comprar o escudo. Tente novamente.' }
  }
}

// --- Oferta do dia / Item do dia (FUNC-6) ---
// Todo dia um item é escolhido de forma determinística pela data (o
// mesmo para todo mundo), com 20% de desconto. Pool: 25 ids do
// catálogo (sem figurinhas desde 17 dez 2026 — figurinha tem a
// rotação semanal própria e não entra na oferta, para não furar a
// renovação), NA MESMA ORDEM de poolItemDoDia() em firestore.rules.
// Seed = ano*372 + mês*31 + dia (partes da data LOCAL) e índice =
// seed % 25. A seed NÃO é perfeitamente consecutiva
// em viradas de mês curto (ex.: 28/fev → 1/mar salta 4) — isso não
// importa: o que vale é que a mesma data dá sempre o mesmo item, no
// cliente e nas regras. Todos os preços são múltiplos de 25, então
// 20% off sempre dá inteiro (150→120, 1000→800).
export const POOL_ITEM_DO_DIA = [
  'titulo-novato-ouro', 'titulo-guerreiro-academia', 'titulo-lenda-ferro',
  'titulo-imortal-gym', 'moldura-bronze', 'moldura-prata', 'moldura-ouro',
  'moldura-diamante', 'tema-fogo', 'tema-oceano', 'tema-neon', 'banner-fogo',
  'banner-oceano', 'banner-neon', 'banner-stickman-biceps',
  'banner-stickman-agachamento', 'banner-stickman-supino',
  'banner-stickman-terra', 'banner-stickwoman-agachamento',
  'banner-stickwoman-barra', 'banner-stickwoman-desenvolvimento',
  'cor-nick-dourado', 'cor-nick-vermelho', 'cor-nick-azul', 'cor-nick-roxo',
]

/**
 * Seed do item do dia para uma data (partes da data LOCAL).
 * @param {Date} [data]
 * @returns {number}
 */
export function seedItemDoDia(data = new Date()) {
  return data.getFullYear() * 372 + (data.getMonth() + 1) * 31 + data.getDate()
}

/**
 * Item do dia para uma data (o mesmo para todo mundo naquele dia).
 * @param {Date} [data]
 * @returns {Object|undefined} item do catálogo
 */
export function itemDoDia(data = new Date()) {
  const id = POOL_ITEM_DO_DIA[seedItemDoDia(data) % POOL_ITEM_DO_DIA.length]
  return buscarItemPorId(id)
}

/**
 * Preço do item com 20% de desconto (sempre inteiro: preços múltiplos de 25).
 * @param {Object} item - item do catálogo
 * @returns {number}
 */
export function precoComDesconto(item) {
  return Math.round((item?.preco || 0) * 0.8)
}

/**
 * Compra o item do dia com 20% de desconto. Valida no cliente que o
 * item é o do dia (data local) e cobra o preço com desconto — NÃO
 * reuse comprarItem, que cobra o preço cheio. O preço é SEMPRE o do
 * catálogo (buscarItemPorId) — nunca o do argumento.
 * @param {string} uid
 * @param {string} itemId
 * @returns {Promise<{ sucesso: boolean, jaComprado?: boolean, erro?: string }>}
 */
export async function comprarItemComDesconto(uid, itemId) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  const itemCatalogo = buscarItemPorId(itemId)
  if (!itemCatalogo) {
    return { sucesso: false, erro: 'Item inválido.' }
  }
  if (itemDoDia()?.id !== itemCatalogo.id) {
    return { sucesso: false, erro: 'Este item não é a oferta do dia.' }
  }
  const preco = precoComDesconto(itemCatalogo)

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []

      if (comprados.includes(itemCatalogo.id)) {
        return { sucesso: false, jaComprado: true }
      }

      const moedas = dados.moedas || 0
      if (moedas < preco) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      txn.update(userRef, {
        moedas: increment(-preco),
        itensComprados: arrayUnion(itemCatalogo.id),
        ...limpezaColecao(dados, [...comprados, itemCatalogo.id]),
      })

      return { sucesso: true }
    })

    return resultado
  } catch (err) {
    console.error('Erro ao comprar item com desconto:', err)
    return { sucesso: false, erro: 'Erro ao comprar o item. Tente novamente.' }
  }
}

// --- Caixa Misteriosa (FUNC-7) ---
// Sorteia um item aleatório do catálogo que o usuário ainda NÃO tem,
// só entre itens de até PRECO_MAX_CAIXA moedas (17 dez 2026): banners
// stickman (1.000) e o item premium (7.500) ficam fora, para o prêmio
// máximo ficar proporcional aos 300 da caixa (hoje o maior sorteável
// é 600). Figurinhas também ficam fora: têm a rotação semanal
// própria e a caixa não pode furar a renovação. As regras espelham a exclusão no ramo da caixa em
// compraValida(). Não é item de ITENS_LOJA nem pode ser presenteada.
// O sorteio é no cliente (a proteção real exigiria Cloud Function —
// ver o ramo da caixa em compraValida() nas regras).
export const PRECO_CAIXA_MISTERIOSA = 300
export const PRECO_MAX_CAIXA = 900

/**
 * Abre uma caixa misteriosa: desconta 300 moedas, sorteia um item
 * aleatório entre os que o usuário ainda não tem e o adiciona em
 * itensComprados. Se o usuário já tem todos os itens, NÃO cobra nada.
 * Depois, se o item for equipável, equipa automaticamente (como o
 * fluxo de compra normal). NUNCA mexe em xp/xpTemporada.
 * @param {string} uid
 * @returns {Promise<{ sucesso: boolean, item?: Object, jaEquipado?: boolean, erro?: string }>}
 */
export async function abrirCaixaMisteriosa(uid) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      const moedas = dados.moedas || 0
      if (moedas < PRECO_CAIXA_MISTERIOSA) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []
      const elegiveis = ITENS_LOJA.filter((item) => item.tipo !== 'emote' && item.preco <= PRECO_MAX_CAIXA && !comprados.includes(item.id))
      if (elegiveis.length === 0) {
        return { sucesso: false, erro: 'Você já tem todos os itens da caixa!' }
      }

      const sorteado = elegiveis[Math.floor(Math.random() * elegiveis.length)]

      txn.update(userRef, {
        moedas: increment(-PRECO_CAIXA_MISTERIOSA),
        itensComprados: arrayUnion(sorteado.id),
        caixasAbertas: increment(1),
        ...limpezaColecao(dados, [...comprados, sorteado.id]),
      })

      return { sucesso: true, item: sorteado }
    })

    if (!resultado.sucesso) return resultado

    // Auto-equipa o item sorteado quando ele for equipável (como na
    // compra normal). Se falhar, o item continua comprado — só não
    // foi equipado.
    let jaEquipado = false
    if (TIPOS_EQUIPAVEIS.includes(resultado.item.tipo)) {
      const eq = await equiparItem(uid, resultado.item)
      jaEquipado = eq.sucesso
    }

    return { sucesso: true, item: resultado.item, jaEquipado }
  } catch (err) {
    console.error('Erro ao abrir caixa misteriosa:', err)
    return { sucesso: false, erro: 'Erro ao abrir a caixa. Tente novamente.' }
  }
}

/**
 * Item equipado de um tipo para um perfil (doc users/{uid}).
 * Lê `itensEquipados[tipo]`; se o tipo não estiver lá, cai para o
 * `itemEquipado` LEGADO (um só item por vez) quando for do mesmo tipo.
 * @param {Object} perfil - doc users/{uid} (ou objeto com esses campos)
 * @param {string} tipo - 'titulo' | 'moldura' | 'tema' | 'banner' | 'cor-nick'
 * @returns {Object|null} item do catálogo ou null
 */
export function itemEquipadoPorTipo(perfil, tipo) {
  if (!perfil || !tipo) return null
  const mapa = perfil.itensEquipados
  if (mapa && typeof mapa === 'object' && typeof mapa[tipo] === 'string') {
    const item = buscarItemPorId(mapa[tipo])
    if (item) return item
  }
  const antigo = perfil.itemEquipado
  if (antigo && antigo.tipo === tipo && typeof antigo.id === 'string') {
    return buscarItemPorId(antigo.id) || null
  }
  return null
}

/**
 * Cor do nickname equipada para um perfil (ou null = cor padrão).
 * @param {Object} perfil
 * @returns {string|null} cor hex ou null
 */
export function corNickname(perfil) {
  const item = itemEquipadoPorTipo(perfil, 'cor-nick')
  return item ? item.cor : null
}

/**
 * Banner equipado para um perfil (ou null).
 * @param {Object} perfil
 * @returns {Object|null} item de banner do catálogo ou null
 */
export function bannerEquipado(perfil) {
  return itemEquipadoPorTipo(perfil, 'banner')
}

/**
 * Cor do tema equipado para um perfil (ou null = tema padrão verde).
 * A cor do tema vira a cor de destaque do app inteiro (variável
 * --cor-tema-rgb lida pelo `brand` do Tailwind) — por isso equipar o
 * Tema Fogo deixa os verdes do app vermelhos, e tirar o tema volta
 * o verde original.
 * @param {Object} perfil
 * @returns {string|null} cor hex do tema ou null
 */
export function corTemaEquipado(perfil) {
  const item = itemEquipadoPorTipo(perfil, 'tema')
  return item ? item.cor : null
}

/**
 * Converte uma cor hex ('#ef4444') no triplo 'R G B' ('239 68 68')
 * que a variável CSS --cor-tema-rgb espera. Hex curto ('#f00') e
 * valor inválido caem para o verde padrão (0 255 135).
 * @param {string} hex
 * @returns {string} 'R G B' com valores 0-255
 */
export function hexParaRgbTriplo(hex) {
  if (typeof hex !== 'string') return '0 255 135'
  let h = hex.replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '0 255 135'
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `${r} ${g} ${b}`
}

/**
 * Estilo da FAIXA de banner (componente FaixaBanner).
 *
 * Faixa 3:1 do banner equipado no topo do cartão (Perfil, Home e
 * Perfil Público). A imagem é renderizada com <img> + object-fit
 * `contain` (ver FaixaBanner.jsx), então ela aparece INTEIRA, sem
 * corte e sem distorção — mesmo que um banner futuro não tenha exatos
 * 3:1 (ex.: stickman-terra, 2640x864 = 3,06:1). Com imagem, o fundo
 * da faixa é o escuro da própria imagem (#0D0E15), então as laterais
 * do `contain` somem no fundo; sem imagem (banner de gradiente), a
 * faixa é o próprio gradiente. A faixa é usada na prévia da Loja; nos
 * cartões (Perfil, Home e Perfil Público) o banner é o fundo do cartão,
 * por baixo do conteúdo, com um véu escuro para o texto continuar legível.
 * @param {Object|null} banner - item de banner do catálogo ou null
 * @returns {Object|null} estilo inline para a faixa, ou null
 */
/**
 * Fundo do cartão com o banner equipado (Perfil, Home e Perfil Público).
 *
 * O banner fica POR BAIXO do conteúdo do cartão (nome, XP, atributos):
 * a imagem cobre o cartão (`cover`, ancorada à direita para a figura
 * continuar visível) e um véu escuro por cima dela garante que o texto
 * continue legível. Sem banner equipado, o cartão fica com a cor sólida.
 * @param {Object|null} banner - item de banner do catálogo ou null
 * @param {string} corFundo - cor sólida quando não há banner
 * @returns {Object} estilo inline para o cartão
 */
export function estiloFundoBanner(banner, corFundo = '#181926') {
  if (!banner) return { backgroundColor: corFundo }
  if (banner.imagem) {
    const camadas = banner.gradiente ? `url(${banner.imagem}), ${banner.gradiente}` : `url(${banner.imagem})`
    return {
      backgroundImage: camadas,
      backgroundSize: 'cover',
      backgroundPosition: 'right center',
      backgroundColor: corFundo,
    }
  }
  return { backgroundImage: banner.gradiente, backgroundColor: corFundo }
}

export function estiloFaixaBanner(banner) {
  if (!banner) return null
  return {
    width: '100%',
    aspectRatio: '3 / 1',
    overflow: 'hidden',
    position: 'relative',
    background: banner.imagem ? '#0D0E15' : banner.gradiente || '#181926',
  }
}

/**
 * Figurinhas (emotes) compradas por um perfil, na ordem do catálogo.
 * @param {Object} perfil
 * @returns {Array<Object>} itens de emote comprados
 */
export function emotesComprados(perfil) {
  const comprados = Array.isArray(perfil?.itensComprados) ? perfil.itensComprados : []
  if (comprados.length === 0) return []
  const set = new Set(comprados)
  const doCatalogo = ITENS_LOJA.filter((item) => item.tipo === 'emote' && set.has(item.id))
  // Figurinhas exclusivas de sábado já compradas (reconstruídas pelo ID).
  const deSabado = comprados
    .filter((id) => ehItemSabado(id))
    .map((id) => buscarItemSabado(id))
    .filter((item) => item && item.tipo === 'emote')
  return [...doCatalogo, ...deSabado]
}

// SEGURANÇA (FUNC-5, auditoria XSS 10/12/2026): figurinhas válidas do
// catálogo. A regra do Firestore aceita QUALQUER string de 1–20 chars
// no campo `emote` da mensagem — um atacante podia enviar `emote` com
// texto arbitrário e ele seria renderizado GRANDE (text-5xl) no chat da
// vítima, como se fosse figurinha. O ChatScreen só renderiza o balão de
// figurinha quando o valor está nesta allowlist; qualquer outro valor
// cai no balão de texto normal (que é escapado pelo JSX).
const EMOTES_CATALOGO = new Set(
  ITENS_LOJA.filter((item) => item.tipo === 'emote').map((item) => item.icone)
)

/**
 * @param {unknown} icone - valor do campo `emote` da mensagem
 * @returns {boolean} true só se for uma figurinha do catálogo ou uma
 *   figurinha exclusiva de sábado (conjunto fechado de emojis —
 *   continua impossível injetar texto arbitrário como figurinha)
 */
export function ehEmoteValido(icone) {
  return typeof icone === 'string' && (EMOTES_CATALOGO.has(icone) || EMOTES_SABADO.has(icone))
}

/**
 * Aplica a cor do tema na tela IMEDIATAMENTE (otimista), sem esperar a
 * transação do Firestore voltar — era essa espera que fazia trocar de
 * tema parecer lento. Retorna função que desfaz, para o caso de a
 * escrita falhar. O AuthContext reaplica a cor certa quando o perfil
 * atualizado chega, então o estado final é sempre o do banco.
 * @param {string|null} cor - hex do tema novo, ou null = verde padrão
 * @returns {() => void} desfaz a aplicação otimista
 */
function aplicarTemaOtimista(cor) {
  if (typeof document === 'undefined') return () => {}
  const raiz = document.documentElement
  const anterior = raiz.style.getPropertyValue('--cor-tema-rgb')
  if (cor) {
    raiz.style.setProperty('--cor-tema-rgb', hexParaRgbTriplo(cor))
  } else {
    raiz.style.removeProperty('--cor-tema-rgb')
  }
  return () => {
    if (anterior) {
      raiz.style.setProperty('--cor-tema-rgb', anterior)
    } else {
      raiz.style.removeProperty('--cor-tema-rgb')
    }
  }
}

/**
 * Equipa um item já comprado: grava `itensEquipados.<tipo> = id` no
 * documento do usuário. Equipar é POR TIPO: título, moldura, tema,
 * banner e cor de nick ficam equipados ao mesmo tempo, cada um no
 * seu tipo. Emotes não são equipáveis (são usados direto no chat).
 * @param {string} uid
 * @param {Object} item - item do catálogo (ITENS_LOJA)
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function equiparItem(uid, item) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  // O item é sempre resolvido no catálogo pelo id (CR-2): o tipo e o id
  // usados são os do catálogo, nunca os do argumento.
  const itemCatalogo = buscarItemPorId(item?.id)
  if (!itemCatalogo) {
    return { sucesso: false, erro: 'Item inválido.' }
  }
  if (!TIPOS_EQUIPAVEIS.includes(itemCatalogo.tipo)) {
    return { sucesso: false, erro: 'Este item não pode ser equipado.' }
  }

  const desfazerTema = itemCatalogo.tipo === 'tema'
    ? aplicarTemaOtimista(itemCatalogo.cor)
    : null
  try {
    const userRef = doc(db, 'users', uid)
    // Transação: lê, limpa a coleção (auto-cura — ver limpezaColecao)
    // e grava o mapa de equipados inteiro já limpo, com o item novo.
    // Sem a limpeza, uma entrada inválida antiga no mapa negava até
    // equipar um item comprado normalmente.
    const resultado = await runTransaction(db, async (txn) => {
      const snap = await txn.get(userRef)
      if (!snap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }

      const dados = snap.data()
      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []
      if (!comprados.includes(itemCatalogo.id)) {
        return { sucesso: false, erro: 'Você ainda não comprou este item.' }
      }

      const extras = limpezaColecao(dados, comprados)
      const equipadosBase = extras.itensEquipados
        || (dados.itensEquipados && typeof dados.itensEquipados === 'object' && !Array.isArray(dados.itensEquipados)
          ? dados.itensEquipados
          : {})
      txn.update(userRef, {
        ...extras,
        itensEquipados: { ...equipadosBase, [itemCatalogo.tipo]: itemCatalogo.id },
      })
      return { sucesso: true }
    })
    if (!resultado.sucesso && desfazerTema) desfazerTema()
    return resultado
  } catch (err) {
    if (desfazerTema) desfazerTema()
    console.error('Erro ao equipar item:', err)
    return { sucesso: false, erro: 'Erro ao equipar o item. Tente novamente.' }
  }
}

/**
 * Desequipa um tipo (volta ao original): remove `itensEquipados[tipo]`
 * do documento do usuário, então os leitores caem para o padrão — título
 * do nível, avatar sem moldura, tema verde, banner sólido, nick branco.
 * O item continua comprado (fica na coleção, pode equipar de novo).
 * Também limpa o `itemEquipado` LEGADO quando ele for deste tipo, para
 * o fallback não ressuscitar o item antigo. As regras validam o mapa
 * DEPOIS da escrita, e um mapa menor continua válido — nenhuma regra
 * nova é necessária.
 * @param {string} uid
 * @param {string} tipo - 'titulo' | 'moldura' | 'tema' | 'banner' | 'cor-nick'
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function desequiparItem(uid, tipo) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  if (!TIPOS_EQUIPAVEIS.includes(tipo)) {
    return { sucesso: false, erro: 'Tipo inválido.' }
  }

  const desfazerTema = tipo === 'tema' ? aplicarTemaOtimista(null) : null
  try {
    const userRef = doc(db, 'users', uid)
    // Transação com a mesma auto-cura do equipar (limpezaColecao):
    // grava o mapa inteiro limpo, sem o tipo desequipada.
    const resultado = await runTransaction(db, async (txn) => {
      const snap = await txn.get(userRef)
      if (!snap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }

      const dados = snap.data()
      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []
      const extras = limpezaColecao(dados, comprados)
      const equipadosBase = {
        ...(extras.itensEquipados
          || (dados.itensEquipados && typeof dados.itensEquipados === 'object' && !Array.isArray(dados.itensEquipados)
            ? dados.itensEquipados
            : {})),
      }
      delete equipadosBase[tipo]
      const atualizacoes = {
        ...extras,
        itensEquipados: equipadosBase,
      }
      const legado = dados.itemEquipado
      if (legado && legado.tipo === tipo) {
        atualizacoes.itemEquipado = deleteField()
      }
      txn.update(userRef, atualizacoes)
      return { sucesso: true }
    })
    if (!resultado.sucesso && desfazerTema) desfazerTema()
    return resultado
  } catch (err) {
    if (desfazerTema) desfazerTema()
    console.error('Erro ao desequipar item:', err)
    return { sucesso: false, erro: 'Erro ao remover o item. Tente novamente.' }
  }
}

/**
 * Equipa todos os itens de um conjunto (um por tipo). Só equipa os que
 * o usuário já comprou; os demais são ignorados.
 * @param {string} uid
 * @param {Object} conjunto - item de CONJUNTOS_LOJA
 * @returns {Promise<{ sucesso: boolean, equipados?: number, erro?: string }>}
 */
export async function equiparConjunto(uid, conjunto) {
  if (!uid || !conjunto || !Array.isArray(conjunto.itens)) {
    return { sucesso: false, erro: 'Conjunto inválido.' }
  }
  let equipados = 0
  for (const id of conjunto.itens) {
    const item = buscarItemPorId(id)
    if (!item) continue
    const resultado = await equiparItem(uid, item)
    if (resultado.sucesso) equipados += 1
  }
  if (equipados === 0) {
    return { sucesso: false, erro: 'Você ainda não comprou os itens deste conjunto.' }
  }
  return { sucesso: true, equipados }
}

/**
 * Compra um conjunto: UMA transação que desconta o preço cheio do
 * conjunto das moedas e adiciona TODOS os ids do conjunto em
 * itensComprados (só os que ainda não tem). NUNCA mexe em xp.
 * O preço e os itens são SEMPRE os do catálogo (buscarConjuntoPorId)
 * — nunca os do argumento (CR-2).
 * @param {string} uid
 * @param {Object} conjunto - conjunto do catálogo (CONJUNTOS_LOJA) ou { id }
 * @returns {Promise<{ sucesso: boolean, jaComprado?: boolean, erro?: string, novos?: Array<string> }>}
 */
export async function comprarConjunto(uid, conjunto) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  const conjuntoCatalogo = buscarConjuntoPorId(conjunto?.id)
  if (!conjuntoCatalogo) {
    return { sucesso: false, erro: 'Conjunto inválido.' }
  }
  const preco = conjuntoCatalogo.preco
  const itensConjunto = conjuntoCatalogo.itens

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []
      const novos = itensConjunto.filter((id) => id && !comprados.includes(id))

      if (novos.length === 0) {
        return { sucesso: false, jaComprado: true }
      }

      const moedas = dados.moedas || 0
      if (moedas < preco) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      // Só moedas são descontadas — o XP do ranking não é tocado.
      txn.update(userRef, {
        moedas: increment(-preco),
        itensComprados: arrayUnion(...novos),
        ...limpezaColecao(dados, [...comprados, ...novos]),
      })

      return { sucesso: true, novos }
    })

    return resultado
  } catch (err) {
    console.error('Erro ao comprar conjunto:', err)
    return { sucesso: false, erro: 'Erro ao comprar o conjunto. Tente novamente.' }
  }
}

/**
 * Presenteia um amigo com um item: UMA transação que desconta o preço
 * das moedas de QUEM PRESENTEIA e adiciona o id em itensComprados do
 * AMIGO. Depois da transação, cria uma notificação para o destinatário.
 * Não deixa presentear a si mesmo nem um item que o amigo já tem.
 * O preço é SEMPRE o do catálogo (buscarItemPorId) — nunca o do
 * argumento (CR-2).
 * @param {string} uidPresenteador
 * @param {string} uidDestinatario
 * @param {Object} item - item do catálogo (ITENS_LOJA) ou { id }
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function presentearItem(uidPresenteador, uidDestinatario, item) {
  if (!uidPresenteador || !uidDestinatario) {
    return { sucesso: false, erro: 'Usuário não autenticado' }
  }
  if (uidPresenteador === uidDestinatario) {
    return { sucesso: false, erro: 'Você não pode presentear a si mesmo.' }
  }
  const itemCatalogo = buscarItemPorId(item?.id)
  if (!itemCatalogo) {
    return { sucesso: false, erro: 'Item inválido.' }
  }
  // Exclusivo de sábado não é presenteável: quem quer, compra no
  // sábado (as regras de presente também só aceitam o catálogo fixo).
  if (itemCatalogo.exclusivoSabado) {
    return { sucesso: false, erro: 'Item exclusivo de sábado não pode ser presenteado.' }
  }
  // Figurinha fora da semana também não presenteia (a rotação vale
  // para qualquer caminho de compra; regras espelham).
  if (itemCatalogo.tipo === 'emote' && !ehFigurinhaDaSemana(itemCatalogo.id)) {
    return { sucesso: false, erro: 'Esta figurinha não está na loja nesta semana. As figurinhas renovam toda segunda!' }
  }
  const preco = itemCatalogo.preco
  const itemId = itemCatalogo.id

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const quemRef = doc(db, 'users', uidPresenteador)
      const amigoRef = doc(db, 'users', uidDestinatario)
      const [quemSnap, amigoSnap] = await Promise.all([txn.get(quemRef), txn.get(amigoRef)])

      if (!quemSnap.exists() || !amigoSnap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const moedas = quemSnap.data().moedas || 0
      if (moedas < preco) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      const compradosAmigo = Array.isArray(amigoSnap.data().itensComprados)
        ? amigoSnap.data().itensComprados
        : []
      if (compradosAmigo.includes(itemId)) {
        return { sucesso: false, erro: 'Seu amigo já tem este item.' }
      }

      txn.update(quemRef, { moedas: increment(-preco) })
      txn.update(amigoRef, { itensComprados: arrayUnion(itemId) })

      return {
        sucesso: true,
        apelidoQuem: quemSnap.data().nickname || quemSnap.data().nome || 'um amigo',
      }
    })

    if (resultado.sucesso) {
      await notificarPresente(uidDestinatario, resultado.apelidoQuem, itemCatalogo.nome)
    }
    return resultado
  } catch (err) {
    console.error('Erro ao presentear item:', err)
    return { sucesso: false, erro: 'Erro ao enviar o presente. Tente novamente.' }
  }
}

/**
 * Presenteia um amigo com um conjunto: UMA transação que desconta o
 * preço cheio do conjunto de quem presenteia e adiciona os ids do
 * conjunto (só os que o amigo ainda não tem) em itensComprados do
 * amigo. Depois, notifica o destinatário.
 * O preço e os itens são SEMPRE os do catálogo (buscarConjuntoPorId)
 * — nunca os do argumento (CR-2).
 * @param {string} uidPresenteador
 * @param {string} uidDestinatario
 * @param {Object} conjunto - conjunto do catálogo (CONJUNTOS_LOJA) ou { id }
 * @returns {Promise<{ sucesso: boolean, erro?: string, novos?: Array<string> }>}
 */
export async function presentearConjunto(uidPresenteador, uidDestinatario, conjunto) {
  if (!uidPresenteador || !uidDestinatario) {
    return { sucesso: false, erro: 'Usuário não autenticado' }
  }
  if (uidPresenteador === uidDestinatario) {
    return { sucesso: false, erro: 'Você não pode presentear a si mesmo.' }
  }
  const conjuntoCatalogo = buscarConjuntoPorId(conjunto?.id)
  if (!conjuntoCatalogo) {
    return { sucesso: false, erro: 'Conjunto inválido.' }
  }
  const preco = conjuntoCatalogo.preco
  const itensConjunto = conjuntoCatalogo.itens

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const quemRef = doc(db, 'users', uidPresenteador)
      const amigoRef = doc(db, 'users', uidDestinatario)
      const [quemSnap, amigoSnap] = await Promise.all([txn.get(quemRef), txn.get(amigoRef)])

      if (!quemSnap.exists() || !amigoSnap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const moedas = quemSnap.data().moedas || 0
      if (moedas < preco) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      const compradosAmigo = Array.isArray(amigoSnap.data().itensComprados)
        ? amigoSnap.data().itensComprados
        : []
      const novos = itensConjunto.filter((id) => id && !compradosAmigo.includes(id))
      if (novos.length === 0) {
        return { sucesso: false, erro: 'Seu amigo já tem todos os itens deste conjunto.' }
      }

      txn.update(quemRef, { moedas: increment(-preco) })
      txn.update(amigoRef, { itensComprados: arrayUnion(...novos) })

      return {
        sucesso: true,
        novos,
        apelidoQuem: quemSnap.data().nickname || quemSnap.data().nome || 'um amigo',
      }
    })

    if (resultado.sucesso) {
      await notificarPresente(uidDestinatario, resultado.apelidoQuem, conjuntoCatalogo.nome)
    }
    return resultado
  } catch (err) {
    console.error('Erro ao presentear conjunto:', err)
    return { sucesso: false, erro: 'Erro ao enviar o presente. Tente novamente.' }
  }
}

// Notificação de presente para o destinatário. Best-effort: uma falha
// aqui nunca desfaz o presente (a transação já foi confirmada).
async function notificarPresente(uidDestinatario, apelidoQuem, nomePresente) {
  try {
    const { criarNotificacao } = await import('./notificacoes')
    await criarNotificacao(uidDestinatario, {
      tipo: 'geral',
      titulo: 'Você ganhou um presente!',
      texto: `@${apelidoQuem} te presenteou com ${nomePresente}.`,
      chaveUnica: `presente_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      rota: 'loja',
    })
  } catch (err) {
    console.error('Erro ao notificar presente:', err)
  }
}
