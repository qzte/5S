/* Smoke test de acessibilidade (3.10.0): o axe-core corre sobre cada vista da
   app — Auditar, Histórico, Análise, Configuração, editor de perguntas e
   Relatório —, em modo claro e em modo escuro, e não pode encontrar nenhuma
   violação das regras WCAG 2 A e AA que verifica (contraste, rótulos dos
   campos, ordem dos títulos, nomes dos botões, ...).

   O axe-core vem de tools/lint (npm ci --prefix tools/lint), com a versão do
   lockfile. */
import pw from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ligarDialogos, semDialogo } from "./dialogos.mjs";
import { abrirGruposCfg } from "./cfg.mjs";
const { chromium } = pw;

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const AXE = path.join(RAIZ, "tools", "lint", "node_modules", "axe-core", "axe.min.js");
if (!fs.existsSync(AXE)) {
  console.error("smoke-a11y: falta o axe-core. Corra antes: npm ci --prefix tools/lint");
  process.exit(2);
}
const axe = fs.readFileSync(AXE, "utf8");
const URL = "http://127.0.0.1:8765/index.html";
const b = await chromium.launch();
const falhas = [], erros = [];

for (const modo of ["light", "dark"]) {
  const pg = await b.newPage({ colorScheme: modo, viewport: { width: 420, height: 900 } });
  pg.on("pageerror", e => erros.push(modo + ": " + e));
  pg.on("dialog", d => d.accept(""));
  await ligarDialogos(pg, () => ({ campo: "3758", botao: "Confirmar" }));
  await pg.goto(URL);
  /* Duas auditorias, para o Histórico, a Análise e o Relatório terem conteúdo,
     e uma resposta no formulário, para os estados de seleção aparecerem. */
  await pg.evaluate(() => {
    const it = ITEMS.map(x => Object.assign({}, x));
    const mk = (id, date, f) => ({ id, service: "Loja A", date, verif: "V",
      scores: it.map((_, i) => f(i)), raw: it.map(() => null), tgts: it.map(() => null), items: it });
    /* Com plano de acções (3.12.0): uma em atraso e uma feita, para o cartão do
       formulário e a folha do relatório serem verificados também. */
    const a1 = mk(1, "2026-01-10", () => 2);
    a1.acoes = [{ id: 1, r: "U", texto: "Retirar caixas", prazo: "2020-01-01", estado: "aberta", feitaEm: "", item: 1 }];
    const a2 = mk(2, "2026-03-05", i => i % 3);
    a2.acoes = [{ id: 1, r: "M", texto: "Rever etiquetas", prazo: "", estado: "feita", feitaEm: "2026-03-06", item: null }];
    localStorage.setItem("audits", JSON.stringify([a1, a2]));
    localStorage.setItem("services", JSON.stringify(["Loja A", "Loja B"]));
    /* 4.0.0: tipos e objectivo, para o cartão dos indicadores entrar na verificação. */
    localStorage.setItem("tipoSvc", JSON.stringify([{ s: "Loja A", t: "i" }, { s: "Loja B", t: "e" }]));
    localStorage.setItem("objAud", JSON.stringify([{ a: 2026, n: 50 }]));
  });
  await pg.reload();
  await pg.locator("[data-pick='0']").fill("2");

  const vistas = [
    ["Auditar", async () => pg.locator("[data-v=audit]").click()],
    ["Histórico", async () => pg.locator("[data-v=history]").click()],
    ["Análise", async () => pg.locator("[data-v=stats]").click()],
    ["Configuração (fechada)", async () => pg.locator("[data-v=cfg]").click()],
    ["Configuração (aberta)", async () => abrirGruposCfg(pg)],
    ["Editor de perguntas", async () => { await pg.locator("#btn-askpin").click(); await semDialogo(pg); }],
    ["Relatório", async () => { await pg.locator("[data-v=history]").click(); await pg.locator("[data-rep='0']").click(); }],
    /* 3.21.0: o relatório mensal (3.20.0) e o separador Acções. */
    ["Relatório mensal", async () => { await pg.locator("[data-v=stats]").click();
      await pg.locator("#card-mensal").evaluate(d => { d.open = true; });   /* 4.18.0: começa minimizado */
      await pg.locator("#an-mes").selectOption("2026-03"); await pg.locator("#btn-mensal").click(); }],
    ["Acções", async () => { await pg.locator("[data-v=acoes]").click(); await pg.locator("#ac-estado").selectOption("todas"); }]
  ];
  for (const [nome, abrir] of vistas) {
    await abrir();
    await pg.addScriptTag({ content: axe });
    const v = await pg.evaluate(async () => (await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
      resultTypes: ["violations"]
    })).violations.map(x => x.id + " (" + x.nodes.length + "): " +
      x.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")));
    v.forEach(x => falhas.push(`[${modo}] ${nome}: ${x}`));
  }
  /* 3.16.0: o guia de utilização, página própria publicada com a app. A CSP
     dele proíbe scripts (script-src 'none'), e por isso também o axe que o teste
     injecta: só para o teste, num contexto que a ignora. */
  const cg = await b.newContext({ bypassCSP: true, colorScheme: modo, viewport: { width: 420, height: 900 } });
  const pgg = await cg.newPage();
  await pgg.goto(URL.replace("index.html", "guia.html"));
  await pgg.addScriptTag({ content: axe });
  const vg = await pgg.evaluate(async () => (await axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    resultTypes: ["violations"]
  })).violations.map(x => x.id + " (" + x.nodes.length + "): " +
    x.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")));
  vg.forEach(x => falhas.push(`[${modo}] Guia: ${x}`));
  await cg.close();
  await pg.close();
}

