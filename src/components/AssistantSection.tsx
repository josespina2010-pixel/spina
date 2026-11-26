import { useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../types/catalog.ts';

const TEST_PROMPTS = [
  '¿Dónde encuentro libros de ciencia ficción registrados?',
  '¿Qué libros externos hay de Julio Verne?',
  '¿Qué bibliotecas o librerías están cerca del Centro Histórico de Asunción?',
];

const TOOL_LABELS: Record<string, string> = {
  consultar_catalogo: 'Catálogo del sistema',
  listar_establecimientos: 'Establecimientos en Asunción',
  buscar_open_library: 'API Open Library',
};

export function AssistantSection() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hola, soy el asistente bibliográfico de BiblioAsunción. Puedo consultar en tiempo real los libros y establecimientos registrados en Asunción, y buscar títulos externos en Open Library. ¿Qué te gustaría consultar?',
      timestamp: new Date().toLocaleTimeString('es-PY', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString('es-PY', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo obtener respuesta del asistente.');
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toLocaleTimeString('es-PY', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      setError(
        (err as Error).message || 'Ocurrió un error al consultar la API de Gemini.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleClear = () => {
    setMessages([messages[0]]);
    setError(null);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500 font-medium">
            Asistente con Gemini API
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917] mt-1">
            Asistente Bibliográfico Inteligente
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Responde preguntas abiertas consultando directamente los datos registrados del sistema y la API externa de Open Library mediante llamadas a funciones reales.
          </p>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Limpiar conversación</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Sidebar with Test Prompts */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
            <h3 className="font-serif text-base font-semibold text-[#1C1917]">
              Consultas de prueba sugeridas
            </h3>
            <p className="text-xs text-stone-600">
              Haz clic en cualquiera de estas consultas para probar la lectura en vivo del catálogo y de Open Library:
            </p>
            <div className="space-y-2">
              {TEST_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => sendMessage(prompt)}
                  className="w-full text-left p-3 rounded-lg border border-stone-200 bg-[#FAF8F4] hover:bg-[#F2EDE4] text-xs font-medium text-[#1C1917] transition-colors disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2 text-xs text-stone-600">
            <p className="font-semibold text-[#1C1917]">
              Fuentes conectadas al asistente
            </p>
            <p>· Catálogo local y disponibilidad en tiempo real</p>
            <p>· Directorio geográfico de Asunción (direcciones y coordenadas)</p>
            <p>· Buscador externo Open Library</p>
          </div>
        </aside>

        {/* Chat Area */}
        <div className="lg:col-span-8 bg-white border border-stone-200 rounded-xl flex flex-col h-[540px]">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#FAF8F4] border border-stone-200 text-[#1C1917]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[11px] opacity-75">
                    <span className="font-medium inline-flex items-center gap-1">
                      {msg.role === 'assistant' && (
                        <MessageSquare className="w-3 h-3" />
                      )}
                      {msg.role === 'user' ? 'Tú' : 'Asistente BiblioAsunción'}
                    </span>
                    <span className="tabular-nums">{msg.timestamp}</span>
                  </div>

                  <div className="whitespace-pre-wrap leading-relaxed text-[14px]">
                    {msg.content}
                  </div>

                  {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                    <div className="pt-1.5 border-t border-stone-200/70 text-[11px] text-stone-500">
                      Consultó:{' '}
                      {msg.toolsUsed
                        .map((t) => TOOL_LABELS[t] || t)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-[#FAF8F4] border border-stone-200 rounded-xl px-4 py-3 text-xs text-stone-600 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B4332]" />
                  <span>Consultando datos del sistema y redactando respuesta...</span>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-700 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-stone-200 p-3 flex items-center gap-2 bg-[#FAF8F4] rounded-b-xl"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu consulta sobre libros, géneros o librerías de Asunción..."
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
