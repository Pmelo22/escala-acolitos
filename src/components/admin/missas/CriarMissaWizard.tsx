"use client";

import { useRef, useState } from "react";
import { comprimirImagem } from "@/lib/comprimir-imagem";

interface Igreja { id: string; nome: string }
interface Frei   { id: string; nome: string }

interface Props {
  igrejas: Igreja[];
  freis:   Frei[];
  onSalvar: (data: {
    dataHora: string;
    tipo: "REGULAR" | "ESPECIAL";
    igrejaId: string;
    freiId?: string;
    vagasMinimas: number;
    descricao?: string;
  }) => Promise<void>;
  /** Cria uma nova igreja inline e retorna o registro criado (com id). */
  onCriarIgreja: (data: { nome: string; localizacao: string; foto_url: string }) => Promise<Igreja>;
  onFechar: () => void;
}

const WINE = "#8B2635";
const GOLD = "#C9973A";

const PASSOS = ["Data & Tipo", "Igreja & Celebrante", "Vagas & Confirmação"];

const HORAS   = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTOS = ["00", "15", "30", "45"];

const DIAS_SEMANA = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const MESES_NOMES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho",
                     "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function DateTimePicker({
  data, hora, minuto, onData, onHora, onMinuto,
}: {
  data: string; hora: string; minuto: string;
  onData: (v: string) => void; onHora: (v: string) => void; onMinuto: (v: string) => void;
}) {
  // Build mini calendar for the selected month
  const today = new Date();
  const [calMes, setCalMes] = useState(() => {
    if (data) {
      const d = new Date(data + "T12:00:00");
      return { mes: d.getMonth(), ano: d.getFullYear() };
    }
    return { mes: today.getMonth(), ano: today.getFullYear() };
  });

  const primeiroDia = new Date(calMes.ano, calMes.mes, 1).getDay();
  const ultimoDia   = new Date(calMes.ano, calMes.mes + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(primeiroDia).fill(null),
    ...Array.from({ length: ultimoDia }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  function toISO(dia: number) {
    return `${calMes.ano}-${String(calMes.mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }

  function navMes(delta: number) {
    setCalMes(prev => {
      let m = prev.mes + delta, a = prev.ano;
      if (m > 11) { m = 0; a++; }
      if (m < 0)  { m = 11; a--; }
      return { mes: m, ano: a };
    });
  }

  const todayISO = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;

  return (
    <div className="space-y-3">
      {/* Mini calendar */}
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        {/* Nav header */}
        <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200">
          <button type="button" onClick={() => navMes(-1)}
            className="p-1 rounded-lg hover:bg-slate-200 text-gray-500">
            <span className="material-symbols-outlined text-[18px]">chevron_left</span>
          </button>
          <span className="text-sm font-bold text-gray-800">
            {MESES_NOMES[calMes.mes]} {calMes.ano}
          </span>
          <button type="button" onClick={() => navMes(1)}
            className="p-1 rounded-lg hover:bg-slate-200 text-gray-500">
            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 px-2 pt-2">
          {DIAS_SEMANA.map(d => (
            <div key={d} className="text-center text-[10px] font-bold text-gray-400 pb-1">{d}</div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7 gap-y-0.5 px-2 pb-2">
          {cells.map((dia, i) => {
            if (!dia) return <div key={i} />;
            const iso    = toISO(dia);
            const isSel  = iso === data;
            const isHoje = iso === todayISO;
            const isPast = iso < todayISO;
            return (
              <button
                key={i}
                type="button"
                onClick={() => !isPast && onData(iso)}
                disabled={isPast}
                className={`h-8 w-full rounded-lg text-xs font-semibold transition-all
                  ${isPast ? "text-gray-300 cursor-not-allowed" : "hover:bg-slate-100 cursor-pointer"}
                  ${isSel ? "text-white" : isHoje ? "font-bold" : "text-gray-700"}
                `}
                style={isSel ? { backgroundColor: WINE } : isHoje && !isSel ? { color: WINE } : {}}
              >
                {dia}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time picker */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Horário</p>
        <div className="flex items-center gap-2">
          <select
            value={hora}
            onChange={e => onHora(e.target.value)}
            className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-center bg-slate-50 focus:outline-none focus:border-[#8B2635] appearance-none"
          >
            <option value="">--</option>
            {HORAS.map(h => <option key={h} value={h}>{h}h</option>)}
          </select>
          <span className="text-xl font-bold text-gray-400">:</span>
          <select
            value={minuto}
            onChange={e => onMinuto(e.target.value)}
            className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-center bg-slate-50 focus:outline-none focus:border-[#8B2635] appearance-none"
          >
            <option value="">--</option>
            {MINUTOS.map(m => <option key={m} value={m}>{m}min</option>)}
          </select>
          {data && hora && minuto && (
            <div className="flex-1 text-center py-2 rounded-xl text-xs font-bold text-white leading-tight"
                 style={{ backgroundColor: WINE }}>
              <div>{new Date(`${data}T${hora}:${minuto}:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}</div>
              <div>{hora}:{minuto}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CriarMissaWizard({ igrejas, freis, onSalvar, onCriarIgreja, onFechar }: Props) {
  const [passo, setPasso] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const [data,      setData]      = useState("");
  const [hora,      setHora]      = useState("");
  const [minuto,    setMinuto]    = useState("");
  const [tipo,      setTipo]      = useState<"REGULAR"|"ESPECIAL">("ESPECIAL");
  const [igrejaId,  setIgrejaId]  = useState("");
  const [freiId,    setFreiId]    = useState("");
  const [vagas,     setVagas]     = useState(2);
  const [descricao, setDescricao] = useState("");

  // Modo "nova igreja" (digitar um local que ainda não está cadastrado)
  const [modoNovaIgreja, setModoNovaIgreja] = useState(false);
  const [novaNome,  setNovaNome]  = useState("");
  const [novaMaps,  setNovaMaps]  = useState("");
  const [novaFoto,  setNovaFoto]  = useState<string | null>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);

  async function handleFotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setNovaFoto(await comprimirImagem(file));
    } catch {
      setErro("Não foi possível processar a imagem.");
    }
  }

  const dataHora = data && hora && minuto ? `${data}T${hora}:${minuto}:00` : "";

  // Sábado (6) e domingo (0) permitem Regular; outros dias são sempre Especial
  const diaSemana = data ? new Date(data + "T12:00:00").getDay() : -1;
  const ehFimDeSemana = diaSemana === 0 || diaSemana === 6;

  function nomeIgreja() {
    if (modoNovaIgreja) return novaNome.trim() || "—";
    return igrejas.find(i => i.id === igrejaId)?.nome ?? "—";
  }
  function nomeFrei()   { return freis.find(f => f.id === freiId)?.nome ?? "Sem celebrante"; }
  function dataFormatada() {
    if (!dataHora) return "—";
    return new Date(dataHora).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  function podeAvancar() {
    if (passo === 0) return !!(data && hora && minuto);
    if (passo === 1) {
      if (modoNovaIgreja) return !!(novaNome.trim() && novaMaps.trim() && novaFoto);
      return !!igrejaId;
    }
    return true;
  }

  async function handleSalvar() {
    setSalvando(true); setErro("");
    try {
      let idFinal = igrejaId;

      // Cria a igreja inline se o usuário digitou um novo local
      if (modoNovaIgreja) {
        const nova = await onCriarIgreja({
          nome: novaNome.trim(),
          localizacao: novaMaps.trim(),
          foto_url: novaFoto!,
        });
        idFinal = nova.id;
      }

      await onSalvar({
        dataHora, tipo, igrejaId: idFinal,
        freiId:       freiId || undefined,
        vagasMinimas: vagas,
        descricao:    descricao || undefined,
      });
      onFechar();
    } catch (e: any) {
      setErro(e?.message ?? "Erro ao criar celebração.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">

        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold tracking-widest uppercase text-amber-600">
              NOVO REGISTRO
            </p>
            <h2 className="text-xl font-bold text-gray-900">Criar Celebração Avulsa</h2>
          </div>
          <button onClick={onFechar} className="p-2 rounded-lg hover:bg-slate-100">
            <span className="material-symbols-outlined text-gray-400">close</span>
          </button>
        </div>

        {/* Steps indicator */}
        <div className="flex px-6 pt-4 gap-2">
          {PASSOS.map((p, i) => (
            <div key={i} className="flex-1 text-center">
              <div className={`h-1 rounded-full mb-1 transition-all ${i <= passo ? "" : "bg-slate-100"}`}
                   style={i <= passo ? { backgroundColor: WINE } : {}} />
              <p className={`text-[10px] font-semibold ${i === passo ? "" : "text-gray-400"}`}
                 style={i === passo ? { color: WINE } : {}}>{p}</p>
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="px-6 py-5 min-h-[300px]">

          {/* Passo 0: Data & Tipo */}
          {passo === 0 && (
            <div className="space-y-4">
              <DateTimePicker
                data={data} hora={hora} minuto={minuto}
                onData={(v) => {
                  setData(v);
                  const dow = new Date(v + "T12:00:00").getDay();
                  if (dow !== 0 && dow !== 6) setTipo("ESPECIAL");
                }}
                onHora={setHora} onMinuto={setMinuto}
              />
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Tipo de Celebração
                </label>
                <div className="flex gap-3">
                  {(["REGULAR","ESPECIAL"] as const).map(t => {
                    const bloqueado = t === "REGULAR" && !ehFimDeSemana && !!data;
                    const ativo = bloqueado ? false : tipo === t;
                    return (
                      <button
                        key={t}
                        onClick={() => !bloqueado && setTipo(t)}
                        disabled={bloqueado}
                        className={`flex-1 py-3 rounded-xl border text-sm font-semibold transition-all ${
                          bloqueado
                            ? "border-slate-100 text-gray-300 cursor-not-allowed bg-slate-50"
                            : ativo
                              ? "border-[#8B2635] text-white"
                              : "border-slate-200 text-gray-500 hover:border-slate-300"
                        }`}
                        style={ativo ? { backgroundColor: WINE } : {}}
                      >
                        {t === "REGULAR" ? "Regular" : "Especial"}
                      </button>
                    );
                  })}
                </div>
                {!ehFimDeSemana && !!data && (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mt-2">
                    Celebrações em dias de semana são sempre Especiais — as Regulares ocorrem apenas aos sábados e domingos.
                  </p>
                )}
                {tipo === "ESPECIAL" && ehFimDeSemana && (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mt-2">
                    Celebrações especiais podem coexistir no mesmo dia em igrejas e horários diferentes.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Passo 1: Igreja & Celebrante */}
          {passo === 1 && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Igreja / Local
                  </label>
                  <button
                    type="button"
                    onClick={() => { setModoNovaIgreja(v => !v); setErro(""); }}
                    className="text-xs font-bold flex items-center gap-1"
                    style={{ color: WINE }}
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {modoNovaIgreja ? "list" : "add_location_alt"}
                    </span>
                    {modoNovaIgreja ? "Escolher cadastrada" : "Outra igreja"}
                  </button>
                </div>

                {!modoNovaIgreja ? (
                  <select
                    value={igrejaId}
                    onChange={e => setIgrejaId(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                  >
                    <option value="">Selecione a Igreja</option>
                    {igrejas.map(ig => <option key={ig.id} value={ig.id}>{ig.nome}</option>)}
                  </select>
                ) : (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                      Cadastre a igreja informando nome, localização no Google Maps e uma foto da fachada.
                    </p>

                    {/* Nome */}
                    <input
                      type="text"
                      value={novaNome}
                      onChange={e => setNovaNome(e.target.value)}
                      placeholder="Nome da igreja"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#8B2635]"
                    />

                    {/* Link Google Maps */}
                    <input
                      type="url"
                      value={novaMaps}
                      onChange={e => setNovaMaps(e.target.value)}
                      placeholder="Link do Google Maps (https://maps.app.goo.gl/...)"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#8B2635]"
                    />

                    {/* Foto da fachada */}
                    <input
                      ref={fotoInputRef}
                      type="file"
                      accept="image/png, image/jpeg"
                      className="hidden"
                      onChange={handleFotoChange}
                    />
                    {novaFoto ? (
                      <div className="relative rounded-xl overflow-hidden border border-slate-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={novaFoto} alt="Fachada" className="w-full h-32 object-cover" />
                        <button
                          type="button"
                          onClick={() => fotoInputRef.current?.click()}
                          className="absolute bottom-2 right-2 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/90 text-xs font-bold text-gray-700 shadow"
                        >
                          <span className="material-symbols-outlined text-[14px]">photo_camera</span>
                          Trocar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fotoInputRef.current?.click()}
                        className="w-full flex flex-col items-center justify-center gap-1 py-6 rounded-xl border-2 border-dashed border-slate-300 text-gray-400 hover:border-[#8B2635] hover:text-[#8B2635] transition-colors"
                      >
                        <span className="material-symbols-outlined text-[28px]">add_a_photo</span>
                        <span className="text-xs font-semibold">Adicionar foto da fachada</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Celebrante (opcional)
                </label>
                <select
                  value={freiId}
                  onChange={e => setFreiId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                >
                  <option value="">Sem celebrante definido</option>
                  {freis.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* Passo 2: Vagas & Confirmação */}
          {passo === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Vagas mínimas de acólitos
                </label>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setVagas(v => Math.max(1, v - 1))}
                    className="w-10 h-10 rounded-xl border border-slate-200 text-lg font-bold text-gray-600 hover:bg-slate-100"
                  >−</button>
                  <span className="text-2xl font-bold w-10 text-center" style={{ color: WINE }}>{vagas}</span>
                  <button
                    onClick={() => setVagas(v => v + 1)}
                    className="w-10 h-10 rounded-xl border border-slate-200 text-lg font-bold text-gray-600 hover:bg-slate-100"
                  >+</button>
                  <span className="text-sm text-gray-400 ml-1">acólitos</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Descrição (opcional)
                </label>
                <input
                  type="text"
                  value={descricao}
                  onChange={e => setDescricao(e.target.value)}
                  placeholder="Ex: Celebração de Sétimo Dia, Celebração da Juventude..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                />
              </div>

              {/* Resumo */}
              <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 text-sm">
                <p className="font-semibold text-gray-700 mb-2">Resumo</p>
                {[
                  ["Data", dataFormatada()],
                  ["Tipo", tipo === "REGULAR" ? "Regular" : "Especial"],
                  ["Igreja", nomeIgreja()],
                  ["Celebrante", nomeFrei()],
                  ["Acólitos", `${vagas} mínimo(s)`],
                  ...(descricao ? [["Descrição", descricao]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-gray-400">{k}</span>
                    <span className="font-medium text-gray-800">{v}</span>
                  </div>
                ))}
              </div>
              {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{erro}</p>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex gap-3">
          {passo > 0 && (
            <button
              onClick={() => setPasso(p => p - 1)}
              className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50"
            >
              Voltar
            </button>
          )}
          {passo < 2 ? (
            <button
              onClick={() => podeAvancar() && setPasso(p => p + 1)}
              disabled={!podeAvancar()}
              className="flex-1 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-40"
              style={{ backgroundColor: WINE }}
            >
              Continuar
            </button>
          ) : (
            <button
              onClick={handleSalvar}
              disabled={salvando}
              className="flex-1 py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              {salvando ? "Criando..." : "Criar Celebração"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
