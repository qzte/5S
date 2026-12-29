/* Auxiliar dos smoke tests (4.28.0): o texto que está dentro de um PDF do jsPDF.
   Descomprime cada bloco e junta o que se escreve com Tj, um pedaço por linha. */
import zlib from "node:zlib";
export function textoDoPdf(buf) {
  const s = buf.toString("latin1"), out = [];
  for (const m of s.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let c;
    try { c = zlib.inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"); } catch (e) { continue; }   /* imagens */
    for (const t of c.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)) out.push(t[1].replace(/\\(.)/g, "$1"));
  }
  return out.join("\n");
}
