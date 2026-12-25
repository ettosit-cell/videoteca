/* Video Wilgo: griglia dei video per stato, a tutto schermo con un tocco. Le altre parti (obiettivi.js, cruscotto.js) si vedono solo
   con l'accesso pieno. Le sezioni mostrano gli inglesi.
   Un video sta in «Da decidere» finché chi ha l'accesso pieno non tocca «Da pubblicare»: è il sì, e il PC gli dà il primo posto libero su Instagram.
   Chi ha l'accesso pieno può togliere un video che non piace: va nella sezione «Tolti», da dove si rimette.
   Un video scaricato resta nella memoria del telefono (IndexedDB) finché esiste: parte subito, anche senza rete. */
(() => {
  'use strict';
  const CFG = window.CONFIG, $ = id => document.getElementById(id);
  const APP = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', snapchat: 'Snapchat', facebook: 'Facebook' };
  const SEZIONI = [
    ['pronto', 'Da pubblicare', v => inVista(v) && v.stato === 'pronto', 'Niente da pubblicare. Scegli i video in «Da decidere».'],
    ['pubblicato', 'Pubblicati', v => inVista(v) && v.stato === 'pubblicato', 'Nessun video in inglese è ancora uscito.'],
    ['decidere', 'Da decidere', v => inVista(v) && v.stato === 'decidere', 'Niente da decidere.'],   // i francesi si aprono dalla spunta «FR ✓» del loro inglese
    ['tolto', 'Tolti', v => !!v.tolto, 'Nessun video tolto.']];                                        // si vede solo con l'accesso pieno e se ce n'è almeno uno
  // Nelle tre sezioni: gli inglesi non tolti, e un francese solo se il suo inglese non c'è o è stato tolto (altrimenti non si aprirebbe più da nessuna parte).
  const inVista = v => !v.tolto && (v.lingua === 'en' || !video.some(x => x.id === v.versioneDi && !x.tolto));
  const leggi = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const scrivi = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* si va avanti senza */ } };
  const nodo = (tag, classe, testo) => { const n = document.createElement(tag); if (classe) n.className = classe; if (testo != null) n.textContent = testo; return n; };
  const bottone = (classe, testo, fa) => { const b = nodo('button', classe, testo); b.type = 'button'; b.onclick = fa; return b; };
  function disegno(d) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p);
    return s;
  }
  const giorno = (q, ora) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', ...(ora ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(new Date(q));

  let chiave = leggi('wilgo.chiave'), video = [], sezione = leggi('videoteca.sezione'), salvati = new Set();
  if (!SEZIONI.some(s => s[0] === sezione)) sezione = 'decidere';

  /* ---- memoria del telefono ---- */
  const base = new Promise((ok, no) => {
    const r = indexedDB.open('videoteca', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('file');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const memoria = (modo, f) => base.then(d => new Promise((ok, no) => {
    const t = d.transaction('file', modo), q = f(t.objectStore('file'));
    t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error('memoria'));
  }));
  const prendi = n => memoria('readonly', s => s.get(n));

  /* ---- rete ---- */
  async function chiama(nome, corpo) {
    const r = await fetch(`${CFG.url}/rest/v1/rpc/${nome}`, { method: 'POST', cache: 'no-store', headers: { apikey: CFG.chiavePubblica, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    if (!r.ok) throw Object.assign(new Error('risposta ' + r.status), { status: r.status });
    return r.json();
  }
  const inCorso = new Map();   // nome del file → { p: promessa, av: quanto è sceso, da 0 a 1 }
  function scarica(nome, byte) {
    if (inCorso.has(nome)) return inCorso.get(nome).p;
    const x = { av: 0 };
    inCorso.set(nome, x);
    x.p = (async () => {
      const r = await fetch(`${CFG.url}/storage/v1/object/authenticated/videoteca/${nome}`, { cache: 'no-store', headers: { apikey: CFG.chiavePubblica, 'x-dispositivo': chiave } });
      if (!r.ok) throw Object.assign(new Error('risposta ' + r.status), { status: r.status });
      const l = r.body.getReader(), pezzi = [];
      let n = 0;
      for (;;) {
        const { done, value } = await l.read();
        if (done) break;
        pezzi.push(value); n += value.length;
        if (byte) { x.av = n / byte; segna(nome); }
      }
      if (byte && n !== byte) throw new Error('scaricato a metà');
      const b = new Blob(pezzi, { type: nome.endsWith('mp4') ? 'video/mp4' : 'image/jpeg' });
      try { await memoria('readwrite', s => s.put(b, nome)); salvati.add(nome); }
      catch { avvisa('La memoria è piena: questo video non resta salvato.'); }
      return b;
    })().finally(() => { inCorso.delete(nome); segna(nome); pillola(); });
    segna(nome);
    return x.p;
  }
  const file = async (nome, byte) => (salvati.has(nome) && await prendi(nome)) || scarica(nome, byte);
  // Aggiorna i cerchi di avanzamento di chi sta scendendo, nella griglia e a tutto schermo.
  function segna(nome) {
    const x = inCorso.get(nome);
    document.querySelectorAll(`[data-file="${nome}"]`).forEach(n => {
      n.classList.toggle('scende', !!x); n.classList.toggle('salvato', salvati.has(nome)); n.style.setProperty('--av', x ? x.av : 0);
    });
  }

  let tAvviso;
  function avvisa(t) { $('avviso').textContent = t; $('avviso').hidden = false; clearTimeout(tAvviso); tAvviso = setTimeout(() => { $('avviso').hidden = true; }, 4500); }

  /* ---- voti: da 1 a 5 stelle, salvati qui e nel database; senza rete partono dopo. Ognuno vede anche quelli degli altri due ---- */
  const PERSONE = { etto: 'Etto', matteo: 'Matteo', squatto: 'Squatto' };
  const STELLA = 'M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z';
  const daJson = k => { try { const o = JSON.parse(leggi(k)); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
  let voti = daJson('videoteca.voti'), daMandare = daJson('videoteca.voti-da-mandare'), altri = daJson('videoteca.voti-altri'), io = leggi('wilgo.chi');
  function vota(id, n) {
    if (n) voti[id] = n; else delete voti[id];
    daMandare[id] = n;
    scrivi('videoteca.voti', JSON.stringify(voti)); scrivi('videoteca.voti-da-mandare', JSON.stringify(daMandare));
    daRidisegnare = true; mandaVoti();
  }
  let mando = false;
  async function mandaVoti() {
    if (mando) return;
    mando = true;
    try {
      for (let id; (id = Object.keys(daMandare)[0]);) {
        const n = daMandare[id];
        await chiama('videoteca_vota', { p_chiave: chiave, p_video: id, p_stelle: n });
        if (daMandare[id] === n) delete daMandare[id];      // se nel frattempo è cambiato, si rimanda
        scrivi('videoteca.voti-da-mandare', JSON.stringify(daMandare));
      }
    } catch { /* senza rete: al prossimo aggiornamento */ }
    mando = false;
  }
  async function leggiVoti() {
    await mandaVoti();
    const g = await chiama('videoteca_giudizi', { p_chiave: chiave }), v = { ...g.miei };
    altri = g.altri || {}; scrivi('videoteca.voti-altri', JSON.stringify(altri));
    if (g.io) { io = g.io; scrivi('wilgo.chi', io); window.Cruscotto.chi(io); } else chiediChi();
    quadri.forEach(x => x.giudizi());
    for (const [id, n] of Object.entries(daMandare)) if (n) v[id] = n; else delete v[id];
    if (JSON.stringify(v) === JSON.stringify(voti)) return;
    voti = v; scrivi('videoteca.voti', JSON.stringify(voti));
    if (feed.hidden) disegna(); else daRidisegnare = true;
  }
  async function sono(chi) {
    io = chi; scrivi('wilgo.chi', chi);
    try { await chiama('videoteca_sono', { p_chiave: chiave, p_persona: chi }); await leggiVoti(); } catch { scrivi('videoteca.chi-chiesto', null); }
  }
  // La prima volta su un telefono nuovo: senza sapere chi sei, gli altri non vedrebbero i tuoi voti col tuo nome.
  function chiediChi() {
    if (!feed.hidden || !$('foglio').hidden || Date.now() - leggi('videoteca.chi-chiesto') < 86400000) return;   // se lo chiudi, richiede domani
    scrivi('videoteca.chi-chiesto', Date.now());
    const d = nodo('div', 'chi-sei');
    d.append(...Object.entries(PERSONE).map(([id, nome]) => bottone('', nome, () => { window.Obiettivi.chiudi(); window.Cruscotto.chi(id); sono(id); })));
    window.Obiettivi.foglio('Chi sei?', nodo('p', 'pr-nota', 'Così gli altri vedono i tuoi voti col tuo nome, e tu i loro.'), d);
  }
  // Sotto le tue stelle, i voti degli altri due.
  function altriVoti(v) {
    const r = nodo('div', 'altri-voti'), riempi = () => r.replaceChildren(...Object.keys(PERSONE).filter(p => p !== io).map(p => {
      const s = nodo('span'), n = (altri[p] || {})[v.id];
      s.append(nodo('b', '', PERSONE[p]));
      if (n) { const w = nodo('i'); for (let k = 1; k <= 5; k++) { const d = disegno(STELLA); if (k <= n) d.setAttribute('class', 'piena'); w.append(d); } s.append(w); s.setAttribute('aria-label', `${PERSONE[p]}: ${n} su 5`); }
      else s.append(nodo('em', '', 'non ha votato'));
      return s;
    }));
    riempi();
    return [r, riempi];
  }
  function stelle(v) {
    const r = nodo('div', 'stelle');
    r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Il tuo voto');
    const segnaVoto = () => [...r.children].forEach((b, i) => { b.classList.toggle('piena', i < (voti[v.id] || 0)); b.setAttribute('aria-pressed', i + 1 === voti[v.id]); });
    for (let n = 1; n <= 5; n++) {
      const b = bottone('', null, () => { vota(v.id, voti[v.id] === n ? 0 : n); segnaVoto(); });   // toccare lo stesso voto lo toglie
      b.setAttribute('aria-label', n === 1 ? '1 stella' : n + ' stelle'); b.append(disegno(STELLA)); r.append(b);
    }
    segnaVoto();
    return r;
  }

  /* ---- griglia ---- */
  const programmato = v => v.app.filter(a => a.stato === 'programmato' && a.quando).map(a => a.quando).sort()[0];
  // Etto, 24/12: in ogni sezione in alto gli ultimi aggiunti all'app; quelli aggiunti insieme restano nell'ordine del catalogo.
  const recenti = (a, b) => (b.aggiunto || '').localeCompare(a.aggiunto || '') || a.ordine - b.ordine;
  const lista = id => video.filter(SEZIONI.find(s => s[0] === id)[2]).sort(recenti);
  // L'altra lingua dello stesso video: per un inglese il francese, per un francese l'inglese. Un gemello tolto vale come se non ci fosse.
  const gemelloAnche = v => v.lingua === 'en' ? video.find(x => x.versioneDi === v.id) : video.find(x => x.id === v.versioneDi);
  const gemello = v => { const g = gemelloAnche(v); return g && !g.tolto ? g : undefined; };
  function segno(a) { const s = nodo('span', `segno ${a.nome} ${a.stato}`); s.append(disegno(window.ICONE[a.nome])); return s; }
  const copertine = new Map();
  async function copertina(img, v) {
    try {
      if (!copertine.has(v.copertina)) copertine.set(v.copertina, file(v.copertina).then(b => URL.createObjectURL(b)));
      img.src = await copertine.get(v.copertina); img.classList.add('c');
    } catch { copertine.delete(v.copertina); }
  }
  function disegna() {
    const conTolti = pieno && video.some(v => v.tolto);
    if (sezione === 'tolto' && !conTolti) sezione = 'decidere';
    $('sezioni').replaceChildren(...SEZIONI.filter(x => x[0] !== 'tolto' || conTolti).map(([id, nome]) => {
      const b = bottone('', null, () => { sezione = id; scrivi('videoteca.sezione', id); disegna(); scrollTo(0, 0); });
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === sezione);
      b.append(nodo('b', '', lista(id).length), nome);
      return b;
    }));
    const l = lista(sezione);
    $('griglia').replaceChildren(...l.map((v, i) => {
      const t = bottone('tessera', null, () => apri(l, i)), img = nodo('img'), q = programmato(v), fr = v.lingua === 'en' && gemello(v);
      t.dataset.file = v.video; img.alt = '';
      t.setAttribute('aria-label', `${v.titolo}. ${v.lingua === 'fr' ? 'In francese. ' : fr ? 'C\'è anche in francese. ' : ''}` + v.app.map(a => `${APP[a.nome]}: ${a.stato === 'uscito' ? 'uscito' : a.stato === 'programmato' ? 'in programma' : 'da pubblicare'}`).join(', '));
      const giu = nodo('span', 'giu'), s = nodo('span', 'segni'), cima = nodo('span', 'cima');
      giu.append(disegno('M12 5v13M6 12l6 6 6-6')); s.append(...v.app.map(segno));
      if (fr) cima.append(nodo('span', 'fr', 'FR ✓'));
      if (v.lingua === 'fr') cima.append(nodo('span', 'fr', 'FR'));
      if (q) cima.append(nodo('span', '', giorno(q, true)));
      t.append(img, cima, s, giu);
      if (voti[v.id]) {
        const w = nodo('span', 'voto');
        for (let n = 1; n <= 5; n++) { const d = disegno(STELLA); if (n <= voti[v.id]) d.setAttribute('class', 'piena'); w.append(d); }
        t.append(w); t.setAttribute('aria-label', `${t.getAttribute('aria-label')}. Il tuo voto: ${voti[v.id]} su 5`);
      }
      if (salvati.has(v.video)) t.classList.add('salvato');
      copertina(img, v);
      return t;
    }));
    $('votati').textContent = l.length ? `Votati ${l.filter(v => voti[v.id]).length} di ${l.length}` : '';
    $('vuoto').hidden = l.length > 0;
    $('vuoto').textContent = video.length ? SEZIONI.find(s => s[0] === sezione)[3] : 'Carico i video…';
    pillola();
  }

  /* ---- scarica tutti ---- */
  let giro = null;   // { fatti, tot, ferma }
  function pillola() {
    const p = $('tutti-giu'), m = video.filter(v => !v.tolto && !salvati.has(v.video)), fatto = !giro && !m.length;
    p.hidden = !video.length; p.classList.toggle('fatto', fatto); p.disabled = fatto;
    p.textContent = giro ? `${giro.fatti} di ${giro.tot} · Ferma` : fatto ? '✓ Salvati' : `Scarica · ${Math.ceil(m.reduce((s, v) => s + v.byte, 0) / 1048576)} MB`;
  }
  async function scaricaTutti() {
    if (giro) { giro.ferma = true; return; }
    const coda = [...new Set(lista(sezione).concat(video.filter(v => !v.tolto)))].filter(v => !salvati.has(v.video));
    const g = giro = { fatti: 0, tot: coda.length, ferma: false };
    let errori = 0, luce = null;
    navigator.storage?.persist?.();
    try { luce = await navigator.wakeLock?.request('screen'); } catch { /* lo schermo può spegnersi */ }
    pillola();
    const uno = async () => {
      while (coda.length && !g.ferma) {
        const v = coda.shift();
        try { await scarica(v.video, v.byte); g.fatti++; } catch { errori++; if (!navigator.onLine) g.ferma = true; }
        pillola();
      }
    };
    await Promise.all([uno(), uno()]);
    giro = null; luce?.release?.(); pillola();
    if (errori) avvisa('Qualche video non è sceso. Riprova quando la rete va meglio.');
  }
  $('tutti-giu').onclick = scaricaTutti;

  /* ---- a tutto schermo ---- */
  const lettore = nodo('video'), feed = $('feed'), colore = document.querySelector('meta[name="theme-color"]');
  lettore.playsInline = true; lettore.loop = true; lettore.preload = 'auto';
  let quadri = [], attivo = -1, indirizzo = null, turno = 0, guarda = null, daRidisegnare = false;
  function gruppo(nome, l) {
    const d = nodo('div', 'dove');
    d.append(nodo('span', '', nome), ...l.map(a => {
      const n = nodo(a.link ? 'a' : 'em');
      if (a.link) { n.href = a.link; n.target = '_blank'; n.rel = 'noopener noreferrer'; }
      n.setAttribute('aria-label', APP[a.nome] + (a.quando ? ', ' + giorno(a.quando) : ''));
      n.append(segno(a));
      if (a.quando) n.append(giorno(a.quando, a.stato === 'programmato'));
      return n;
    }));
    return d;
  }
  function quadro(v) {
    const q = nodo('section', 'quadro'), s = nodo('div', 'schermo'), img = nodo('img'), sotto = nodo('div', 'sotto'), riga = nodo('div', 'titolo');
    // Sul telefono (Matteo, 23/12) sotto il video resta solo il titolo con «Mostra altro»: il resto (voti, programma, nota, social) si apre da lì.
    const resto = nodo('div', 'resto'), rigaVoto = nodo('div', 'riga-voto'), comandi = nodo('div', 'comandi');
    const barra = nodo('input', 'barra'), pausa = bottone('pausa', null, () => parti()), g = gemello(v), h = nodo('h2');
    const altro = bottone('altro', null, () => dettagli(!feed.classList.contains('aperto'))), tastoPausa = bottone('tasto-pausa', null, () => { if (quadri[attivo]?.q === q && lettore.getAttribute('src')) pausaOParti(); });
    q.dataset.file = v.video; img.alt = '';
    pausa.append(disegno('M6 3.5v17l15-8.5z')); pausa.setAttribute('aria-label', 'Riprendi il video');
    s.append(img, nodo('span', 'attesa'), pausa);
    altro.append(nodo('span', 'piu', 'Mostra altro'), nodo('span', 'meno', 'Mostra meno')); altro.setAttribute('aria-expanded', feed.classList.contains('aperto'));
    h.append(v.titolo); riga.append(h, altro);
    rigaVoto.append(stelle(v));
    if (g) rigaVoto.append(bottone('gemello', v.lingua === 'en' ? 'FR ✓ Guarda' : 'Guarda in inglese', () => apri([g], 0)));
    else rigaVoto.append(nodo('span', 'manca', (v.lingua === 'en' ? 'Francese: ' : 'Inglese: ') + (gemelloAnche(v) ? 'tolto' : 'non c\'è')));
    const [suoi, giudizi] = altriVoti(v);
    resto.append(rigaVoto, suoi, window.Commenti.bottone(v));
    if (pieno && !v.tolto) resto.append(window.Obiettivi.bottone(v));
    if (v.tolto) resto.append(nodo('p', 'nota', `Tolto dall'app${PERSONE[v.tolto.da] ? ' da ' + PERSONE[v.tolto.da] : ''}${v.tolto.quando ? ' il ' + giorno(v.tolto.quando) : ''}. Non si può programmare.`));
    if (v.nota) resto.append(nodo('p', 'nota', v.nota));
    const dove = nodo('div');
    const doveSta = x => {
      const fuori = x.app.filter(a => a.stato === 'uscito'), dentro = x.app.filter(a => a.stato !== 'uscito');
      dove.replaceChildren(...[fuori.length && gruppo('Uscito su', fuori), dentro.length && gruppo(x.stato === 'decidere' ? 'Andrebbe su' : 'Da pubblicare su', dentro)].filter(Boolean));
    };
    doveSta(v); resto.append(dove);
    if (pieno) resto.append(v.tolto ? bottone('togli', 'Rimetti nell\'app', e => { e.currentTarget.disabled = true; togli([v], false); }) : bottone('togli', 'Togli dall\'app', () => chiediTogli(v)));
    barra.type = 'range'; barra.min = 0; barra.max = 1000; barra.value = 0; barra.setAttribute('aria-label', 'Punto del video');
    barra.oninput = () => { if (lettore.duration) lettore.currentTime = barra.value / 1000 * lettore.duration; barra.style.setProperty('--p', barra.value / 10 + '%'); };
    tastoPausa.append(disegno('M7 4h3.5v16H7zM13.5 4H17v16h-3.5z'), disegno('M6 3.5v17l15-8.5z')); tastoPausa.setAttribute('aria-label', 'Ferma o riprendi il video');
    comandi.append(tastoPausa, barra); sotto.append(riga, ...tastoScelta(v), resto, comandi); q.append(s, sotto);
    // Telefono: un tocco sul video toglie o rimette tutto quello che gli sta sopra; si ferma col tastino accanto alla barra.
    // Schermi larghi: i dati stanno di fianco e non coprono niente, quindi il clic sul video lo ferma come prima.
    q.onclick = e => {
      if (quadri[attivo]?.q !== q || e.target.closest('.sotto, .pausa')) return;
      if (!LARGO.matches) feed.classList.toggle('pulito');
      else if (e.target.closest('.schermo') && lettore.getAttribute('src')) pausaOParti();
    };
    return { q, img, barra, v, doveSta, giudizi };
  }
  /* ---- «Da pubblicare» (Etto, 25/12): sposta di sezione il video che si sta guardando, insieme al suo francese se c'è, e passa al dopo.
     Sta sempre in vista, anche coi dettagli chiusi: così si scorrono tutti e si sceglie senza aprire niente. ---- */
  const insieme = v => { const g = gemello(v); return g && g.stato === v.stato ? [v, g] : [v]; };
  function tastoScelta(v) {
    if (!pieno || v.tolto || !['decidere', 'pronto'].includes(v.stato)) return [];
    const si = v.stato === 'decidere', b = bottone(si ? 'scegli' : 'scegli indietro', null, () => { b.disabled = true; scegli(v, si).then(ok => { if (!ok) b.disabled = false; }); });
    b.append(disegno(si ? 'M5 12.5l4.5 4.5L19 7.5' : 'M9 7L4 12l5 5M4.5 12H15a5 5 0 0 1 0 10'), nodo('span', '', si ? 'Da pubblicare' : 'Rimetti in «Da decidere»'));
    return [b];
  }
  async function scegli(v, si) {
    const l = insieme(v), era = programmato(v) || l.some(programmato);
    try { await chiama('videoteca_scegli', { p_chiave: chiave, p_video: l.map(x => x.id), p_si: si }); }
    catch (e) { avvisa(e.status === 409 ? (si ? 'È stato tolto dall\'app: prima rimettilo.' : 'Sta uscendo proprio adesso: non si può più fermare.') : e.status === 403 ? 'Da questo telefono non si può.' : 'Non ci sono riuscito. Riprova tra poco.'); return false; }
    for (const x of l) for (const y of [x, video.find(k => k.id === x.id)]) if (y) y.stato = si ? 'pronto' : 'decidere';
    mostrato = ''; daRidisegnare = true;
    avvisa(!si ? `«${v.titolo}» è di nuovo in «Da decidere»${era ? ' e non esce più' : ''}.`
      : v.coppia ? `«${v.titolo}» è in «Da pubblicare». Esce in coppia con NoteGuide: scrivi a Claude e fissa l'ora.`
        : `«${v.titolo}» è in «Da pubblicare»${l.length > 1 ? ', anche in francese' : ''}. Esce da solo su Instagram.`);
    via(v); aggiorna();
    return true;
  }
  /* ---- togliere un video che non piace (Etto, 24/12). Vale per tutti e tre; non cancella niente e si può rimettere da «Tolti» ---- */
  function chiediTogli(v) {
    if (programmato(v)) { avvisa(v.stato === 'pronto' ? 'È in programma: prima rimettilo in «Da decidere».' : 'È in programma: prima toglilo dal programma, in Obiettivi.'); return; }
    const g = gemello(v), azioni = nodo('div', 'po-azioni'), fai = l => e => { e.currentTarget.disabled = true; window.Obiettivi.chiudi(); togli(l, true); };
    azioni.append(bottone('to-si', g ? 'Togli solo questo' : 'Togli', fai([v])));
    if (g && !programmato(g)) azioni.append(bottone('to-si', `Togli anche ${g.lingua === 'fr' ? 'il francese' : 'l\'inglese'}`, fai([v, g])));
    azioni.append(bottone('po-altro', 'Annulla', () => window.Obiettivi.chiudi()));
    window.Obiettivi.foglio('Togliere il video?', nodo('p', 'pr-nota', `«${v.titolo}» sparisce dall'app per tutti e tre e non si può più programmare. Non viene cancellato: lo ritrovi nella sezione «Tolti» e lo rimetti quando vuoi.`), azioni);
  }
  async function togli(l, si) {
    const fatti = [];
    try {
      for (const v of l) { await chiama('videoteca_togli', { p_chiave: chiave, p_video: v.id, p_tolto: si }); fatti.push(v); }
    } catch (e) {
      avvisa(e.status === 409 ? 'È in programma: prima toglilo dal programma, in Obiettivi.' : e.status === 403 ? 'Da questo telefono non si può.' : 'Non ci sono riuscito. Riprova tra poco.');
    }
    if (!fatti.length) { quadri.forEach(x => x.q.querySelectorAll('.togli').forEach(b => { b.disabled = false; })); return; }
    for (const v of fatti) { if (si) v.tolto = { da: io || undefined, quando: new Date().toISOString() }; else delete v.tolto; }
    mostrato = ''; daRidisegnare = true;
    const quali = fatti.map(v => `«${v.titolo}»`).join(' e ');
    avvisa(!si ? `Rimesso ${quali} nell'app.` : fatti.length > 1 ? `Tolti ${quali}. Li ritrovi in «Tolti».` : `Tolto ${quali}. Lo ritrovi in «Tolti».`);
    fatti.forEach(via);
    aggiorna();
  }
  // Leva dal tutto schermo un video appena tolto o rimesso e passa a quello dopo; se era l'ultimo si torna alla griglia.
  function via(v) {
    const i = quadri.findIndex(x => x.v.id === v.id);
    if (feed.hidden || i < 0) return;
    if (quadri.length === 1) { setTimeout(() => { if (!feed.hidden && $('foglio').hidden) history.back(); else chiudi(); }, 350); return; }
    const x = quadri[i], era = quadri[attivo];
    guarda?.unobserve(x.q);
    if (era === x) { turno++; lettore.pause(); lettore.removeAttribute('src'); attivo = -1; }
    x.q.remove(); quadri.splice(i, 1);
    $('prima').hidden = $('dopo').hidden = quadri.length < 2;
    if (era === x) { const j = Math.min(i, quadri.length - 1); feed.scrollTop = quadri[j].q.offsetTop; attiva(j); }
    else { attivo = quadri.indexOf(era); $('prima').disabled = attivo === 0; $('dopo').disabled = attivo === quadri.length - 1; }
  }
  const LARGO = matchMedia('(min-width: 700px)');
  function dettagli(si) {
    feed.classList.toggle('aperto', si); scrivi('videoteca.dettagli', si ? '1' : null);   // la scelta resta su questo telefono
    feed.querySelectorAll('.altro').forEach(b => b.setAttribute('aria-expanded', si));
  }
  const parti = () => lettore.play().catch(() => quadri[attivo]?.q.classList.add('in-pausa'));
  const pausaOParti = () => lettore.paused ? parti() : lettore.pause();
  async function attiva(i) {
    const x = quadri[i];
    if (i === attivo || !x) return;
    const mio = ++turno;
    quadri[attivo]?.q.classList.remove('in-pausa');
    attivo = i;
    $('prima').disabled = i === 0; $('dopo').disabled = i === quadri.length - 1;
    lettore.pause(); lettore.removeAttribute('src');
    [i - 1, i, i + 1].forEach(k => quadri[k] && !quadri[k].img.src && copertina(quadri[k].img, quadri[k].v));
    x.img.after(lettore); segna(x.v.video);
    try {
      const b = await file(x.v.video, x.v.byte);
      if (mio !== turno) return;
      if (indirizzo) URL.revokeObjectURL(indirizzo);
      lettore.src = indirizzo = URL.createObjectURL(b);
      parti();
      const dopo = quadri[i + 1]?.v;                       // il prossimo scende mentre guardi questo
      if (dopo && !salvati.has(dopo.video)) scarica(dopo.video, dopo.byte).catch(() => {});
    } catch {
      if (mio === turno) avvisa(navigator.onLine ? 'Non riesco a scaricare questo video. Riprova tra poco.' : 'Questo video non è ancora salvato qui: la prima volta serve internet.');
    }
  }
  lettore.onpause = () => { if (lettore.getAttribute('src') && !document.hidden) quadri[attivo]?.q.classList.add('in-pausa'); };
  lettore.onplay = () => quadri[attivo]?.q.classList.remove('in-pausa');
  lettore.ontimeupdate = () => {
    const b = quadri[attivo]?.barra;
    if (b && lettore.duration && !b.matches(':active')) { b.value = lettore.currentTime / lettore.duration * 1000; b.style.setProperty('--p', b.value / 10 + '%'); }
  };
  function apri(l, i) {
    navigator.storage?.persist?.();
    guarda?.disconnect();
    if (feed.hidden) history.pushState({ aperto: true }, '');   // così il tasto indietro del telefono torna alla griglia
    feed.classList.remove('pulito'); feed.classList.toggle('aperto', leggi('videoteca.dettagli') === '1');
    turno++; attivo = -1; quadri = l.map(quadro); feed.replaceChildren(...quadri.map(x => x.q));
    feed.hidden = $('chiudi').hidden = false; $('prima').hidden = $('dopo').hidden = l.length < 2; document.body.classList.add('fermo'); colore.content = '#000000';
    feed.scrollTop = quadri[i].q.offsetTop;
    attiva(i);
    guarda = new IntersectionObserver(e => e.forEach(x => { if (x.isIntersecting) attiva(quadri.findIndex(k => k.q === x.target)); }), { root: feed, threshold: .6 });
    quadri.forEach(x => guarda.observe(x.q));
  }
  function chiudi() {
    if (feed.hidden) return;
    turno++; attivo = -1; guarda?.disconnect(); lettore.pause(); lettore.removeAttribute('src'); lettore.load();
    if (indirizzo) { URL.revokeObjectURL(indirizzo); indirizzo = null; }
    feed.hidden = $('chiudi').hidden = $('prima').hidden = $('dopo').hidden = true; document.body.classList.remove('fermo'); feed.replaceChildren(); quadri = []; colore.content = '#ffffff';
    if (daRidisegnare) { daRidisegnare = false; disegna(); }
  }
  addEventListener('popstate', () => { if (!window.Obiettivi.chiudiFoglio()) chiudi(); });
  $('chiudi').onclick = () => history.back();
  addEventListener('keydown', e => {
    if (feed.hidden || !$('foglio').hidden) return;
    if (e.key === 'Escape') history.back();
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); pausaOParti(); }
    if (e.target.type === 'range') return;                 // la barra del video usa le frecce per conto suo
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); salta(e.key === 'ArrowDown' ? 1 : -1); }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && lettore.duration) lettore.currentTime += e.key === 'ArrowRight' ? 5 : -5;
  });
  // Col mouse e con la tastiera: al video dopo o a quello prima.
  function salta(n) { const x = quadri[attivo + n]; if (x) feed.scrollTo({ top: x.q.offsetTop, behavior: 'smooth' }); }
  $('prima').onclick = () => salta(-1);
  $('dopo').onclick = () => salta(1);
  // Il video resta in riga anche quando si gira il tablet o si allarga la finestra.
  addEventListener('resize', () => { const x = quadri[attivo]; if (x && !feed.hidden) feed.scrollTop = x.q.offsetTop; });
  // Sul telefono l'app installata resta in verticale, come prima; tablet e computer girano come vogliono.
  if (Math.min(screen.width, screen.height) < 600) screen.orientation?.lock?.('portrait').catch(() => {});

  /* ---- inviti: un link che fa entrare senza codice, solo ai video ---- */
  const casuale = n => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const impronta = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
  let invito = (location.hash.match(/^#invito=([A-Za-z0-9_-]{20,40})$/) || [])[1];
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  // Sull'iPhone l'icona sulla schermata Home ha una memoria sua: deve ripartire da questo stesso link, invito compreso.
  if (invito && iphone && !navigator.standalone) document.querySelector('link[rel="manifest"]')?.remove();
  $('invita').onclick = async () => {
    $('invita').disabled = true;
    try {
      const segreto = casuale(20), url = `${location.origin}/videoteca/#invito=${segreto}`;
      await chiama('videoteca_invita', { p_chiave: chiave, p_impronta: await impronta(segreto) });
      const testo = 'I video di Wilgo sul telefono. Apri il link e aggiungilo alla schermata Home. Vale 7 giorni.';
      try { await navigator.share({ title: 'Video Wilgo', text: testo, url }); }
      catch (e) { if (e.name !== 'AbortError') { await navigator.clipboard.writeText(`${testo} ${url}`); avvisa('Link d\'invito copiato: incollalo nella chat. Vale 7 giorni.'); } }
    } catch { avvisa('Non riesco a creare l\'invito. Riprova tra poco.'); }
    $('invita').disabled = false;
  };
  /* ---- come si installa: solo a chi la sta guardando dal browser ---- */
  const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches, avvisoApp = $('installa');
  let proposta = null;
  function istruzioni(t) { if (app || leggi('videoteca.senza-istruzioni')) return; avvisoApp.hidden = false; avvisoApp.querySelector('p').textContent = t; avvisoApp.querySelector('.si').hidden = !proposta; }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); proposta = e; istruzioni('Mettila sul telefono come app: si apre dall\'icona.'); });
  addEventListener('appinstalled', () => { avvisoApp.hidden = true; });
  avvisoApp.querySelector('.si').onclick = () => { proposta?.prompt(); avvisoApp.hidden = true; };
  avvisoApp.querySelector('.no').onclick = () => { avvisoApp.hidden = true; scrivi('videoteca.senza-istruzioni', '1'); };
  if (iphone) istruzioni('Per averla come app: tocca Condividi, poi «Aggiungi alla schermata Home».');
  async function accetta() {
    const t = invito; invito = null;
    const ok = await chiama('videoteca_accetta', { p_invito: t, p_impronta: await impronta(chiave) });
    if (!ok) $('porta-testo').textContent = 'Questo invito è scaduto: fattene mandare un altro, oppure manda questo codice a chi ti ha invitato.';
    return ok;
  }

  /* ---- elenco e accesso ---- */
  let tChiedi, tRiprova, mostrato = '';
  function mostra(dentro) { $('porta').hidden = dentro; if (dentro) vai(parte); else ['app', 'obiettivi', 'cruscotto', 'basso'].forEach(k => { $(k).hidden = true; }); }

  /* ---- le parti dell'app: Video per tutti; Obiettivi, Analitiche, Task e Cassa solo con l'accesso pieno ---- */
  let pieno = leggi('videoteca.pieno') === '1', parte = pieno && sessionStorage.getItem('parte') || 'video';
  function vai(p) {
    if (!pieno || !['obiettivi', 'analitiche', 'task', 'cassa', 'impostazioni'].includes(p)) p = 'video';
    if (p !== parte) scrollTo(0, 0);
    parte = p; try { sessionStorage.setItem('parte', p); } catch { /* si riparte dai video */ }
    const cruscotto = p !== 'video' && p !== 'obiettivi';
    $('app').hidden = p !== 'video'; $('obiettivi').hidden = p !== 'obiettivi'; $('cruscotto').hidden = !cruscotto; $('basso').hidden = !pieno;
    document.body.classList.toggle('con-basso', pieno);
    document.querySelectorAll('#basso button').forEach(b => b.setAttribute('aria-current', b.dataset.parte === p ? 'page' : 'false'));
    if (cruscotto) window.Cruscotto.mostra(p);
    if (p === 'obiettivi') window.Obiettivi.disegna();
  }
  $('basso').onclick = e => { const b = e.target.closest('[data-parte]'); if (b) vai(b.dataset.parte); };
  $('btn-imp').onclick = () => vai(parte === 'impostazioni' ? 'analitiche' : 'impostazioni');
  function accessoPieno(si) {
    const cambia = si !== pieno;
    pieno = si; scrivi('videoteca.pieno', si ? '1' : null);
    if (si) { window.Cruscotto.entra(); window.Obiettivi.aggiorna(); } else { window.Cruscotto.esci(); window.Obiettivi.esci(); }
    if (cambia && $('porta').hidden) { vai(parte); if (feed.hidden) disegna(); else daRidisegnare = true; }
  }
  window.App = { sono, APP, giorno: q => giorno(q, true), nodo, bottone, disegno, segno, copertina, apri, avvisa, vai, chiama: (n, c) => chiama(n, { p_chiave: chiave, ...c }), video: () => video, gemello, voto: id => voti[id] || 0,
    leggi, scrivi, aggiorna: () => aggiorna(), STELLA, PERSONE };
  function applica(l) {
    const testo = JSON.stringify(l);
    if (testo === mostrato) return;
    mostrato = testo; video = l; scrivi('videoteca.elenco', testo);
    const servono = new Set(l.flatMap(v => [v.video, v.copertina]));   // i file sostituiti si cancellano dal telefono
    for (const n of [...salvati]) if (!servono.has(n)) { salvati.delete(n); memoria('readwrite', s => s.delete(n)).catch(() => {}); }
    if (feed.hidden) disegna(); else {
      daRidisegnare = true;
      quadri.forEach(x => { const n = video.find(y => y.id === x.v.id); if (n) x.doveSta(n); });
    }
    window.Obiettivi.disegna();
  }
  async function aggiorna() {
    clearTimeout(tRiprova);
    try {
      const l = await chiama('videoteca_leggi', { p_chiave: chiave });
      mostra(true); applica(l);
      if (location.hash && (!iphone || navigator.standalone)) history.replaceState(null, '', location.pathname);
      leggiVoti().catch(() => {});
      window.Commenti?.leggi().catch(() => {});
      chiama('videoteca_invita', { p_chiave: chiave }).then(si => { $('invita').hidden = !si; accessoPieno(!!si); }, () => {});
    } catch (e) {
      if (e.status === 403 && invito) { try { if (await accetta()) return aggiorna(); } catch { /* si prova col codice */ } }
      if (e.status === 403 || e.status === 401) {            // telefono non approvato: via elenco e video, e si chiede di entrare
        if (!feed.hidden) history.back();
        ['elenco', 'voti', 'voti-da-mandare', 'voti-altri'].forEach(k => scrivi('videoteca.' + k, null)); voti = {}; daMandare = {}; altri = {}; mostrato = ''; video = []; salvati.clear(); memoria('readwrite', s => s.clear()).catch(() => {});
        accessoPieno(false); mostra(false); chiedi();
      } else if (!video.length) {
        mostra(true); $('vuoto').hidden = false; $('vuoto').textContent = 'Non riesco a collegarmi. Riprovo tra poco.'; tRiprova = setTimeout(aggiorna, 5000);
      }
    }
  }
  async function chiedi() {
    clearTimeout(tChiedi);
    if ($('porta').hidden) return;
    try {
      const r = await chiama('wilgo_dash_chiedi', { p_impronta: await impronta(chiave) });
      if (r.stato === 'dentro') return aggiorna();
      $('codice').textContent = r.codice.slice(0, 3) + ' ' + r.codice.slice(3); $('porta-errore').textContent = '';
      tChiedi = setTimeout(chiedi, 3000);
    } catch { $('porta-errore').textContent = 'Non riesco a collegarmi. Riprovo tra poco.'; tChiedi = setTimeout(chiedi, 10000); }
  }
  async function avvia() {
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(chiave || '')) {
      chiave = casuale(32);
      scrivi('wilgo.chiave', chiave); scrivi('videoteca.elenco', null);
    }
    try { salvati = new Set(await memoria('readonly', s => s.getAllKeys())); } catch { /* memoria non disponibile: si guarda in rete */ }
    try { const l = JSON.parse(leggi('videoteca.elenco') || 'null'); if (Array.isArray(l) && l.length) { mostra(true); applica(l); } } catch { /* copia rovinata */ }
    aggiorna();
    document.addEventListener('visibilitychange', () => { if (document.hidden) lettore.pause(); else if (!$('porta').hidden) chiedi(); else aggiorna(); });
    addEventListener('online', () => { if ($('porta').hidden) aggiorna(); else chiedi(); });
    setInterval(() => { if (!document.hidden && $('porta').hidden) aggiorna(); }, 300000);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  avvia();
})();
