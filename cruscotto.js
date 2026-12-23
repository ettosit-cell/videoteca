/* Le sezioni Analitiche, Agenda, Soldi e Impostazioni: la dashboard Wilgo portata dentro l'app (Etto, 23/12).
   Legge i dati condivisi (canali, post, storico, soldi, cose) con la stessa chiave dei video e scrive solo le cose da fare.
   L'ingresso, il menu e il cambio di sezione li fa app.js. Le classi prendono da sole il prefisso c-. */
(function () {
  'use strict';

  /* ================= costanti ================= */

  // Ordine fisso dei social: è quello verificato per tenere distinti i colori. Non cambiarlo.
  var SOCIAL = [
    { id: 'tiktok', nome: 'TikTok', corto: 'TT' },
    { id: 'snapchat', nome: 'Snapchat', corto: 'SN' },
    { id: 'instagram', nome: 'Instagram', corto: 'IG' },
    { id: 'facebook', nome: 'Facebook', corto: 'FB' },
    { id: 'youtube', nome: 'YouTube', corto: 'YT' }
  ];
  var SOCIAL_ID = {};
  SOCIAL.forEach(function (s, i) { s.pos = i; SOCIAL_ID[s.id] = s; });
  var PAESI = { FR: 'Francia', US: 'USA' };
  var PERSONE = [{ id: 'etto', nome: 'Etto' }, { id: 'matteo', nome: 'Matteo' }, { id: 'squatto', nome: 'Squatto' }];
  var NOMI = { etto: 'Etto', matteo: 'Matteo', squatto: 'Squatto', claude: 'Claude' };
  var PERIODI = [{ id: 7, nome: '7 giorni' }, { id: 30, nome: '30 giorni' }, { id: 90, nome: '90 giorni' }, { id: 0, nome: 'Tutto' }];
  var FUSO = 'Europe/Rome';
  var RACCOLTE = ['canali', 'post', 'storico', 'soldi', 'cose'];

  /* ================= formati ================= */

  var fNum = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
  var fEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
  var fParti = new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
  var fOra = new Intl.DateTimeFormat('it-IT', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  var fQuando = new Intl.DateTimeFormat('it-IT', { timeZone: FUSO, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  var fGiorno = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  var fGiornoAnno = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  var fGiornoLungo = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  var fMese = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', month: 'long', year: 'numeric' });

  function chiaveDi(data) {
    var p = {};
    fParti.formatToParts(data).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  function dataDi(chiave) { return new Date(chiave + 'T12:00:00Z'); }
  function piuGiorni(chiave, n) {
    var d = dataDi(chiave);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function eChiave(x) { return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(dataDi(x)); }
  function istante(x) { var d = new Date(x); return isNaN(d) ? null : d; }
  function numero(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function testo(x, max) { return x == null ? '' : String(x).slice(0, max || 300); }
  function grande(n) {
    n = Math.round(numero(n));
    if (Math.abs(n) < 1e6) return fNum.format(n);
    return (n / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 2 }) + ' mln';
  }
  function asse(v, cima) {
    if (cima < 10000 || v === 0) return fNum.format(v);
    if (v >= 1e6) return (v / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + 'M';
    return (v / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + 'K';
  }
  function nomeDi(chi) { return NOMI[chi] || testo(chi, 30) || 'Qualcuno'; }

  /* ================= piccoli attrezzi per il DOM ================= */

  var NS = 'http://www.w3.org/2000/svg';
  function riempi(n, attr, figli, da) {
    if (attr) {
      for (var k in attr) {
        var v = attr[k];
        if (v == null || v === false) continue;
        if (k === 'class') n.setAttribute('class', v.split(/\s+/).filter(Boolean).map(function (c) { return 'c-' + c; }).join(' '));
        else if (k === 'text') n.textContent = v;
        else if (k === 'style') n.style.cssText = v;
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (var i = da; i < figli.length; i++) metti(n, figli[i]);
    return n;
  }
  function metti(n, f) {
    if (f == null || f === false) return;
    if (Array.isArray(f)) { f.forEach(function (x) { metti(n, x); }); return; }
    n.appendChild(f.nodeType ? f : document.createTextNode(String(f)));
  }
  function el(tag, attr) { return riempi(document.createElement(tag), attr, arguments, 2); }
  function sv(tag, attr) { return riempi(document.createElementNS(NS, tag), attr, arguments, 2); }
  function $(id) { return document.getElementById(id); }
  function icona(d) { return sv('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true' }, sv('path', { d: d })); }
  var I_SPUNTA = 'm2.5 6.2 2.3 2.3 4.7-5';
  var I_OROLOGIO = 'M6 3v3l2 1.4M6 1.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6';
  var I_ERRORE = 'M6 2.5v4M6 9v.4';
  function coloreSocial(id) { return SOCIAL_ID[id] ? 'var(--c-' + id + ')' : 'var(--inchiostro-3)'; }
  function faccia(chi) { return el('span', { class: 'faccia', 'aria-hidden': 'true', text: nomeDi(chi).charAt(0).toUpperCase() }); }
  function pill(classe, etichetta, d) { return el('span', { class: 'pill ' + (classe || '') }, d ? icona(d) : null, etichetta); }

  /* ================= stato ================= */

  function leggi(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function scrivi(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* senza memoria locale si va avanti lo stesso */ } }

  var ui = { periodo: 30, social: 'tutti', misura: 'giorno', mese: null, giorno: null, bozza: '', fatteAperte: false };
  var CFG = window.CONFIG;
  var chi = leggi('wilgo.chi');
  if (!NOMI[chi] || chi === 'claude') chi = null;
  var pronto = false;         // vero dopo l'avvio
  var reale = { canali: [], post: [], storico: [], soldi: [], cose: [], config: {} };
  var chiave = null;          // la chiave di questo dispositivo
  var codice = '';            // il codice da far approvare, finché il dispositivo non è dentro
  var msgPorta = '';
  var msgEntra = '';
  var statoDb = 'attesa';     // attesa | pronto | chiusa (dispositivo non ancora abilitato) | errore
  var inVolo = false;         // una lettura è in corso
  var ancora = false;         // ne serve un'altra appena finisce
  var giro = 0;               // cresce a ogni scrittura: una lettura partita prima non vale più
  var lento = false;
  var inScrittura = {};
  var msgCose = '';
  var dopoChi = null;
  var graficoLargo = 0;

  /* ================= modello: dai dati grezzi ai numeri ================= */

  function modello(d) {
    var m = { oggi: chiaveDi(new Date()) };
    var cfg = d.config || {};
    m.cpm = numero(cfg.cpm) || 1;
    m.contano = Array.isArray(cfg.contano) ? cfg.contano.filter(function (s) { return SOCIAL_ID[s]; }) : ['tiktok', 'instagram'];
    m.aggiornato = istante(cfg.aggiornato);

    m.canali = (d.canali || []).filter(function (c) { return c && SOCIAL_ID[c.social]; }).map(function (c) {
      return { id: testo(c.id, 60), social: c.social, paese: testo(c.paese, 4).toUpperCase(), nome: testo(c.nome, 60), stato: testo(c.stato, 20) || 'attivo', nota: testo(c.nota, 200) };
    }).sort(function (a, b) {
      return (SOCIAL_ID[a.social].pos - SOCIAL_ID[b.social].pos) || (a.paese < b.paese ? -1 : a.paese > b.paese ? 1 : 0);
    });
    m.canaleId = {};
    m.canali.forEach(function (c) { m.canaleId[c.id] = c; });

    // storico: totale di visualizzazioni di ogni canale, un documento al giorno
    var st = (d.storico || []).filter(function (s) { return s && eChiave(s.id); }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    m.giorni = [];
    m.cum = {};
    m.canali.forEach(function (c) { m.cum[c.id] = []; });
    if (st.length) {
      var k = st[0].id, fine = st[st.length - 1].id, i = 0, ultimo = {};
      while (k <= fine && m.giorni.length < 1100) {
        while (i < st.length && st[i].id <= k) {
          var v = st[i].viste || {};
          m.canali.forEach(function (c) { if (v[c.id] != null && isFinite(Number(v[c.id]))) ultimo[c.id] = Math.max(0, Number(v[c.id])); });
          i++;
        }
        m.giorni.push(k);
        m.canali.forEach(function (c) { m.cum[c.id].push(ultimo[c.id] || 0); });
        k = piuGiorni(k, 1);
      }
    }
    m.letto = {};
    st.forEach(function (s) { for (var c in (s.viste || {})) m.letto[c] = true; });
    m.nonLetti = m.contano.filter(function (sid) { return !m.canali.some(function (c) { return c.social === sid && m.letto[c.id]; }); });
    var n = m.giorni.length;
    m.senzaNumeri = n === 0;   // nessuna visualizzazione caricata: si mostra un trattino, non uno zero
    m.totCanale = function (id) { var a = m.cum[id]; return a && a.length ? a[a.length - 1] : 0; };
    m.totSocial = function (sid) { return m.canali.reduce(function (s, c) { return s + (c.social === sid ? m.totCanale(c.id) : 0); }, 0); };
    m.totale = m.canali.reduce(function (s, c) { return s + m.totCanale(c.id); }, 0);
    m.totContano = m.canali.reduce(function (s, c) { return s + (m.contano.indexOf(c.social) >= 0 ? m.totCanale(c.id) : 0); }, 0);
    m.maturato = m.totContano * m.cpm / 1000;

    // finestra del periodo scelto: indici [da, n-1]
    m.da = ui.periodo ? Math.max(0, n - ui.periodo) : 0;
    m.alGiorno = function (id, i) { var a = m.cum[id]; return i > 0 ? Math.max(0, a[i] - a[i - 1]) : 0; };
    m.nelPeriodo = function (id) {
      var a = m.cum[id];
      if (!a || !a.length) return 0;
      if (!ui.periodo) return a[n - 1];
      return Math.max(0, a[n - 1] - a[Math.max(0, m.da - 1)]);
    };
    m.delta7 = n > 7 ? m.canali.reduce(function (s, c) { return s + Math.max(0, m.cum[c.id][n - 1] - m.cum[c.id][n - 8]); }, 0) : null;

    m.post = (d.post || []).filter(function (p) { return p && istante(p.quando); }).map(function (p) {
      var q = istante(p.quando), c = m.canaleId[p.canale];
      var link = typeof p.link === 'string' && /^https:\/\//.test(p.link) ? p.link : null;
      return {
        id: testo(p.id, 80), titolo: testo(p.titolo, 140) || 'Senza titolo', canale: c || null,
        social: c ? c.social : null, quando: q, giorno: chiaveDi(q),
        stato: p.stato === 'pubblicato' || p.stato === 'errore' ? p.stato : 'programmato',
        viste: p.viste == null ? null : Math.max(0, numero(p.viste)), link: link
      };
    }).sort(function (a, b) { return a.quando - b.quando; });
    m.perGiorno = {};
    m.post.forEach(function (p) { (m.perGiorno[p.giorno] = m.perGiorno[p.giorno] || []).push(p); });
    var ora = Date.now();
    m.pubblicati = m.post.filter(function (p) { return p.stato === 'pubblicato'; });
    m.inProgramma = m.post.filter(function (p) { return p.stato === 'programmato' && p.quando.getTime() >= ora; });

    m.soldi = (d.soldi || []).filter(function (s) { return s && (s.tipo === 'entrata' || s.tipo === 'spesa'); }).map(function (s) {
      return {
        tipo: s.tipo, data: eChiave(s.data) ? s.data : null, dataTesto: testo(s.dataTesto, 40), cosa: testo(s.cosa, 160), importo: Math.abs(numero(s.importo)),
        chi: testo(s.chi, 30), scadenza: eChiave(s.scadenza) ? s.scadenza : null, nota: testo(s.nota, 300),
        anticipo: s.anticipo === true, rimborsabile: s.rimborsabile === true
      };
    }).sort(function (a, b) { return (b.data || '') < (a.data || '') ? -1 : (b.data || '') > (a.data || '') ? 1 : 0; });
    function somma(f) { return m.soldi.reduce(function (s, x) { return s + (f(x) ? x.importo : 0); }, 0); }
    m.incassato = somma(function (x) { return x.tipo === 'entrata'; });
    m.anticipo = somma(function (x) { return x.tipo === 'entrata' && x.anticipo; });
    m.speso = somma(function (x) { return x.tipo === 'spesa'; });
    m.rimborsabile = somma(function (x) { return x.tipo === 'spesa' && x.rimborsabile; });
    m.daIncassare = Math.max(0, m.maturato - m.anticipo);

    m.cose = (d.cose || []).filter(function (c) { return c && testo(c.testo); }).map(function (c) {
      var ic = c.inCorso && typeof c.inCorso === 'object' && c.inCorso.chi ? { chi: testo(c.inCorso.chi, 30), dal: istante(c.inCorso.dal) } : null;
      var fa = c.fatta && typeof c.fatta === 'object' && c.fatta.chi ? { chi: testo(c.fatta.chi, 30), quando: istante(c.fatta.quando) } : null;
      return { id: testo(c.id, 80), testo: testo(c.testo, 200), creata: istante(c.creata), inCorso: fa ? null : ic, fatta: fa };
    });
    m.aperte = m.cose.filter(function (c) { return !c.fatta; }).sort(function (a, b) { return (a.creata || 0) - (b.creata || 0); });
    m.fatte = m.cose.filter(function (c) { return c.fatta; }).sort(function (a, b) { return (b.fatta.quando || 0) - (a.fatta.quando || 0); });
    return m;
  }

  /* ================= testa e avvisi ================= */

  function renderTesta(m) {
    var agg = $('aggiornata');
    if (statoDb === 'attesa') agg.textContent = 'Carico i dati…';
    else if (statoDb === 'chiusa') agg.textContent = 'Accesso riservato';
    else if (statoDb === 'errore') agg.textContent = 'Dati non raggiungibili';
    else if (m.aggiornato) agg.textContent = 'Numeri aggiornati il ' + fQuando.format(m.aggiornato) + ' (ora italiana)';
    else agg.textContent = 'Nessun numero caricato ancora';

    var b = $('btn-chi');
    b.replaceChildren();
    if (chi) { b.className = 'c-chi-btn'; metti(b, [faccia(chi), nomeDi(chi)]); b.setAttribute('aria-label', 'Sei ' + nomeDi(chi) + '. Cambia'); }
    else { b.className = 'c-chi-btn c-vuoto'; b.textContent = 'Chi sei?'; b.removeAttribute('aria-label'); }

    var av = $('avvisi');
    av.replaceChildren();
    if (statoDb === 'errore') {
      metti(av, el('div', { class: 'avviso', role: 'status' },
        el('p', null, el('strong', { text: 'Non riesco a raggiungere i dati. ' }), 'Controlla la connessione.'),
        el('button', { type: 'button', class: 'btn piccolo', onclick: function () { statoDb = 'attesa'; render(); aggiorna(); } }, 'Riprova')));
    } else if (lento) {
      metti(av, el('div', { class: 'avviso', role: 'status' },
        el('p', null, el('strong', { text: 'Non riesco a raggiungere i dati adesso. ' }), 'Quello che vedi potrebbe non essere aggiornato.')));
    }
  }

  /* ================= numeri principali ================= */

  function scintilla(valori) {
    var max = Math.max.apply(null, valori), n = valori.length;
    if (n < 3 || max <= 0) return null;
    var pt = valori.map(function (v, i) { return [(i / (n - 1)) * 100, 30 - (v / max) * 26]; });
    var d = pt.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('');
    var ultimo = pt[n - 1];
    return el('div', { class: 'scintilla', style: 'position:relative', 'aria-hidden': 'true' },
      sv('svg', { viewBox: '0 0 100 32', preserveAspectRatio: 'none' },
        sv('path', { d: d + 'L100 32L0 32Z', style: 'fill:var(--accento);opacity:.09' }),
        sv('path', { d: d, style: 'fill:none;stroke:var(--inchiostro-3);stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round', 'vector-effect': 'non-scaling-stroke' })),
      el('span', { style: 'position:absolute;right:-4px;top:' + (ultimo[1] / 32 * 100).toFixed(1) + '%;width:8px;height:8px;margin-top:-4px;border-radius:50%;background:var(--accento);box-shadow:0 0 0 2px var(--carta)' }));
  }
  function tessera(etichetta, valore, dett, extra) {
    return el('div', { class: 'tessera' },
      el('span', { class: 'etichetta', text: etichetta }),
      el('span', { class: 'valore', text: valore }),
      dett ? el('span', { class: 'dett', text: dett }) : null, extra || null);
  }
  function renderKpi(m) {
    var c = $('panoramica');
    var n = m.giorni.length, da = Math.max(1, n - 30), tot = [];
    for (var i = da; i < n; i++) tot.push(m.canali.reduce(function (s, k) { return s + m.alGiorno(k.id, i); }, 0));
    var prossimo = m.inProgramma[0];
    var manca = m.nonLetti.length && !m.senzaNumeri ? '. ' + m.nonLetti.map(function (s) { return SOCIAL_ID[s].nome; }).join(' e ') + ' non si legge ancora' : '';
    var nomiContano = m.contano.map(function (s) { return SOCIAL_ID[s].nome; }).join(' e ');
    c.replaceChildren(
      tessera('Visualizzazioni totali', m.senzaNumeri ? '–' : grande(m.totale),
        m.senzaNumeri ? 'numeri non ancora caricati' : m.delta7 != null ? '+' + grande(m.delta7) + ' negli ultimi 7 giorni' : 'tutti i social insieme', scintilla(tot)),
      tessera('Visualizzazioni che contano', m.senzaNumeri ? '–' : grande(m.totContano), nomiContano + ', quelle pagate' + manca),
      tessera('Guadagno maturato', m.senzaNumeri ? '–' : fEuro.format(m.maturato), fEuro.format(m.cpm) + ' ogni 1.000 visualizzazioni che contano'),
      tessera('Video pubblicati', fNum.format(m.pubblicati.length),
        m.inProgramma.length ? m.inProgramma.length + ' in programma, il prossimo ' + fQuando.format(prossimo.quando) : 'nessuno in programma')
    );
  }

  /* ================= calendario ================= */

  function etichettaStato(p) {
    if (p.stato === 'pubblicato') return pill('bene', 'Pubblicato', I_SPUNTA);
    if (p.stato === 'errore') return pill('crit', 'Non riuscito', I_ERRORE);
    return pill('', 'In programma', I_OROLOGIO);
  }
  function dovePost(p, corto) {
    if (!p.canale) return 'Canale sconosciuto';
    var s = SOCIAL_ID[p.social];
    return (corto ? s.corto : s.nome) + ' ' + (corto ? p.canale.paese : (PAESI[p.canale.paese] || p.canale.paese));
  }
  function renderCalendario(m) {
    if (!ui.mese) ui.mese = m.oggi.slice(0, 7);
    if (!ui.giorno) ui.giorno = m.oggi;
    var anno = +ui.mese.slice(0, 4), mese = +ui.mese.slice(5, 7);
    var primo = ui.mese + '-01';
    $('cal-mese').textContent = fMese.format(dataDi(primo));
    var sposta = (dataDi(primo).getUTCDay() + 6) % 7;            // lunedì = 0
    var lungo = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
    var celle = Math.ceil((sposta + lungo) / 7) * 7;
    var g = $('cal-griglia');
    var nodi = [];
    for (var i = 0; i < celle; i++) {
      var k = piuGiorni(primo, i - sposta);
      var lista = m.perGiorno[k] || [];
      var classi = 'giorno' + (k.slice(0, 7) !== ui.mese ? ' fuori' : '') + (k === m.oggi ? ' oggi' : '') + (k === ui.giorno ? ' scelto' : '');
      var chips = lista.slice(0, 3).map(function (p) {
        return el('span', { class: 'chip' + (p.stato === 'pubblicato' ? ' fatto' : ''), style: '--c:' + coloreSocial(p.social) },
          el('span', { class: 'ora', text: fOra.format(p.quando) }),
          el('span', { class: 'dove dove-lungo', text: p.canale ? SOCIAL_ID[p.social].nome + ' ' + p.canale.paese : dovePost(p, false) }),
          el('span', { class: 'dove dove-corto', text: dovePost(p, true) }));
      });
      var punti = lista.slice(0, 6).map(function (p) { return el('span', { class: 'punto', style: '--c:' + coloreSocial(p.social) }); });
      nodi.push(el('button', {
        type: 'button', class: classi, 'data-giorno': k, 'aria-pressed': k === ui.giorno ? 'true' : 'false',
        'aria-label': fGiornoLungo.format(dataDi(k)) + (lista.length ? ', ' + lista.length + (lista.length === 1 ? ' contenuto' : ' contenuti') : '')
      },
        el('span', { class: 'num', text: String(+k.slice(8)) }),
        el('span', { class: 'chips' }, chips),
        lista.length > 3 ? el('span', { class: 'altri', text: '+' + (lista.length - 3) + (lista.length - 3 === 1 ? ' altro' : ' altri') }) : null,
        el('span', { class: 'punti' }, punti)));
    }
    var fuoco = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-giorno') : null;
    g.replaceChildren.apply(g, nodi);
    if (fuoco) { var b = g.querySelector('[data-giorno="' + fuoco + '"]'); if (b) b.focus({ preventScroll: true }); }
    renderGiorno(m);
  }
  function renderGiorno(m) {
    var c = $('cal-giorno');
    var lista = m.perGiorno[ui.giorno] || [];
    var nodi = [el('h3', { text: fGiornoLungo.format(dataDi(ui.giorno)) })];
    if (!lista.length) {
      var pross = m.inProgramma[0];
      nodi.push(el('p', { class: 'nota', text: 'Niente in programma questo giorno.' + (pross ? ' Prossima uscita: ' + fQuando.format(pross.quando) + ', ' + dovePost(pross, false) + '.' : '') }));
    } else {
      nodi.push(el('ul', { class: 'uscite' }, lista.map(function (p) {
        return el('li', { class: 'uscita', style: '--c:' + coloreSocial(p.social) },
          el('span', { class: 'ora', text: fOra.format(p.quando) }),
          el('span', { class: 'titolo', text: p.titolo }),
          etichettaStato(p),
          el('span', { class: 'meta' },
            el('span', { text: dovePost(p, false) + (p.canale && p.canale.nome ? ' · ' + p.canale.nome : '') }),
            p.viste != null ? el('span', { text: grande(p.viste) + ' visualizzazioni' }) : null,
            p.link ? el('a', { href: p.link, target: '_blank', rel: 'noopener', text: 'Apri il video' }) : null));
      })));
    }
    c.replaceChildren.apply(c, nodi);
  }
  function spostaMese(n) {
    var d = dataDi(ui.mese + '-15');
    d.setUTCMonth(d.getUTCMonth() + n);
    ui.mese = d.toISOString().slice(0, 7);
    render();
  }

  /* ================= cose da fare ================= */

  function renderCose(m) {
    var bloccato = statoDb !== 'pronto';
    $('cose-conta').textContent = m.aperte.length ? m.aperte.length + (m.aperte.length === 1 ? ' aperta' : ' aperte') : '';
    var form = $('cose-nuova');
    form.querySelector('button').disabled = bloccato;
    $('cosa-testo').disabled = bloccato;
    var nota = $('cose-nota');
    var msg = msgCose;
    nota.hidden = !msg;
    nota.textContent = msg;

    var lista = $('cose-lista');
    var nodi = m.aperte.map(function (c) {
      var occupata = !!inScrittura[c.id] || bloccato;
      var mia = c.inCorso && c.inCorso.chi === chi;
      var sotto = [];
      if (c.inCorso) {
        sotto.push(el('span', { class: 'pill persona' }, mia ? 'La stai facendo tu' : 'La sta facendo ' + nomeDi(c.inCorso.chi)));
        if (mia) sotto.push(el('button', { type: 'button', class: 'btn sottile', disabled: occupata, onclick: function () { azione(c.id, 'lascia'); } }, 'Lascia'));
      } else {
        sotto.push(el('button', { type: 'button', class: 'btn piccolo', disabled: occupata, onclick: function () { azione(c.id, 'prendi'); } }, 'La faccio io'));
      }
      return el('li', { class: 'cosa' + (mia ? ' mia' : '') },
        el('button', { type: 'button', class: 'spunta', disabled: occupata, 'aria-label': 'Segna come fatta: ' + c.testo, title: 'Segna come fatta', onclick: function () { azione(c.id, 'fatta'); } }, icona(I_SPUNTA)),
        el('span', { class: 'testo', text: c.testo }),
        el('span', { class: 'sotto-riga' }, sotto));
    });
    if (!nodi.length) {
      nodi.push(el('li', { class: 'vuoto-msg', text: statoDb === 'attesa' ? 'Carico la lista…' : 'Niente da fare. Aggiungi la prossima cosa qui sopra.' }));
    }
    lista.replaceChildren.apply(lista, nodi);

    var fatte = $('cose-fatte');
    fatte.hidden = !m.fatte.length;
    $('fatte-titolo').textContent = 'Fatte (' + m.fatte.length + ')';
    var fl = $('fatte-lista');
    fl.replaceChildren.apply(fl, m.fatte.map(function (c) {
      return el('li', { class: 'cosa' },
        el('span', { class: 'testo', text: c.testo }),
        el('span', { class: 'chi-quando', text: 'Fatta da ' + nomeDi(c.fatta.chi) + (c.fatta.quando ? ' · ' + fQuando.format(c.fatta.quando) : '') }),
        el('button', { type: 'button', class: 'btn sottile', disabled: !!inScrittura[c.id] || bloccato, onclick: function () { azione(c.id, 'riapri'); } }, 'Riapri'));
    }));
  }

  function conChi(poi) {
    if (chi) { poi(); return; }
    dopoChi = poi;
    apriChi();
  }
  function azione(id, tipo) {
    conChi(function () {
      var adesso = new Date().toISOString();
      var cambio = tipo === 'prendi' ? { inCorso: { chi: chi, dal: adesso } }
        : tipo === 'lascia' ? { inCorso: null }
        : tipo === 'fatta' ? { fatta: { chi: chi, quando: adesso }, inCorso: null }
        : { fatta: null };
      function applica(lista) {
        var c = lista.filter(function (x) { return x.id === id; })[0];
        if (c) Object.assign(c, cambio);
      }
      if (!chiave || inScrittura[id]) return;
      inScrittura[id] = true; msgCose = ''; render();
      chiama('wilgo_dash_cosa', { p_chiave: chiave, p_azione: tipo, p_chi: chi, p_cosa: id }).then(function () {
        delete inScrittura[id]; giro++; applica(reale.cose); render(); aggiorna();
      }, function (e) { delete inScrittura[id]; erroreScrittura(e || {}); render(); });
    });
  }
  function aggiungiCosa(t) {
    conChi(function () {
      var nuova = { testo: t, creata: new Date().toISOString(), creataDa: chi, inCorso: null, fatta: null };
      var campo = $('cosa-testo');
      if (!chiave || inScrittura.nuova) return;
      inScrittura.nuova = true; msgCose = ''; render();
      chiama('wilgo_dash_cosa', { p_chiave: chiave, p_azione: 'aggiungi', p_chi: chi, p_testo: t }).then(function (r) {
        delete inScrittura.nuova; giro++;
        nuova.id = r && r.id ? String(r.id) : 'n' + Date.now();
        reale.cose.push(nuova);
        if (campo.value.trim() === t) campo.value = '';
        render(); aggiorna();
      }, function (e) { delete inScrittura.nuova; erroreScrittura(e || {}); render(); });
    });
  }
  function erroreScrittura(e) {
    if (e.status === 401 || e.status === 403) chiudi();
    else msgCose = 'Non sono riuscito a salvare. Riprova tra poco.';
  }

  /* ================= filtri delle analitiche ================= */

  function gruppo(nome, voci, attuale, scegli) {
    return el('div', { class: 'gruppo', role: 'group', 'aria-label': nome }, voci.map(function (v) {
      return el('button', { type: 'button', 'data-val': String(v.id), 'aria-pressed': String(v.id) === String(attuale) ? 'true' : 'false', onclick: function () { scegli(v.id); } },
        v.colore ? el('span', { class: 'punto', style: '--c:' + v.colore }) : null, v.nome);
    }));
  }
  function costruisciFiltri() {
    var f = $('filtri');
    f.replaceChildren(
      gruppo('Periodo', PERIODI, ui.periodo, function (v) { ui.periodo = v; render(); }),
      gruppo('Social', [{ id: 'tutti', nome: 'Tutti' }].concat(SOCIAL.map(function (s) { return { id: s.id, nome: s.nome, colore: coloreSocial(s.id) }; })), ui.social, function (v) { ui.social = v; render(); }),
      gruppo('Misura', [{ id: 'giorno', nome: 'Al giorno' }, { id: 'totale', nome: 'Totale' }], ui.misura, function (v) { ui.misura = v; render(); })
    );
    var leg = $('cal-legenda');
    leg.replaceChildren.apply(leg, SOCIAL.map(function (s) {
      return el('li', null, el('span', { class: 'tassello', style: '--c:' + coloreSocial(s.id) }), s.nome);
    }));
  }
  function aggiornaFiltri() {
    var attuali = [ui.periodo, ui.social, ui.misura];
    Array.prototype.forEach.call($('filtri').children, function (g, i) {
      Array.prototype.forEach.call(g.children, function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-val') === String(attuali[i]) ? 'true' : 'false');
      });
    });
  }

  /* ================= grafico ================= */

  function serieDelGrafico(m) {
    var n = m.giorni.length, giorni = m.giorni.slice(m.da), serie;
    function valori(ids) {
      var out = [];
      for (var i = m.da; i < n; i++) {
        out.push(ids.reduce(function (s, id) { return s + (ui.misura === 'giorno' ? m.alGiorno(id, i) : m.cum[id][i]); }, 0));
      }
      return out;
    }
    if (ui.social === 'tutti') {
      serie = SOCIAL.map(function (s) {
        var ids = m.canali.filter(function (c) { return c.social === s.id && m.letto[c.id]; }).map(function (c) { return c.id; });
        return ids.length ? { nome: s.nome, colore: coloreSocial(s.id), valori: valori(ids) } : null;
      }).filter(Boolean);
    } else {
      var col = coloreSocial(ui.social);
      serie = m.canali.filter(function (c) { return c.social === ui.social; }).map(function (c, i) {
        return {
          nome: PAESI[c.paese] || c.paese, fine: c.paese,
          colore: i === 0 ? col : 'color-mix(in oklab, ' + col + ' 45%, var(--inchiostro))',
          valori: valori([c.id])
        };
      });
    }
    return { giorni: giorni, serie: serie };
  }
  function tacche(max) {
    if (max <= 4) return { passo: 1, cima: 4 };
    var grezzo = max / 5, pot = Math.pow(10, Math.floor(Math.log10(grezzo)));
    var passo = [1, 2, 2.5, 5, 10].map(function (x) { return x * pot; }).filter(function (x) { return x >= grezzo; })[0];
    return { passo: passo, cima: Math.ceil(max / passo) * passo };
  }
  function renderGrafico(m) {
    var cont = $('grafico'), leg = $('grafico-legenda');
    var nomeSocial = ui.social === 'tutti' ? '' : ' su ' + SOCIAL_ID[ui.social].nome;
    $('grafico-titolo').textContent = (ui.misura === 'giorno' ? 'Visualizzazioni al giorno' : 'Visualizzazioni totali nel tempo') + nomeSocial;
    var g = serieDelGrafico(m);
    var tabella = $('grafico-tabella');
    if (g.giorni.length < 2 || !g.serie.length) {
      leg.replaceChildren();
      tabella.hidden = true;
      cont.replaceChildren(statoVuoto(g.serie.length || ui.social === 'tutti'
        ? 'Ancora nessuna visualizzazione registrata. Il grafico si riempie dopo i primi giorni di pubblicazioni.'
        : 'Nessun canale aperto su ' + SOCIAL_ID[ui.social].nome + '.'));
      return;
    }
    tabella.hidden = false;
    leg.replaceChildren.apply(leg, g.serie.length > 1 ? g.serie.map(function (s) {
      return el('li', null, el('span', { class: 'tratto', style: '--c:' + s.colore }), s.nome);
    }) : []);
    disegna(cont, g);
    if (tabella.open) riempiTabella(g);
    tabella._dati = g;
  }
  function statoVuoto(messaggio) {
    return el('div', { class: 'vuoto-msg' }, el('span', { text: messaggio }),
      null);
  }
  function riempiTabella(g) {
    var corpo = $('grafico-tabella-corpo');
    var righe = [];
    for (var i = g.giorni.length - 1; i >= 0; i--) {
      righe.push(el('tr', null, el('td', { text: fGiornoAnno.format(dataDi(g.giorni[i])) }),
        g.serie.map(function (s) { return el('td', { class: 'num', text: fNum.format(Math.round(s.valori[i])) }); })));
    }
    corpo.replaceChildren(el('table', { class: 'dati' },
      el('thead', null, el('tr', null, el('th', { text: 'Giorno' }), g.serie.map(function (s) { return el('th', { class: 'num', text: s.nome }); }))),
      el('tbody', null, righe)));
  }

  function disegna(cont, g) {
    var n = g.giorni.length, serie = g.serie;
    var W = Math.max(280, cont.clientWidth || 600), H = W < 520 ? 230 : 290;
    graficoLargo = cont.clientWidth;
    var conFine = serie.length === 2;
    var mg = { su: 10, dx: conFine ? 46 : 14, giu: 26, sx: 42 };
    var max = 0;
    serie.forEach(function (s) { s.valori.forEach(function (v) { if (v > max) max = v; }); });
    var t = tacche(max);
    var passoX = (W - mg.sx - mg.dx) / (n - 1);
    function x(i) { return mg.sx + i * passoX; }
    function y(v) { return mg.su + (1 - v / t.cima) * (H - mg.su - mg.giu); }

    var svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img', tabindex: '0',
      'aria-label': $('grafico-titolo').textContent + ', dal ' + fGiorno.format(dataDi(g.giorni[0])) + ' al ' + fGiorno.format(dataDi(g.giorni[n - 1])) + '. Con le frecce scorri i giorni.'
    });
    for (var v = 0; v <= t.cima + t.passo / 1e6; v += t.passo) {
      metti(svg, sv('line', { class: v === 0 ? 'base' : 'griglia-l', x1: mg.sx, x2: W - mg.dx, y1: y(v), y2: y(v) }));
      metti(svg, sv('text', { x: mg.sx - 8, y: y(v), dy: '0.32em', 'text-anchor': 'end' }, asse(v, t.cima)));
    }
    var ogni = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - mg.sx - mg.dx) / 72))));
    for (var i = n - 1; i >= 0; i -= ogni) {
      metti(svg, sv('text', { x: x(i), y: H - 6, 'text-anchor': i === n - 1 && !conFine ? 'end' : 'middle' }, fGiorno.format(dataDi(g.giorni[i]))));
    }
    serie.forEach(function (s) {
      var d = s.valori.map(function (val, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(val).toFixed(1); }).join('');
      metti(svg, sv('path', { class: 'linea', d: d, style: 'stroke:' + s.colore }));
    });
    serie.forEach(function (s) {
      metti(svg, sv('circle', { class: 'capo', cx: x(n - 1), cy: y(s.valori[n - 1]), r: 4, style: 'fill:' + s.colore }));
    });
    if (conFine) {
      var ya = y(serie[0].valori[n - 1]), yb = y(serie[1].valori[n - 1]);
      if (Math.abs(ya - yb) < 14) { var mezzo = (ya + yb) / 2, su = ya <= yb; ya = mezzo + (su ? -7 : 7); yb = mezzo + (su ? 7 : -7); }
      metti(svg, sv('text', { class: 'fine', x: x(n - 1) + 9, y: ya, dy: '0.32em' }, serie[0].fine));
      metti(svg, sv('text', { class: 'fine', x: x(n - 1) + 9, y: yb, dy: '0.32em' }, serie[1].fine));
    }

    // strato del puntatore: mirino sul giorno più vicino e un solo fumetto con tutte le serie
    var mirino = sv('line', { class: 'mirino', y1: mg.su, y2: H - mg.giu, visibility: 'hidden' });
    var segni = serie.map(function (s) { return sv('circle', { class: 'capo', r: 4.5, style: 'fill:' + s.colore, visibility: 'hidden' }); });
    metti(svg, [mirino, segni]);
    var fumetto = el('div', { class: 'fumetto', hidden: true });
    var attuale = null;
    function mostra(i) {
      i = Math.max(0, Math.min(n - 1, i));
      attuale = i;
      mirino.setAttribute('x1', x(i)); mirino.setAttribute('x2', x(i)); mirino.setAttribute('visibility', 'visible');
      segni.forEach(function (c, k) { c.setAttribute('cx', x(i)); c.setAttribute('cy', y(serie[k].valori[i])); c.setAttribute('visibility', 'visible'); });
      fumetto.replaceChildren(el('div', { class: 'quando', text: fGiornoLungo.format(dataDi(g.giorni[i])) }),
        serie.map(function (s) {
          return el('div', { class: 'riga' }, el('span', { class: 'tratto', style: '--c:' + s.colore }),
            el('span', { class: 'nome', text: s.nome }), el('span', { class: 'val', text: fNum.format(Math.round(s.valori[i])) }));
        }));
      fumetto.hidden = false;
      var scala = (svg.getBoundingClientRect().width || W) / W, px = x(i) * scala, largo = fumetto.offsetWidth, tot = cont.clientWidth;
      var sinistra = px + 14 + largo > tot ? px - 14 - largo : px + 14;
      fumetto.style.left = Math.max(0, Math.min(tot - largo, sinistra)) + 'px';
    }
    function nascondi() {
      attuale = null; fumetto.hidden = true; mirino.setAttribute('visibility', 'hidden');
      segni.forEach(function (c) { c.setAttribute('visibility', 'hidden'); });
    }
    function daPuntatore(e) {
      var r = svg.getBoundingClientRect();
      mostra(Math.round(((e.clientX - r.left) * (W / r.width) - mg.sx) / passoX));
    }
    svg.addEventListener('pointermove', daPuntatore);
    svg.addEventListener('pointerdown', daPuntatore);
    svg.addEventListener('pointerleave', function () { if (document.activeElement !== svg) nascondi(); });
    svg.addEventListener('focus', function () { if (attuale == null) mostra(n - 1); });
    svg.addEventListener('blur', nascondi);
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { mostra((attuale == null ? n : attuale) - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { mostra((attuale == null ? -1 : attuale) + 1); e.preventDefault(); }
      else if (e.key === 'Escape') nascondi();
    });
    cont.replaceChildren(svg, fumetto);
  }

  /* ================= per social e per canale ================= */

  function pillCanale(c) {
    if (c.stato === 'da-aprire') return pill('avv', 'Da aprire');
    if (c.stato === 'bloccato') return pill('crit', 'Bloccato', I_ERRORE);
    return null;
  }
  function renderCanali(m) {
    var cont = $('canali');
    var socials = SOCIAL.filter(function (s) { return ui.social === 'tutti' || ui.social === s.id; });
    var etPeriodo = ui.periodo ? ui.periodo + ' giorni' : null;
    var corpi = socials.map(function (s) {
      var canali = m.canali.filter(function (c) { return c.social === s.id; });
      if (!canali.length) return null;
      var nelP = canali.reduce(function (t, c) { return t + m.nelPeriodo(c.id); }, 0);
      return el('tbody', null,
        el('tr', { class: 'social' },
          el('td', null, el('span', { class: 'nome-social' }, el('span', { class: 'tassello', style: '--c:' + coloreSocial(s.id) }), s.nome)),
          etPeriodo ? el('td', { class: 'num', text: !canali.some(function (c) { return m.letto[c.id]; }) ? '–' : grande(nelP) }) : null, el('td', { class: 'num', text: !canali.some(function (c) { return m.letto[c.id]; }) ? '–' : grande(m.totSocial(s.id)) })),
        canali.map(function (c) {
          var aperto = c.stato !== 'da-aprire' && m.letto[c.id];
          return [el('tr', { class: 'canale' },
            el('td', null, el('span', { class: 'paese', text: PAESI[c.paese] || c.paese }), ' ', pillCanale(c)),
            etPeriodo ? el('td', { class: 'num', text: aperto ? grande(m.nelPeriodo(c.id)) : '–' }) : null,
            el('td', { class: 'num', text: aperto ? grande(m.totCanale(c.id)) : '–' })),
            c.nome ? el('tr', { class: 'canale-nome' }, el('td', { colspan: etPeriodo ? '3' : '2', text: c.nome })) : null];
        }),
        el('tr', { class: 'fine-gruppo', 'aria-hidden': 'true' }, el('td', { colspan: etPeriodo ? '3' : '2' })));
    }).filter(Boolean);
    if (!corpi.length) { cont.replaceChildren(statoVuoto('Nessun canale ancora.')); return; }
    var quote = null;
    if (ui.social === 'tutti' && m.totale > 0) {
      quote = el('div', { class: 'barra-quote', role: 'img', 'aria-label': 'Quota di visualizzazioni per social: ' + SOCIAL.map(function (s) { return s.nome + ' ' + Math.round(m.totSocial(s.id) / m.totale * 100) + '%'; }).join(', ') },
        SOCIAL.map(function (s) { var q = m.totSocial(s.id); return q > 0 ? el('span', { style: '--c:' + coloreSocial(s.id) + ';flex:' + q + ' 1 0', title: s.nome + ': ' + grande(q) }) : null; }));
    }
    cont.replaceChildren(quote || '', el('table', { class: 'canali' },
      el('thead', null, el('tr', null, el('th', { text: 'Canale' }), etPeriodo ? el('th', { class: 'num', text: etPeriodo }) : null, el('th', { class: 'num', text: 'Totale' }))),
      corpi));
  }

  /* ================= video più visti ================= */

  function videoFiltrati(m) {
    var daGiorno = ui.periodo && m.giorni.length ? m.giorni[m.da] : (ui.periodo ? piuGiorni(m.oggi, -ui.periodo + 1) : null);
    return m.pubblicati.filter(function (p) {
      return p.viste != null && (ui.social === 'tutti' || p.social === ui.social) && (!daGiorno || p.giorno >= daGiorno);
    }).sort(function (a, b) { return b.viste - a.viste; });
  }
  function renderTop(m) {
    var lista = videoFiltrati(m);
    $('top-titolo').textContent = 'Video più visti' + (ui.social === 'tutti' ? '' : ' su ' + SOCIAL_ID[ui.social].nome) + (ui.periodo ? ', usciti negli ultimi ' + ui.periodo + ' giorni' : '');
    var c = $('top');
    if (!lista.length) { c.replaceChildren(el('li', { class: 'vuoto-msg', style: 'grid-column:1/-1;display:flex' }, 'Nessun video con visualizzazioni in questo periodo.')); return; }
    c.replaceChildren.apply(c, lista.slice(0, 6).map(function (p, i) {
      return el('li', null,
        el('span', { class: 'pos', text: String(i + 1) }),
        el('span', { class: 'titolo', text: p.titolo }),
        el('span', { class: 'viste', text: grande(p.viste) }),
        el('span', { class: 'meta' },
          el('span', { class: 'dove' }, el('span', { class: 'punto', style: '--c:' + coloreSocial(p.social) }), dovePost(p, false)),
          el('span', { text: fGiorno.format(dataDi(p.giorno)) }),
          p.link ? el('a', { href: p.link, target: '_blank', rel: 'noopener', text: 'Apri' }) : null),
        el('span', { class: 'unita', text: 'visualizzazioni' }));
    }));
  }

  /* ================= soldi ================= */

  function renderSoldi(m) {
    $('soldi-numeri').replaceChildren(
      tessera('Incassato', fEuro.format(m.incassato), m.anticipo ? 'anticipo' : 'niente ancora'),
      tessera('Speso', fEuro.format(m.speso), m.rimborsabile ? fEuro.format(m.rimborsabile) + ' da rimettere in fattura' : 'dai soldi in comune'),
      tessera('In cassa', fEuro.format(m.incassato - m.speso), 'incassato meno speso'),
      tessera('Ancora da incassare', m.senzaNumeri ? '–' : fEuro.format(m.daIncassare), m.senzaNumeri ? 'in attesa delle visualizzazioni' : 'maturato ' + fEuro.format(m.maturato) + ', tolto l\'anticipo')
    );
    function riga(classe, data, cosa, nota, stato, importo, entra, chiPaga, scad) {
      return el('tr', { class: classe || null },
        el('td', { class: 'data', text: data }),
        el('td', { class: 'cosa-cella' }, cosa, nota ? el('span', { class: 'nota-riga', text: nota }) : null),
        el('td', { class: 'stato' }, stato),
        el('td', { class: 'num importo' + (entra && importo != null ? ' entra' : '') }, importo == null ? '–' : (entra ? '+' : '−') + fEuro.format(importo)),
        el('td', { class: 'chi', 'data-et': entra ? 'Ricevuto da' : 'Pagato da', text: chiPaga || '' }),
        el('td', { class: 'scad', 'data-et': 'Scade', text: scad || '' }));
    }
    var righe = m.soldi.map(function (s) {
      var entra = s.tipo === 'entrata';
      return riga(null, s.data ? fGiornoAnno.format(dataDi(s.data)) : (s.dataTesto || '–'), s.cosa, s.nota,
        entra ? pill('bene', 'Incassato', I_SPUNTA) : pill('', 'Pagato'), s.importo, entra, s.chi, s.scadenza ? fGiornoAnno.format(dataDi(s.scadenza)) : '');
    });
    var previste = m.canali.filter(function (c) { return m.contano.indexOf(c.social) >= 0 && c.stato !== 'da-aprire'; }).map(function (c) {
      var v = m.totCanale(c.id), senza = !m.letto[c.id];
      return riga('previsto', 'a oggi', 'Visualizzazioni ' + SOCIAL_ID[c.social].nome + ' ' + (PAESI[c.paese] || c.paese),
        senza ? 'visualizzazioni non ancora lette' : grande(v) + ' visualizzazioni a ' + fEuro.format(m.cpm) + ' ogni 1.000', pill('avv', 'Previsto', I_OROLOGIO), senza ? null : v * m.cpm / 1000, true, '', '');
    });
    function totale(classe, etichetta, valore) {
      return el('tr', { class: classe || null }, el('td', { class: 'riemp' }), el('td', { class: 'cosa-cella', text: etichetta }), el('td', { class: 'riemp' }),
        el('td', { class: 'num importo', text: valore }), el('td', { class: 'riemp' }), el('td', { class: 'riemp' }));
    }
    var t = $('soldi-tabella');
    t.replaceChildren(
      el('thead', null, el('tr', null, el('th', { text: 'Data' }), el('th', { text: 'Cosa' }), el('th', { text: 'Stato' }),
        el('th', { class: 'num', text: 'Importo' }), el('th', { text: 'Chi' }), el('th', { text: 'Scadenza' }))),
      el('tbody', null, righe.length || previste.length ? [righe, previste] : el('tr', null, el('td', { colspan: '6', class: 'cosa-cella', text: 'Nessun movimento ancora.' }))),
      el('tfoot', null,
        totale(null, 'Guadagno previsto dalle visualizzazioni', m.senzaNumeri ? '–' : fEuro.format(m.maturato)),
        totale(null, 'Anticipo già incassato, da scalare', '−' + fEuro.format(m.anticipo)),
        totale('forte', 'Ancora da incassare', m.senzaNumeri ? '–' : fEuro.format(m.daIncassare))));
    $('soldi-nota').textContent = 'Il guadagno previsto è una stima: conta tutte le visualizzazioni di ' +
      m.contano.map(function (s) { return SOCIAL_ID[s].nome; }).join(' e ') + ' a ' + fEuro.format(m.cpm) +
      ' ogni 1.000. Vengono pagate solo quelle dei paesi concordati, quindi la cifra vera può essere più bassa.';
  }

  /* ================= impostazioni e "chi sei" ================= */

  function bottoniChi(dove, scegli) {
    dove.replaceChildren.apply(dove, PERSONE.map(function (p) {
      return el('button', { type: 'button', 'aria-pressed': chi === p.id ? 'true' : 'false', onclick: function () { scegli(p.id); } }, faccia(p.id), p.nome);
    }));
  }
  function renderImpostazioni() {
    bottoniChi($('imp-chi'), function (id) { impostaChi(id); });
    $('entra-esito').textContent = msgEntra;
    $('entra-btn').disabled = !!inScrittura.entra || statoDb !== 'pronto';
    $('piede').textContent = 'Gli orari sono in ora italiana. Le visualizzazioni si aggiornano ogni ora. Quelle di TikTok non si leggono ancora: al loro posto c\'è un trattino.';
  }
  function impostaChi(id) {
    chi = id; scrivi('wilgo.chi', id);
    var poi = dopoChi; dopoChi = null;
    var f = $('chi-sei'); if (f.open) f.close();
    render();
    if (poi) poi();
  }
  function apriChi() {
    var f = $('chi-sei');
    bottoniChi($('chi-scelte'), function (id) { impostaChi(id); });
    if (typeof f.showModal === 'function') { if (!f.open) f.showModal(); }
    else dopoChi = null;
  }
  /* ================= disegno d'insieme ================= */

  var inCoda = false;
  function programma() {
    if (inCoda) return;
    inCoda = true;
    requestAnimationFrame(function () { inCoda = false; render(); });
  }
  function render() {
    if (!pronto) return;
    var m = modello(reale);
    renderTesta(m);
    renderKpi(m);
    renderCalendario(m);
    renderCose(m);
    aggiornaFiltri();
    renderGrafico(m);
    renderCanali(m);
    renderTop(m);
    renderSoldi(m);
    renderImpostazioni();
    ultimoModello = m;
  }
  var ultimoModello = null;

  /* ================= collegamento ai dati ================= */

  function chiama(nome, corpo) {
    return fetch(CFG.url + '/rest/v1/rpc/' + nome, {
      method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { apikey: CFG.chiavePubblica, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo)
    }).then(function (r) {
      if (r.ok) return r.json();
      var e = new Error('risposta ' + r.status); e.status = r.status; throw e;
    });
  }
  // La risposta è {raccolta: {id: documento}}: qui diventa liste, come le vuole il modello.
  function applica(o) {
    if (!o || typeof o !== 'object') return false;
    RACCOLTE.forEach(function (nome) {
      var docs = o[nome] && typeof o[nome] === 'object' ? o[nome] : {};
      reale[nome] = Object.keys(docs).map(function (id) { var x = Object.assign({}, docs[id]); x.id = id; return x; });
    });
    reale.config = o.config && o.config.generale && typeof o.config.generale === 'object' ? Object.assign({}, o.config.generale) : {};
    return true;
  }
  function aggiorna() {
    if (!chiave || statoDb === 'chiusa') return;
    if (inVolo) { ancora = true; return; }
    inVolo = true;
    var mio = giro, miaChiave = chiave;
    chiama('wilgo_dash_leggi', { p_chiave: chiave }).then(function (o) {
      inVolo = false;
      if (miaChiave !== chiave) return;
      if (mio !== giro) { ancora = true; }      // nel frattempo c'è stata una scrittura: questa lettura è vecchia
      else if (applica(o)) {
        statoDb = 'pronto'; lento = false; codice = ''; msgPorta = '';
        try { scrivi('wilgo.dati', JSON.stringify(o)); } catch (e) { /* copia locale troppo grande: si fa senza */ }
        programma();
      }
      if (ancora) { ancora = false; aggiorna(); }
    }, function (e) {
      inVolo = false; ancora = false;
      if (miaChiave !== chiave) return;
      if (e && (e.status === 401 || e.status === 403)) chiudi();
      else if (statoDb === 'pronto') lento = true;
      else statoDb = 'errore';
      programma();
    });
  }
  // Il database non riconosce (più) questo dispositivo: si tolgono i dati e si chiede di entrare.
  function chiudi() {
    if (statoDb === 'chiusa') return;
    statoDb = 'chiusa'; lento = false; codice = ''; msgPorta = '';
    reale = { canali: [], post: [], storico: [], soldi: [], cose: [], config: {} };
    scrivi('wilgo.dati', null);
    programma();
  }
  function faiEntrare(testoCodice) {
    var cifre = String(testoCodice || '').replace(/\D/g, '');
    if (cifre.length !== 6) { msgEntra = 'Il codice ha 6 cifre.'; render(); return; }
    conChi(function () {
      if (!chiave || inScrittura.entra) return;
      inScrittura.entra = true; msgEntra = ''; render();
      chiama('wilgo_dash_approva', { p_chiave: chiave, p_codice: cifre, p_chi: chi }).then(function () {
        delete inScrittura.entra; msgEntra = 'Fatto: quel dispositivo ora è dentro.'; $('entra-codice').value = ''; render();
      }, function (e) {
        delete inScrittura.entra;
        if (e && (e.status === 401 || e.status === 403)) { chiudi(); return; }
        msgEntra = e && e.status === 404 ? 'Codice non trovato o scaduto. Guarda quello che c\'è sullo schermo adesso.' : 'Non sono riuscito. Riprova tra poco.';
        render();
      });
    });
  }
  // La chiama app.js quando questo telefono ha l'accesso pieno, e ogni volta che si torna sull'app.
  function entra() {
    chiave = leggi('wilgo.chiave');
    if (!pronto) {
      pronto = true;
      // l'ultima copia vista su questo telefono, per aprirsi subito; poi arrivano i dati freschi
      try { if (applica(JSON.parse(leggi('wilgo.dati') || 'null'))) statoDb = 'pronto'; } catch (e) { /* copia rovinata: si aspetta la rete */ }
    }
    if (statoDb === 'chiusa' || statoDb === 'errore') statoDb = 'attesa';
    programma(); aggiorna();
  }

  /* ================= avvio ================= */

  function avvia(salvato) {
    if (salvato && salvato.ui && typeof salvato.ui === 'object') {
      ['periodo', 'social', 'misura', 'mese', 'giorno', 'bozza', 'fatteAperte'].forEach(function (k) { if (salvato.ui[k] != null) ui[k] = salvato.ui[k]; });
      if (ui.social !== 'tutti' && !SOCIAL_ID[ui.social]) ui.social = 'tutti';
      if ([7, 30, 90, 0].indexOf(ui.periodo) < 0) ui.periodo = 30;
      if (ui.misura !== 'totale') ui.misura = 'giorno';
      if (!/^\d{4}-\d{2}$/.test(ui.mese || '')) ui.mese = null;
      if (!eChiave(ui.giorno)) ui.giorno = null;
    }
    costruisciFiltri();
    var campo = $('cosa-testo');
    campo.value = testo(ui.bozza, 200);
    $('cose-fatte').open = !!ui.fatteAperte;

    $('cose-nuova').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = campo.value.trim();
      if (t) aggiungiCosa(t.slice(0, 200));
    });
    $('cal-prima').addEventListener('click', function () { spostaMese(-1); });
    $('cal-dopo').addEventListener('click', function () { spostaMese(1); });
    $('cal-oggi').addEventListener('click', function () { var o = chiaveDi(new Date()); ui.mese = o.slice(0, 7); ui.giorno = o; render(); });
    $('cal-griglia').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-giorno]') : null;
      if (!b) return;
      ui.giorno = b.getAttribute('data-giorno');
      render();
    });
    $('btn-chi').addEventListener('click', function () { dopoChi = null; apriChi(); });
    $('chi-chiudi').addEventListener('click', function () { dopoChi = null; $('chi-sei').close(); });
    $('chi-sei').addEventListener('cancel', function () { dopoChi = null; });
    $('grafico-tabella').addEventListener('toggle', function () { if (this.open && this._dati) riempiTabella(this._dati); });

    // ridisegna il grafico quando cambia la larghezza
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        var w = $('grafico').clientWidth;
        if (w && Math.abs(w - graficoLargo) > 1 && ultimoModello) renderGrafico(ultimoModello);
      }).observe($('grafico'));
    }

    $('entra-form').addEventListener('submit', function (e) { e.preventDefault(); faiEntrare($('entra-codice').value); });

  }
  var NOMI_VISTE = { analitiche: 'Analitiche', agenda: 'Agenda', soldi: 'Soldi', impostazioni: 'Impostazioni' };
  // Mostra una sola sezione alla volta.
  function mostra(vista) {
    $('cruscotto-titolo').textContent = NOMI_VISTE[vista];
    Array.prototype.forEach.call(document.querySelectorAll('#cruscotto [data-vista]'), function (n) { n.hidden = n.getAttribute('data-vista') !== vista; });
    $('btn-imp').setAttribute('aria-pressed', vista === 'impostazioni' ? 'true' : 'false');
    render();
  }
  window.Cruscotto = { entra: entra, mostra: mostra, esci: chiudi };

  avvia({});
})();
