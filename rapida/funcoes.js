/* Versão rápida da app: funções que substituem as do index.html com o mesmo nome (ver scripts/rapida.mjs).
   Cada uma tem de dar EXACTAMENTE o mesmo resultado que a original; só muda a forma de lá chegar.
   Não dependem de nada que a original não use, para os testes de tests/ as exercitarem tal como estão. */

/* Um ciclo, em vez de reduce() com uma função por resposta. */
function pctOf(scores){
  const n=scores.length;
  if(!n)return 0;
  let got=0;
  for(let i=0;i<n;i++)got+=wOf(scores[i]);
  return Math.round(got/(n*W_MAX)*100);
}

/* Uma passagem pelas respostas, em vez de uma por pilar. */
function byPillar(a){
  const IT=itemsOf(a),got=PILLARS.map(()=>0),n=PILLARS.map(()=>0);
  for(let i=0;i<IT.length;i++){
    const s=a.scores[i],p=IT[i].p;
    if(s!=null&&n[p]!==undefined){got[p]+=wOf(s);n[p]++;}
  }
  return PILLARS.map((name,p)=>({name,pct:n[p]?Math.round(got[p]/(n[p]*W_MAX)*100):0,n:n[p]}));
}

/* Idem, em vez de uma por responsável. */
function byResp(a){
  const IT=itemsOf(a),m=new Map(Object.keys(RESP).map(r=>[r,{got:0,n:0}]));
  for(let i=0;i<IT.length;i++){
    const s=a.scores[i],g=s!=null?m.get(IT[i].r):undefined;
    if(g){g.got+=wOf(s);g.n++;}
  }
  return [...m].map(([r,g])=>({name:RESP[r],pct:g.n?Math.round(g.got/(g.n*W_MAX)*100):0,n:g.n}));
}

/* Sem listas intermédias. */
function mediaDoEixo(eixos,i){
  let soma=0,n=0,auditorias=0;
  for(const e of eixos||[]){const x=e&&e[i];if(x&&x.n>0){soma+=x.pct;n+=x.n;auditorias++;}}
  return{pct:auditorias?Math.round(soma/auditorias):0,n,auditorias};
}

/* As datas AAAA-MM-DD ordenam-se como texto: o localeCompare() só é preciso se vierem noutra forma. */
function ordemCron(a,b){
  const x=String(a.date),y=String(b.date);
  if(x!==y){
    const c=x.length===10&&y.length===10?(x<y?-1:1):x.localeCompare(y);
    if(c)return c;
  }
  return (Number(a.id)||0)-(Number(b.id)||0);
}

/* Cada data é interpretada uma vez: são poucas e repetem-se em todas as acções. */
function diasEntre(a,b){
  const c=diasEntre.memo||(diasEntre.memo=new Map());
  const ms=d=>{
    let v=c.get(d);
    if(v===undefined){if(c.size>5000)c.clear();v=Date.parse(d+"T00:00:00Z");c.set(d,v);}
    return v;
  };
  return Math.round((ms(b)-ms(a))/864e5);
}

/* A assinatura guarda-se por pergunta e confirma-se que a pergunta não mudou. */
function assinItem(it){
  if(!it||typeof it!=="object")return [it&&it.n,it&&it.tp,it&&it.c].join("|");
  const c=assinItem.memo||(assinItem.memo=new WeakMap()),m=c.get(it);
  if(m&&m.n===it.n&&m.tp===it.tp&&m.c===it.c)return m.s;
  const s=[it.n,it.tp,it.c].join("|");
  c.set(it,{n:it.n,tp:it.tp,c:it.c,s});
  return s;
}

/* Procura num mapa, em vez de percorrer a lista dos tipos por cada serviço. A lista é sempre trocada, nunca alterada. */
function tipoDe(tipos,svc){
  if(!tipos)return "";
  const c=tipoDe.memo||(tipoDe.memo=new WeakMap());
  let m=c.get(tipos);
  if(!m||m.n!==tipos.length){
    m={n:tipos.length,t:new Map()};
    tipos.forEach(x=>{if(!m.t.has(x.s))m.t.set(x.s,x.t);});
    c.set(tipos,m);
  }
  return m.t.has(svc)?m.t.get(svc):"";
}

/* Cada serviço é comparado uma vez, e não uma vez por auditoria. */
function auditadoNoAno(nomes){
  const lim=n=>norm(n).replace(/\s+/g," ").trim();
  const exatos=new Set(nomes),cods=new Set(),limpos=new Set(),visto=new Map();
  nomes.forEach(n=>{const c=codigoServico(n);if(c)cods.add(c);limpos.add(lim(n));});
  return s=>{
    if(exatos.has(s))return true;
    let r=visto.get(s);
    if(r===undefined){const c=codigoServico(s);r=(!!c&&cods.has(c))||limpos.has(lim(s));visto.set(s,r);}
    return r;
  };
}

