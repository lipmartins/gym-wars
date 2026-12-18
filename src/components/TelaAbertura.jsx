// Splash de abertura: mesmo desenho da splash inline do index.html,
// para a troca HTML -> React -> app ser invisível. Usada enquanto a
// sessão resolve (AuthContext) — antes esse intervalo renderizava
// NADA (children gated por !loading, sem fallback), e a abertura era
// uma tela preta de vários segundos no celular (vídeo de 14 dez 2026:
// ~9s de preto até a tela de login).
export default function TelaAbertura() {
  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-[#0D0E15] text-white"
      role="status"
      aria-label="A carregar Gym Wars..."
    >
      <img src="/logo-gym-wars.png" alt="" width="220" height="220" className="max-w-[60vw] h-auto" aria-hidden="true" />
      <div
        className="w-7 h-7 rounded-full border-[3px] border-[#262a3d] border-t-[#00FF87] animate-spin motion-reduce:[animation-duration:2.4s]"
        aria-hidden="true"
      />
      <div className="text-sm text-gray-400 font-semibold">A carregar...</div>
    </div>
  )
}
