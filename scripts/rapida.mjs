#!/usr/bin/env node
/* Gera a versão rápida da app, ao lado da actual: rapida/dist/ (não vai para o repositório nem é publicada).

   O index.html continua a ser a única fonte. Este script copia-o e troca só as funções de rapida/funcoes.js
   (pelo nome) e os trechos listados abaixo; tudo o resto, incluindo o formato dos dados, é igual.
   Assim uma funcionalidade nova na app actual aparece na rápida sem se copiar nada.

   Se uma função ou um trecho que aqui se troca mudar no index.html, o script FALHA e diz qual: é preciso rever a
   versão rápida e actualizar a impressão em rapida/originais.json (--aceitar).

   Uso: node scripts/rapida.mjs [--aceitar] [pasta de saída] */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { extractFn } = createRequire(import.meta.url)("../tests/harness.js");
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ler = f => fs.readFileSync(path.join(raiz, f), "utf8");
const falhar = msg => { console.error("rapida: " + msg); process.exit(1); };
const args = process.argv.slice(2), aceitar = args.includes("--aceitar");
const saida = path.resolve(args.find(a => !a.startsWith("--")) || path.join(raiz, "rapida", "dist"));

let html = ler("index.html");
const trocar = (antes, depois, nome) => {
  if (html.split(antes).length !== 2) falhar("«" + nome + "» devia aparecer exactamente uma vez no index.html");
  html = html.replace(antes, () => depois);
};

/* 1. Funções, pelo nome. */
const novas = ler("rapida/funcoes.js");
const nomes = [...novas.matchAll(/^function (\w+)\(/gm)].map(m => m[1]);
const impressoes = {};
for (const nome of nomes) {
  const original = extractFn(html, nome);
  if (!original) falhar("a função " + nome + " já não existe no index.html");
  impressoes[nome] = crypto.createHash("sha256").update(original).digest("hex").slice(0, 16);
  trocar(original, extractFn(novas, nome), nome);
}
const fImp = path.join(raiz, "rapida", "originais.json");
if (aceitar) fs.writeFileSync(fImp, JSON.stringify(impressoes, null, 2) + "\n");
const aceites = JSON.parse(fs.readFileSync(fImp, "utf8"));
const mudaram = nomes.filter(n => aceites[n] !== impressoes[n]);
if (mudaram.length) falhar("mudou no index.html: " + mudaram.join(", ") + ". Reveja rapida/funcoes.js e corra com --aceitar.");

/* 2. Trechos dentro de funções grandes. */
/* As auditorias eram lidas e interpretadas duas vezes no arranque. */
trocar('let audits=expandirAudits(loadArr("audits",[]),load(PERGUNTAS_KEY,null)).filter(auditUsavel);',
  'const auditsCruas=load("audits",null);\n' +
  'let audits=expandirAudits(Array.isArray(auditsCruas)?auditsCruas:[],load(PERGUNTAS_KEY,null)).filter(auditUsavel);', "leitura das auditorias");
trocar('  const cruas=load("audits",null);\n', "  const cruas=auditsCruas;\n", "conversão do formato antigo");
/* Os dados do painel e-ink só se calculam se houver uma pasta escolhida; ao escolhê-la, a app volta a calculá-los. */
trocar("function agendarPainel(){clearTimeout(painelTimer);painelTimer=setTimeout(()=>painel.escrever(dadosDoPainel()),2000);}",
  'const escreverPainel=()=>{const e=painel.info().estado;if(e!=="sem"&&e!=="indisponivel")painel.escrever(dadosDoPainel());};\n' +
  "function agendarPainel(){clearTimeout(painelTimer);painelTimer=setTimeout(escreverPainel,2000);}", "agendarPainel");
trocar("setInterval(()=>painel.escrever(dadosDoPainel()),36e5);", "setInterval(escreverPainel,36e5);", "painel de hora a hora");
trocar("painel.iniciar().then(()=>painel.escrever(dadosDoPainel()));", "painel.iniciar().then(escreverPainel);", "painel no arranque");
/* O espaço ocupado só se vê na Configuração, que o desenha ao abrir. */
trocar('  const el=document.getElementById("data-armaz");if(!el)return;\n',
  '  const el=document.getElementById("data-armaz");if(!el||document.getElementById("view-cfg").classList.contains("hidden"))return;\n', "espaço ocupado");
/* Acções em aberto por serviço: uma passagem, em vez de uma por serviço abaixo da média. */
trocar('  const abertas=sv=>audits.reduce((s,a)=>s+(a.service===sv&&Array.isArray(a.acoes)?a.acoes.filter(ac=>ac&&estadoAcao(ac,hoje)!=="feita").length:0),0);\n',
  '  const nAbertas=new Map();\n' +
  '  audits.forEach(a=>{if(Array.isArray(a.acoes))a.acoes.forEach(ac=>{if(ac&&estadoAcao(ac,hoje)!=="feita")nAbertas.set(a.service,(nAbertas.get(a.service)||0)+1);});});\n' +
  "  const abertas=sv=>nAbertas.get(sv)||0;\n", "acções em aberto por serviço");
/* Contar as acções todas não precisa de as ordenar. */
trocar('todas=listaAcoes(audits,{estado:"todas"},hoje).length;',
  "todas=audits.reduce((s,a)=>s+(Array.isArray(a.acoes)?a.acoes.filter(Boolean).length:0),0);", "contagem das acções");
/* Manutenção: percorre só as perguntas do responsável, encontradas uma vez por conjunto. */
trocar("    [...l].sort(ordemCron).forEach(a=>{const IT=itemsOf(a);a.scores.forEach((s,i)=>{const it=IT[i];\n" +
  "      if(!it||s==null||it.r!==rk)return;const k=String(it.n);\n",
  "    const dele=new Map();\n" +
  "    [...l].sort(ordemCron).forEach(a=>{const IT=itemsOf(a);let ix=dele.get(IT);\n" +
  "      if(!ix)dele.set(IT,ix=IT.map((it,i)=>it&&it.r===rk?i:-1).filter(i=>i>=0));\n" +
  "      ix.forEach(i=>{const it=IT[i],s=a.scores[i];\n" +
  "      if(s==null)return;const k=String(it.n);\n", "perguntas de Manutenção");

/* E copia das auditorias só o que as contas das acções lêem, em vez da auditoria inteira. */
trocar("const soDele=ok.map(a=>Object.assign({},a,{acoes:(Array.isArray(a.acoes)?a.acoes:[]).filter(ac=>ac&&ac.r===rk)}));",
  "const soDele=ok.map(a=>({id:a.id,service:a.service,date:a.date,acoes:(Array.isArray(a.acoes)?a.acoes:[]).filter(ac=>ac&&ac.r===rk)}));", "acções de Manutenção");
trocar("desempenhoAcoes(soDele.map(a=>Object.assign({},a,{acoes:", "desempenhoAcoes(soDele.map(a=>({date:a.date,acoes:", "acções de Manutenção fechadas");

/* Só os ficheiros da app, como em scripts/publicar.sh. */
fs.rmSync(saida, { recursive: true, force: true });
for (const f of ["sw.js", "manifest.json", "guia.html", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-512-maskable.png",
  "vendor/xlsx.full.min.js", "vendor/html2canvas.min.js", "vendor/jspdf.umd.min.js"]) {
  fs.mkdirSync(path.dirname(path.join(saida, f)), { recursive: true });
  fs.copyFileSync(path.join(raiz, f), path.join(saida, f));
}
fs.writeFileSync(path.join(saida, "index.html"), html);
console.log("versão rápida em " + saida + " (" + nomes.length + " funções trocadas)");
