# Versão rápida da app 5S

Uma alternativa à app actual, com as mesmas funções, o mesmo aspecto e o mesmo formato de dados. **Não substitui a
actual nem é publicada**: gera-se em `rapida/dist/` para experimentar e comparar.

```bash
node scripts/rapida.mjs                                  # gera rapida/dist/
python3 -m http.server 8770 -d rapida/dist               # abre-se em http://localhost:8770
node tools/bench/comparar.mjs --n 500,5000 --voltas 7    # compara as duas (precisa do Playwright)
```

O `index.html` continua a ser a única fonte. `scripts/rapida.mjs` copia-o e troca as funções de `funcoes.js` e uns
poucos trechos. Se um deles mudar na app actual, o script pára e diz qual, para se rever a versão rápida.

## Resultado (4.24.1, 2026-12-29)

Os mesmos dados inventados, o mesmo Chromium e as mesmas operações, alternando as duas versões; processador a 1/4
(telemóvel médio simulado); mediana de 7 voltas, em ms. Sem pasta do painel e-ink escolhida.

| Operação | 500: actual | 500: rápida | 5 000: actual | 5 000: rápida |
| --- | ---: | ---: | ---: | ---: |
| Abrir a app, até responder | 561 | 427 | 1586 | 652 |
| Abrir o Histórico | 137 | 138 | 210 | 214 |
| Histórico: filtrar por nota | 119 | 116 | 200 | 178 |
| Abrir a Análise | 370 | 333 | 1354 | 887 |
| Análise: últimos 12 meses | 297 | 265 | 918 | 579 |
| Abrir as Acções | 231 | 205 | 736 | 542 |
| Marcar uma acção como feita | 287 | 250 | 1446 | 741 |
| Bloqueio 2 s depois da alteração | 0 | 0 | 418 | 0 |
| Abrir a Configuração | 91 | 82 | 157 | 126 |
| Relatório mensal | 122 | 127 | 211 | 219 |
| Voltar a Auditar | 81 | 80 | 93 | 94 |
| Responder a uma pergunta | 50 | 50 | 62 | 58 |
| Gravar uma auditoria | 258 | 236 | 904 | 807 |

Diferenças de poucos ms ficam dentro da variação entre voltas. Com 500 auditorias só a abertura da app ganha de forma
clara. Com uma pasta do painel e-ink escolhida, o ganho ao abrir e o do «bloqueio» são menores (não medidos): esses
dados têm mesmo de ser calculados.

**Igualdade.** O mesmo HTML em 11 ecrãs, os mesmos dados do painel e os mesmos dados gravados, com 500 e com 5 000
auditorias. Os testes de `tests/` (unitários e de browser) e o lint passam também com o `index.html` da versão rápida.

## O que mudou

- As auditorias são lidas uma vez no arranque, e não duas.
- Os dados do painel e-ink só se calculam se houver uma pasta escolhida.
- As perguntas partilhadas por muitas auditorias passam a texto uma vez por gravação, e não uma vez por auditoria.
- As contas da Análise e das Acções percorrem as auditorias menos vezes.
