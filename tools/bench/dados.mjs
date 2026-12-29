/* Dados de referência para medir a app: sempre os mesmos para o mesmo `n` (gerador com semente),
   no formato em que a app os grava no localStorage. Tudo inventado: nenhum serviço, pessoa ou nota é real. */
export const HOJE = "2026-12-29";
const DIA = 864e5;

export function dadosReferencia(n, perguntas) {
  let s = 20261229;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const iso = t => new Date(t).toISOString();
  const hoje = Date.parse(HOJE + "T12:00:00Z");
  const services = Array.from({ length: 120 }, (_, i) => `Serviço ${String(i + 1).padStart(3, "0")} Ála ${i % 7} (${10000 + i})`);
  const tipoSvc = services.slice(0, 114).map((x, i) => ({ s: x, t: i % 3 ? "i" : "e" }));
  const people = Array.from({ length: 25 }, (_, i) => "Pessoa " + (i + 1));
  /* Dois conjuntos de perguntas: o actual e um antigo, com um enunciado diferente. */
  const antigas = perguntas.map((x, i) => i ? x : { ...x, c: "Enunciado antigo da primeira pergunta" });
  const audits = [];
  for (let i = 0; i < n; i++) {
    const t = hoje - Math.floor((n - i) / n * 3 * 365) * DIA, date = iso(t).slice(0, 10), svc = int(0, 109);
    const scores = perguntas.map(() => { const r = rnd(); return r < .12 ? 0 : r < .4 ? 1 : 2; });
    const acoes = [];
    scores.forEach((sc, k) => { if (sc === 2 || acoes.length >= 3 || rnd() > .35) return;
      const feita = rnd() < .75, fim = t + int(1, 60) * DIA;
      acoes.push({ id: acoes.length + 1, r: perguntas[k].r, texto: "Corrigir o ponto " + perguntas[k].n, prazo: rnd() < .85 ? iso(t + int(7, 60) * DIA).slice(0, 10) : "",
        estado: feita && fim <= hoje ? "feita" : "aberta", feitaEm: feita && fim <= hoje ? iso(fim).slice(0, 10) : "", item: perguntas[k].n, criadaEm: date }); });
    const ini = t - int(20, 90) * 6e4, ext = svc % 3 === 0;
    audits.push({ id: 1e12 + i, service: services[svc], date, verif: "Verificador " + int(1, 6), note: "Observação " + i, scores,
      raw: scores.map(() => int(0, 5)), tgts: perguntas.map(q => q.tp === "amostra" ? 10 : null), items: i < n / 4 ? antigas : perguntas,
      notas: scores.map(x => x === 2 ? "" : "nota"), acoes, alterada: iso(t), ...(i % 40 ? { finalizada: iso(t) } : { fase: "terreno" }),
      ...(rnd() < .7 ? { envios: { email: iso(t) } } : {}),
      tempo: { inicio: iso(ini), fim: iso(t), prep: int(0, 30), ...(ext ? { origem: "b", transito: int(5, 40), depois: "b", regresso: int(5, 40) } : {}) } });
  }
  return { audits, services, tipoSvc, people, objAud: [{ a: 2026, n: Math.max(12, Math.round(n / 3)) }],
    backup: { at: iso(hoje), pend: 0, atFotos: iso(hoje), pendFotos: 0 } };
}
