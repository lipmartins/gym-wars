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
      <div className="w-[4.5rem] h-[4.5rem] rounded-[1.25rem] bg-[#181926] border border-[#262a3d] flex items-center justify-center" aria-hidden="true">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#00FF87" strokeWidth="2" strokeLinecap="round">
          <path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11" />
        </svg>
      </div>
      <div className="text-2xl font-black tracking-wide">
        Gym <span className="text-[#00FF87]">Wars</span>
      </div>
      <div
        className="w-7 h-7 rounded-full border-[3px] border-[#262a3d] border-t-[#00FF87] animate-spin motion-reduce:[animation-duration:2.4s]"
        aria-hidden="true"
      />
      <div className="text-sm text-gray-400 font-semibold">A carregar...</div>
    </div>
  )
}
