import React, { useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { uploadFotoUsuario } from '../utils/photoStorage'
import { atualizarDadosPrivados } from '../utils/perfilPrivado'
import EstadoVazio from '../components/EstadoVazio'
import { History, LoaderCircle, Plus } from 'lucide-react'

const POSICOES = [
  { id: 'frente', label: 'Frente' },
  { id: 'lado', label: 'Lado' },
  { id: 'costas', label: 'Costas' },
]

export default function FotosScreen() {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()
  const [uploadingPos, setUploadingPos] = useState(null)
  const refs = useRef({})

  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar suas fotos...</p>
        </div>
      </section>
    )
  }

  const historico = usuarioDados.historicoFotos || []

  const handleSalvar = async (e, pos) => {
    const file = e.target.files?.[0]
    if (!file || !user?.uid) return
    setUploadingPos(pos)

    try {
      const url = await uploadFotoUsuario(user.uid, file, 'evolucao')
      const dataHoje = new Date().toLocaleDateString('pt-BR')

      const nova = {
        foto: url,
        posicao: pos,
        data: dataHoje,
        // eslint-disable-next-line react-hooks/purity -- Date.now() roda no handler de upload, não durante o render
        ts: Date.now(),
      }

      const novoHist = [nova, ...(usuarioDados.historicoFotos || [])]

      // O histórico de fotos é dado pessoal: vai para o documento privado
      // (só o dono lê), nunca para o documento público.
      const res = await atualizarDadosPrivados(user.uid, { historicoFotos: novoHist })
      if (!res.sucesso) {
        throw new Error(res.erro || 'Erro ao salvar foto.')
      }

      toast.showToast('Foto registrada com sucesso!', 'success')
    } catch (err) {
      console.error("Erro ao salvar foto:", err)
      toast.showToast('Erro ao salvar foto: ' + (err.message || ''), 'error')
    } finally {
      setUploadingPos(null)
      if (refs.current[pos]) refs.current[pos].value = ''
    }
  }

  return (
    <section className="space-y-4 fade-in">
      <h2 className="text-2xl font-bold text-brand">Evolução Corporal</h2>
      <p className="text-xs text-gray-400">
        Registre fotos de Frente, Lado e Costas. Cada foto é salva com data sem apagar o histórico anterior!
      </p>

      <div className="grid grid-cols-3 gap-2">
        {POSICOES.map((p) => (
          <div key={p.id} className="bg-cardBg p-3 rounded-xl border border-gray-800 text-center space-y-2">
            <span className="text-xs font-bold text-gray-300 block">{p.label}</span>
            <input
              type="file"
              ref={(el) => (refs.current[p.id] = el)}
              accept="image/*"
              className="hidden"
              onChange={(e) => handleSalvar(e, p.id)}
            />
            <button
              onClick={() => refs.current[p.id]?.click()}
              disabled={uploadingPos === p.id}
              className="w-full bg-brand text-black font-bold text-xs py-2 rounded-lg flex items-center justify-center gap-1 disabled:opacity-50 hover:opacity-90 transition-all"
            >
              {uploadingPos === p.id ? (
                <><LoaderCircle className="icone animate-spin" aria-hidden="true" /> Enviando</>
              ) : (
                <><Plus className="icone" aria-hidden="true" /> Foto</>
              )}
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <h3 className="font-bold text-sm text-gray-300 flex items-center gap-2">
          <History className="icone text-brand" aria-hidden="true" /> Histórico Registrado
        </h3>
        <div className="space-y-3">
          {historico.length === 0 ? (
            <EstadoVazio
              icone="camera"
              titulo="Nenhuma foto registrada ainda."
              texto="Use os botões acima para registrar frente, lado e costas. Cada foto fica salva aqui com a data, sem apagar o histórico anterior."
            />
          ) : (
            historico.map((f, i) => (
              <div key={i} className="bg-cardBg p-3 rounded-xl border border-gray-800 flex items-center justify-between">
                <img src={f.foto} alt={f.posicao} loading="lazy" decoding="async" className="w-16 h-16 rounded object-cover border border-gray-700" />
                <div className="text-right">
                  <span className="text-xs font-bold text-brand uppercase block">{f.posicao}</span>
                  <span className="text-[10px] text-gray-400">{f.data}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
