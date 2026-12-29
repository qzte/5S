/* Testes do cartão Depois da auditoria (4.26.0): kpisPosAuditoria. */
const test = require("node:test");
const assert = require("node:assert");
const { buildContext } = require("./harness.js");

const ctx = buildContext(["kpisPosAuditoria", "tipoDe", "diasEntre", "estadoAcao", "criadaEmDe", "idadeAcoesAbertas",
  "desempenhoAcoes", "eficaciaAcoes", "assinItem", "ordemCron"], ["umaCasa", "ITEMS", "itemsOf", "porFinalizar"]);
const plain = o => JSON.parse(JSON.stringify(o));
const tipos = [{ s: "Int", t: "i" }, { s: "Ext", t: "e" }];
const IT = [{ p: 0, n: 1, t: "Artigos", tp: "count", c: "Pergunta 1", r: "M" }];
let id = 0;
const aud = (service, date, score, acoes, extra) => Object.assign({ id: ++id, service, date, scores: [score], items: IT, acoes }, extra);
const ac = (feitaEm, prazo) => ({ id: 1, r: "M", texto: "x", item: 1, prazo: prazo || "", estado: feitaEm ? "feita" : "aberta", feitaEm: feitaEm || "" });
const k = (lista, ano) => plain(ctx.kpisPosAuditoria(lista, ano || 2026, "2026-12-29", tipos));

test("dias até à última acção: só com todas feitas, internas e externas à parte", () => {
  const r = k([
    aud("Int", "2026-03-01", 0, [ac("2026-03-05"), ac("2026-03-11")]), /* 10 */
    aud("Int", "2026-04-01", 0, [ac("2026-04-05")]), /* 4 */
    aud("Int", "2026-05-01", 0, [ac("2026-05-02"), ac("")]), /* por fazer: fora */
    aud("Int", "2026-06-01", 2, []), /* sem acções: não conta */
    aud("Ext", "2026-03-01", 0, [ac("2026-03-21")]), /* 20 */
    aud("Sem tipo", "2026-03-01", 0, [ac("2026-03-03")]), /* 2, só em todas */
  ]);
  assert.deepStrictEqual(r.interno.dias, { n: 2, media: 7 });
  assert.strictEqual(r.interno.comAcoes, 3);
  assert.deepStrictEqual(r.externo.dias, { n: 1, media: 20 });
  assert.deepStrictEqual(r.todas.dias, { n: 4, media: 9 });
  assert.strictEqual(r.interno.acoes.porAuditoria, 1.3);
});

test("finalizar: %, dias e as antigas sem data", () => {
  const r = k([
    aud("Int", "2026-03-01", 2, [], { finalizada: "2026-03-04T12:00:00.000Z" }),
    aud("Int", "2026-03-01", 2, []), /* antiga: finalizada, sem dias */
    aud("Int", "2026-03-01", 2, [], { fase: "terreno" }),
    aud("Int", "2025-03-01", 2, [], { fase: "terreno" }), /* outro ano: só no «agora» */
  ]).interno.finalizar;
  assert.deepStrictEqual(r, { pct: 67, n: 1, dias: 3, porFinalizar: 2 });
});

test("acções: prazo no ano, atraso de todos os anos", () => {
  const r = k([
    aud("Ext", "2026-03-01", 0, [ac("2026-03-05", "2026-03-10"), ac("2026-03-15", "2026-03-10")]),
    aud("Ext", "2025-03-01", 0, [ac("", "2025-04-01"), ac("2025-03-02", "2025-03-10")]),
  ]).externo.acoes;
  assert.strictEqual(r.pctPrazo, 50);
  assert.strictEqual(r.dias, 9);
  assert.strictEqual(r.fechadas, 2);
  assert.strictEqual(r.emAtraso, 1);
});

test("eficácia: do ano da auditoria de origem, mesmo com a seguinte noutro ano", () => {
  const lista = [
    aud("Int", "2025-11-01", 0, [ac("2025-11-05")]),
    aud("Int", "2026-02-01", 1, [ac("2026-02-05")]),
    aud("Int", "2027-01-10", 2, []),
  ];
  assert.deepStrictEqual(k(lista, 2026).interno.eficacia, { pct: 100, n: 1 });
  assert.deepStrictEqual(k(lista, 2025).interno.eficacia, { pct: 0, n: 1 });
  assert.strictEqual(plain(ctx.eficaciaAcoes(lista)).avaliadas, 2, "sem ano, todas");
});

test("sem auditorias: tudo vazio, sem erros", () => {
  const r = k([]).todas;
  assert.deepStrictEqual(r.dias, { n: 0, media: null });
  assert.strictEqual(r.finalizar.pct, null);
  assert.strictEqual(r.acoes.porAuditoria, null);
});