/* Um conjunto dos serviços auditados, em vez de procurar cada serviço em todas as auditorias. */
function servicosComAuditorias(){
  const com=new Set(audits.map(a=>a.service));
  return [...new Set([...services,...com])].filter(s=>com.has(s));
}

/* As auditorias que partilham as perguntas perguntam-no uma vez por conjunto. */
function respEmUso(k,items,lista){
  let perguntas=0,auditorias=0;
  const tem=new Map();
  const noConjunto=its=>{let r=tem.get(its);if(r===undefined){r=its.some(it=>it&&it.r===k);tem.set(its,r);}return r;};
  (items||[]).forEach(it=>{if(it&&it.r===k)perguntas++;});
  (lista||[]).forEach(a=>{
    if(!a)return;
    if((Array.isArray(a.items)&&noConjunto(a.items))||
      (Array.isArray(a.acoes)&&a.acoes.some(ac=>ac&&ac.r===k))||recTexto(a.recs,k)!=="")auditorias++;
  });
  return{perguntas,auditorias};
}

/* As perguntas partilhadas por muitas auditorias passam a texto uma vez, e não uma vez por auditoria.
   A memória é só desta chamada, pelo que nunca grava perguntas desactualizadas. Sem `delete`: ver expandirAudits(). */
function compactarAudits(lista){
  const sets={},porJson=new Map(),porLista=new Map();
  const out=(lista||[]).map(a=>{
    if(!a||typeof a!=="object"||Array.isArray(a))return a;
    const comPerguntas=Array.isArray(a.items)&&a.items.length>0,c={};
    for(const x of Object.keys(a))if(x!=="q"&&!(comPerguntas&&x==="items"))c[x]=a[x];
    if(!comPerguntas)return c;
    let k=porLista.get(a.items);
    if(!k){
      const j=JSON.stringify(a.items);
      k=porJson.get(j);
      if(!k){
        k=chaveConjunto(j);
        while(Object.prototype.hasOwnProperty.call(sets,k))k+="x";
        sets[k]=a.items;porJson.set(j,k);
      }
      porLista.set(a.items,k);
    }
    c.q=k;
    return c;
  });
  return{lista:out,sets};
}

/* Sem `delete`: apagar um campo deixa cada auditoria numa forma que o browser lê mais devagar, e isso pesava
   em todos os cálculos que percorrem as auditorias. */
function expandirAudits(lista,sets){
  const S=sets&&typeof sets==="object"&&!Array.isArray(sets)?sets:{};
  return (lista||[]).map(a=>{
    if(!a||typeof a!=="object"||Array.isArray(a)||Array.isArray(a.items)||typeof a.q!=="string")return a;
    const c={};
    for(const x of Object.keys(a))if(x!=="q")c[x]=a[x];
    if(Object.prototype.hasOwnProperty.call(S,a.q)&&Array.isArray(S[a.q]))c.items=S[a.q];
    return c;
  });
}

/* As respostas somam-se por pergunta, com o grupo de cada pergunta encontrado uma vez por conjunto e serviço. */
function perguntasQueFalham(atual,anterior,n){
  const novo=()=>({got:0,n:0}),soma=(g,s)=>{g.got+=wOf(s);g.n++;},pct=g=>Math.round(g.got/(g.n*W_MAX)*100);
  const junta=l=>{const m=new Map(),porIT=new Map();
    [...(l||[])].filter(a=>a&&Array.isArray(a.scores)).sort(ordemCron).forEach(a=>{
      const IT=itemsOf(a);let gs=porIT.get(IT);if(!gs)porIT.set(IT,gs=[]);
      a.scores.forEach((sc,i)=>{const it=IT[i];if(!it||sc==null)return;
        let g=gs[i];
        if(!g){const k=String(it.n);g=m.get(k);if(!g)m.set(k,g={it,todas:novo(),porSvc:new Map()});gs[i]=g;}
        g.it=it;soma(g.todas,sc);
        let sv=g.porSvc.get(a.service);if(!sv)g.porSvc.set(a.service,sv=novo());soma(sv,sc);});});
    return m;};
  const ag=junta(atual),an=anterior?junta(anterior):null;
  return [...ag].map(([k,g])=>{const p=pct(g.todas),ant=an&&an.has(k)?pct(an.get(k).todas):null;
    const servicos=[...g.porSvc].map(([s,v])=>({s,pct:pct(v)})).filter(x=>x.pct<100)
      .sort((x,y)=>x.pct-y.pct||x.s.localeCompare(y.s)).slice(0,3).map(x=>x.s);
    return{n:g.it.n,t:g.it.t||"",c:g.it.c||"",p:g.it.p,r:g.it.r,pct:p,ant,delta:ant==null?null:p-ant,respostas:g.todas.n,servicos};})
    .filter(x=>x.pct<100).sort((x,y)=>x.pct-y.pct||(+x.n||0)-(+y.n||0)).slice(0,n||5);
}
