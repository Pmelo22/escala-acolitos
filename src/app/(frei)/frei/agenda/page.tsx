"use client";

import { useEffect, useState } from "react";

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  igreja: { nome: string; localizacao: string | null };
  instrucoes: Array<{ id: string; conteudo: string }>;
  escalas: Array<{
    id: string;
    usuario: { id: string; nome: string } | null;
    funcoes: Array<{ funcao: { nome: string } }>;
  }>;
}

export default function FreiAgendaPage() {
  const [missas, setMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [instrucaoAberta, setInstrucaoAberta] = useState<string | null>(null);
  const [textoInstrucao, setTextoInstrucao] = useState("");
  const [salvarErro, setSalvarErro] = useState<string | null>(null);

  async function reload() {
    const r = await fetch("/api/frei/missas");
    if (!r.ok) throw new Error("Erro ao carregar missas");
    const d = await r.json();
    if (d.sucesso) setMissas(d.missas);
  }

  useEffect(() => {
    reload()
      .catch(() => setError("Não foi possível carregar sua agenda."))
      .finally(() => setLoading(false));
  }, []);

  async function salvarInstrucao(missaId: string) {
    setSalvarErro(null);
    try {
      const res = await fetch("/api/frei/missas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missaId, conteudo: textoInstrucao }),
      });
      if (!res.ok) throw new Error();
      setInstrucaoAberta(null);
      setTextoInstrucao("");
      await reload().catch(() => {});
    } catch {
      setSalvarErro("Não foi possível salvar a instrução. Tente novamente.");
    }
  }

  if (loading) return <div className="p-8 text-sm text-gray-500">Carregando...</div>;

  if (error) return (
    <div className="p-8">
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">{error}</div>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Minha Agenda</h1>

      {missas.length === 0 ? (
        <p className="text-gray-400 text-center py-16">Nenhuma missa encontrada</p>
      ) : missas.map((m) => (
        <div key={m.id} className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="font-bold text-gray-900 text-lg">{m.igreja.nome}</p>
              <p className="text-sm text-gray-500">
                {new Date(m.data_hora).toLocaleDateString("pt-BR", {
                  weekday: "long", day: "2-digit", month: "long",
                })} às {new Date(m.data_hora).toLocaleTimeString("pt-BR", {
                  hour: "2-digit", minute: "2-digit",
                })}
              </p>
              {m.tipo === "ESPECIAL" && m.descricao && (
                <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full mt-1 inline-block">
                  {m.descricao}
                </span>
              )}
            </div>
            <button
              onClick={() => {
                setInstrucaoAberta(m.id);
                setTextoInstrucao(m.instrucoes[0]?.conteudo ?? "");
              }}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              {m.instrucoes.length > 0 ? "Editar instrução" : "Adicionar instrução"}
            </button>
          </div>

          {instrucaoAberta === m.id ? (
            <div className="mb-4">
              {salvarErro && (
                <p className="text-xs text-red-600 mb-2">{salvarErro}</p>
              )}
              <textarea
                value={textoInstrucao}
                onChange={(e) => setTextoInstrucao(e.target.value)}
                rows={3}
                placeholder="Ex: Trazer vela 7 dias, usar alba branca..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => salvarInstrucao(m.id)}
                  className="px-4 py-1.5 bg-blue-600 text-white text-sm rounded-lg font-medium hover:bg-blue-700"
                >
                  Salvar
                </button>
                <button
                  onClick={() => setInstrucaoAberta(null)}
                  className="px-4 py-1.5 bg-gray-100 text-gray-600 text-sm rounded-lg font-medium hover:bg-gray-200"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : m.instrucoes.length > 0 ? (
            <div className="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              {m.instrucoes[0].conteudo}
            </div>
          ) : null}

          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
              Acólitos escalados ({m.escalas.length})
            </p>
            {m.escalas.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhum acólito escalado ainda</p>
            ) : (
              <div className="space-y-1">
                {m.escalas.map((e) => (
                  <div key={e.id} className="flex items-center justify-between">
                    <span className="text-sm text-gray-700">{e.usuario?.nome ?? "—"}</span>
                    <div className="flex gap-1">
                      {e.funcoes.map((ef) => (
                        <span key={ef.funcao.nome} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                          {ef.funcao.nome}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