/* 4.25.0: o que o axe-core não vê. Num telemóvel estreito (320 px) e táctil,
   nos dois temas. */
const ok = (c, m) => { if (!c) falhas.push(m); };
for (const modo of ["light", "dark"]) {
  const ctx = await b.newContext({ colorScheme: modo, viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => erros.push("320 " + modo + ": " + e));
  await pg.goto(URL);
  await pg.evaluate(() => {
    const it = ITEMS.map(x => Object.assign({}, x));
    const mk = (id, date, f) => ({ id, service: "Loja A", date, verif: "V",
      scores: it.map((_, i) => f(i)), raw: it.map(() => null), tgts: it.map(() => null), items: it });
    localStorage.setItem("audits", JSON.stringify([mk(1, "2026-01-10", i => i % 3), mk(2, "2026-03-05", i => (i + 1) % 3)]));
    localStorage.setItem("services", JSON.stringify(["Loja A"]));
  });
  await pg.reload();
  const t = m => `[320 ${modo}] ${m}`;
  /* isMobile alarga a janela ao conteúdo: compara-se com os 320 px pedidos. */
  const largura = async n => { const w = await pg.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 320, t(`${n}: a página tem ${w} px de largura`)); };

  /* A classe da resposta está escrita, e não só na cor. */
  for (const [v, txt] of [["0", "Excelente"], ["2", "Oportunidade"], ["99", "Mau"], ["", ""]]) {
    await pg.locator("[data-pick='0']").fill(v);
    const lido = await pg.evaluate(() => (document.querySelector("[data-cls='0']") || {}).textContent);
    ok(lido === txt, t(`resposta «${v}»: esperava a classe «${txt}», está «${lido}»`));
  }
  /* A explicação de cada pergunta cabe no ecrã, e o botão «i» tem 24 px. */
  const i24 = await pg.evaluate(() => { const r = document.querySelector(".tip>summary").getBoundingClientRect(); return Math.min(r.width, r.height); });
  ok(i24 >= 24, t(`o botão «i» tem ${i24} px`));
  await pg.evaluate(() => document.querySelectorAll(".tip").forEach(d => { d.open = true; }));
  await largura("Auditar com as explicações abertas");
  await pg.evaluate(() => document.querySelectorAll(".tip").forEach(d => { d.open = false; }));

  /* Contorno dos campos: 3:1 com o fundo do cartão, em repouso e com o foco. */
  const contraste = await pg.evaluate(() => {
    const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
      return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const r = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const c = document.querySelector("[data-pick='0']"), fundo = getComputedStyle(c.closest(".card")).backgroundColor;
    c.blur(); const rep = r(getComputedStyle(c).borderTopColor, fundo);
    c.focus(); return { rep, foco: r(getComputedStyle(c).outlineColor, fundo) };
  });
  ok(contraste.rep >= 3, t("contorno do campo: " + contraste.rep.toFixed(2) + ":1"));
  ok(contraste.foco >= 3, t("contorno do campo focado: " + contraste.foco.toFixed(2) + ":1"));

  /* Guardar com perguntas por responder leva à primeira que falta. */
  await pg.evaluate(() => { const s = document.getElementById("f-service"); s.value = "Loja A"; });
  await pg.locator("[data-pick='0']").fill("0");
  await pg.locator("#btn-save").click();
  await pg.locator("#dlg-btns button").first().click();
  ok(await pg.waitForFunction(() => document.activeElement.dataset.pick === "1", null, { timeout: 3000 }).then(() => true, () => false),
    t("guardar incompleta: o foco devia ir para a pergunta 2"));

  /* A percorrer com o teclado para trás, nenhum campo fica tapado pela barra de progresso ou pelo menu. */
  await pg.locator("[data-pick='18']").focus();
  const tapados = [];
  for (let k = 0; k < 25; k++) {
    await pg.keyboard.press("Shift+Tab");
    const x = await pg.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect();
      if (!e.closest("#items")) return "";
      const topo = document.getElementById("aud-prog").getBoundingClientRect().bottom, fundo = document.querySelector("nav").getBoundingClientRect().top;
      return r.top < topo - 1 || r.bottom > fundo + 1 ? (e.getAttribute("aria-label") || e.id) : ""; });
    if (x) tapados.push(x);
  }
  ok(!tapados.length, t("campos focados e tapados: " + tapados.slice(0, 3).join(" | ")));

  /* O menu diz a vista aberta; ao abrir e fechar um relatório o foco não se perde. */
  await pg.locator("[data-v=history]").click();
  ok(await pg.evaluate(() => [...document.querySelectorAll("nav [aria-current=page]")].map(x => x.dataset.v).join()) === "history",
    t("aria-current devia estar só no Histórico"));
  await pg.evaluate(() => { document.querySelector(".hist-filt").open = true; });
  await largura("Histórico");
  const fora = await pg.evaluate(() => document.getElementById("hf-ate").getBoundingClientRect().right);
  ok(fora <= 320, t(`Histórico: o filtro «Até» acaba nos ${Math.round(fora)} px`));
  await pg.locator("[data-rep='0']").click();
  ok(await pg.evaluate(() => document.activeElement.matches("#view-report h2")), t("ao abrir o relatório, o foco devia ir para o título"));
  await largura("Relatório");
  /* Carrega-se pelo DOM: numa página mais larga do que o ecrã (a falha acima) o
     telemóvel simulado reduz a escala e o clique do Playwright não acerta. */
  await pg.evaluate(() => document.getElementById("btn-back").click());
  ok(await pg.evaluate(() => document.activeElement.dataset.v) === "history", t("ao voltar, o foco devia ir para o separador"));

  /* Alvos de toque: 24 px (WCAG 2.5.8) em tudo; 44 px nos botões pequenos. */
  await pg.locator("[data-v=cfg]").click(); await abrirGruposCfg(pg);
  const pequenos = await pg.evaluate(() => [...document.querySelectorAll("#view-cfg .btn.small, #view-cfg .seg button")]
    .filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.id || e.textContent.trim()));
  ok(!pequenos.length, t("botões com menos de 44 px: " + pequenos.slice(0, 4).join(", ")));
  await ctx.close();
}

