import {
  Apple, Award, Bike, Brain, Camera, Check, Circle, Crown, Droplet,
  Dumbbell, Flame, FlameKindling, Flower2, Footprints, Gem, GlassWater,
  Heart, HeartPulse, Image, Leaf, Lock, Medal, Moon, Mountain, Palette,
  PersonArmsSpread, PersonRunning, PersonStanding, PersonWalking, Scale,
  ShieldHalf, Star, Sun, Trophy, Type, Users, Waves, Weight, Zap,
} from 'lucide-react'

// Ícones guardados como nome nos dados compartilhados (metas, missões,
// categorias de exercício, conquistas, ligas e itens da loja): os
// arquivos de dados guardam só o nome ('dumbbell', 'flame', ...) e
// este componente resolve para o desenho lucide correspondente.
// Antes eram classes de fonte de ícones carregada de CDN; agora o
// desenho vai embutido no bundle, sem requisição externa.
// Figurinha (emote) guarda o próprio emoji em `icone`: nome fora do
// mapa é exibido como texto, do mesmo jeito que já acontecia.
const ICONES = {
  apple: Apple,
  award: Award,
  bike: Bike,
  brain: Brain,
  camera: Camera,
  check: Check,
  circle: Circle,
  crown: Crown,
  droplet: Droplet,
  dumbbell: Dumbbell,
  flame: Flame,
  'flame-kindling': FlameKindling,
  'flower-2': Flower2,
  footprints: Footprints,
  gem: Gem,
  'glass-water': GlassWater,
  heart: Heart,
  'heart-pulse': HeartPulse,
  image: Image,
  leaf: Leaf,
  lock: Lock,
  medal: Medal,
  moon: Moon,
  mountain: Mountain,
  palette: Palette,
  'person-arms-spread': PersonArmsSpread,
  'person-running': PersonRunning,
  'person-standing': PersonStanding,
  'person-walking': PersonWalking,
  scale: Scale,
  'shield-half': ShieldHalf,
  star: Star,
  sun: Sun,
  trophy: Trophy,
  type: Type,
  users: Users,
  waves: Waves,
  weight: Weight,
  zap: Zap,
}

// Símbolos que eram sólidos na fonte antiga continuam preenchidos.
const PREENCHIDOS = new Set(['heart', 'star', 'circle'])

export default function Icone({ nome, className = '' }) {
  const Desenho = ICONES[nome]
  if (!Desenho) {
    return nome ? <span className={className} aria-hidden="true">{nome}</span> : null
  }
  return (
    <Desenho
      className={`icone ${className}`.trim()}
      fill={PREENCHIDOS.has(nome) ? 'currentColor' : 'none'}
      aria-hidden="true"
    />
  )
}
