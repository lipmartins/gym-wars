import { FileText, ShieldCheck } from 'lucide-react'
import { POLITICA_PRIVACIDADE, TERMOS_DE_USO } from '../utils/documentosLegais'

// Página pública de documento legal (Política de Privacidade ou
// Termos de Uso). Acessível sem login pelas rotas /privacidade e
// /termos, e também de dentro do app (Perfil → Menu).
export default function DocumentoLegalScreen({ tipo, onNavigate }) {
  const documento = tipo === 'termos' ? TERMOS_DE_USO : POLITICA_PRIVACIDADE
  const outro =
    tipo === 'termos'
      ? { tela: 'privacidade', rotulo: 'Política de Privacidade', Icone: ShieldCheck }
      : { tela: 'termos', rotulo: 'Termos de Uso', Icone: FileText }

  return (
    <article className="space-y-4 pb-4">
      <div className="bg-cardBg p-5 rounded-xl border border-gray-800 space-y-2">
        <h1 className="text-xl font-black text-white">{documento.titulo}</h1>
        <p className="text-xs font-bold text-brand">{documento.versao}</p>
        <p className="text-sm text-gray-300 leading-relaxed">{documento.intro}</p>
      </div>

      {documento.secoes.map((secao) => (
        <section
          key={secao.titulo}
          className="bg-cardBg p-5 rounded-xl border border-gray-800 space-y-2"
        >
          <h2 className="text-sm font-black text-white">{secao.titulo}</h2>
          {secao.paragrafos.map((paragrafo, indice) => (
            <p key={indice} className="text-sm text-gray-300 leading-relaxed">
              {paragrafo}
            </p>
          ))}
        </section>
      ))}

      <button
        type="button"
        onClick={() => onNavigate && onNavigate(outro.tela)}
        className="w-full flex items-center justify-center gap-2 bg-gray-900/50 border border-gray-800 rounded-xl p-3 text-sm font-bold text-gray-200 hover:border-brand transition-colors"
      >
        <outro.Icone className="icone text-brand" aria-hidden="true" />
        Ver também: {outro.rotulo}
      </button>
    </article>
  )
}
