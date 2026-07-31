import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send, Trash2, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase, type Message } from '@/lib/supabase';
import { gerarChatPrivadoId } from '@/lib/constants';

type ChatContext = { tipo: 'grupo' | 'amigo'; id: string; title: string };

export default function ChatScreen({
  context,
  onBack,
}: {
  context: ChatContext;
  onBack: () => void;
}) {
  const { user, profile } = useAuth();
  const { show } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const chatId =
    context.tipo === 'amigo' && profile
      ? gerarChatPrivadoId(profile.nickname, context.id)
      : context.id;

  useEffect(() => {
    if (!user || !profile) return;
    let channel;
    if (context.tipo === 'grupo') {
      channel = supabase
        .channel(`group_msgs:${context.id}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'group_messages', filter: `group_id=eq.${context.id}` },
          (payload) => {
            setMessages((prev) => [...prev, payload.new as Message]);
          },
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'group_messages', filter: `group_id=eq.${context.id}` },
          () => {
            loadMessages();
          },
        )
        .subscribe();
    } else {
      channel = supabase
        .channel(`priv_msgs:${chatId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'private_messages', filter: `chat_id=eq.${chatId}` },
          (payload) => {
            setMessages((prev) => [...prev, payload.new as Message]);
          },
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'private_messages', filter: `chat_id=eq.${chatId}` },
          () => {
            loadMessages();
          },
        )
        .subscribe();
    }
    loadMessages();
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, context.id, context.tipo, chatId]);

  async function loadMessages() {
    if (context.tipo === 'grupo') {
      const { data } = await supabase
        .from('group_messages')
        .select('*')
        .eq('group_id', context.id)
        .order('created_at', { ascending: true });
      setMessages((data as Message[]) ?? []);
    } else {
      const { data } = await supabase
        .from('private_messages')
        .select('*')
        .eq('chat_id', chatId)
        .order('created_at', { ascending: true });
      setMessages((data as Message[]) ?? []);
    }
  }

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [messages]);

  async function enviar() {
    if (!user || !profile) return;
    const texto = input.trim();
    if (!texto) return;
    setBusy(true);
    if (context.tipo === 'grupo') {
      const { error } = await supabase.from('group_messages').insert({
        group_id: context.id,
        nickname: profile.nickname,
        texto,
      });
      if (error) show('Erro ao enviar mensagem.', 'error');
    } else {
      const { error } = await supabase.from('private_messages').insert({
        chat_id: chatId,
        nickname: profile.nickname,
        texto,
      });
      if (error) show('Erro ao enviar mensagem.', 'error');
    }
    setInput('');
    setBusy(false);
  }

  async function apagar(msgId: string) {
    if (!confirm('Deseja apagar esta mensagem?')) return;
    if (context.tipo === 'grupo') {
      await supabase.from('group_messages').delete().eq('id', msgId);
    } else {
      await supabase.from('private_messages').delete().eq('id', msgId);
    }
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
  }

  return (
    <div className="space-y-3 animate-fade-in flex flex-col h-[calc(100vh-140px)]">
      <div className="flex justify-between items-center border-b border-gray-800 pb-2">
        <button onClick={onBack} className="text-xs text-brand flex items-center gap-1.5 hover:opacity-80">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </button>
        <h2 className="text-base font-bold text-brand truncate max-w-[60%] text-center">{context.title}</h2>
        <span className="w-12" />
      </div>

      <div
        ref={boxRef}
        className="bg-cardBg p-4 rounded-2xl border border-gray-800 flex-1 overflow-y-auto space-y-3 flex flex-col"
      >
        {messages.length === 0 && (
          <p className="text-xs text-gray-500 text-center self-center mt-auto mb-auto">Nenhuma mensagem ainda. Diga olá!</p>
        )}
        {messages.map((msg) => {
          const souEu = msg.nickname === profile?.nickname;
          return (
            <div key={msg.id} className={`flex flex-col ${souEu ? 'items-end' : 'items-start'} group`}>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[10px] text-gray-400">@{msg.nickname}</span>
                {souEu && (
                  <button
                    onClick={() => apagar(msg.id)}
                    className="text-gray-600 hover:text-red-400 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div
                className={`p-3 rounded-2xl max-w-[85%] text-xs ${
                  souEu ? 'bg-brand text-black rounded-br-md' : 'bg-gray-800 text-white rounded-bl-md'
                }`}
              >
                {msg.texto}
                {msg.foto && (
                  <img src={msg.foto} alt="check-in" className="mt-2 rounded-lg max-h-40 w-full object-cover" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && enviar()}
          placeholder="Digite sua mensagem..."
          className="flex-1 bg-darkBg border border-gray-700 p-3 rounded-xl text-sm text-white focus:outline-none focus:border-brand transition-colors"
        />
        <button
          onClick={enviar}
          disabled={busy || !input.trim()}
          className="bg-brand text-black font-bold px-4 rounded-xl hover:opacity-90 disabled:opacity-50 flex items-center justify-center"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