/* 4.27.0: contraste do texto de ajuda dos campos e do erro no editor, letra de
   12 px no mínimo, botão desactivado que se distingue, e telemóvel ao baixo. */
for (const modo of ["light", "dark"]) {
  const ctx = await b.newContext({ colorScheme: modo, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => erros.push("4.27 " + modo + ": " + e));
  await ligarDialogos(pg, () => ({ campo: "3758", botao: "Confirmar" }));
  await pg.goto(URL);
  await pg.evaluate(() => {
    const it = ITEMS.map(x => Object.assign({}, x));
    localStorage.setItem("audits", JSON.stringify([1, 2, 3].map(id => ({ id, service: "Loja A", date: hojeISO(), verif: "V",
      scores: it.map((_, i) => (i + id) % 3), raw: it.map(() => null), tgts: it.map(() => null), items: it }))));
    localStorage.setItem("services", JSON.stringify(["Loja A"]));
  });
  await pg.reload();
  const t = m => `[4.27 ${modo}] ${m}`;
  await pg.evaluate(() => {
    const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
      return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    window.__razao = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    /* Letras com menos de 12 px à vista; no SVG conta a escala do desenho. */
    window.__pequenas = () => { const m = new Set(), w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const e = w.currentNode.parentElement;
        if (!w.currentNode.data.trim() || !e.checkVisibility() || e.closest(".sr-only,script,style,#view-pdf")) continue;
        const px = parseFloat(getComputedStyle(e).fontSize) * (e.ownerSVGElement ? e.getScreenCTM().a : 1);
        if (px < 11.7) m.add(w.currentNode.data.trim().slice(0, 20) + " " + px.toFixed(1)); }
      return [...m]; };
  });
  const ph = await pg.evaluate(() => { const c = document.getElementById("f-verif");
    return window.__razao(getComputedStyle(c, "::placeholder").color, getComputedStyle(c).backgroundColor); });
  ok(ph >= 4.5, t("texto de ajuda dos campos: " + ph.toFixed(2) + ":1"));
  const letra = async n => { const l = await pg.evaluate(() => window.__pequenas());
    ok(!l.length, t(`${n}: letra com menos de 12 px: ${l.slice(0, 4).join(" | ")}`)); };
  await letra("Auditar");
  await pg.locator("[data-v=stats]").click(); await letra("Análise");
  await pg.locator("[data-v=history]").click(); await letra("Histórico");
  await pg.locator("[data-rep='0']").click(); await letra("Relatório");
  await pg.locator("[data-v=cfg]").click(); await abrirGruposCfg(pg); await letra("Configuração");
  const [des, act] = await pg.evaluate(() => ["btn-pasta-agora", "btn-telemovel"].map(i => {
    const e = document.getElementById(i); return { off: e.disabled, cor: getComputedStyle(e).color }; }));
  ok(des.off && !act.off && des.cor !== act.cor, t("o botão desactivado devia distinguir-se do activo"));
  await pg.locator("#btn-askpin").click(); await semDialogo(pg);
  await pg.locator("[data-edc]").first().fill("");
  await pg.locator("[data-edtp]").first().selectOption({ index: 1 });
  const er = await pg.evaluate(() => { const e = [...document.querySelectorAll(".ed-item .hint")].find(x => /sem texto/.test(x.textContent));
    return e ? window.__razao(getComputedStyle(e).color, getComputedStyle(e.closest(".ed-item")).backgroundColor) : 0; });
  ok(er >= 4.5, t("erro no editor: " + er.toFixed(2) + ":1"));
  await letra("Editor de perguntas");
  await ctx.close();
}
{ const pg = await b.newPage({ viewport: { width: 740, height: 360 } });
  await pg.goto(URL);
  const fixo = await pg.evaluate(() => document.getElementById("aud-prog").offsetHeight + document.querySelector("nav").offsetHeight);
  ok(fixo <= 100, `ao baixo (360 px), as barras fixas ocupam ${fixo} px`);
  await pg.close(); }

await b.close();
console.log(erros.length ? "ERROS JS:\n" + erros.join("\n") : "sem erros de JS");
console.log(falhas.length ? "FALHAS:\n" + falhas.join("\n") : "smoke de acessibilidade OK");
process.exit(erros.length || falhas.length ? 1 : 0);
