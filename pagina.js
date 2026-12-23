/*
 * O que é: as telas da página do treinador (DEC-083; docs/fluxo/treinador.md, seção 18). Todo texto entra por textContent
 * (a função `el`); nunca innerHTML, e a regra de segurança do index.html bloqueia quem tentar. Do aluno, nada é guardado:
 * fica na variável `aluno` até fechar. O navegador guarda só o rascunho do plano (a chave CHAVE).
 */
(function () {
  'use strict';
  const P = window.PassadaPlano;
  const A = window.PassadaAluno;
  const CHAVE = 'passada-treinador-rascunho';
  const pagina = document.getElementById('pagina');
  const pe = document.getElementById('pe');
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

  /* ---- Peças ---- */

  /** Cria um elemento. Os filhos de texto viram nós de texto: nada do que chega é lido como HTML. */
  function el(nome, attrs, ...filhos) {
    const [tag, ...classes] = nome.split('.');
    const e = document.createElement(tag);
    if (classes.length) e.className = classes.join(' ');
    por(e, attrs);
    e.append(...filhos.flat(3).filter((f) => f !== null && f !== undefined && f !== false && f !== ''));
    return e;
  }
  function por(e, attrs) {
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (typeof v === 'function') e.addEventListener(k, v); else e.setAttribute(k, v === true ? '' : v);
    });
  }
  function svg(tag, attrs, ...filhos) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    por(e, attrs); e.append(...filhos); return e;
  }
  const ICONES = { volta: 'M15 6l-6 6 6 6', dir: 'M9 6l6 6-6 6', x: 'M7 7l10 10M17 7L7 17' };
  const icone = (k) => svg('svg', { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ICONES[k] }));
  /** `f` é a chave do foco: depois de redesenhar, o foco volta para o elemento com a mesma chave. */
  const botao = (rotulo, classe, acao, f, attrs) => el(`button.${classe}`, { type: 'button', click: acao, 'data-f': f || rotulo, ...attrs }, rotulo);
  /** O nome que a pessoa lê, ou o que veio: a chave é de terceiro e pode ser "constructor". */
  const nomeDe = (mapa, k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(mapa, k) ? mapa[k] : k);
  const conta = (n, um, muitos) => (n === 1 ? `1 ${um}` : `${n} ${muitos}`);
  const v1 = (x, casas = 1) => x.toFixed(casas).replace('.', ',');
  const dataCurta = (d) => `${+d.slice(8)} ${MESES[+d.slice(5, 7) - 1]}`;
  const dataLonga = (d) => `${P.maiuscula(SEMANA[P.diaDaSemana(d)])}, ${+d.slice(8)} de ${MESES[+d.slice(5, 7) - 1]}`;
  const relogio = (s) => { const t = Math.round(s); const h = Math.floor(t / 3600); const m = Math.floor(t / 60) % 60; const z = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
  const ritmo = (s) => `${relogio(s)}/km`;

  /* ---- O estado ---- */

  let parte = 'montar';
  let guarda = true; // o navegador aceitou guardar
  let avisos = []; // os avisos do alto da parte de montar
  let rasc = P.novoRascunho();
  let inicio = P.segunda(P.hoje());
  let aberto = null; // o dia aberto
  let pergunta = null; // { texto, sim, nao, acao }
  let tentou = false; // já tentou copiar: mostra também o que falta preencher
  let recusa = []; // os erros que barraram a última cópia
  let manual = null; // o texto para copiar à mão
  let alvosAbertos = new Set();
  let dica = null; // { texto, desfazer }
  let relogioDica = 0;
  let aluno = []; // os arquivos abertos: só na memória
  let vivos = []; // o que se atualiza enquanto a pessoa digita, sem redesenhar

  function abrirGuardado() {
    let t = null;
    try { t = localStorage.getItem(CHAVE); } catch (e) { guarda = false; }
    if (t === null) return;
    const r = P.lerRascunho(t);
    if (r) rasc = r; else avisos = ['O rascunho guardado não abriu. Comecei outro.'];
  }
  function guardar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(rasc)); guarda = true; } catch (e) { guarda = false; }
  }
  const temPlano = () => Object.keys(rasc.dias).length > 0;

  function avisar(texto, desfazer) {
    dica = { texto, desfazer };
    clearTimeout(relogioDica);
    relogioDica = setTimeout(() => { dica = null; pintarPe(); }, 8000);
  }
  /** Muda o rascunho, guarda e redesenha; com `desfazer`, o aviso traz a volta. */
  function mudar(f, foco, texto) {
    const antes = texto ? JSON.stringify(rasc) : null;
    f();
    recusa = []; manual = null; pergunta = null;
    guardar();
    if (texto) avisar(texto, () => { rasc = P.lerRascunho(antes); guardar(); dica = null; pintar('titulo'); });
    pintar(foco);
  }

  /* ---- Desenhar ---- */

  function pintar(foco) {
    const chave = foco || (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null);
    vivos = [];
    pagina.replaceChildren(partes(), ...(parte === 'montar' ? montar() : abrirAluno()));
    pintarPe();
    atualizar(true);
    if (chave) {
      const alvo = Array.from(document.querySelectorAll('[data-f]')).find((e) => e.dataset.f === chave);
      if (alvo) alvo.focus({ preventScroll: !foco });
      if (foco && alvo) alvo.scrollIntoView({ block: 'nearest' });
    }
  }
  function atualizar(comErros) { vivos.forEach((f) => f(comErros)); }
  function vivo(f) { vivos.push(f); }

  function pintarPe() {
    const d = dica && el('div.dica', { role: 'status' }, el('span', null, dica.texto), dica.desfazer && botao('Desfazer', 'toque', dica.desfazer));
    const principal = parte === 'montar'
      ? botao('Copiar plano para o WhatsApp', 'bt.cheio', copiarPlano, 'copiar')
      : botao(aluno.length ? 'Escolher outro arquivo' : 'Escolher arquivo', 'bt.cheio', () => escolher(true, abrirDoAluno), 'escolher');
    const foco = pe.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    pe.replaceChildren(...[d, principal].filter(Boolean));
    if (foco) { const e = Array.from(pe.querySelectorAll('[data-f]')).find((x) => x.dataset.f === foco) || principal; e.focus({ preventScroll: true }); }
  }

  const partes = () => el('nav.partes', { 'aria-label': 'Partes da página' }, [['montar', 'Montar'], ['aluno', 'Abrir treino']].map(([k, r]) =>
    botao(r, 'parte', () => { parte = k; dica = null; pintar(`parte-${k}`); window.scrollTo(0, 0); }, `parte-${k}`, { 'aria-pressed': String(parte === k) })));

  function perguntar(texto, sim, acao, foco) { pergunta = { texto, sim, acao, foco }; pintar('pergunta'); }
  const caixaPergunta = (onde) => (pergunta && pergunta.foco === onde ? el('div.bloco.aviso.m13', { role: 'group', 'aria-label': 'Confirmar' },
    el('p', { tabindex: '-1', 'data-f': 'pergunta' }, pergunta.texto),
    el('div.botoes.m13', null, botao(pergunta.sim, 'bt.tonal', () => { const a = pergunta.acao; pergunta = null; a(); }, 'sim'),
      botao('Manter', 'bt', () => { pergunta = null; pintar(onde); }, 'manter'))) : null);

  /* ---- Montar a semana ---- */

  const etapasDe = (d, bloco) => (bloco === null ? rasc.dias[d].etapas : rasc.dias[d].etapas[bloco].etapas);
  const chaveErro = (d, caminho, campo) => `${d || ''}|${caminho.join('.')}|${campo}`;
  /** O tempo e a distância dividem o mesmo campo na tela. */
  const campoDaTela = (c) => (c === 'tempo_s' || c === 'distancia_m' ? 'quanto' : c);

  function errosAgora() {
    const e = temPlano() ? P.conferir(rasc, P.hoje(), P.segunda(P.hoje())).erros : [];
    return e.filter((x) => tentou || x.lugar.data).filter((x) => x.lugar.data || x.lugar.campo === 'autor');
  }

  /** Um campo com rótulo e o lugar do erro. O texto do erro só muda ao sair do campo; o total, a cada letra. */
  function campo(rotulo, chave, valor, aoMudar, opcoes = {}) {
    const { linhas, classe, ...attrs } = opcoes;
    const id = `c-${chave.replace(/[^a-z0-9]/gi, '-')}`;
    const entrada = el(linhas ? 'textarea' : 'input', { id, 'data-f': chave, autocomplete: 'off', ...attrs });
    entrada.value = valor;
    entrada.addEventListener('input', () => { aoMudar(entrada.value); guardar(); atualizar(false); });
    entrada.addEventListener('change', () => quandoSoltar(() => atualizar(true)));
    return comErro(el(`div.campo${classe ? `.${classe}` : ''}`, null, el('label.rot.t2', { for: id }, rotulo), entrada), entrada, chave);
  }
  function comErro(caixa, entrada, chave) {
    const p = el('p.erro', { id: `erro-${chave.replace(/[^a-z0-9]/gi, '-')}`, hidden: true });
    caixa.append(p);
    vivo((comErros) => {
      if (!comErros) return;
      const meus = listaErros.filter((e) => chaveErro(e.lugar.data, e.lugar.caminho, campoDaTela(e.lugar.campo)) === chave);
      p.textContent = meus.map((e) => P.maiuscula(semLugar(e))).join(' ');
      p.hidden = !meus.length;
      if (entrada) {
        if (meus.length) { entrada.setAttribute('aria-invalid', 'true'); entrada.setAttribute('aria-describedby', p.id); }
        else { entrada.removeAttribute('aria-invalid'); entrada.removeAttribute('aria-describedby'); }
      }
    });
    return caixa;
  }
  let listaErros = [];
  /** Junto do campo, o erro não precisa repetir o dia e a etapa. */
  const semLugar = (e) => (e.lugar.data ? e.texto.replace(/^\d\d\/\d\d\/\d{4}(, (bloco|etapa) \d+)*: /, '') : e.texto);

  /** Com o dedo ou o mouse apertado, espera soltar: um erro que aparece no meio do toque tiraria o botão do lugar. */
  let apertado = false;
  let esperando = [];
  function quandoSoltar(f) { if (apertado) esperando.push(f); else f(); }
  addEventListener('pointerdown', () => { apertado = true; }, true);
  ['pointerup', 'pointercancel'].forEach((n) => addEventListener(n, () => { apertado = false; setTimeout(() => { esperando.splice(0).forEach((f) => f()); }, 0); }, true));

  function montar() {
    vivo((comErros) => { if (comErros) listaErros = errosAgora(); });
    const datas = Array.from({ length: 7 }, (_, i) => P.somarDias(inicio, i));
    const fim = datas[6];
    const ultimo = P.somarDias(P.hoje(), 366);
    const total = el('p.heroi');
    const tempoTotal = el('p.t2.n.m3');
    const vazia = el('div.m13', null, el('h3', null, 'Semana vazia'), el('p.t2', null, 'Copie a semana anterior ou toque num dia e escolha um modelo.'));
    vivo(() => {
      const com = datas.filter((d) => rasc.dias[d]);
      const t = P.totais(com.flatMap((d) => rasc.dias[d].etapas));
      total.hidden = !com.length; tempoTotal.hidden = !com.length; vazia.hidden = com.length > 0;
      const km = P.textoKm(t.m).split(' ');
      total.replaceChildren(km[0], el('small', null, km[1]));
      tempoTotal.textContent = `${P.textoMin(t.s)}${t.kmEstimado || t.minEstimado ? ' · conta estimada' : ''}`;
    });
    const mudarSemana = (n, f) => () => { inicio = P.somarDias(inicio, n * 7); aberto = null; pergunta = null; pintar(f); };
    const seta = (n, rotulo, ic, f, desligada) => el('button.ic', { type: 'button', 'aria-label': rotulo, 'data-f': f, disabled: desligada, click: mudarSemana(n, f) }, icone(ic));

    return [
      el('h2', { tabindex: '-1', 'data-f': 'titulo' }, 'Semana do aluno'),
      ...avisos.map((t) => el('p.bloco.aviso.m13', { role: 'status' }, t)),
      !guarda && el('p.bloco.aviso.m13', { role: 'status' }, 'Este navegador não guarda o rascunho. Baixe uma cópia antes de fechar.'),
      caixaErros(), caixaManual(),
      el('div.cab', null,
        el('div', null,
          el('div.semana', null, seta(-1, 'Semana anterior', 'volta', 'sem-1', inicio <= '2020-01-06'), el('span.n', { 'aria-live': 'polite' }, periodo(inicio, fim)), seta(1, 'Próxima semana', 'dir', 'sem+1', P.somarDias(inicio, 7) > ultimo)),
          total, tempoTotal, vazia),
        el('div.bloco.m21', null,
          campo('Aluno', 'aluno', rasc.nome, (v) => { rasc.nome = v; }, { placeholder: 'Ana' }),
          el('div.m13', null, campo('Seu nome', chaveErro(null, [], 'autor'), rasc.autor, (v) => { rasc.autor = v; }, { placeholder: 'Treinador Bruno' })),
          
          el('p.rot.m8', null, rasc.revisao ? `Revisão ${rasc.revisao} já saiu daqui. Cada mudança enviada sobe um número.` : 'O seu nome vai no plano. O do aluno, não.'),
          el('div.m8', null, botao('Plano novo', 'toque', () => (temPlano() ? perguntar('Começar um plano novo? O rascunho de agora some deste navegador.', 'Começar', planoNovo, 'Plano novo') : planoNovo()))),
          caixaPergunta('Plano novo'))),
      el('ul.dias', null, datas.map(linhaDia)),
      el('div.botoes.m13', null, botao('Copiar a semana anterior', 'bt.tonal', copiarAnterior, 'anterior')),
      caixaPergunta('anterior'),
      aberto && datas.includes(aberto) ? editor(aberto) : null,
      el('p.rot.m34', null, 'O rascunho fica só neste navegador. A cópia é um arquivo para guardar ou abrir em outro aparelho.'),
      el('div.botoes.m13', null, botao('Baixar uma cópia', 'bt', baixarCopia, 'baixar'), botao('Abrir uma cópia', 'bt', () => escolher(false, abrirCopia), 'abrir-copia'),
        botao('Apagar o rascunho', 'toque', () => perguntar('Apagar o rascunho deste navegador? Não dá para voltar atrás.', 'Apagar', apagar, 'apagar'), 'apagar')),
      caixaPergunta('abrir-copia'), caixaPergunta('apagar'),
    ].filter(Boolean);
  }
  function periodo(a, b) {
    const ano = b.slice(0, 4) === P.hoje().slice(0, 4) ? '' : ` de ${b.slice(0, 4)}`;
    return a.slice(5, 7) === b.slice(5, 7) ? `${+a.slice(8)} a ${+b.slice(8)} de ${MESES[+b.slice(5, 7) - 1]}${ano}` : `${dataCurta(a)} a ${dataCurta(b)}${ano}`;
  }

  function linhaDia(d) {
    const nome = el('b'); const quanto = el('span.rot.n'); const erro = el('span.erro');
    vivo((comErros) => {
      const t = rasc.dias[d];
      nome.textContent = t ? t.nome.trim() || 'Sem nome' : 'Descanso';
      nome.className = t ? '' : 't3';
      quanto.replaceChildren(...(t ? P.textoTotal(P.totais(t.etapas)).split(' · ').flatMap((x, i) => [i ? ' · ' : '', el('span.junto', null, x)]) : []));
      if (comErros) { const n = listaErros.filter((e) => e.lugar.data === d).length; erro.textContent = n ? conta(n, 'erro', 'erros') : ''; }
    });
    return el(`li${d === P.hoje() ? '.hoje' : ''}`, null, el('button', { type: 'button', 'data-f': `dia-${d}`, 'aria-pressed': String(aberto === d), click: () => { aberto = d; pergunta = null; pintar('titulo-dia'); } },
      el('span.dia.n', null, el('span', null, P.DIAS[P.diaDaSemana(d)]), String(+d.slice(8))), el('span.oque', null, nome, quanto, el('span', null, ' '), erro), icone('dir')));
  }

  function editor(d) {
    const t = rasc.dias[d];
    const titulo = el('h3', { tabindex: '-1', 'data-f': 'titulo-dia' }, dataLonga(d));
    const modelos = [el('p.rot.m8', null, 'modelo'), el('div.pilulas.m3', null, Object.keys(P.MODELOS).map((m) => botao(m, 'pil', () => mudar(() => {
      rasc.dias[d] = { nome: m === 'Começar do zero' ? 'Treino' : m, obs: t ? t.obs : '', etapas: P.MODELOS[m]() };
      alvosAbertos = new Set();
    }, 'titulo-dia', t ? 'Treino trocado.' : null), `modelo-${m}`)),
    t && botao('Descanso', 'pil', () => mudar(() => { delete rasc.dias[d]; }, 'titulo-dia', 'Treino tirado.')))];
    if (!t) return el('section.m34', { 'aria-label': 'O dia' }, titulo, modelos);
    const total = el('p.t2.n.m3');
    vivo(() => { total.textContent = `Total: ${P.textoTotal(P.totais(t.etapas))}`; });
    return el('section.m34', { 'aria-label': 'O dia' }, titulo, total,
      modelos,
      el('div.editor.m13', null,
        el('div', null,
          campo('Nome do treino', chaveErro(d, [], 'nome'), t.nome, (v) => { t.nome = v; }),
          el('ol', null, t.etapas.map((e, i) => (Object.prototype.hasOwnProperty.call(e, 'repetir') ? bloco(d, e, i) : etapa(d, null, e, i)))),
          comErro(el('div'), null, chaveErro(d, [], 'etapas')),
          el('div.botoes.m13', null, botao('Etapa', 'bt.tonal', () => porEtapa(d, null)),
            botao('Repetir', 'bt.tonal', () => mudar(() => { t.etapas.push({ repetir: 4, etapas: [{ tipo: 'tiro', tempo_s: 60 }, { tipo: 'recuperacao', tempo_s: 60 }] }); }, chaveErro(d, [t.etapas.length], 'repetir'))))),
        campo('observação para o aluno', chaveErro(d, [], 'obs'), t.obs, (v) => { t.obs = v; }, { linhas: true, placeholder: 'Dá para conversar.' })));
  }
  function porEtapa(d, b) {
    const l = etapasDe(d, b);
    mudar(() => { l.push({ tipo: 'corrida', tempo_s: 600 }); }, chaveErro(d, b === null ? [l.length] : [b, l.length], 'tipo'));
  }

  /** Subir, Descer e Tirar, de uma etapa ou de um bloco. Na ponta, a opção some. */
  function acoes(d, b, i, oque, extra) {
    const l = etapasDe(d, b);
    const caminho = (n) => (b === null ? [n] : [b, n]).join('.');
    const mover = (n, rotulo) => botao(rotulo, 'toque', () => {
      const naPonta = i + n === 0 || i + n === l.length - 1;
      alvosAbertos = new Set();
      mudar(() => { [l[i], l[i + n]] = [l[i + n], l[i]]; }, `${naPonta ? (n < 0 ? 'Descer' : 'Subir') : rotulo}-${d}-${caminho(i + n)}`);
    }, `${rotulo}-${d}-${caminho(i)}`, { 'aria-label': `${rotulo} ${oque}` });
    return el('div.acoes', null, extra, i > 0 && mover(-1, 'Subir'), i < l.length - 1 && mover(1, 'Descer'),
      botao('Tirar', 'toque', () => { alvosAbertos = new Set(); mudar(() => { l.splice(i, 1); }, 'titulo-dia', 'Etapa tirada.'); }, `tirar-${d}-${caminho(i)}`, { 'aria-label': `Tirar ${oque}` }));
  }

  function bloco(d, e, i) {
    return el('li.etapa', null,
      el('div.linha', null, campo('Repetir, vezes', chaveErro(d, [i], 'repetir'), String(e.repetir ?? ''), (v) => { e.repetir = inteiro(v) || 0; }, { inputmode: 'numeric' })),
      el('ol', { 'aria-label': `Etapas do bloco ${i + 1}` }, e.etapas.map((x, j) => etapa(d, i, x, j))),
      comErro(el('div'), null, chaveErro(d, [i], 'etapas')),
      acoes(d, null, i, `bloco ${i + 1}`, botao('Pôr etapa no bloco', 'toque', () => porEtapa(d, i), `por-${d}-${i}`)));
  }

  const inteiro = (v) => { const t = v.trim(); return t === '' ? '' : /^\d+$/.test(t) ? +t : t; };
  /** "10:00" e "1:05:00" pelo relógio; "10" são minutos. O que não dá para ler fica como foi escrito, e o erro diz. */
  function lerTempo(v) {
    const t = v.trim();
    let m = /^(\d+)$/.exec(t); if (m) return +m[1] * 60;
    m = /^(\d+):([0-5]\d)$/.exec(t); if (m) return +m[1] * 60 + +m[2];
    m = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(t); if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    return t;
  }
  function lerDistancia(v) {
    const m = /^(\d+(?:[.,]\d+)?)\s*km$/i.exec(v.trim());
    return m ? Math.round(parseFloat(m[1].replace(',', '.')) * 1000) : inteiro(v.trim().replace(/\s*m$/i, ''));
  }
  const mostrarTempo = (s) => (typeof s === 'number' ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s);

  function escolha(rotulo, chave, opcoes, valor, aoMudar, classe) {
    const id = `c-${chave.replace(/[^a-z0-9]/gi, '-')}`;
    const s = el('select', { id, 'data-f': chave }, opcoes.map(([v, r]) => el('option', { value: v, selected: v === valor }, r)));
    s.addEventListener('change', () => aoMudar(s.value));
    return comErro(el(`div.campo${classe ? `.${classe}` : ''}`, null, el('label.rot.t2', { for: id }, rotulo), s), s, chave);
  }

  function etapa(d, b, e, i) {
    const caminho = b === null ? [i] : [b, i];
    const k = (c) => chaveErro(d, caminho, c);
    const porKm = Object.prototype.hasOwnProperty.call(e, 'distancia_m');
    const TEXTOS = ['ritmo_de', 'ritmo_ate', 'cadencia_de', 'cadencia_ate', 'fala'];
    const comAlvo = TEXTOS.some((c) => e[c] !== undefined && e[c] !== '') || alvosAbertos.has(k(''));
    const alvo = (c, rotulo, le, attrs) => campo(rotulo, k(c), String(e[c] ?? ''), (v) => { const x = le(v); if (x === '') delete e[c]; else e[c] = x; }, attrs);
    const como = (v) => v;
    return el('li.etapa', null,
      el('div.dupla', null,
        escolha(`Etapa ${i + 1}`, k('tipo'), Object.entries(P.TIPOS), e.tipo, (v) => mudar(() => { e.tipo = v; }, k('tipo')), 'toda'),
        escolha('Medida', k('medida'), [['tempo', 'Por tempo'], ['distancia', 'Por distância']], porKm ? 'distancia' : 'tempo', (v) => mudar(() => {
          delete e.tempo_s; delete e.distancia_m;
          if (v === 'tempo') e.tempo_s = 600; else e.distancia_m = 1000;
        }, k('quanto'))),
        porKm ? campo('Metros', k('quanto'), String(e.distancia_m ?? ''), (v) => { e.distancia_m = lerDistancia(v); }, { inputmode: 'numeric' })
          : campo('Min:seg', k('quanto'), mostrarTempo(e.tempo_s ?? ''), (v) => { e.tempo_s = lerTempo(v); })),
      comAlvo && el('div.dupla.m8', null,
        alvo('ritmo_de', 'ritmo de (rápido)', como, { placeholder: '6:30' }), alvo('ritmo_ate', 'até (lento)', como, { 'aria-label': 'ritmo até (lento)', placeholder: '7:00' }),
        alvo('cadencia_de', 'cadência de', inteiro, { placeholder: '158', inputmode: 'numeric' }), alvo('cadencia_ate', 'até', inteiro, { 'aria-label': 'cadência até', placeholder: '164', inputmode: 'numeric' }),
        alvo('fala', 'frase que a voz lê', como, { placeholder: 'Só pelo nariz', classe: 'toda' })),
      acoes(d, b, i, b === null ? `etapa ${i + 1}` : `etapa ${i + 1} do bloco ${b + 1}`,
        !comAlvo && botao('Pôr alvos', 'toque', () => { alvosAbertos.add(k('')); pintar(k('ritmo_de')); }, `alvos-${k('')}`, { 'aria-label': `Pôr alvos na etapa ${i + 1}` })));
  }

  /* ---- As ações do plano ---- */

  function planoNovo() { mudar(() => { rasc = P.novoRascunho(rasc.autor); aberto = null; tentou = false; avisos = []; }, 'titulo'); }
  function apagar() {
    rasc = P.novoRascunho(); aberto = null; tentou = false; recusa = []; manual = null; avisos = [];
    try { localStorage.removeItem(CHAVE); } catch (e) { guarda = false; }
    avisar('Rascunho apagado.'); pintar('titulo');
  }

  function copiarAnterior() {
    const dias = Array.from({ length: 7 }, (_, i) => P.somarDias(inicio, i));
    const antes = dias.map((d) => rasc.dias[P.somarDias(d, -7)]);
    if (!antes.some(Boolean)) { avisar('A semana anterior está vazia.'); pintar('anterior'); return; }
    const copiar = () => mudar(() => dias.forEach((d, i) => { if (antes[i]) rasc.dias[d] = P.copiarDia(antes[i]); else delete rasc.dias[d]; }), 'anterior', 'Semana anterior copiada');
    if (dias.some((d) => rasc.dias[d])) perguntar('Trocar os treinos desta semana pelos da semana anterior?', 'Trocar', copiar, 'anterior'); else copiar();
  }

  function recusar(erros) { tentou = true; recusa = erros; manual = null; dica = null; pintar('recusa'); }
  function caixaErros() {
    if (!recusa.length) return null;
    const textos = P.resumirErros(recusa);
    return el('div.bloco.aviso.erros.m13', { role: 'alert' }, el('p', { tabindex: '-1', 'data-f': 'recusa' }, 'O plano ainda não saiu. Falta acertar:'),
      el('ul.m8', null, textos.map((t, i) => {
        const l = recusa[i] && i < 10 ? recusa[i].lugar : null;
        const irPara = l && (l.data || l.campo === 'autor');
        return el('li', null, irPara ? botao(t, 'ir', () => {
          if (l.data) { inicio = P.segunda(l.data); aberto = l.data; }
          pintar(chaveErro(l.data, l.caminho, campoDaTela(l.campo)));
        }, `erro-${i}`) : el('p', null, t));
      })));
  }

  async function copiarPlano() {
    const r = P.emitir(rasc);
    if (r.erros.length) { recusar(r.erros); return; }
    rasc = r.rascunho; recusa = []; manual = null; tentou = false; guardar();
    const texto = r.texto;
    let foi = false;
    try { await navigator.clipboard.writeText(texto); foi = true; } catch (e) { foi = copiarAntigo(texto); }
    if (foi) { avisar('Plano copiado. Cole na conversa.'); pintar('copiar'); } else { manual = texto; dica = null; pintar('manual'); document.querySelector('.manual').select(); }
  }
  /** O jeito antigo de copiar, para o navegador sem a área de transferência nova. */
  function copiarAntigo(texto) {
    const t = el('textarea.oculto', { readonly: true, 'aria-hidden': 'true' });
    t.value = texto;
    document.body.append(t); t.select();
    let foi = false;
    try { foi = document.execCommand('copy'); } catch (e) { /* mostra o texto */ }
    t.remove();
    return foi;
  }
  function caixaManual() {
    if (!manual) return null;
    const t = el('textarea.manual.m8', { readonly: true, id: 'manual', 'data-f': 'manual' });
    t.value = manual;
    return el('div.bloco.aviso.campo.m13', null, el('label', { for: 'manual' }, 'O navegador não deixou copiar. Selecione o texto e copie.'), t);
  }

  function baixarCopia() {
    const r = P.emitir(rasc, { tudo: true });
    if (r.erros.length) { recusar(r.erros); return; }
    rasc = r.rascunho; recusa = []; tentou = false; guardar();
    const url = URL.createObjectURL(new Blob([r.texto], { type: 'application/json' }));
    const a = el('a', { href: url, download: P.nomeArquivo(r.plano) });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    avisar(r.fora ? `Cópia baixada com os 120 treinos mais recentes. ${conta(r.fora, 'mais antigo ficou de fora.', 'mais antigos ficaram de fora.')}` : 'Cópia baixada.'); pintar('baixar');
  }

  function escolher(varios, acao) {
    const e = el('input', { type: 'file', multiple: varios, hidden: true });
    e.addEventListener('change', () => { const f = Array.from(e.files); e.remove(); if (f.length) acao(f); });
    e.addEventListener('cancel', () => e.remove());
    document.body.append(e); e.click();
  }

  async function abrirCopia([f]) {
    // Um caractere ocupa até 4 bytes: acima disso o texto passa do limite do formato, e nem é lido.
    let texto = '';
    if (f.size > 800000) texto = ' '.repeat(200001);
    else { try { texto = await f.text(); } catch (e) { /* fica vazio: "Não achei um plano" */ } }
    const r = P.lerTexto(texto);
    if (!r.plano) { recusa = []; avisos = ['A cópia não abriu.', ...P.resumirErros(r.erros)]; pintar('titulo'); window.scrollTo(0, 0); return; }
    const usar = () => mudar(() => {
      rasc = P.deCopia(r.plano, rasc);
      const dias = Object.keys(rasc.dias).sort();
      inicio = P.segunda(dias.find((d) => d >= P.hoje()) || dias[dias.length - 1]);
      aberto = null; tentou = false;
      avisos = r.ignorados.length ? [`Campos que a página não conhece, ignorados: ${r.ignorados.map((x) => x.slice(0, 40)).join(', ')}.`] : [];
      avisar('Cópia aberta.');
    }, 'titulo');
    if (temPlano()) perguntar('Trocar o rascunho de agora pela cópia?', 'Trocar', usar, 'abrir-copia'); else usar();
  }

  /* ---- O arquivo do aluno ---- */

  async function abrirDoAluno(arquivos) {
    const novos = [];
    for (const f of arquivos.slice(0, 10)) {
      let r;
      try { r = A.lerArquivo(f.size <= A.MAX_BYTES ? await f.text() : '', f.size); } catch (e) { r = A.NAO_LI(); }
      novos.push({ nome: f.name, ...r });
    }
    aluno = novos;
    dica = null;
    if (arquivos.length > 10) avisar('Abri os 10 primeiros arquivos.');
    pintar('titulo-aluno'); window.scrollTo(0, 0);
  }

  function abrirAluno() {
    const titulo = el('h2', { tabindex: '-1', 'data-f': 'titulo-aluno' }, 'Treino do aluno');
    if (!aluno.length) {
      return [titulo, el('h3.m21', null, 'Nenhum arquivo aberto'), el('p.t2', null, 'Salve o arquivo que o aluno mandou no WhatsApp e escolha aqui. Ele abre só neste navegador: nada é enviado.')];
    }
    return [titulo, el('p.rot.m8', null, 'Fica só neste navegador: nada é enviado. Ao fechar a página, some.'),
      el('div', null, botao('Fechar os arquivos', 'toque', () => { aluno = []; pintar('titulo-aluno'); })),
      ...aluno.map((a) => { try { return caixaArquivo(a); } catch (e) { return caixaArquivo({ nome: a.nome, ...A.NAO_LI() }); } })];
  }
  const caixaArquivo = (a) => el('section.m21', null, el('h3', null, tituloArquivo(a)), aluno.length > 1 || a.erro ? el('p.rot.livre', null, a.nome) : null, corpoArquivo(a));
  function tituloArquivo(a) {
    if (a.erro) return a.erro.codigo === 'L02' ? 'Não consegui ler este arquivo' : 'Este arquivo não abriu';
    if (a.semana) return a.semana.de && a.semana.ate ? `Semana de ${dataCurta(a.semana.de)} a ${dataCurta(a.semana.ate)}` : 'Semana';
    if (a.treinos.length) return a.treinos.length === 1 ? nomeTreino(a.treinos[0]) : conta(a.treinos.length, 'treino', 'treinos');
    return 'Medições da VFC';
  }
  function corpoArquivo(a) {
    if (a.erro) return el('p.bloco.aviso.m13', { role: 'alert' }, a.erro.codigo === 'L02' ? 'Peça para mandarem de novo. É o arquivo que sai do botão "Enviar ao treinador".' : a.erro.texto);
    const fora = [a.treinosFora && conta(a.treinosFora, 'treino veio sem a hora e ficou de fora', 'treinos vieram sem a hora e ficaram de fora'),
      a.medicoesFora && conta(a.medicoesFora, 'medição veio incompleta e ficou de fora', 'medições vieram incompletas e ficaram de fora')].filter(Boolean);
    const um = a.treinos.length === 1 && !a.semana;
    return el('div', null, fora.map((t) => el('p.bloco.aviso.m13', null, `${t}.`)),
      a.semana && semana(a.semana, a.treinos),
      um ? treino(a.treinos[0], true) : a.treinos.map((t) => el('details.bloco.treino', null, el('summary', null, el('span', null, `${nomeTreino(t)} · ${quando(t)}`), icone('dir')), treino(t))),
      a.vfc && vfc(a.vfc));
  }
  const nomeTreino = (t) => (t.planejado && t.planejado.nome) || 'Treino';
  const quando = (t) => `${P.DIAS[P.diaDaSemana(t.inicio.data)]} ${P.diaMes(t.inicio.data)}, ${t.inicio.hora}`;

  /** Uma lista de pares "o quê: quanto"; o que não veio não aparece. */
  function pares(l) {
    const v = l.filter((x) => x && x[1] !== null && x[1] !== undefined && x[1] !== '');
    return v.length ? el('dl.pares', null, v.map(([r, x, selo]) => el('div', null, el('dt', null, r), el('dd', null, x, selo && marca(selo))))) : null;
  }
  const marca = (m) => el(`span.selo${m === 'confiável' ? '.c' : ''}`, null, m);
  const caixa = (titulo, ...filhos) => { const f = filhos.flat().filter(Boolean); return f.length ? el('section.bloco', null, el('h4.rot', null, titulo), el('div.m8', null, f)) : null; };
  const livre = (rotulo, t) => (t ? el('div.m13', null, el('p.rot', null, rotulo), el('p.livre', null, t)) : null);
  const cercaDe = (e, t) => (t === null ? null : `${e ? 'cerca de ' : ''}${t}`);
  const kmDe = (m) => (m === null ? null : P.textoKm(m));

  const ESTADOS = { feito: 'feito', nao_feito: 'não feito', por_vir: 'ainda vem' };
  function semana(s, treinos) {
    const soma = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0);
    const plano = s.dias.length ? `${P.textoKm(soma(s.dias, 'distancia_m'))} · ${P.textoMin(soma(s.dias, 'tempo_s'))}` : null;
    const feito = treinos.length ? `${P.textoKm(soma(treinos, 'distancia_m'))} · ${P.textoMin(soma(treinos, 'tempo_ativo_s'))}` : 'nada';
    const extras = treinos.filter((t) => !s.dias.some((d) => d.treino_id && d.treino_id === t.id));
    const linha = (data, nome, planejado, t, estado) => el('li', null, el('div', null, `${P.maiuscula(P.DIAS[P.diaDaSemana(data)])} ${P.diaMes(data)} · ${nome}`, planejado && el('p.rot.n', null, `planejado: ${planejado}`)),
      el('div.valor', null, t ? [t.distancia_m !== null ? P.textoKm(t.distancia_m) : 'feito', t.tempo_ativo_s !== null && el('p.rot.n', null, P.textoMin(t.tempo_ativo_s)), t.como_foi && t.como_foi.esforco !== null && el('p.rot.n', null, `esforço ${t.como_foi.esforco}`)] : estado));
    const linhas = [
      ...s.dias.map((d) => { const t = treinos.find((x) => x.id && x.id === d.treino_id); return [d.data, linha(d.data, d.nome || 'Treino', d.distancia_m === null && d.tempo_s === null ? null : cercaDe(d.estimado, [kmDe(d.distancia_m), d.tempo_s === null ? null : P.textoMin(d.tempo_s)].filter(Boolean).join(' · ')), t, nomeDe(ESTADOS, d.estado) || '')]; }),
      ...extras.map((t) => [t.inicio.data, linha(t.inicio.data, `${nomeTreino(t)}, sem plano`, null, t)]),
    ].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((x) => x[1]);
    return el('div.bloco.m13', null, pares([['Planejado', plano, s.dias.some((d) => d.estimado) && 'estimado'], ['Feito', feito]]), el('ul.itens.m13', null, linhas));
  }

  const TIPOS_VOZ = {
    cadencia_baixa: 'cadência baixa', cadencia_alta: 'cadência alta', ritmo_rapido: 'ritmo rápido', ritmo_lento: 'ritmo lento', contato_alto: 'contato alto', contato_baixo: 'contato baixo',
    oscilacao_alta: 'oscilação alta', oscilacao_baixa: 'oscilação baixa', passada_alta: 'passada comprida', passada_baixa: 'passada curta', razao_vertical_alta: 'razão vertical alta', razao_vertical_baixa: 'razão vertical baixa',
  };
  const METRICAS = {
    cadencia_ppm: ['Cadência', 'ppm', 0], ritmo_s_por_km: ['Ritmo', '', 0], tempo_contato_ms: ['Contato com o solo', 'ms', 0], tempo_voo_ms: ['Tempo de voo', 'ms', 0], oscilacao_vertical_cm: ['Oscilação vertical', 'cm', 1],
    razao_vertical_pct: ['Razão vertical', '%', 1], comprimento_passo_m: ['Passo', 'm', 2], comprimento_passada_m: ['Passada', 'm', 2],
  };
  const valorDe = (k, v) => (k === 'ritmo_s_por_km' ? ritmo(v) : v1(v, METRICAS[k][2]));
  const FONTES = { camera: 'câmera', cinta: 'cinta' };
  const RESPOSTAS = { sono: 'sono', cansaco: 'cansaço', dor_muscular: 'dor muscular', estresse: 'estresse' };

  function treino(t, comData) {
    const p = t.planejado; const c = t.como_foi; const z = t.voz; const y = t.dinamica;
    const cad = y && y.metricas.find((m) => m.chave === 'cadencia_ppm');
    const pausa = t.duracao_s !== null && t.tempo_ativo_s !== null && t.duracao_s - t.tempo_ativo_s >= 1 ? t.duracao_s - t.tempo_ativo_s : null;
    // O arquivo só diz que o total tem estimativa; com as etapas dá para saber se é o km ou o tempo.
    const estima = (qual) => (p.etapas ? P.totais(p.etapas)[qual] : p.estimado);
    return el('div', null,
      comData && el('p.t2.n.m8', null, quando(t)),
      t.distancia_m !== null && el('p.heroi', null, P.textoKm(t.distancia_m).split(' ')[0], el('small', null, `${P.textoKm(t.distancia_m).split(' ')[1]}${p && p.distancia_m !== null ? ` de ${P.textoKm(p.distancia_m)}` : ''}`)),
      t.interrompido && el('p.bloco.aviso.m13', null, 'O celular parou a gravação no meio: pode faltar um pedaço.'),
      el('div.grade.m21', null,
        caixa('Planejado', p ? [p.tempo_s !== null || p.distancia_m !== null ? pares([['Distância', p.distancia_m === null ? null : P.textoKm(p.distancia_m), estima('kmEstimado') && 'estimado'], ['Tempo', p.tempo_s === null ? null : P.textoMin(p.tempo_s), estima('minEstimado') && 'estimado']]) : null,
          p.data && p.data_plano && p.data !== p.data_plano && el('p.t2.m8', null, `No plano era ${P.diaMes(p.data_plano)}; o aluno mudou para ${P.diaMes(p.data)}.`),
          p.autor && el('p.rot.m8', null, `${p.autor}${p.revisao ? ` · revisão ${p.revisao}` : ''}`), livre('Observação do plano', p.obs)] : el('p.t2', null, 'Sem treino planejado neste dia.')),
        caixa('Feito', pares([['Tempo', t.tempo_ativo_s === null ? null : relogio(t.tempo_ativo_s)], ['Pausas', pausa === null ? null : relogio(pausa)], ['Ritmo de corrida', t.corrida && t.corrida.ritmo !== null ? ritmo(t.corrida.ritmo) : null], ['Ritmo do treino todo', t.ritmo === null ? null : ritmo(t.ritmo)],
          ['Cadência média', t.cadencia === null ? null : `${Math.round(t.cadencia)} ppm`, cad && cad.marca], ['Correndo', partido(t.corrida)], ['Caminhando', partido(t.caminhada)]])),
        caixa('Como foi', !c ? el('p.t2', null, 'O aluno não respondeu.') : [
          pares([['Esforço', c.esforco === null ? 'não respondeu' : [v1(c.esforco, Number.isInteger(c.esforco) ? 0 : 1), el('small', null, ' de 10')]], ['Dor', c.dor === null ? 'não respondeu' : c.dor ? 'sim' : 'não']]),
          c.ancora && el('p.t2.m8', null, c.ancora), livre('Onde dói', c.dor_locais.join(', ')), livre('Como é a dor', c.dor_texto), livre('Observações', c.observacoes), livre('O treino do dia, nas palavras do aluno', c.treino_planejado),
          c.minutos_depois !== null && el('p.rot.m13', null, `Respondeu ${conta(Math.round(c.minutos_depois), 'minuto', 'minutos')} depois do fim.`)]),
        etapas(t), quilometros(t.quilometros),
        z && caixa('Avisos da voz', z.ligada === false ? el('p.t2', null, 'A voz estava desligada.') : [z.avisos.length ? pares(z.avisos.map((a) => [P.maiuscula(nomeDe(TIPOS_VOZ, a.tipo)), conta(a.vezes, 'vez', 'vezes')])) : el('p.t2', null, z.semAvisos ? 'Os avisos deste treino não ficaram gravados.' : 'Nenhum aviso.'), z.quanto && el('p.rot.m8', null, `Quanto a voz corrige: ${z.quanto}`)]),
        t.alvos.length ? caixa('Alvos do treino', el('ul.itens', null, t.alvos.map((a) => el('li', null, el('div', null, METRICAS[a.chave][0], a.marca && marca(a.marca)), el('div.valor', null, `${faixa(a)}${METRICAS[a.chave][1] ? ` ${METRICAS[a.chave][1]}` : ''}`, a.margem !== null && el('p.rot', null, `margem ${a.margem}`)))))) : null,
        y && y.metricas.length ? caixa('Dinâmica', el('ul.itens', null, y.metricas.map((m) => el('li', null, el('div', null, METRICAS[m.chave][0], marca(m.marca || 'sem marca de confiança')), el('div.valor', null, valorDe(m.chave, m.valor), el('small', null, ` ${METRICAS[m.chave][1]}`))))),
          y.base && el('p.rot.m8', null, `Medida em: ${y.base}`), y.contato_medido !== null && el('p.rot', null, `Contato medido em ${Math.round(y.contato_medido)}% dos passos`)) : null,
        t.gps && percurso(t.gps)));
  }
  const partido = (x) => (x && (x.distancia_m || x.tempo_s) ? [x.distancia_m === null ? null : P.textoKm(x.distancia_m), x.tempo_s === null ? null : relogio(x.tempo_s)].filter(Boolean).join(' · ') : null);
  function faixa(a) {
    const [x, z] = [a.de, a.ate].map((v) => (v === null ? null : a.chave === 'ritmo_s_por_km' ? relogio(v) : v1(v, METRICAS[a.chave][2])));
    return x && z ? `${x} a ${z}` : x ? `de ${x}` : `até ${z}`;
  }

  /** Cada etapa do plano ao lado do que foi feito nela. */
  function etapas(t) {
    const plano = t.planejado && t.planejado.etapas ? P.abrir(t.planejado.etapas) : [];
    const feitas = t.etapas_feitas;
    if (!plano.length && !(feitas && feitas.length)) return null;
    const total = Math.max(plano.length, ...(feitas || []).map((e) => e.etapa));
    const linhas = Array.from({ length: Math.min(total, 200) }, (_, i) => {
      const p = plano[i]; const f = feitas && feitas.find((e) => e.etapa === i + 1);
      if (!p && !f) return null;
      const tipo = (p && p.tipo) || f.tipo;
      const alvo = p ? [p.distancia_m ? P.textoKm(p.distancia_m).replace(',0 ', ' ') : mostrarTempo(p.tempo_s), p.ritmo_de && p.ritmo_ate ? `${p.ritmo_de} a ${p.ritmo_ate}/km` : p.ritmo_de ? `não mais rápido que ${p.ritmo_de}/km` : p.ritmo_ate ? `não mais lento que ${p.ritmo_ate}/km` : null, p.cadencia_de ? `${p.cadencia_de} a ${p.cadencia_ate} ppm` : null, p.fala ? `“${p.fala}”` : null].filter(Boolean).join(' · ') : null;
      const feito = f && [[f.distancia_m === null ? null : P.textoKm(f.distancia_m), f.tempo_s === null ? null : relogio(f.tempo_s)].filter(Boolean).join(' · '),
        [f.ritmo === null ? null : ritmo(f.ritmo), f.cadencia === null ? null : `${Math.round(f.cadencia)} ppm`].filter(Boolean).join(' · '), [f.pausa_s ? `pausa ${relogio(f.pausa_s)}` : null, f.concluida === false ? 'parou no meio' : null].filter(Boolean).join(' · ')].filter(Boolean);
      return el('li', null, el('div', null, `${i + 1}. ${nomeDe(P.TIPOS, tipo) || 'Etapa'}`, alvo && el('p.rot.n', null, alvo)),
        feitas && el('div.valor', null, f ? feito.map((x, j) => el(j ? 'p.rot.n' : 'p', null, x)) : el('span.t2', null, 'não feita')));
    });
    const caixaEtapas = caixa(feitas ? 'Etapa por etapa: planejado e feito' : 'Etapas do plano', el('ol.itens', null, linhas), !feitas && el('p.rot.m8', null, 'A voz não conduziu este treino: sem o feito de cada etapa.'));
    return caixaEtapas;
  }

  function quilometros(l) {
    if (!l.length) return null;
    const maior = Math.max(...l.map((k) => k.ritmo || 0));
    return caixa('Km a km', el('ol.km', null, l.map((k) => el('li', null, el('span.t2', null, k.parcial && k.distancia_m !== null ? v1(k.distancia_m / 1000) : String(k.km)),
      k.ritmo ? svg('svg', { viewBox: '0 0 100 8', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('rect', { width: (k.ritmo / maior * 100).toFixed(1), height: 8, fill: k.tipo === 'caminhada' ? '#7B838C' : '#F3F5F6' })) : el('span'),
      el('span', null, k.ritmo ? ritmo(k.ritmo) : 'sem ritmo'),
      (k.cadencia !== null || k.tipo) && el('span.rot', null, [k.tipo, k.cadencia === null ? null : `${Math.round(k.cadencia)} ppm`].filter(Boolean).join(' · '))))));
  }

  /** O traçado, sem mapa: um mapa de verdade pediria imagens a um servidor e contaria onde o aluno mora. */
  function percurso(pontos) {
    const area = el('div.m13');
    const mostrar = botao('Mostrar o percurso', 'bt.tonal', () => {
      const f = Math.cos(pontos[0][0] * Math.PI / 180);
      const xs = pontos.map((p) => p[1] * f); const ys = pontos.map((p) => -p[0]);
      const min = (l) => l.reduce((a, b) => Math.min(a, b)); const max = (l) => l.reduce((a, b) => Math.max(a, b));
      const [x0, y0] = [min(xs), min(ys)]; const lado = Math.max(max(xs) - x0, max(ys) - y0) || 1;
      const d = xs.map((x, i) => `${i ? 'L' : 'M'}${(10 + (x - x0) / lado * 280).toFixed(1)} ${(10 + (ys[i] - y0) / lado * 280).toFixed(1)}`).join('');
      area.replaceChildren(svg('svg', { viewBox: `0 0 300 ${Math.ceil(20 + (max(ys) - y0) / lado * 280)}`, role: 'img', 'aria-label': 'O traçado do percurso, com o norte para cima', width: '100%' }, svg('path', { d, fill: 'none', stroke: '#F3F5F6', 'stroke-width': 2, 'stroke-linejoin': 'round' })));
    });
    area.append(mostrar);
    return caixa('Percurso', el('p.t2', null, 'Este arquivo tem o percurso. Ele pode mostrar onde o aluno mora.'), area);
  }

  /* ---- A VFC: os números e a faixa da própria pessoa, sem dizer o que fazer com eles ---- */

  function vfc({ medicoes, media, ate }) {
    if (!medicoes.length && !media) return null;
    const ultima = medicoes[medicoes.length - 1];
    const exp = (l) => l.some((m) => m.experimental !== false);
    const falta = media && media.medicoes !== null && media.medicoes < 3 ? 3 - media.medicoes : 0;
    const { pontos, outraVersao, ref } = A.serie(medicoes, ate);
    // As que entram na média e na faixa, pela mesma regra do app: a marca delas é a dos dois números.
    const contam = medicoes.filter((m) => A.motivo(m, ref) === null);
    const janela = media && media.ate ? contam.filter((m) => m.data <= media.ate && m.data >= P.somarDias(media.ate, -6)) : contam;
    const lista = medicoes.slice().reverse();
    const corpo = el('ul.itens');
    const linha = (m) => el('li', null, el('div', null, `${P.diaMes(m.data)}${m.hora ? `, ${m.hora}` : ''}`,
      el('p.rot', null, [m.fc === null ? null : `FC ${Math.round(m.fc)} bpm`, m.fonte && nomeDe(FONTES, m.fonte), m.posicao, m.qualidade && `qualidade ${m.qualidade}`, m.descartados === null ? null : `${v1(m.descartados)}% descartado`].filter(Boolean).join(' · ')),
      A.motivo(m, ref) && el('p.rot', null, A.motivo(m, ref)),
      m.respostas.length ? el('p.rot', null, m.respostas.map((r) => `${RESPOSTAS[r.chave]} ${r.valor}`).join(' · ')) : null),
    el('div.valor', null, `${Math.round(A.emMs(m))} ms`, m.experimental !== false && marca(m.experimental ? 'experimental' : 'sem marca')));
    corpo.append(...lista.slice(0, 7).map(linha));
    const resto = lista.length > 7 && botao(`Mostrar as ${lista.length}`, 'toque', (ev) => { corpo.append(...lista.slice(7).map(linha)); ev.currentTarget.remove(); });
    return el('div.grade.m21', null,
      caixa('VFC (RMSSD)', pares([
        ultima && [`Em ${P.diaMes(ultima.data)}`, `${Math.round(A.emMs(ultima))} ms`, ultima.experimental !== false && 'experimental'],
        ultima && ['FC de repouso', ultima.fc === null ? null : `${Math.round(ultima.fc)} bpm`, ultima.experimental !== false && 'experimental'],
        media && media.rmssd !== null && !falta && ['Média de 7 dias', `${Math.round(media.rmssd)} ms`, exp(janela) && 'experimental'],
        media && media.faixa && ['Faixa normal do aluno', `${Math.round(media.faixa.de)} a ${Math.round(media.faixa.ate)} ms`, exp(contam) && 'experimental'],
      ]), falta > 0 && el('p.t2.m13', null, `Média de 7 dias: ${falta === 1 ? 'falta 1 medição' : `faltam ${falta} medições`}.`), el('p.rot.m13', null, 'Medida pelo celular do aluno, comparada só com ele mesmo. Não é diagnóstico.')),
      pontos.length > 3 ? caixa('Dia a dia', grafico(pontos, media && media.faixa), el('p.rot.m8', null, `Pontos: cada dia. Linha: a média de 7 dias.${media && media.faixa ? ' Fundo claro: a faixa normal.' : ''}${pontos.some((x) => !x.conta) ? ' Vazado: não entra na média (fora do horário, ou outra fonte ou posição).' : ''}`),
        outraVersao > 0 && el('p.rot', null, `${conta(outraVersao, 'medição ficou', 'medições ficaram')} fora do gráfico: outra versão do cálculo.`), exp(medicoes) && marca('experimental')) : null,
      medicoes.length ? caixa('Medições', corpo, medicoes.some((m) => m.respostas.length) && el('p.rot.m8', null, 'Respostas: 1 = muito bom · 7 = muito ruim'), resto) : null);
  }
  function grafico(pontos, fx) {
    const [W, H] = [300, 144];
    const t0 = Date.parse(pontos[0].data); const t1 = Date.parse(pontos[pontos.length - 1].data);
    const vs = pontos.map((p) => p.ms).concat(fx ? [fx.de, fx.ate] : []);
    const lo = vs.reduce((a, b) => Math.min(a, b)); const hi = vs.reduce((a, b) => Math.max(a, b)); const alt = hi - lo || 1;
    const x = (p) => (t1 > t0 ? 8 + (Date.parse(p.data) - t0) / (t1 - t0) * (W - 16) : W / 2);
    const y = (v) => 10 + (hi - v) / alt * (H - 20);
    let d = ''; let solto = true;
    pontos.forEach((p) => { if (p.media === null) { solto = true; return; } d += `${solto ? 'M' : 'L'}${x(p).toFixed(1)} ${y(p.media).toFixed(1)}`; solto = false; });
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `VFC de ${pontos.length} dias, de ${Math.round(lo)} a ${Math.round(hi)} ms` });
    if (fx) g.append(svg('rect', { x: 0, width: W, y: y(fx.ate).toFixed(1), height: Math.max(1, y(fx.de) - y(fx.ate)).toFixed(1), rx: 5, fill: '#1B1F24' }));
    if (d) g.append(svg('path', { d, fill: 'none', stroke: '#F3F5F6', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    // Em destaque, a última que conta; vazadas, as que não contam.
    const ultima = pontos.reduce((a, p, i) => (p.conta ? i : a), -1);
    pontos.forEach((p, i) => g.append(svg('circle', { cx: x(p).toFixed(1), cy: y(p.ms).toFixed(1), r: i === ultima ? 4 : 2.5, ...(!p.conta ? { fill: '#0C0E11', stroke: '#A6ADB5' } : { fill: i === ultima ? '#C6F432' : '#A6ADB5' }) })));
    return el('div.grafico', null, el('p.rot.n.pontas', null, el('span', null, `${Math.round(hi)} ms`)), g, el('p.rot.n.pontas', null, el('span', null, `${Math.round(lo)} ms`)), el('p.rot.n.pontas', null, el('span', null, dataCurta(pontos[0].data)), el('span', null, dataCurta(pontos[pontos.length - 1].data))));
  }

  /* ---- Começar ---- */

  addEventListener('storage', (e) => {
    if (e.key !== CHAVE && e.key !== null) return;
    // Outra aba mudou o rascunho: segue o dela, para as duas não gravarem uma por cima da outra.
    rasc = P.lerRascunho(e.newValue || '') || P.novoRascunho();
    recusa = []; manual = null; pergunta = null;
    if (parte === 'montar') { avisar('O rascunho mudou em outra aba.'); pintar(); }
  });
  addEventListener('beforeunload', (e) => { if (!guarda && temPlano()) e.preventDefault(); });
  abrirGuardado();
  if (guarda) { try { localStorage.setItem(`${CHAVE}-teste`, '1'); localStorage.removeItem(`${CHAVE}-teste`); } catch (e) { guarda = false; } }
  pintar();
})();
