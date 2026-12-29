/* O texto invisível do PDF (4.28.0): só caracteres que as letras-padrão do PDF
   têm. Um fora disso estragava a linha inteira ao copiar. */
const test = require("node:test");
const assert = require("node:assert");
const { buildContext } = require("./harness.js");
const { textoPdf } = buildContext(["textoPdf"], ["SIMBOLOS_PDF"]);

test("português e pontuação ficam como estão", () => {
  const t = "Acção «Reposição» — 5 € · nº 3, “ok”… às 10h–12h";
  assert.strictEqual(textoPdf(t), t);
});
test("acentos decompostos (macOS) voltam a uma só letra", () => {
  assert.strictEqual(textoPdf("Acc\u0327a\u0303o"), "Acção");
});
test("os símbolos da app trocam-se por texto", () => {
  assert.strictEqual(textoPdf("▲ 6"), "+ 6");
  assert.strictEqual(textoPdf("▼ 6"), "- 6");
  assert.strictEqual(textoPdf("✓ Todas"), "Todas");
  assert.strictEqual(textoPdf("≈ 2.01"), "~ 2.01");
});
test("o que não cabe perde o acento ou fica «?», e nunca rebenta", () => {
  assert.strictEqual(textoPdf("Dvořák 😀"), "Dvorák ?");
  assert.strictEqual(textoPdf(null), "");
});
