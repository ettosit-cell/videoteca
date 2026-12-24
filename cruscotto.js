/* Le sezioni Analitiche, Task, Cassa e Impostazioni: la dashboard Wilgo portata dentro l'app (Etto, 23/12).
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
  var PAESI_CHE_CONTANO = ['FR', 'US'];   // Wilgo paga solo le visualizzazioni che arrivano da qui
  var SOGLIA_FOLLOWER = 100;              // sotto, Instagram non dice da quali paesi arriva il pubblico di un profilo
  var PERSONE = [{ id: 'etto', nome: 'Etto' }, { id: 'matteo', nome: 'Matteo' }, { id: 'squatto', nome: 'Squatto' }];
  var NOMI = { etto: 'Etto', matteo: 'Matteo', squatto: 'Squatto', claude: 'Claude' };
  var PERIODI = [{ id: 7, nome: '7 giorni' }, { id: 30, nome: '30 giorni' }, { id: 90, nome: '90 giorni' }, { id: 0, nome: 'Tutto' }];
  var FUSO = 'Europe/Rome';
  var RACCOLTE = ['canali', 'post', 'storico', 'soldi', 'cose'];

  /* ================= formati ================= */

  var fNum = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
  var fEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
  var fParti = new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
  var fQuando = new Intl.DateTimeFormat('it-IT', { timeZone: FUSO, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  var fGiorno = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  var fGiornoAnno = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  var fGiornoLungo = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  var fMeseCorto = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', month: 'short' });
  var fPerc = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 1 });
  var fPercTonda = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 0 });
  var fEuroTondi = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
  var nomiRegioni = null;
  try { nomiRegioni = new Intl.DisplayNames(['it'], { type: 'region' }); } catch (e) { /* telefoni vecchi: resta la sigla */ }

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
  function nomePaese(p) {
    if (PAESI[p]) return PAESI[p];
    try { return (nomiRegioni && nomiRegioni.of(p)) || p; } catch (e) { return p; }
  }
  function bandiera(p) { return /^[A-Z]{2}$/.test(p) ? String.fromCodePoint(127397 + p.charCodeAt(0), 127397 + p.charCodeAt(1)) : '🌍'; }
  // Una stima si scrive con due cifre vere, non di più: 14.923 diventa 15.000.
  function circa(n) {
    n = numero(n);
    if (n <= 0) return 0;
    var passo = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1));
    return Math.round(n / passo) * passo;
  }
  function circaEuro(n) { n = numero(n); return '≈ ' + (n >= 10 ? fEuroTondi.format(circa(n)) : fEuro.format(n)); }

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
  var I_ERRORE = 'M6 2.5v4M6 9v.4';
  function coloreSocial(id) { return SOCIAL_ID[id] ? 'var(--c-' + id + ')' : 'var(--inchiostro-3)'; }
  function faccia(chi) { return el('span', { class: 'faccia', 'aria-hidden': 'true', text: nomeDi(chi).charAt(0).toUpperCase() }); }
  function pill(classe, etichetta, d) { return el('span', { class: 'pill ' + (classe || '') }, d ? icona(d) : null, etichetta); }

  /* ================= stato ================= */

  function leggi(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function scrivi(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* senza memoria locale si va avanti lo stesso */ } }

  var ui = { periodo: 30, social: 'tutti', misura: 'giorno' };
  var CFG = window.CONFIG;
  var chi = leggi('wilgo.chi');
  if (!NOMI[chi] || chi === 'claude') chi = null;
  var pronto = false;         // vero dopo l'avvio
  var reale = { canali: [], post: [], storico: [], soldi: [], cose: [], config: {}, paesi: {} };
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

    m.post = (d.post || []).filter(function (p) { return p && istante(p.quando); }).map(function (p) {
      var q = istante(p.quando), c = m.canaleId[p.canale];
      var link = typeof p.link === 'string' && /^https:\/\//.test(p.link) ? p.link : null;
      return {
        id: testo(p.id, 80), titolo: testo(p.titolo, 140) || 'Senza titolo', canale: c || null,
        social: c ? c.social : null, quando: q, giorno: chiaveDi(q),
        stato: p.stato === 'pubblicato' || p.stato === 'errore' ? p.stato : 'programmato', video: testo(p.video, 80) || null,
        viste: p.viste == null ? null : Math.max(0, numero(p.viste)), link: link,
        da: p.da === 'noteguide' ? 'noteguide' : null   // uscito da @noteguide_app in comune con Wilgo: il pubblico è quello di NoteGuide
      };
    }).sort(function (a, b) { return a.quando - b.quando; });
    var ora = Date.now();
    m.pubblicati = m.post.filter(function (p) { return p.stato === 'pubblicato'; });
    m.inProgramma = m.post.filter(function (p) { return p.stato === 'programmato' && p.quando.getTime() >= ora; });

    // paesi: Instagram li dice per profilo, mai per video. Ogni video prende quelli del profilo da cui è uscito;
    // la quota trovata vale poi per tutte le visualizzazioni che contano (dove il paese non si sa, si presume uguale).
    var profili = d.paesi && d.paesi.profili && typeof d.paesi.profili === 'object' ? d.paesi.profili : {};
    m.fonti = {};
    Object.keys(profili).forEach(function (id) {
      var x = profili[id] || {}, mix = x.settimana || x.mese, tot = mix ? numero(mix.tot) : 0, quote = null;
      if (tot > 0 && mix.paesi && typeof mix.paesi === 'object') {
        quote = {};
        Object.keys(mix.paesi).forEach(function (p) { if (/^[A-Z]{2}$/.test(p)) quote[p] = Math.max(0, numero(mix.paesi[p])) / tot; });
      }
      m.fonti[id] = { nome: testo(x.nome, 60), follower: x.follower == null ? null : numero(x.follower), quote: quote, mese: !x.settimana, letto: istante(x.letto) };
    });
    var pa = { misurate: 0, ignote: 0, perPaese: {}, perFonte: {}, letto: null, mese: false };
    m.pubblicati.forEach(function (p) {
      if (!p.viste || !p.canale || m.contano.indexOf(p.social) < 0) return;
      var id = p.da || p.canale.id, f = m.fonti[id];
      var r = pa.perFonte[id] || (pa.perFonte[id] = { id: id, canale: p.canale, viste: 0 });
      r.viste += p.viste;
      if (!f || !f.quote) { pa.ignote += p.viste; return; }
      pa.misurate += p.viste;
      if (f.letto && (!pa.letto || f.letto > pa.letto)) pa.letto = f.letto;
      if (f.mese) pa.mese = true;
      Object.keys(f.quote).forEach(function (k) { pa.perPaese[k] = (pa.perPaese[k] || 0) + p.viste * f.quote[k]; });
    });
    pa.quote = pa.misurate > 0 ? Object.keys(pa.perPaese).map(function (k) {
      return { paese: k, quota: pa.perPaese[k] / pa.misurate, conta: PAESI_CHE_CONTANO.indexOf(k) >= 0 };
    }).sort(function (a, b) { return b.quota - a.quota; }) : null;
    pa.quotaConta = pa.quote ? pa.quote.reduce(function (s, x) { return s + (x.conta ? x.quota : 0); }, 0) : null;
    pa.viste = pa.quote ? m.totContano * pa.quotaConta : null;
    pa.euro = pa.quote ? pa.viste * m.cpm / 1000 : null;
    m.paesi = pa;

    m.soldi = (d.soldi || []).filter(function (s) { return s && (s.tipo === 'entrata' || s.tipo === 'spesa'); }).map(function (s) {
      return {
        tipo: s.tipo, data: eChiave(s.data) ? s.data : null, dataTesto: testo(s.dataTesto, 40), cosa: testo(s.cosa, 160), importo: Math.abs(numero(s.importo)),
        chi: testo(s.chi, 30), scadenza: eChiave(s.scadenza) ? s.scadenza : null, nota: testo(s.nota, 300),
        anticipo: s.anticipo === true, rimborsabile: s.rimborsabile === true, rinnova: s.rinnova === true, emoji: testo(s.emoji, 8), voce: testo(s.voce, 40)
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
    else if (m.aggiornato) agg.textContent = 'Aggiornate il ' + fQuando.format(m.aggiornato);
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

  /* ================= segni: loghi dei social, spunta, orologio, faccine ================= */

  function logo(id, classe) {
    return el('span', { class: 'logo ' + id + (classe ? ' ' + classe : ''), role: 'img', 'aria-label': SOCIAL_ID[id].nome },
      sv('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, sv('path', { d: window.ICONE[id] })));
  }
  function loghi(ids) { return el('div', { class: 'loghi' }, ids.map(function (id) { return logo(id); })); }
  // Segni a tratto, come le icone di Instagram: spunta verde semplice e orologio nero.
  function spunta() { return sv('svg', { class: 'segno-tratto verde', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, sv('path', { d: 'M4.5 12.8l5 5L19.8 7' })); }
  function orologio() { return sv('svg', { class: 'segno-tratto', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, sv('circle', { cx: 12, cy: 12, r: 9 }), sv('path', { d: 'M12 6.8V12l3.4 2.1' })); }
  function sacchetto() {
    return sv('svg', { class: 'segno-tratto', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      sv('path', { d: 'M8.6 2.8h6.8l-1.9 3.6h-3zM10.5 6.4C6.6 8.7 3.6 12.6 3.6 16.4c0 3 2 4.8 5 4.8h6.8c3 0 5-1.8 5-4.8 0-3.8-3-7.7-6.9-10' }),
      sv('path', { class: 'fine', d: 'M14.6 11.9a3 3 0 1 0 0 4.6M8.6 13.4h4M8.6 15h4' }));
  }
  function faccina(e) { return el('span', { class: 'faccina', 'aria-hidden': 'true', text: e }); }
  var BANDIERE = { FR: '🇫🇷', US: '🇺🇸' };
  function paeseCon(p) { return [faccina(BANDIERE[p] || '🌍'), PAESI[p] || p]; }

  /* ================= numeri principali ================= */

  // Una tessera: l'etichetta, il numero, un segno di fianco e qualcosa sotto (loghi o poche parole).
  function tessera(o) {
    return el('div', { class: 'tessera' + (o.larga ? ' larga' : '') },
      el('span', { class: 'etichetta', text: o.nome }),
      el('span', { class: 'numero' }, el('span', { class: 'valore', text: o.valore }), o.segno || null),
      o.sotto ? (typeof o.sotto === 'string' ? el('span', { class: 'dett', text: o.sotto }) : o.sotto) : null);
  }
  // Quanti video diversi ci sono in una lista di uscite: lo stesso video su cinque social vale uno, e l'inglese e il suo francese pure.
  function videoDiversi(lista) {
    var di = {}, visti = {};
    window.App.video().forEach(function (v) { if (v.versioneDi) di[v.id] = v.versioneDi; });
    lista.forEach(function (p) { visti[p.video ? di[p.video] || p.video : p.id] = true; });
    return Object.keys(visti).length;
  }
  var TUTTI = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook'];
  function renderKpi(m) {
    var perSocial = TUTTI.map(function (id) { return { id: id, n: m.pubblicati.filter(function (p) { return p.social === id; }).length }; }).filter(function (x) { return x.n; });
    $('panoramica').replaceChildren(
      tessera({ nome: 'Visualizzazioni totali', valore: m.senzaNumeri ? '–' : grande(m.totale), larga: true, sotto: loghi(TUTTI) }),
      tessera({ nome: 'Visualizzazioni che contano', valore: m.senzaNumeri ? '–' : grande(m.totContano), sotto: loghi(m.contano.slice().sort()) }),
      tessera({ nome: 'Guadagno maturato', valore: m.senzaNumeri ? '–' : fEuro.format(m.maturato), segno: sacchetto(),
        sotto: m.paesi.euro != null && !m.senzaNumeri ? circaEuro(m.paesi.euro) + ' da ' + nomiCheContano() : null }),
      tessera({ nome: 'Video pubblicati', valore: fNum.format(videoDiversi(m.pubblicati)), segno: spunta() }),
      tessera({ nome: 'Video in programma', valore: fNum.format(videoDiversi(m.inProgramma)), segno: orologio() }),
      tessera({ nome: 'Pubblicazioni complessive', valore: fNum.format(m.pubblicati.length), larga: true,
        sotto: perSocial.length ? el('div', { class: 'loghi con-numeri' }, perSocial.map(function (x) { return el('span', null, logo(x.id), fNum.format(x.n)); })) : null })
    );
  }
  function nomiCheContano() { return PAESI_CHE_CONTANO.map(nomePaese).join(' e '); }
  function dovePost(p) { return p.canale ? SOCIAL_ID[p.social].nome + ' ' + (PAESI[p.canale.paese] || p.canale.paese) : 'Canale sconosciuto'; }

  /* ================= task ================= */

  function renderCose(m) {
    var bloccato = statoDb !== 'pronto';
    $('cose-nuova').querySelector('button').disabled = bloccato;
    $('cosa-testo').disabled = bloccato;
    $('cose-nota').hidden = !msgCose;
    $('cose-nota').textContent = msgCose;
    var inCorso = m.aperte.filter(function (c) { return c.inCorso; }), libere = m.aperte.filter(function (c) { return !c.inCorso; });
    $('cose-conta').replaceChildren(el('b', { text: String(m.aperte.length) }), ' task da fare');

    function riga(c) {
      var occupata = !!inScrittura[c.id] || bloccato, mia = c.inCorso && c.inCorso.chi === chi, sotto = [];
      if (c.inCorso) {
        sotto.push(el('span', { class: 'chi-fa' }, faccia(c.inCorso.chi), mia ? 'Lo stai facendo tu' : 'Lo sta facendo ' + nomeDi(c.inCorso.chi)));
        if (mia) sotto.push(el('button', { type: 'button', class: 'btn sottile', disabled: occupata, onclick: function () { azione(c.id, 'lascia'); } }, 'Lascia'));
      } else sotto.push(el('button', { type: 'button', class: 'btn piccolo', disabled: occupata, onclick: function () { azione(c.id, 'prendi'); } }, 'Lo faccio io'));
      return el('li', { class: 'cosa' + (mia ? ' mia' : '') },
        el('button', { type: 'button', class: 'spunta', disabled: occupata, 'aria-label': 'Segna come fatto: ' + c.testo, title: 'Segna come fatto', onclick: function () { azione(c.id, 'fatta'); } }, icona(I_SPUNTA)),
        el('span', { class: 'testo', text: c.testo }),
        el('span', { class: 'sotto-riga' }, sotto));
    }
    function parte(titolo, lista) { return lista.length ? [el('li', { class: 'cose-titolo' }, titolo), lista.map(riga)] : null; }
    var lista = $('cose-lista');
    lista.replaceChildren();
    if (m.aperte.length) metti(lista, [parte([faccina('🏃'), 'In corso'], inCorso), parte([faccina('📌'), 'Da fare'], libere)]);
    else metti(lista, el('li', { class: 'vuoto-msg' }, statoDb === 'attesa' ? 'Carico i task…' : [faccina('🎉'), 'Tutto fatto.']));

    $('cose-fatte').hidden = !m.fatte.length;
    $('fatte-conta').textContent = String(m.fatte.length);
    var fl = $('fatte-lista');
    fl.replaceChildren.apply(fl, m.fatte.map(function (c) {
      return el('li', { class: 'cosa' },
        el('span', { class: 'testo', text: c.testo }),
        el('span', { class: 'chi-quando', text: 'Fatto da ' + nomeDi(c.fatta.chi) + (c.fatta.quando ? ' · ' + fQuando.format(c.fatta.quando) : '') }),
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
        v.logo ? logo(v.logo) : null, v.nome);
    }));
  }
  function costruisciFiltri() {
    var f = $('filtri');
    f.replaceChildren(
      gruppo('Periodo', PERIODI, ui.periodo, function (v) { ui.periodo = v; render(); }),
      gruppo('Social', [{ id: 'tutti', nome: 'Tutti' }].concat(SOCIAL.map(function (s) { return { id: s.id, nome: s.nome, logo: s.id }; })), ui.social, function (v) { ui.social = v; render(); }),
      gruppo('Misura', [{ id: 'giorno', nome: 'Al giorno' }, { id: 'totale', nome: 'Totale' }], ui.misura, function (v) { ui.misura = v; render(); })
    );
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
    var cont = $('canali'), periodo = ui.periodo ? ui.periodo + ' giorni' : null;
    var gruppi = SOCIAL.filter(function (s) { return ui.social === 'tutti' || ui.social === s.id; }).map(function (s) {
      var canali = m.canali.filter(function (c) { return c.social === s.id; }), letti = canali.filter(function (c) { return m.letto[c.id]; });
      return { s: s, canali: canali, letti: letti, tot: m.totSocial(s.id), nel: canali.reduce(function (t, c) { return t + m.nelPeriodo(c.id); }, 0) };
    }).filter(function (g) { return g.canali.length; }).sort(function (a, b) { return b.tot - a.tot || a.s.pos - b.s.pos; });
    if (!gruppi.length) { cont.replaceChildren(statoVuoto('Nessun canale ancora.')); return; }
    var max = Math.max.apply(null, gruppi.map(function (g) { return g.tot; }).concat(1));
    cont.replaceChildren(
      el('div', { class: 'canali-testa' }, el('span', { text: 'Visualizzazioni' }), periodo ? el('span', { text: periodo }) : null, el('span', { text: 'Totale' })),
      el('ul', { class: 'canali' + (periodo ? '' : ' senza-periodo') }, gruppi.map(function (g) {
        return el('li', null,
          el('div', { class: 'can-riga can-social' }, el('span', { class: 'can-nome' }, logo(g.s.id), g.s.nome),
            periodo ? el('span', { class: 'num', text: g.letti.length ? grande(g.nel) : '–' }) : null, el('span', { class: 'num', text: g.letti.length ? grande(g.tot) : '–' })),
          el('div', { class: 'can-barra', 'aria-hidden': 'true' }, el('i', { style: 'width:' + (g.tot / max * 100).toFixed(1) + '%;background:' + coloreSocial(g.s.id) })),
          g.canali.map(function (c) {
            var letto = c.stato !== 'da-aprire' && m.letto[c.id];
            return el('div', { class: 'can-riga' }, el('span', { class: 'can-nome' }, paeseCon(c.paese), ' ', c.nome ? el('small', { text: c.nome }) : null, pillCanale(c)),
              periodo ? el('span', { class: 'num', text: letto ? grande(m.nelPeriodo(c.id)) : '–' }) : null, el('span', { class: 'num', text: letto ? grande(m.totCanale(c.id)) : '–' }));
          }));
      })));
  }

  /* ================= paesi ================= */

  // Da dove vengono i numeri: una riga per profilo, con quante visualizzazioni porta e se Instagram ne dice i paesi.
  function righeFonti(m) {
    var pa = m.paesi;
    return Object.keys(pa.perFonte).sort(function (a, b) { return pa.perFonte[b].viste - pa.perFonte[a].viste; }).map(function (id) {
      var r = pa.perFonte[id], f = m.fonti[id], c = r.canale, comune = id === 'noteguide', nome, sotto, stato;
      nome = comune ? (f && f.nome) || '@noteguide_app' : c.nome || dovePost({ canale: c, social: c.social });
      if (f && f.quote) { sotto = comune ? 'reel usciti in comune con Wilgo' : SOCIAL_ID[c.social].nome + ' ' + (PAESI[c.paese] || c.paese); stato = pill('bene', 'Paesi letti', I_SPUNTA); }
      else if (c.social === 'instagram') {
        sotto = 'Instagram ' + (PAESI[c.paese] || c.paese) + ' · paesi non ancora noti';
        stato = pill('avv', (f && f.follower != null ? fNum.format(f.follower) : '–') + ' follower su ' + SOGLIA_FOLLOWER);
      } else { sotto = SOCIAL_ID[c.social].nome + ' ' + (PAESI[c.paese] || c.paese); stato = pill('', SOCIAL_ID[c.social].nome + ' non dà i paesi'); }
      return el('li', null, logo(c.social, 'grande'),
        el('span', { class: 'mov-testo' }, el('b', { text: nome }), el('span', { text: sotto }), stato),
        el('span', { class: 'mov-soldi', text: grande(r.viste) }));
    });
  }
  function renderPaesi(m) {
    var pa = m.paesi, cont = $('paesi'), chip = $('paesi-quota'), fonti = righeFonti(m);
    var elenco = fonti.length ? [el('h4', { class: 'paesi-titolo', text: 'Da dove vengono i numeri' }), el('ul', { class: 'movimenti' }, fonti)] : null;
    if (!pa.quote) {
      chip.hidden = true;
      cont.replaceChildren(el('div', { class: 'paesi' }, el('div', { class: 'paesi-colonna' },
        statoVuoto(statoDb === 'attesa' ? 'Carico i paesi…'
          : 'Instagram non ha ancora detto da quali paesi arriva il pubblico: lo dice solo per i profili sopra i ' + SOGLIA_FOLLOWER + ' follower.'), elenco)));
      return;
    }
    chip.hidden = false;
    chip.textContent = '≈ ' + fPercTonda.format(pa.quotaConta);
    // i primi sei paesi, più quelli che contano se non ci sono già; tutto il resto è «Altri paesi»
    var scelti = pa.quote.filter(function (x, i) { return i < 6 || x.conta; });
    PAESI_CHE_CONTANO.forEach(function (p) {
      if (!scelti.some(function (x) { return x.paese === p; })) scelti.push({ paese: p, quota: 0, conta: true });
    });
    var resto = Math.max(0, 1 - scelti.reduce(function (s, x) { return s + x.quota; }, 0)), max = Math.max(scelti[0].quota, 0.0001);
    var righe = scelti.map(function (x) {
      return el('li', { class: x.conta ? 'paese-conta' : null },
        el('span', { class: 'paesi-nome' }, faccina(bandiera(x.paese)), nomePaese(x.paese), x.conta ? pill('persona', 'conta') : null),
        el('span', { class: 'paesi-val', text: fPerc.format(x.quota) }),
        el('span', { class: 'paesi-barra', 'aria-hidden': 'true' }, el('i', { style: 'width:' + (x.quota / max * 100).toFixed(1) + '%' })));
    });
    if (resto > 0.0005) {
      righe.push(el('li', null, el('span', { class: 'paesi-nome' }, faccina('🌍'), 'Altri paesi'), el('span', { class: 'paesi-val', text: fPerc.format(resto) })));
    }
    var tutte = pa.misurate + pa.ignote, nomi = nomiCheContano();
    cont.replaceChildren(el('div', { class: 'paesi' },
      el('div', { class: 'paesi-colonna' },
        el('p', { class: 'paesi-capo' }, el('b', { text: '≈ ' + fPercTonda.format(pa.quotaConta) }),
          el('span', { text: 'delle visualizzazioni arriva da ' + nomi + ', i paesi che Wilgo paga.' })),
        el('div', { class: 'kpi' },
          tessera({ nome: 'Da ' + nomi, valore: '≈ ' + grande(circa(pa.viste)), sotto: 'su ' + grande(m.totContano) + ' che contano' }),
          tessera({ nome: 'Guadagno per paese', valore: circaEuro(pa.euro), sotto: 'invece di ' + fEuro.format(m.maturato) })),
        el('h4', { class: 'paesi-titolo', text: 'Paesi del pubblico · ' + (pa.mese ? 'questo mese' : 'ultimi 7 giorni') }),
        el('ul', { class: 'paesi-lista' }, righe)),
      el('div', { class: 'paesi-colonna' },
        elenco,
        el('p', { class: 'nota' }, 'È una stima. Instagram dice da quali paesi sono le persone raggiunte da un profilo, non le visualizzazioni di ogni video, e solo sopra i '
          + SOGLIA_FOLLOWER + ' follower. Misurato su ' + grande(pa.misurate) + ' visualizzazioni di ' + grande(tutte)
          + (pa.ignote ? ': per le altre vale la stessa quota.' : '.') + (pa.letto ? ' Paesi letti il ' + fQuando.format(pa.letto) + '.' : '')))));
  }

  /* ================= video più visti ================= */

  function videoFiltrati(m) {
    var daGiorno = ui.periodo && m.giorni.length ? m.giorni[m.da] : (ui.periodo ? piuGiorni(m.oggi, -ui.periodo + 1) : null);
    return m.pubblicati.filter(function (p) {
      return p.viste > 0 && (ui.social === 'tutti' || p.social === ui.social) && (!daGiorno || p.giorno >= daGiorno);
    }).sort(function (a, b) { return b.viste - a.viste; });
  }
  function renderTop(m) {
    var lista = videoFiltrati(m), c = $('top');
    $('top-titolo').textContent = 'Video più visti' + (ui.social === 'tutti' ? '' : ' su ' + SOCIAL_ID[ui.social].nome);
    if (!lista.length) { c.replaceChildren(el('li', { class: 'vuoto-msg' }, 'Nessun video con visualizzazioni in questo periodo.')); return; }
    c.replaceChildren.apply(c, lista.slice(0, 8).map(function (p, i) {
      var v = p.video && window.App.video().filter(function (x) { return x.id === p.video; })[0], img = null;
      if (v) { img = el('img', { alt: '' }); window.App.copertina(img, v); }
      return el('li', null,
        el('span', { class: 'pos' }, i < 3 ? faccina(['🥇', '🥈', '🥉'][i]) : String(i + 1)),
        el('span', { class: 'top-foto' }, img, p.social ? logo(p.social) : null),
        el('span', { class: 'top-testo' }, el('b', { text: v ? window.App.nome(v) : p.titolo }),
          el('span', { text: dovePost(p) + ' · ' + fGiorno.format(dataDi(p.giorno)) }),
          p.link ? el('a', { href: p.link, target: '_blank', rel: 'noopener noreferrer', text: 'Apri' }) : null),
        el('span', { class: 'viste' }, el('b', { text: grande(p.viste) }), el('span', { text: 'visualizzazioni' })));
    }));
  }

  /* ================= cassa ================= */

  function fraGiorni(m, k) {
    var n = Math.round((dataDi(k) - dataDi(m.oggi)) / 86400000);
    return n < 0 ? 'scaduto' : n === 0 ? 'oggi' : n === 1 ? 'domani' : 'tra ' + n + ' giorni';
  }
  function renderSoldi(m) {
    var resto = m.incassato - m.speso, quota = m.incassato > 0 ? Math.max(0, Math.min(100, resto / m.incassato * 100)) : 0;
    var spese = m.soldi.filter(function (s) { return s.tipo === 'spesa'; }), rinnovi = spese.filter(function (s) { return s.rinnova; });
    var alMese = rinnovi.reduce(function (t, s) { return t + s.importo; }, 0);

    $('cassa-capo').replaceChildren(
      el('span', { class: 'etichetta' }, 'In cassa'),
      el('span', { class: 'numero' }, el('span', { class: 'valore', text: fEuro.format(resto) }), faccina('💶')),
      el('div', { class: 'cassa-barra', role: 'img', 'aria-label': 'Resta il ' + Math.round(quota) + '% di quanto incassato' }, el('i', { style: 'width:' + quota.toFixed(1) + '%' })),
      el('div', { class: 'cassa-due' },
        el('span', null, faccina('📥'), el('span', null, 'Incassato', el('b', { class: 'entra', text: fEuro.format(m.incassato) }))),
        el('span', null, faccina('📤'), el('span', null, 'Speso', el('b', { text: fEuro.format(m.speso) })))));

    $('soldi-numeri').replaceChildren(
      tessera({ nome: 'Guadagno maturato', valore: m.senzaNumeri ? '–' : fEuro.format(m.maturato), segno: faccina('💰'), sotto: loghi(m.contano.slice().sort()) }),
      tessera({ nome: 'Ancora da incassare', valore: m.senzaNumeri ? '–' : fEuro.format(m.daIncassare), segno: faccina('⏳'), sotto: 'tolto l\'anticipo' }),
      tessera({ nome: 'Da fatturare a Wilgo', valore: fEuro.format(m.rimborsabile), segno: faccina('🧾'), sotto: 'spese da farsi ridare' }),
      tessera({ nome: 'Abbonamenti al mese', valore: fEuro.format(alMese), segno: faccina('🔁'), sotto: rinnovi.length + ' rinnovi automatici' }));

    var scadenze = spese.filter(function (s) { return s.scadenza && s.scadenza >= m.oggi; }).sort(function (a, b) { return a.scadenza < b.scadenza ? -1 : a.scadenza > b.scadenza ? 1 : b.importo - a.importo; });
    var sc = $('cassa-scadenze');
    sc.replaceChildren.apply(sc, scadenze.length ? scadenze.map(function (s) {
      return el('li', null, el('span', { class: 'foglietto', 'aria-hidden': 'true' }, el('b', { text: String(+s.scadenza.slice(8)) }), fMeseCorto.format(dataDi(s.scadenza))),
        el('span', { class: 'mov-testo' }, el('b', { text: s.cosa }), el('span', { text: (s.rinnova ? 'Si rinnova da solo' : 'Scade, non si rinnova') + ' · ' + fraGiorni(m, s.scadenza) })),
        el('span', { class: 'mov-soldi', text: s.rinnova ? '−' + fEuro.format(s.importo) : '' }));
    }) : [el('li', { class: 'vuoto-msg' }, 'Nessuna scadenza in arrivo.')]);

    var voci = {}, ordine = [];
    spese.forEach(function (s) { var k = s.voce || s.cosa; if (!voci[k]) { voci[k] = { nome: k, emoji: s.emoji, tot: 0 }; ordine.push(voci[k]); } voci[k].tot += s.importo; });
    ordine.sort(function (a, b) { return b.tot - a.tot; });
    var vo = $('cassa-voci');
    vo.replaceChildren.apply(vo, ordine.map(function (x) {
      return el('li', null, faccina(x.emoji || '💸'), el('span', { class: 'voce-corpo' }, el('span', { class: 'voce-riga' }, el('b', { text: x.nome }), el('span', { text: fEuro.format(x.tot) })),
        el('span', { class: 'can-barra', 'aria-hidden': 'true' }, el('i', { style: 'width:' + (x.tot / ordine[0].tot * 100).toFixed(1) + '%' }))));
    }));

    $('mov-conta').textContent = String(m.soldi.length);
    var mo = $('soldi-movimenti');
    mo.replaceChildren.apply(mo, m.soldi.length ? m.soldi.map(function (s) {
      var entra = s.tipo === 'entrata', quando = s.data ? fGiornoAnno.format(dataDi(s.data)) : s.dataTesto;
      return el('li', null, el('span', { class: 'tondo-emoji' + (entra ? ' entra' : '') }, faccina(s.emoji || (entra ? '📥' : '💸'))),
        el('span', { class: 'mov-testo' }, el('b', { text: s.cosa }), el('span', { text: [quando, (entra ? 'ricevuto da ' : 'pagato da ') + s.chi].filter(Boolean).join(' · ') }),
          s.nota ? el('span', { text: s.nota }) : null, s.rimborsabile ? pill('avv', '🧾 In fattura a Wilgo') : null),
        el('span', { class: 'mov-soldi' + (entra ? ' entra' : ''), text: (entra ? '+' : '−') + fEuro.format(s.importo) }));
    }) : [el('li', { class: 'vuoto-msg' }, 'Nessun movimento ancora.')]);

    var pr = $('cassa-previsto'), contano = m.canali.filter(function (c) { return m.contano.indexOf(c.social) >= 0 && c.stato !== 'da-aprire'; });
    pr.replaceChildren.apply(pr, contano.map(function (c) {
      var v = m.totCanale(c.id), letto = m.letto[c.id];
      return el('li', null, logo(c.social, 'grande'), el('span', { class: 'mov-testo' }, el('b', null, SOCIAL_ID[c.social].nome + ' ', PAESI[c.paese] || c.paese), el('span', { text: letto ? grande(v) + ' visualizzazioni' : 'non ancora lette' })),
        el('span', { class: 'mov-soldi entra', text: letto ? '+' + fEuro.format(v * m.cpm / 1000) : '–' }));
    }).concat([el('li', { class: 'totale' }, el('span', { class: 'mov-testo' }, el('b', { text: 'Maturato in tutto' }), el('span', { text: fEuro.format(m.cpm) + ' ogni 1.000 visualizzazioni' })), el('span', { class: 'mov-soldi', text: m.senzaNumeri ? '–' : fEuro.format(m.maturato) })),
      m.paesi.euro != null && !m.senzaNumeri ? el('li', null, el('span', { class: 'mov-testo' }, el('b', { text: 'Stima per paese' }),
        el('span', { text: 'circa il ' + fPercTonda.format(m.paesi.quotaConta) + ' arriva da ' + nomiCheContano() })), el('span', { class: 'mov-soldi', text: circaEuro(m.paesi.euro) })) : null]));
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
    $('piede').textContent = 'Gli orari sono in ora italiana. Le visualizzazioni si aggiornano ogni ora, quelle di TikTok una volta al giorno, i paesi ogni 6 ore.';
  }
  function impostaChi(id) {
    chi = id; scrivi('wilgo.chi', id); window.App.sono(id);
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
    renderCose(m);
    aggiornaFiltri();
    renderGrafico(m);
    renderCanali(m);
    renderPaesi(m);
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
    reale.paesi = o.config && o.config.paesi && typeof o.config.paesi === 'object' ? o.config.paesi : {};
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
    reale = { canali: [], post: [], storico: [], soldi: [], cose: [], config: {}, paesi: {} };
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

  function avvia() {
    costruisciFiltri();
    var campo = $('cosa-testo');

    $('cose-nuova').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = campo.value.trim();
      if (t) aggiungiCosa(t.slice(0, 200));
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
  var NOMI_VISTE = { analitiche: 'Analitiche', task: 'Task', cassa: 'Cassa', impostazioni: 'Impostazioni' };
  // Mostra una sola sezione alla volta.
  function mostra(vista) {
    $('cruscotto-titolo').textContent = NOMI_VISTE[vista];
    $('aggiornata').hidden = vista === 'task' || vista === 'impostazioni';
    $('piede').hidden = vista !== 'analitiche';
    Array.prototype.forEach.call(document.querySelectorAll('#cruscotto [data-vista]'), function (n) { n.hidden = n.getAttribute('data-vista') !== vista; });
    $('btn-imp').setAttribute('aria-pressed', vista === 'impostazioni' ? 'true' : 'false');
    render();
  }
  window.Cruscotto = { entra: entra, mostra: mostra, esci: chiudi, chi: function (id) { if (chi !== id) { chi = id; render(); } } };

  avvia();
})();
