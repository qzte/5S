#!/usr/bin/env node
/* Compara a app actual (index.html) com a versão rápida (rapida/dist/, gerada agora): os mesmos dados inventados
   (dados.mjs), o mesmo browser, a mesma máquina e as mesmas operações, uma versão de cada vez e alternadas.

   1. Igualdade: com o relógio parado, faz as mesmas operações nas duas e exige o mesmo HTML em cada ecrã e os mesmos
      dados gravados. Se algo diferir, sai com erro.
   2. Tempos: do toque até o ecrã estar pintado, com o processador a 1/4 (um telemóvel médio simulado). Mostra a mediana
      e, entre parênteses, o mínimo e o máximo.

   Precisa do Playwright, como os smoke tests. Não corre na CI: os tempos dependem da máquina.
   Uso: node tools/bench/comparar.mjs [--n 500,5000] [--voltas 7] [--json ficheiro] */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pw from "playwright";
import { HOJE, dadosReferencia } from "./dados.mjs";

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (nome, d) => { const i = process.argv.indexOf("--" + nome); return i < 0 ? d : process.argv[i + 1]; };
const tamanhos = arg("n", "500,5000").split(",").map(Number), voltas = Number(arg("voltas", 7));
execFileSync(process.execPath, [path.join(raiz, "scripts/rapida.mjs")], { stdio: "inherit" });

const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
const servir = pasta => new Promise(ok => {
  const s = http.createServer((q, r) => {
    const f = path.join(pasta, path.normalize(new URL(q.url, "http://x").pathname));
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TIPOS[path.extname(f)] || "text/plain" }); r.end(e ? "" : b); });
  }).listen(0, "127.0.0.1", () => ok({ s, url: `http://127.0.0.1:${s.address().port}/index.html` }));
});
const versoes = [{ nome: "actual", ...await servir(raiz) }, { nome: "rápida", ...await servir(path.join(raiz, "rapida/dist")) }];
const b = await pw.chromium.launch();

async function abrir(v, n, relogioParado) {
  const ctx = await b.newContext({ serviceWorkers: "block", timezoneId: "Europe/Lisbon", locale: "pt-PT" });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => { console.error(v.nome + ": " + e); process.exitCode = 1; });
  if (relogioParado) await pg.clock.setFixedTime(new Date(HOJE + "T12:00:00Z"));
  await pg.addInitScript(() => {
    window.tarefasLongas = [];
    new PerformanceObserver(l => l.getEntries().forEach(x => window.tarefasLongas.push({ t: x.startTime, d: x.duration }))).observe({ type: "longtask", buffered: true });
  });
  await pg.goto(v.url);
  const d = dadosReferencia(n, await pg.evaluate(() => ITEMS));
  await pg.evaluate(d => {
    localStorage.clear();
    for (const k of ["services", "tipoSvc", "people", "objAud", "backup"]) localStorage.setItem(k, JSON.stringify(d[k]));
    localStorage.setItem("dispositivo", JSON.stringify("bancadadetestes"));
    gravarAudits(d.audits);
  }, d);
  return { ctx, pg };
}

/* As operações, na ordem em que correm. `f` corre na página; `volta` faz variar o serviço auditado. */
const separador = v => `document.querySelector('.tab[data-v=${v}]').click()`;
const muda = (id, val) => `{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(val)};e.dispatchEvent(new Event("change",{bubbles:true}));}`;
const OPS = [
  ["Abrir o Histórico", () => separador("history"), "view-history"],
  ["Histórico: filtrar por nota", () => muda("hf-nota", "mid"), "view-history"],
  ["Abrir a Análise", () => separador("stats"), "view-stats"],
  ["Análise: últimos 12 meses", () => muda("an-per", "12"), "view-stats"],
  ["Abrir as Acções", () => separador("acoes"), "view-acoes"],
  ["Marcar uma acção como feita", () => `document.querySelector("[data-ac-feita]").click()`, "view-acoes"],
  ["Abrir a Configuração", () => separador("cfg"), "view-cfg"],
  ["Relatório mensal", () => `openMensal("2026-11")`, "view-report"],
  ["Voltar a Auditar", () => separador("audit"), "view-audit"],
  ["Responder a uma pergunta", () => `{const e=document.querySelector("[data-pick]");e.value="1";e.dispatchEvent(new Event("input",{bubbles:true}));}`, "view-audit"],
  ["Gravar uma auditoria", () => `document.getElementById("btn-save").click()`, "view-report"],
];
const preparar = (pg, volta) => pg.evaluate(volta => {
  escolherServico(services[110 + volta % 10]);
  document.getElementById("f-verif").value = "Verificador 1";
  document.querySelectorAll("[data-pick]").forEach((e, i) => { e.value = String(i % 3); e.dispatchEvent(new Event("input", { bubbles: true })); });
}, volta);
const correr = (pg, js) => pg.evaluate(async js => {
  const t = performance.now();
  (0, eval)(js);
  await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  return performance.now() - t;
}, js);
/* As tarefas de mais de 50 ms (a página não responde) desde que abriu, recolhidas por abrir(). */
const bloqueios = pg => pg.evaluate(() => ({ soma: window.tarefasLongas.reduce((s, x) => s + x.d, 0), fim: Math.max(0, ...window.tarefasLongas.map(x => x.t + x.d)) }));
const DEPOIS = "Bloqueio 2 s depois da alteração";

