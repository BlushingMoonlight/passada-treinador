/*
 * O que é: o formato "passada-plano/1" na página do treinador (DEC-083): achar o plano num texto, validar, somar os
 * totais, os modelos, a revisão e o texto do WhatsApp. Segue docs/formato.md ao pé da letra; os códigos P01 a P30 são
 * os de lá. Sem tela: roda no navegador (global PassadaPlano) e no Node (os testes).
 */
(function (raiz) {
  'use strict';

  const FORMATO = 'passada-plano/1';
  const MAX_TEXTO = 200000;
  const MAX_DIAS = 120;
  const MAX_ETAPAS = 60;
  const DATA_MIN = '2020-01-01';
  const TIPOS = {
    aquecimento: 'Aquecimento', corrida: 'Corrida', caminhada: 'Caminhada', tiro: 'Tiro',
    recuperacao: 'Recuperação', desaquecimento: 'Desaquecimento',
  };
  const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  /** Ausente, null e "" (também só com espaços) querem dizer a mesma coisa: não há. */
  const ler = (o, k) => {
    const v = tem(o, k) ? o[k] : null;
    if (v === undefined || v === null) return null;
    if (typeof v === 'string') { const t = v.trim(); return t === '' ? null : t; }
    return v;
  };
  const letras = (t) => Array.from(t).length;
  function mostrar(v) {
    let t;
    // Uma lista funda demais estoura a pilha também no String(v): sem o valor, só o que ela é.
    if (typeof v === 'string') t = v; else { try { t = String(JSON.stringify(v)); } catch (e) { t = Array.isArray(v) ? 'lista' : 'objeto'; } }
    const l = Array.from(t.slice(0, 2000).replace(/\s+/g, ' ').trim());
    return l.length > 30 ? l.slice(0, 30).join('') : l.join('');
  }
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  /* ---- As datas: só o dia, sem hora nem fuso ---- */
  const dois = (n) => String(n).padStart(2, '0');
  function paraMs(data) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return deMs(ms) === data ? ms : null;
  }
  function deMs(ms) {
    const d = new Date(ms);
    return `${String(d.getUTCFullYear()).padStart(4, '0')}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;
  }
  const dataVale = (data) => typeof data === 'string' && paraMs(data) !== null;
  const somarDias = (data, n) => deMs(paraMs(data) + n * 86400000);
  /** 0 = segunda, 6 = domingo. */
  const diaDaSemana = (data) => (new Date(paraMs(data)).getUTCDay() + 6) % 7;
  const segunda = (data) => somarDias(data, -diaDaSemana(data));
  const hoje = (d = new Date()) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  const diaMes = (data) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
  const diaMesAno = (data) => `${diaMes(data)}/${data.slice(0, 4)}`;

  /** "6:30" em segundos por km, ou null se está fora do molde ou de 2:00 a 20:00. */
  function ritmo(t) {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
    if (!m) return null;
    const s = +m[1] * 60 + +m[2];
    return s >= 120 && s <= 1200 ? s : null;
  }

  /* ---- Achar o plano no meio de um texto ---- */

  /** O fim (a posição da "}") de cada "{" que fecha, a partir de `i`, com as chaves dentro de aspas fora da conta. */
  function fechos(t, i, mapa, orcamento) {
    const pilha = [];
    let aspas = false;
    for (let p = i; p < t.length; p++) {
      if (--orcamento.resta < 0) return;
      const c = t[p];
      if (aspas) { if (c === '\\') p++; else if (c === '"') aspas = false; continue; }
      if (c === '"') aspas = true;
      else if (c === '{') pilha.push(p);
      else if (c === '}') { mapa.set(pilha.pop(), p); if (pilha.length === 0) return; }
    }
    pilha.forEach((p) => mapa.set(p, -1));
  }

  function achar(t) {
    const mapa = new Map();
    // Um texto feito para travar (milhares de chaves abertas) para aqui, em vez de prender a página.
    const orcamento = { resta: 20 * MAX_TEXTO };
    let i = t.indexOf('{');
    while (i >= 0 && orcamento.resta > 0) {
      if (!mapa.has(i)) fechos(t, i, mapa, orcamento);
      const fim = mapa.get(i);
      if (fim === undefined || fim < 0) { i = t.indexOf('{', i + 1); continue; }
      try {
        const o = JSON.parse(t.slice(i, fim + 1));
        if (ehObjeto(o) && typeof ler(o, 'formato') === 'string' && ler(o, 'formato').startsWith('passada-')) return o;
      } catch (e) { /* não é JSON: segue a busca */ }
      i = t.indexOf('{', fim + 1);
    }
    return null;
  }

  const LARGURA_ZERO = /[\u200B-\u200F\u2060\uFEFF]/g;
  const erro = (codigo, texto, lugar) => ({ codigo, texto, lugar: lugar || { data: null, caminho: [], campo: '' } });

  /** Lê um texto colado ou um arquivo. Devolve { plano, erros, ignorados }; com erro, o plano é null. */
  function lerTexto(texto, dia = hoje()) {
    const falha = (codigo, msg) => ({ plano: null, erros: [erro(codigo, msg)], ignorados: [] });
    if (letras(texto) > MAX_TEXTO) return falha('P01', 'O texto é grande demais para um plano (o limite é 200 mil caracteres).');
    let o = achar(texto);
    if (!o) {
      o = achar(texto.replace(/[“”„″]/g, '"').replace(/[\u00A0\u202F]/g, ' ').replace(LARGURA_ZERO, ''));
    }
    if (!o) {
      return texto.includes('passada-plano/')
        ? falha('P03', 'O plano veio cortado ou com erro de escrita. Copie a mensagem inteira ou peça para mandarem de novo.')
        : falha('P02', 'Não achei um plano neste texto. Copie a mensagem inteira e cole de novo.');
    }
    const f = ler(o, 'formato');
    if (f !== FORMATO) {
      const m = /^passada-plano\/(\d+)$/.exec(f);
      return m && +m[1] > 1
        ? falha('P04', `Este plano é de uma versão mais nova (${mostrar(f)}). Atualize a Passada e cole de novo.`)
        : falha('P05', `Este arquivo não é um plano (${mostrar(f)}).`);
    }
    return validar(o, dia);
  }

  /* ---- A validação ---- */

  const CONHECIDOS = {
    plano: ['formato', 'id', 'revisao', 'autor', 'dias'],
    dia: ['data', 'nome', 'obs', 'etapas'],
    bloco: ['repetir', 'etapas'],
    etapa: ['tipo', 'tempo_s', 'distancia_m', 'ritmo_de', 'ritmo_ate', 'cadencia_de', 'cadencia_ate', 'fala'],
  };

  /** Confere o plano inteiro, sem parar no primeiro erro. O plano devolvido só tem os campos do formato. */
  function validar(o, dia = hoje()) {
    const erros = [];
    const ignorados = [];
    const estranhos = (obj, nivel) => Object.keys(obj).forEach((k) => {
      if (ignorados.length < 5 && !CONHECIDOS[nivel].includes(k) && !ignorados.includes(k)) ignorados.push(k);
    });

    /** Quem escreve o erro com o prefixo do lugar. */
    const em = (prefixo, data, caminho) => ({
      erro: (codigo, campo, msg) => erros.push(erro(codigo, prefixo ? `${prefixo}: ${msg}` : maiuscula(msg), { data, caminho, campo })),
    });
    const falta = (l, k) => { l.erro('P06', k, `falta o campo "${k}".`); return null; };
    const errado = (l, k, v) => { l.erro('P07', k, `o campo "${k}" está escrito errado (${mostrar(v)}).`); return null; };
    function texto(l, obj, k, limite, obrigatorio, umaLinha) {
      const v = ler(obj, k);
      if (v === null) return obrigatorio ? falta(l, k) : null;
      if (typeof v !== 'string' || (umaLinha && /[\r\n]/.test(v))) return errado(l, k, v);
      if (letras(v) > limite) { l.erro('P10', k, `o campo "${k}" passa de ${limite} letras.`); return null; }
      return v;
    }
    /** Um inteiro dentro dos limites; fora deles, o erro `codigo`. */
    function inteiro(l, k, v, de, ate, codigo, msg) {
      if (typeof v !== 'number' || !Number.isInteger(v)) return errado(l, k, v);
      if (v < de || v > ate) { l.erro(codigo, k, msg); return null; }
      return v;
    }

    function etapa(l, e) {
      estranhos(e, 'etapa');
      const r = {};
      const tipo = ler(e, 'tipo');
      if (tipo === null) falta(l, 'tipo');
      else if (typeof tipo !== 'string') errado(l, 'tipo', tipo);
      else if (!tem(TIPOS, tipo)) {
        l.erro('P18', 'tipo', `o tipo "${mostrar(tipo)}" não existe. Use aquecimento, corrida, caminhada, tiro, recuperacao ou desaquecimento.`);
      } else r.tipo = tipo;

      const t = ler(e, 'tempo_s');
      const d = ler(e, 'distancia_m');
      if (t === null && d === null) l.erro('P19', 'tempo_s', 'falta o tempo ou a distância.');
      else if (t !== null && d !== null) l.erro('P20', 'tempo_s', 'tem tempo e distância; use só um.');
      else if (t !== null) r.tempo_s = inteiro(l, 'tempo_s', t, 10, 10800, 'P21', 'o tempo vai de 10 s a 3 horas.');
      else r.distancia_m = inteiro(l, 'distancia_m', d, 50, 42195, 'P22', 'a distância vai de 50 m a 42,195 km.');

      const pontas = ['ritmo_de', 'ritmo_ate'].map((k) => {
        const v = ler(e, k);
        if (v === null) return null;
        if (typeof v !== 'string') return errado(l, k, v);
        const s = ritmo(v);
        if (s === null) { l.erro('P23', k, `o ritmo "${mostrar(v)}" não vale. Use m:ss, de 2:00 a 20:00.`); return null; }
        r[k] = v.replace(/^0/, '');
        return s;
      });
      if (pontas[0] !== null && pontas[1] !== null && pontas[0] >= pontas[1]) {
        l.erro('P24', 'ritmo_ate', 'no ritmo, o "de" é o mais rápido: precisa ser menor que o "ate".');
      }

      const cad = ['cadencia_de', 'cadencia_ate'].map((k) => ler(e, k));
      const lidas = cad.map((v, i) => {
        const k = i ? 'cadencia_ate' : 'cadencia_de';
        if (v === null) return null;
        const n = inteiro(l, k, v, 100, 220, 'P25', 'a cadência vai de 100 a 220 passos por minuto.');
        if (n !== null) r[k] = n;
        return n;
      });
      if ((cad[0] === null) !== (cad[1] === null)) {
        l.erro('P26', cad[0] === null ? 'cadencia_de' : 'cadencia_ate', 'a cadência precisa do "de" e do "ate".');
      } else if (lidas[0] !== null && lidas[1] !== null && lidas[0] > lidas[1]) {
        l.erro('P27', 'cadencia_ate', 'na cadência, o "de" precisa ser menor ou igual ao "ate".');
      }
      const fala = texto(l, e, 'fala', 80, false, true);
      if (fala !== null) r.fala = fala;
      return r;
    }

    function itens(l, prefixo, data, lista) {
      let total = 0;
      // Acima do teto, a conta é de tudo, mas só os primeiros itens são conferidos: um arquivo enorme não prende a página.
      lista.slice(MAX_ETAPAS).forEach((e) => {
        const dentro = ehObjeto(e) && ler(e, 'repetir') !== null ? ler(e, 'etapas') : null;
        const vezes = dentro !== null ? ler(e, 'repetir') : 1;
        total += (Array.isArray(dentro) ? dentro.length : 1) * (Number.isInteger(vezes) && vezes >= 2 && vezes <= 50 ? vezes : 1);
      });
      const saida = lista.slice(0, MAX_ETAPAS).map((e, i) => {
        const n = i + 1;
        const bloco = ehObjeto(e) && ler(e, 'repetir') !== null;
        const pre = `${prefixo}, ${bloco ? 'bloco' : 'etapa'} ${n}`;
        const li = em(pre, data, [i]);
        if (!ehObjeto(e)) { total++; return errado(li, 'etapas', e); }
        if (!bloco) { total++; return etapa(li, e); }
        estranhos(e, 'bloco');
        const vezes = inteiro(li, 'repetir', ler(e, 'repetir'), 2, 50, 'P28', 'repetir vai de 2 a 50 vezes.');
        const dentro = ler(e, 'etapas');
        if (dentro === null) return falta(li, 'etapas');
        if (!Array.isArray(dentro)) return errado(li, 'etapas', dentro);
        if (dentro.length === 0) { li.erro('P29', 'etapas', 'o bloco não tem etapas.'); return null; }
        total += dentro.length * (vezes || 1);
        return {
          repetir: vezes,
          etapas: dentro.slice(0, MAX_ETAPAS).map((x, j) => {
            const lj = em(`${pre}, etapa ${j + 1}`, data, [i, j]);
            if (!ehObjeto(x)) return errado(lj, 'etapas', x);
            if (ler(x, 'repetir') !== null) { lj.erro('P30', 'repetir', 'um bloco não pode ter outro bloco dentro.'); return null; }
            return etapa(lj, x);
          }),
        };
      });
      if (total > MAX_ETAPAS) l.erro('P17', 'etapas', `são ${total} etapas, contando as repetições; o limite é ${MAX_ETAPAS}.`);
      return saida;
    }

    const lp = em('', null, []);
    estranhos(o, 'plano');
    const plano = { formato: FORMATO };
    const f = ler(o, 'formato');
    if (f === null) falta(lp, 'formato'); else if (f !== FORMATO) errado(lp, 'formato', f);

    const id = ler(o, 'id');
    if (id === null) falta(lp, 'id');
    else if (typeof id !== 'string') errado(lp, 'id', id);
    else if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) lp.erro('P08', 'id', 'o campo "id" só aceita letras minúsculas sem acento, números e hífen, até 64.');
    else plano.id = id;

    const rev = ler(o, 'revisao');
    if (rev === null) falta(lp, 'revisao');
    else plano.revisao = inteiro(lp, 'revisao', rev, 1, 9999, 'P09', 'a revisão vai de 1 a 9999.');
    plano.autor = texto(lp, o, 'autor', 60, true, true);

    const dias = ler(o, 'dias');
    plano.dias = [];
    if (dias === null) falta(lp, 'dias');
    else if (!Array.isArray(dias)) errado(lp, 'dias', dias);
    else if (dias.length === 0) lp.erro('P11', 'dias', 'o plano não tem nenhum dia.');
    else {
      if (dias.length > MAX_DIAS) lp.erro('P12', 'dias', `o plano tem ${dias.length} dias; o limite é ${MAX_DIAS}.`);
      const vistas = new Set();
      const limite = somarDias(dia, 366);
      dias.slice(0, MAX_DIAS).forEach((d, i) => {
        const bruta = ehObjeto(d) ? ler(d, 'data') : null;
        const vale = dataVale(bruta);
        const pre = vale ? diaMesAno(bruta) : `Dia ${i + 1}`;
        const l = em(pre, vale ? bruta : null, []);
        if (!ehObjeto(d)) { errado(l, 'dias', d); return; }
        estranhos(d, 'dia');
        if (bruta === null) falta(l, 'data');
        else if (typeof bruta !== 'string') errado(l, 'data', bruta);
        else if (!vale) l.erro('P13', 'data', `a data "${mostrar(bruta)}" não existe. Use AAAA-MM-DD.`);
        else if (bruta < DATA_MIN || bruta > limite) l.erro('P14', 'data', 'a data está longe demais de hoje.');
        else if (vistas.has(bruta)) l.erro('P15', 'data', 'este dia aparece duas vezes. É um treino por dia.');
        if (vale) vistas.add(bruta);
        const r = { data: bruta, nome: texto(l, d, 'nome', 40, true, true) };
        const obs = texto(l, d, 'obs', 300, false, false);
        if (obs !== null) r.obs = obs;
        const et = ler(d, 'etapas');
        if (et === null) falta(l, 'etapas');
        else if (!Array.isArray(et)) errado(l, 'etapas', et);
        else if (et.length === 0) l.erro('P16', 'etapas', 'o treino não tem etapas. Dia de descanso não entra no plano.');
        else r.etapas = itens(l, pre, vale ? bruta : null, et);
        plano.dias.push(r);
      });
      plano.dias.sort((a, b) => (a.data < b.data ? -1 : 1));
    }
    return { plano: erros.length ? null : plano, erros, ignorados };
  }

  /** Os 10 primeiros erros e a linha do que ficou de fora. */
  function resumirErros(erros) {
    const t = erros.slice(0, 10).map((e) => e.texto);
    if (erros.length > 10) t.push(erros.length === 11 ? 'E mais 1 erro.' : `E mais ${erros.length - 10} erros.`);
    return t;
  }

  /* ---- Os totais: a mesma conta do app ---- */

  const ANDANDO = 720;
  const CORRENDO = 420;
  function abrir(etapas) {
    return etapas.flatMap((e) => (e.repetir != null ? Array.from({ length: Math.min(50, Math.max(0, +e.repetir || 0)) }, () => e.etapas).flat() : [e]));
  }
  /** Tolera o rascunho pela metade: o que ainda não vale não entra na conta. */
  function totais(etapas) {
    const r = { m: 0, s: 0, kmEstimado: false, minEstimado: false };
    abrir(etapas).forEach((e) => {
      const pontas = [e.ritmo_de, e.ritmo_ate].map((x) => (typeof x === 'string' ? ritmo(x.trim()) : null)).filter((x) => x !== null);
      const porKm = pontas.length ? pontas.reduce((a, b) => a + b, 0) / pontas.length
        : e.tipo === 'caminhada' || e.tipo === 'recuperacao' ? ANDANDO : CORRENDO;
      if (Number.isFinite(e.distancia_m)) { r.m += e.distancia_m; r.s += e.distancia_m / 1000 * porKm; r.minEstimado = true; }
      else if (Number.isFinite(e.tempo_s)) { r.s += e.tempo_s; r.m += e.tempo_s / porKm * 1000; r.kmEstimado = true; }
    });
    return r;
  }
  /** "4,0 km", sempre com uma casa, como no exemplo do formato; abaixo de 1 km, em metros. */
  function textoKm(m) {
    const d = Math.round(m / 10) * 10;
    return d < 1000 ? `${d} m` : `${(Math.round(m / 100) / 10).toFixed(1).replace('.', ',')} km`;
  }
  function textoMin(s) {
    const m = Math.round(s / 60);
    if (m < 1) return `${Math.round(s)} s`;
    if (m < 60) return `${m} min`;
    return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
  }
  const textoTotal = (t) => `${t.kmEstimado || t.minEstimado ? 'cerca de ' : ''}${textoKm(t.m)} · ${textoMin(t.s)}`;

  /* ---- Os modelos: os mesmos do app ---- */

  const tempo = (tipo, tempo_s) => ({ tipo, tempo_s });
  const MODELOS = {
    'Rodagem leve': () => [tempo('corrida', 1800)],
    'Longão': () => [tempo('corrida', 3600)],
    'Correr e caminhar': () => [tempo('caminhada', 300), { repetir: 8, etapas: [tempo('corrida', 60), tempo('caminhada', 90)] }, tempo('caminhada', 300)],
    'Acelerações': () => [tempo('corrida', 1200), { repetir: 6, etapas: [tempo('tiro', 20), tempo('recuperacao', 60)] }, tempo('desaquecimento', 300)],
    'Tiros': () => [tempo('aquecimento', 900), { repetir: 6, etapas: [{ tipo: 'tiro', distancia_m: 800 }, tempo('recuperacao', 120)] }, tempo('desaquecimento', 600)],
    'Ritmo': () => [tempo('aquecimento', 600), tempo('corrida', 1200), tempo('desaquecimento', 600)],
    'Começar do zero': () => [tempo('corrida', 1800)],
  };

  /* ---- O rascunho: { autor, nome (o do aluno), id, revisao, enviado, dias: { "AAAA-MM-DD": { nome, obs, etapas } } } ---- */

  const novoRascunho = (autor = '') => ({ autor, nome: '', id: '', revisao: 0, enviado: '', dias: {} });

  const simples = (v) => (typeof v === 'string' || typeof v === 'number' ? v : undefined);
  function copiarEtapa(e) {
    if (!ehObjeto(e)) return null;
    if (tem(e, 'repetir')) {
      return { repetir: simples(e.repetir), etapas: (Array.isArray(e.etapas) ? e.etapas : []).filter((x) => ehObjeto(x) && !tem(x, 'repetir')).map(copiarEtapa) };
    }
    const r = {};
    CONHECIDOS.etapa.forEach((k) => { if (tem(e, k) && simples(e[k]) !== undefined) r[k] = e[k]; });
    return r;
  }
  const copiarDia = (d) => ({
    nome: String(simples(d.nome) ?? ''), obs: String(simples(d.obs) ?? ''),
    etapas: (Array.isArray(d.etapas) ? d.etapas : []).map(copiarEtapa).filter(Boolean),
  });
  /** O rascunho guardado no navegador, conferido campo a campo; null se não dá para usar. */
  function lerRascunho(texto) {
    try {
      const o = JSON.parse(texto);
      if (!ehObjeto(o) || !ehObjeto(o.dias)) return null;
      const r = novoRascunho(String(simples(o.autor) ?? ''));
      r.nome = String(simples(o.nome) ?? '');
      if (typeof o.id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(o.id)) r.id = o.id;
      if (Number.isInteger(o.revisao) && o.revisao >= 0 && o.revisao <= 9999) r.revisao = o.revisao;
      if (typeof o.enviado === 'string') r.enviado = o.enviado;
      Object.keys(o.dias).forEach((k) => { if (dataVale(k) && ehObjeto(o.dias[k])) r.dias[k] = copiarDia(o.dias[k]); });
      return r;
    } catch (e) { return null; }
  }

  /** O conteúdo do plano sempre na mesma escrita, para saber se mudou desde o último envio. */
  function conteudo(r) {
    const limpa = (e) => (tem(e, 'repetir') ? { repetir: e.repetir, etapas: e.etapas.map(limpa) }
      : CONHECIDOS.etapa.reduce((a, k) => { const v = ler(e, k); if (v !== null) a[k] = v; return a; }, {}));
    return JSON.stringify([r.autor.trim(), Object.keys(r.dias).sort().map((k) => [k, r.dias[k].nome.trim(), r.dias[k].obs.trim(), r.dias[k].etapas.map(limpa)])]);
  }

  /** "Ana Souza" + "x7k2" = "an-x7k2": o código do plano não leva o nome do aluno, só as 2 primeiras letras dele. */
  function criarId(aluno, sufixo) {
    const base = aluno.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 2);
    return `${base || 'plano'}-${sufixo}`;
  }
  function sortear() {
    const letrasId = 'abcdefghjkmnpqrstuvwxyz23456789';
    return Array.from(raiz.crypto.getRandomValues(new Uint8Array(4)), (n) => letrasId[n % letrasId.length]).join('');
  }

  const comoPlano = (r, id, revisao, desde) => ({
    formato: FORMATO, id, revisao, autor: r.autor,
    dias: Object.keys(r.dias).sort().filter((k) => k >= desde).map((k) => ({ data: k, nome: r.dias[k].nome, obs: r.dias[k].obs, etapas: r.dias[k].etapas })),
  });
  const conferir = (r, dia = hoje(), desde = DATA_MIN) => validar(comoPlano(r, 'rascunho', 1, desde), dia);

  /**
   * Fecha o plano para sair da página. A revisão sobe quando o rascunho mudou desde a última saída; sem mudança, repete o
   * número. `tudo` leva também o que já passou (a cópia de guardar), até os 120 treinos mais recentes, e `fora` diz quantos
   * ficaram; a mensagem leva só desta semana em diante. O texto que sai é relido antes: o que o leitor recusaria não sai.
   */
  function emitir(r, { dia = hoje(), tudo = false, sufixo } = {}) {
    if (!tudo && Object.keys(r.dias).length > 0 && !Object.keys(r.dias).some((k) => k >= dia)) {
      return { erros: [erro('', 'Todos os treinos deste plano já passaram. Ponha um treino de hoje em diante.')] };
    }
    const c = conteudo(r);
    const id = r.id || criarId(r.nome, sufixo || sortear());
    const revisao = r.revisao > 0 && r.enviado === c ? r.revisao : r.revisao + 1;
    const datas = Object.keys(r.dias).sort();
    const fora = tudo ? Math.max(0, datas.length - MAX_DIAS) : 0;
    const v = validar(comoPlano(r, id, revisao, tudo ? datas[fora] || DATA_MIN : segunda(dia)), dia);
    if (!v.plano) return { erros: v.erros };
    const texto = tudo ? JSON.stringify(v.plano) : mensagem(v.plano);
    const relido = lerTexto(texto, dia);
    if (!relido.plano) return { erros: relido.erros };
    return { erros: [], plano: v.plano, texto, fora, rascunho: { ...r, id, revisao, enviado: c } };
  }

  /** Um plano lido vira rascunho. O mesmo plano com revisão menor que a já enviada não faz o número voltar. */
  function deCopia(plano, atual) {
    const r = novoRascunho(plano.autor);
    const mesmo = atual && atual.id === plano.id;
    r.id = plano.id;
    r.nome = mesmo ? atual.nome : ''; // o nome do aluno não vai no plano
    plano.dias.forEach((d) => { r.dias[d.data] = copiarDia(d); });
    r.revisao = plano.revisao;
    r.enviado = conteudo(r);
    if (mesmo && atual.revisao >= plano.revisao) {
      r.revisao = atual.revisao;
      if (atual.revisao > plano.revisao) r.enviado = atual.enviado;
      else if (atual.enviado !== r.enviado) r.enviado = '';
    }
    return r;
  }

  const nomeArquivo = (p) => `passada-plano_${p.id}_r${p.revisao}.json`;

  /** A mensagem do WhatsApp: o resumo, como pôr no app e o JSON numa linha só, por último. */
  function mensagem(p) {
    // Uma chave num nome faria o leitor começar pelo lugar errado: no resumo ela sai; no plano, fica.
    const semChaves = (t) => t.replace(/[{}]/g, '');
    const a = p.dias[0].data;
    const b = p.dias[p.dias.length - 1].data;
    const linhas = p.dias.map((d) => `${maiuscula(DIAS[diaDaSemana(d.data)])} ${diaMes(d.data)}: ${semChaves(d.nome)} · ${textoTotal(totais(d.etapas))}`);
    return [
      `${a === b ? `Treino de ${diaMes(a)}` : `Treinos de ${diaMes(a)} a ${diaMes(b)}`} · ${semChaves(p.autor)}`, '', ...linhas, '',
      'Para pôr no app: copie esta mensagem inteira e, na Passada, toque em Hoje e em "Colar plano".', '', JSON.stringify(p),
    ].join('\n');
  }

  const API = {
    FORMATO, TIPOS, DIAS, MODELOS, MAX_ETAPAS, lerTexto, validar, resumirErros, ritmo, totais, abrir, textoKm, textoMin, textoTotal,
    hoje, segunda, somarDias, diaDaSemana, diaMes, diaMesAno, dataVale, maiuscula,
    novoRascunho, lerRascunho, copiarDia, conferir, emitir, deCopia, criarId, nomeArquivo, mensagem,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.PassadaPlano = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
