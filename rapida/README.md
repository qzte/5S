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

## Resultado (4.26.0, 2026-12-29)

Os mesmos dados inventados, o mesmo Chromium e as mesmas operações, alternando as duas versões; processador a 1/4
(telemóvel médio simulado); mediana de 7 voltas, em ms. Sem pasta do painel e-ink escolhida.

| Operação | 500: actual | 500: rápida | 5 000: actual | 5 000: rápida |
| --- | ---: | ---: | ---: | ---: |
| Abrir a app, até responder | 482 | 369 | 1418 | 536 |
| Abrir o Histórico | 121 | 108 | 189 | 175 |
| Histórico: filtrar por nota | 88 | 96 | 162 | 152 |
| Abrir a Análise | 347 | 268 | 1306 | 943 |
| Análise: últimos 12 meses | 281 | 226 | 971 | 606 |
| Abrir as Acções | 182 | 168 | 580 | 381 |
| Marcar uma acção como feita | 232 | 190 | 1116 | 664 |
| Bloqueio 2 s depois da alteração | 0 | 0 | 306 | 0 |
| Abrir a Configuração | 77 | 79 | 149 | 102 |
| Relatório mensal | 113 | 118 | 175 | 189 |
| Voltar a Auditar | 68 | 73 | 76 | 74 |
| Responder a uma pergunta | 43 | 49 | 51 | 50 |
| Gravar uma auditoria | 223 | 221 | 739 | 640 |

Diferenças de poucos ms ficam dentro da variação entre voltas. Com 500 auditorias, o
ganho vê-se ao abrir a app e na Análise, e é de cerca de 0,1 s. Com uma pasta do painel e-ink escolhida, o ganho ao abrir e o do «bloqueio» são menores (não medidos): esses
dados têm mesmo de ser calculados.

**Igualdade.** O mesmo HTML em 11 ecrãs, os mesmos dados do painel e os mesmos dados gravados, com 500 e com 5 000
auditorias. Os testes de `tests/` (unitários e de browser) e o lint passam também com o `index.html` da versão rápida.

## O que mudou

- As auditorias são lidas uma vez no arranque, e não duas.
- Os dados do painel e-ink só se calculam se houver uma pasta escolhida.
- As perguntas partilhadas por muitas auditorias passam a texto uma vez por gravação, e não uma vez por auditoria.
- As contas da Análise e das Acções percorrem as auditorias menos vezes.