async function igualdade(n) {
  const res = [];
  for (const v of versoes) {
    const { ctx, pg } = await abrir(v, n, true), ecras = {};
    await pg.reload();
    await pg.waitForTimeout(300);
    for (const [nome, js, ecra] of OPS) {
      if (nome === "Gravar uma auditoria") await preparar(pg, 0);
      await correr(pg, js(0));
      await pg.waitForTimeout(150);
      /* O espaço total da app, estimado pelo browser, não é um resultado da app. */
      ecras[nome] = (await pg.locator("#" + ecra).innerHTML()).replace(/Total da app, com as fotos[^<]*/, "");
    }
    ecras["dados do painel"] = await pg.evaluate(() => JSON.stringify(dadosDoPainel()));
    ecras["dados gravados"] = await pg.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
    res.push(ecras);
    await ctx.close();
  }
  const dif = Object.keys(res[0]).filter(k => res[0][k] !== res[1][k]);
  console.log(`\n${n} auditorias · igualdade: ` + (dif.length ? "DIFERENTE em " + dif.join(", ") : `iguais nos ${Object.keys(res[0]).length} pontos comparados`));
  if (dif.length) {
    process.exitCode = 1;
    for (const k of dif) { const [x, y] = res.map(r => r[k]); let i = 0; while (x[i] === y[i]) i++; console.log(k + ":\n  " + x.slice(i - 60, i + 80) + "\n  " + y.slice(i - 60, i + 80)); }
  }
}

async function tempos(n) {
  const med = {}, junta = (op, v, ms) => ((med[op] ||= {})[v] ||= []).push(ms);
  const pags = [];
  for (const v of versoes) {
    const p = await abrir(v, n, false);
    const cdp = await p.ctx.newCDPSession(p.pg);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    pags.push({ v, ...p });
  }
  for (let volta = 0; volta <= voltas; volta++)
    for (const { v, pg } of volta % 2 ? [...pags].reverse() : pags) {
      const guarda = volta ? (op, ms) => junta(op, v.nome, ms) : () => {};   /* a volta 0 é de aquecimento */
      await pg.bringToFront();
      await pg.reload();
      await pg.waitForTimeout(1200);
      const arr = await bloqueios(pg);
      guarda("Abrir a app (até responder)", Math.max(arr.fim, await pg.evaluate(() => performance.getEntriesByType("navigation")[0].loadEventEnd)));
      for (const [nome, js] of OPS) {
        if (nome === "Gravar uma auditoria") await preparar(pg, volta);
        guarda(nome, await correr(pg, js(volta)));
        await pg.waitForTimeout(120);
        /* Dois segundos depois de uma alteração, a app calcula os dados do painel e-ink. Espera-se aqui por isso, para
           não cair a meio da operação seguinte. Depois de gravar, a volta acaba e a página recarrega. */
        if (nome === "Marcar uma acção como feita") {
          const antes = (await bloqueios(pg)).soma;
          await pg.waitForTimeout(2500);
          guarda(DEPOIS, (await bloqueios(pg)).soma - antes);
        }
      }
    }
  for (const p of pags) {
    const gravadas = await p.pg.evaluate(() => audits.length);
    if (gravadas !== n + voltas + 1) throw new Error(`${p.v.nome}: devia ter gravado ${voltas + 1} auditorias, e tem ${gravadas - n}`);
    await p.ctx.close();
  }
  const r = l => { const s = [...l].sort((x, y) => x - y); return { mediana: Math.round(s[s.length >> 1]), min: Math.round(s[0]), max: Math.round(s[s.length - 1]) }; };
  const out = Object.entries(med).map(([op, m]) => ({ op, actual: r(m.actual), rapida: r(m["rápida"]) }));
  const f = x => `${x.mediana} ms (${x.min}–${x.max})`;
  console.log(`${n} auditorias · mediana de ${voltas} voltas, processador a 1/4`);
  for (const x of out) console.log(x.op.padEnd(32), f(x.actual).padEnd(24), f(x.rapida).padEnd(24), x.rapida.mediana ? (x.actual.mediana / x.rapida.mediana).toFixed(2) + "×" : "");
  return out;
}

const tudo = {};
for (const n of tamanhos) { await igualdade(n); if (voltas) tudo[n] = await tempos(n); }
if (arg("json")) fs.writeFileSync(arg("json"), JSON.stringify(tudo, null, 2));
await b.close();
versoes.forEach(v => v.s.close());
