import { CalendarDays } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { NOMES_MESES } from '@/lib/constants';

export default function CalendarScreen() {
  const { profile } = useAuth();
  if (!profile) return null;

  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  const primeiroDia = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const historico = profile.historico_dias || {};

  // Formata YYYY-MM-DD usando o fuso horário local e não UTC
  const diaLocal = String(hoje.getDate()).padStart(2, '0');
  const mesLocal = String(mes + 1).padStart(2, '0');
  const hojeStr = `${ano}-${mesLocal}-${diaLocal}`;

  const cells: React.ReactNode[] = [];
  for (let i = 0; i < primeiroDia; i++) cells.push(<div key={`empty-${i}`} />);

  for (let dia = 1; dia <= diasNoMes; dia++) {
    const diaPadded = String(dia).padStart(2, '0');
    const mesPadded = String(mes + 1).padStart(2, '0');
    const dataChave = `${ano}-${mesPadded}-${diaPadded}`;
    const status = historico[dataChave];

    let cls = 'bg-darkBg text-gray-400 border border-gray-800';
    if (status === 'treinou') cls = 'bg-emerald-500 text-black font-bold';
    else if (status === 'metas') cls = 'bg-blue-500 text-white font-bold';
    else if (dataChave < hojeStr) cls = 'bg-red-500/30 text-red-400 border border-red-500/30';

    cells.push(
      <div key={dia} className={`p-2 rounded-lg text-center ${cls}`}>
        {dia}
      </div>,
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
          <CalendarDays className="w-6 h-6" /> Agenda Fitness
        </h2>
        <span className="text-sm font-bold text-gray-300 capitalize bg-gray-800 px-3 py-1 rounded-lg border border-gray-700">
          {NOMES_MESES[mes]} de {ano}
        </span>
      </div>

      <div className="flex gap-4 text-xs justify-center bg-cardBg p-3 rounded-xl border border-gray-800">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Treinou
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" /> Metas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500/50 inline-block" /> Faltou
        </span>
      </div>

      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800">
        <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-gray-400 mb-2">
          <div>Dom</div><div>Seg</div><div>Ter</div><div>Qua</div><div>Qui</div><div>Sex</div><div>Sáb</div>
        </div>
        <div className="grid grid-cols-7 gap-2 text-center text-xs">
          {cells}
        </div>
      </div>
    </div>
  );
}
