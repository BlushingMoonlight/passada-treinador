/*
 * O que é: a leitura dos arquivos do aluno na página do treinador (DEC-083): "passada-treino/1" e "passada-vfc/1"
 * (docs/formato.md). Leitura tolerante: o campo que falta, com o tipo errado ou fora do limite vira null ("não veio") e o
 * resto aparece. O conteúdo é de terceiro: aqui ele só é conferido e cortado; quem mostra usa textContent. Nada é
 * guardado nem enviado. Roda no navegador (global PassadaAluno) e no Node (os testes).
 */
(function (raiz) {
  'use strict';
  const P = typeof module !== 'undefined' && module.exports ? require('./plano.js') : raiz.PassadaPlano;

  const MAX_BYTES = 5 * 1024 * 1024;
  const MAX_LETRAS = 2000;

  const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const pega = (o, k) => (ehObjeto(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
  const num = (o, k, de, ate) => { const v = pega(o, k); return typeof v === 'number' && v >= de && v <= ate ? v : null; };
  const int = (o, k, de, ate) => { const v = num(o, k, de, ate); return Number.isInteger(v) ? v : null; };
  const sim = (o, k) => { const v = pega(o, k); return typeof v === 'boolean' ? v : null; };
  function cortar(v, limite = MAX_LETRAS) {
    if (typeof v !== 'string' || v.trim() === '') return null;
    const l = Array.from(v.trim().slice(0, limite * 2 + 2));
    return l.length > limite ? `${l.slice(0, limite).join('')}…` : l.join('');
  }
  const txt = (o, k, limite) => cortar(pega(o, k), limite);
  const lista = (o, k, limite) => { const v = pega(o, k); return Array.isArray(v) ? v.slice(0, limite) : []; };
  const dia = (o, k) => { const v = pega(o, k); return P.dataVale(v) ? v : null; };
  /** A hora local como foi escrita, sem passar para o fuso de quem lê. */
  function hora(o, k) {
    const v = pega(o, k);
    if (typeof v !== 'string') return null;
    const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(v);
    return m && P.dataVale(m[1]) ? { data: m[1], hora: `${m[2]}:${m[3]}` } : null;
  }

  const DIA_S = 864000; // 10 dias: só para barrar número sem sentido
  const MUITO_M = 2000000;

  const trecho = (o) => (ehObjeto(o) ? { tempo_s: num(o, 'tempo_s', 0, DIA_S), distancia_m: num(o, 'distancia_m', 0, MUITO_M), ritmo: num(o, 'ritmo_s_por_km', 30, 36000) } : null);

  function planejado(o) {
    if (!ehObjeto(o)) return null;
    // As etapas têm a mesma escrita do plano: passam pelo mesmo leitor. Se não valerem, ficam de fora.
    const lista = pega(o, 'etapas');
    const cabe = Array.isArray(lista) && lista.length <= P.MAX_ETAPAS;
    const v = !cabe ? { plano: null } : P.validar({ formato: P.FORMATO, id: 'x', revisao: 1, autor: 'x', dias: [{ data: '2020-01-01', nome: 'x', etapas: lista }] }, '2020-01-01');
    return {
      nome: txt(o, 'nome', 120), obs: txt(o, 'obs'), autor: txt(o, 'autor', 120), revisao: int(o, 'revisao', 1, 9999), data: dia(o, 'data'), data_plano: dia(o, 'data_plano'),
      distancia_m: num(o, 'distancia_m', 0, MUITO_M), tempo_s: num(o, 'tempo_s', 0, DIA_S), estimado: sim(o, 'estimado') === true,
      etapas: v.plano ? v.plano.dias[0].etapas : null,
    };
  }

  const CHAVES_DINAMICA = ['cadencia_ppm', 'tempo_contato_ms', 'tempo_voo_ms', 'oscilacao_vertical_cm', 'razao_vertical_pct', 'comprimento_passo_m', 'comprimento_passada_m'];
  const CHAVES_ALVO = ['cadencia_ppm', 'ritmo_s_por_km', 'tempo_contato_ms', 'oscilacao_vertical_cm', 'comprimento_passada_m', 'razao_vertical_pct'];

  function treino(o) {
    const inicio = hora(o, 'inicio');
    if (!inicio) return null;
    const cf = pega(o, 'como_foi');
    const voz = pega(o, 'voz');
    const din = pega(o, 'dinamica');
    const alvos = pega(o, 'alvos');
    const gps = pega(o, 'gps');
    const etapas = pega(o, 'etapas_feitas');
    const pontos = lista(gps, 'pontos', 5000).filter((p) => Array.isArray(p) && Number.isFinite(p[1]) && Number.isFinite(p[2]) && Math.abs(p[1]) <= 90 && Math.abs(p[2]) <= 180).map((p) => [p[1], p[2]]);
    return {
      id: txt(o, 'id', 120), inicio, interrompido: sim(o, 'interrompido') === true,
      duracao_s: num(o, 'duracao_s', 0, DIA_S), tempo_ativo_s: num(o, 'tempo_ativo_s', 0, DIA_S), distancia_m: num(o, 'distancia_m', 0, MUITO_M),
      ritmo: num(o, 'ritmo_medio_s_por_km', 30, 36000), cadencia: num(o, 'cadencia_media_ppm', 20, 400),
      corrida: trecho(pega(o, 'corrida')), caminhada: trecho(pega(o, 'caminhada')),
      quilometros: lista(o, 'quilometros', 500).filter(ehObjeto).map((k) => ({
        km: int(k, 'km', 1, 2000), ...trecho(k), cadencia: num(k, 'cadencia_ppm', 0, 400), tipo: txt(k, 'tipo', 20), parcial: sim(k, 'parcial') === true,
      })).filter((k) => k.km !== null),
      planejado: planejado(pega(o, 'planejado')),
      etapas_feitas: Array.isArray(etapas) ? etapas.slice(0, 200).filter(ehObjeto).map((e) => ({
        etapa: int(e, 'etapa', 1, 500), tipo: txt(e, 'tipo', 30), ...trecho(e), cadencia: num(e, 'cadencia_ppm', 0, 400), pausa_s: num(e, 'pausa_s', 0, DIA_S), concluida: sim(e, 'concluida'),
      })).filter((e) => e.etapa !== null) : null,
      como_foi: ehObjeto(cf) ? {
        esforco: num(cf, 'esforco_cr10', 0, 10), ancora: txt(cf, 'esforco_ancora', 80), dor: sim(cf, 'dor'),
        dor_locais: lista(cf, 'dor_locais', 30).map((x) => cortar(x, 60)).filter(Boolean), dor_texto: txt(cf, 'dor_texto'),
        treino_planejado: txt(cf, 'treino_planejado'), observacoes: txt(cf, 'observacoes'), minutos_depois: num(cf, 'esforco_minutos_depois_do_fim', 0, 100000),
      } : null,
      alvos: CHAVES_ALVO.map((k) => ({ chave: k, alvo: pega(alvos, k) })).filter((x) => ehObjeto(x.alvo)).map((x) => ({
        chave: x.chave, de: num(x.alvo, 'de', 0, 10000), ate: num(x.alvo, 'ate', 0, 10000), margem: num(x.alvo, 'margem_ppm', 0, 100), marca: txt(x.alvo, 'marca', 30),
      })).filter((x) => x.de !== null || x.ate !== null),
      voz: ehObjeto(voz) ? {
        ligada: sim(voz, 'ligada'), quanto: txt(voz, 'quanto_corrige', 30),
        semAvisos: pega(voz, 'avisos') === null, avisos: lista(voz, 'avisos', 50).map((a) => ({ tipo: txt(a, 'tipo', 60), vezes: int(a, 'vezes', 1, 100000) })).filter((a) => a.tipo && a.vezes),
      } : null,
      dinamica: ehObjeto(din) ? {
        base: txt(din, 'base', 60), contato_medido: num(din, 'contato_medido_pct', 0, 100),
        metricas: CHAVES_DINAMICA.map((k) => { const m = pega(pega(din, 'metricas'), k); return { chave: k, valor: num(m, 'valor', 0, 10000), marca: txt(m, 'marca', 30) }; }).filter((m) => m.valor !== null),
      } : null,
      gps: pontos.length > 1 ? pontos : null,
    };
  }

  function medicao(o) {
    const data = dia(o, 'data');
    const ln = num(o, 'ln_rmssd', -5, 6.3);
    if (!data || ln === null) return null;
    const r = pega(o, 'respostas');
    const resp = ['sono', 'cansaco', 'dor_muscular', 'estresse'].map((k) => ({ chave: k, valor: int(r, k, 1, 7) })).filter((x) => x.valor !== null);
    const h = hora(o, 'medida_em');
    return {
      data, hora: h ? h.hora : null, ln, rmssd: num(o, 'rmssd_ms', 0.01, 500), fc: num(o, 'fc_bpm', 25, 220), fonte: txt(o, 'fonte', 30), posicao: txt(o, 'posicao', 30),
      duracao_s: num(o, 'duracao_s', 1, 3600), batimentos: int(o, 'batimentos', 1, 1000),
      descartados: num(o, 'descartados_pct', 0, 100), qualidade: txt(o, 'qualidade', 60), respostas: resp,
      fora: sim(o, 'fora_do_horario') === true, experimental: sim(o, 'experimental'), metodo: int(o, 'versao_metodo', 1, 10000),
    };
  }
  function media(o) {
    if (!ehObjeto(o)) return null;
    const f = pega(o, 'faixa_normal');
    const r = {
      ate: dia(o, 'ate'), medicoes: int(o, 'medicoes', 0, 7), rmssd: num(o, 'rmssd_ms', 0.01, 500), fc: num(o, 'fc_bpm', 25, 220),
      faixa: ehObjeto(f) ? { de: num(f, 'rmssd_de_ms', 0.01, 1000), ate: num(f, 'rmssd_ate_ms', 0.01, 1000) } : null,
    };
    if (r.faixa && (r.faixa.de === null || r.faixa.ate === null || r.faixa.de > r.faixa.ate)) r.faixa = null;
    return r;
  }
  function vfc(o) {
    if (!ehObjeto(o)) return { vfc: null, fora: 0 };
    const brutas = lista(o, 'medicoes', 3660);
    const medicoes = brutas.map(medicao).filter(Boolean).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
    const m = media(pega(o, 'media_7_dias'));
    // O dia até onde a média olha: o dela ou, sem medição na semana (a média vem null), o fim do período do arquivo.
    return { vfc: { medicoes, media: m, ate: (m && m.ate) || dia(pega(o, 'periodo'), 'ate') }, fora: brutas.length - medicoes.length };
  }

  /** Um arquivo do aluno: { erro } ou { treinos, semana, vfc, treinosFora, medicoesFora }. */
  function lerArquivo(texto, bytes = 0) {
    // O que escapar das conferências vira a mensagem de não li, sem derrubar os outros arquivos.
    try { return ler(texto, bytes); } catch (e) { return NAO_LI(); }
  }
  const falha = (codigo, msg) => ({ erro: { codigo, texto: msg } });
  const NAO_LI = () => falha('L02', 'Não consegui ler este arquivo. Peça para mandarem de novo.');
  function ler(texto, bytes) {
    if (bytes > MAX_BYTES || texto.length > MAX_BYTES) return falha('L01', 'O arquivo é grande demais. Peça o que sai do botão "Enviar ao treinador".');
    let o = null;
    try { o = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch (e) { /* cai na mensagem abaixo */ }
    const formato = pega(o, 'formato');
    if (typeof formato !== 'string' || formato.trim() === '') return NAO_LI();
    const m = /^passada-(treino|vfc)\/(\d{1,6})$/.exec(formato.trim());
    if (m && +m[2] > 1) return falha('L03', `Este arquivo é de uma versão mais nova (${cortar(formato, 30)}). Recarregue a página.`);
    if (!m || +m[2] !== 1) return falha('L04', `Este arquivo não é da Passada, ou é de outro tipo (${cortar(formato, 30)}).`);

    const r = { treinos: [], semana: null, vfc: null, treinosFora: 0, medicoesFora: 0 };
    const v = vfc(m[1] === 'vfc' ? o : pega(o, 'vfc'));
    r.vfc = v.vfc; r.medicoesFora = v.fora;
    if (m[1] === 'treino') {
      const brutos = lista(o, 'treinos', 30);
      r.treinos = brutos.map(treino).filter(Boolean);
      r.treinosFora = brutos.length - r.treinos.length;
      const s = pega(o, 'semana');
      if (ehObjeto(s)) {
        r.semana = {
          de: dia(s, 'de'), ate: dia(s, 'ate'),
          dias: lista(s, 'dias', 31).filter((d) => dia(d, 'data')).map((d) => ({
            data: dia(d, 'data'), nome: txt(d, 'nome', 120), distancia_m: num(d, 'distancia_m', 0, MUITO_M), tempo_s: num(d, 'tempo_s', 0, DIA_S),
            estimado: sim(d, 'estimado') === true, estado: txt(d, 'estado', 30), treino_id: txt(d, 'treino_id', 120),
          })),
        };
      }
    }
    if (!r.treinos.length && !(r.semana && r.semana.dias.length) && !(r.vfc && r.vfc.medicoes.length)) return falha('L05', 'O arquivo chegou sem nenhum treino nem medição.');
    return r;
  }

  /** O valor em ms de uma medição: o do arquivo ou, se não veio, o que sai do logaritmo. */
  const emMs = (m) => (m.rmssd !== null ? m.rmssd : Math.exp(m.ln));

  /**
   * Com qual medição as outras se comparam, como no app (DEC-081): a versão do cálculo é a mais nova; a fonte e a posição,
   * as que têm mais medições no horário nos 7 dias até `ate`. No empate, as da mais nova; sem nenhuma na semana, a mais
   * nova de todas. null = nenhuma no horário. As medições vêm da mais velha para a mais nova.
   */
  function referencia(medicoes, ate) {
    const valem = medicoes.filter((m) => !m.fora && m.data <= ate);
    if (!valem.length) return null;
    const metodo = valem.reduce((a, m) => Math.max(a, m.metodo || 0), 0);
    const atuais = valem.filter((m) => (m.metodo || 0) === metodo);
    const desde = P.somarDias(ate, -6);
    const grupos = new Map();
    for (const m of atuais) {
      if (m.data < desde) continue;
      const k = JSON.stringify([m.fonte, m.posicao]);
      grupos.set(k, { n: (grupos.has(k) ? grupos.get(k).n : 0) + 1, ultima: m });
    }
    let melhor = null;
    for (const g of grupos.values()) if (!melhor || g.n > melhor.n || (g.n === melhor.n && g.ultima.data > melhor.ultima.data)) melhor = g;
    return melhor ? melhor.ultima : atuais[atuais.length - 1];
  }

  /** Por que a medição não entra na média, com as palavras do app; null = entra. */
  function motivo(m, ref) {
    if (m.fora) return 'fora do horário, não conta';
    if (!ref) return null;
    if (m.fonte !== ref.fonte) return m.fonte === 'cinta' ? 'com a cinta, não conta' : m.fonte === 'camera' ? 'com a câmera, não conta' : 'outra fonte, não conta';
    if (m.posicao !== ref.posicao) return m.posicao === 'sentado' || m.posicao === 'deitado' ? `${m.posicao}, não conta` : 'outra posição, não conta';
    if ((m.metodo || 0) !== (ref.metodo || 0)) return 'cálculo antigo, não conta';
    return null;
  }

  /**
   * As medições que vão no gráfico (só as da versão do cálculo da referência: versões diferentes não se comparam), cada
   * uma com a média dos 7 dias até ela, só com 3 ou mais que contam. `ate`: o dia até onde a média do arquivo olha (o
   * `ate` da leitura) ou, sem ele, o da medição mais nova.
   */
  function serie(medicoes, ate) {
    if (!medicoes.length) return { pontos: [], outraVersao: 0, ref: null };
    const ultima = medicoes[medicoes.length - 1];
    const ref = referencia(medicoes, ate || ultima.data);
    const iguais = medicoes.filter((m) => (m.metodo || 0) === ((ref || ultima).metodo || 0));
    const conta = iguais.map((m) => motivo(m, ref) === null);
    const pontos = iguais.map((m, i) => {
      const desde = P.somarDias(m.data, -6);
      const l = [];
      for (let j = i; j >= 0 && iguais[j].data >= desde; j--) if (conta[j]) l.push(iguais[j].ln);
      return { data: m.data, ms: emMs(m), conta: conta[i], media: l.length >= 3 ? Math.exp(l.reduce((a, b) => a + b, 0) / l.length) : null };
    });
    return { pontos, outraVersao: medicoes.length - iguais.length, ref };
  }

  const API = { MAX_BYTES, NAO_LI, lerArquivo, emMs, motivo, serie };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.PassadaAluno = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
