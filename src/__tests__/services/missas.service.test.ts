import { getClient } from "@/lib/supabase";
import { gerarMissasDoMes, getMissasComOcorrencias, getMissasPeriodo, criarTemplate } from "@/services/missas.service";

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("gerarMissasDoMes", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("generates one missa per matching weekday in the month", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValue([
      {
        id: "t1",
        dia_semana: 6,
        horario: "08:00",
        vagas_minimas: 2,
        igreja_id: "ig1",
        frei_id: null,
      },
    ]);
    mockSql.mockResolvedValueOnce([
      {
        id: "t1",
        dia_semana: 6,
        horario: "08:00",
        vagas_minimas: 2,
        igreja_id: "ig1",
        frei_id: null,
      },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await gerarMissasDoMes(3, 2026);

    const insertCalls = mockSql.mock.calls.filter(([strings]) =>
      Array.isArray(strings) && String(strings[0]).includes("INSERT INTO missas")
    );

    expect(result).toEqual({ geradas: 4 });
    expect(insertCalls).toHaveLength(4);
  });

  it("respects semana_do_mes and pular_semana_do_mes, and copies aviso into descricao", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      {
        id: "tA",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 5,
        igreja_id: "ig1",
        frei_id: null,
        semana_do_mes: 1,
        pular_semana_do_mes: null,
        aviso: "Aviso liturgia",
      },
      {
        id: "tB",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 2,
        igreja_id: "ig1",
        frei_id: null,
        semana_do_mes: null,
        pular_semana_do_mes: 1,
        aviso: null,
      },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    // Julho de 2026: terças nos dias 7 (ocorrência 1), 14 (2), 21 (3), 28 (4)
    const result = await gerarMissasDoMes(7, 2026);

    const insertCalls = mockSql.mock.calls.filter(([strings]) =>
      Array.isArray(strings) && String(strings[0]).includes("INSERT INTO missas")
    );

    expect(result).toEqual({ geradas: 4 });
    expect(insertCalls).toHaveLength(4);

    // insertCalls[i] = [strings, id, template.id, igreja_id, frei_id, dataHora, vagas_minimas, aviso]
    const porTemplate = insertCalls.map((call) => ({
      templateId: call[2],
      vagasMinimas: call[6],
      aviso: call[7],
    }));

    const deTA = porTemplate.filter((c) => c.templateId === "tA");
    const deTB = porTemplate.filter((c) => c.templateId === "tB");

    expect(deTA).toHaveLength(1);
    expect(deTA[0]).toEqual({ templateId: "tA", vagasMinimas: 5, aviso: "Aviso liturgia" });

    expect(deTB).toHaveLength(3);
    expect(deTB.every((c) => c.vagasMinimas === 2 && c.aviso === null)).toBe(true);
  });
});

describe("getMissasComOcorrencias", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("respects semana_do_mes/pular_semana_do_mes and copies aviso into descricao of pendentes", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([]); // missasRaw: nenhuma missa concreta no período
    mockSql.mockResolvedValueOnce([
      {
        id: "tA",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 5,
        igreja_id: "ig1",
        igreja_nome: "Igreja X",
        igreja_foto_url: null,
        frei_id: null,
        frei_nome: null,
        semana_do_mes: 1,
        pular_semana_do_mes: null,
        aviso: "Aviso liturgia",
      },
      {
        id: "tB",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 2,
        igreja_id: "ig1",
        igreja_nome: "Igreja X",
        igreja_foto_url: null,
        frei_id: null,
        frei_nome: null,
        semana_do_mes: null,
        pular_semana_do_mes: 1,
        aviso: null,
      },
    ]); // templates
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await getMissasComOcorrencias("2026-07-01", "2026-07-31");

    const deTA = result.filter((m: any) => m.template_id === "tA");
    const deTB = result.filter((m: any) => m.template_id === "tB");

    expect(deTA).toHaveLength(1);
    expect(deTA[0].data_hora.slice(0, 10)).toBe("2026-07-07");
    expect(deTA[0].vagas_minimas).toBe(5);
    expect(deTA[0].descricao).toBe("Aviso liturgia");

    expect(deTB).toHaveLength(3);
    expect(deTB.map((m: any) => m.data_hora.slice(0, 10)).sort()).toEqual([
      "2026-07-14",
      "2026-07-21",
      "2026-07-28",
    ]);
    expect(deTB.every((m: any) => m.vagas_minimas === 2 && m.descricao === null)).toBe(true);
  });
});

describe("criarTemplate", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("passes semanaDoMes, pularSemanaDoMes and aviso through to the INSERT", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValue([{ id: "novo-id" }]);
    mockedGetClient.mockReturnValue(mockSql as never);

    await criarTemplate({
      igrejaId: "ig1",
      diaSemana: 2,
      horario: "19:30",
      vagasMinimas: 5,
      semanaDoMes: 1,
      aviso: "Aviso liturgia",
    });

    const insertCall = mockSql.mock.calls.find(([strings]) =>
      Array.isArray(strings) && String(strings[0]).includes("INSERT INTO missas_template")
    );
    expect(insertCall).toBeDefined();
    // call = [strings, id, igrejaId, freiId, diaSemana, horario, vagasMinimas, semanaDoMes, pularSemanaDoMes, aviso]
    expect(insertCall![7]).toBe(1);
    expect(insertCall![8]).toBeNull();
    expect(insertCall![9]).toBe("Aviso liturgia");
  });
});

describe("períodos de busca", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it.each([
    ["getMissasPeriodo", getMissasPeriodo],
    ["getMissasComOcorrencias", getMissasComOcorrencias],
  ])("%s inclui o dia inteiro na data final", async (_nome, buscar) => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValue([]);
    mockedGetClient.mockReturnValue(mockSql as never);

    await buscar("2026-12-01", "2026-12-31");

    expect(mockSql.mock.calls[0].slice(1)).toEqual(["2026-12-01", "2026-12-31T23:59:59"]);
  });
});
