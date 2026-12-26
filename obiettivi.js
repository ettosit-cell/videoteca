/* Obiettivi del giorno e «Programma pubblicazione» (Etto, 23/12). Ogni giorno ha dei posti: un social, un Paese, un'ora. Qui si vede a che
   punto siamo e si riempiono i posti coi video. All'ora giusta li pubblica da solo il PC del quartier generale (uscite.py). */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), A = () => window.App;
  const SOCIAL = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook'], PAESI = { fr: 'Francia', us: 'USA' }, FUSO = 'Europe/Rome';
  const fOra = new Intl.DateTimeFormat('it-IT', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  const fGiorno = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', weekday: 'short', day: 'numeric' });
  const ora = q => fOra.format(new Date(q)), social = p => p.canale.split('-')[0], paese = p => p.canale.split('-')[1];
  const luogo = p => `${A().APP[social(p)]} ${PAESI[paese(p)]}`;
  const lingua = p => paese(p) === 'fr' ? 'fr' : 'en';
  const CROCE = 'M6 6l12 12M18 6L6 18', SPUNTA = 'M5 12.5l4.5 4.5L19 7.5', PIU = 'M12 5v14M5 12h14', OROLOGIO = 'M12 7v5.2l3.4 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17';
  let dati = null, giorno = null;

  const piu = (g, n) => { const d = new Date(g + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const nomeGiorno = g => g === dati.oggi ? 'Oggi' : g === piu(dati.oggi, 1) ? 'Domani' : g === piu(dati.oggi, -1) ? 'Ieri' : fGiorno.format(new Date(g + 'T12:00:00Z'));
  const passato = p => new Date(p.ora) <= Date.now();
  // I posti riempiti dal Direttore per le persone valgono come liberi: chi sceglie passa davanti e lui si sistema intorno (Etto, 26/12).
  const suo = p => p.da === 'direttore' && !passato(p);
  const riempibile = p => (p.stato === 'libero' || suo(p)) && p.giorno >= dati.oggi;
  const quando = p => p.giorno === dati.oggi && passato(p) ? 'appena possibile' : `${ora(p.ora) < '06' ? (p.giorno === dati.oggi ? 'stanotte' : `la notte dopo ${nomeGiorno(p.giorno).toLowerCase()}`) : nomeGiorno(p.giorno).toLowerCase()} alle ${ora(p.ora)}`;
  const titoloDi = id => { const v = A().video().find(x => x.id === id); return v ? v.titolo : 'Video'; };
  const immagine = v => { const i = A().nodo('img'); i.alt = ''; A().copertina(i, v); return i; };
  // Dove sta già un video: i posti occupati e le uscite registrate, anche quelle fatte a mano.
  const giaSu = (v, canale) => {
    const p = dati.posti.find(x => x.video === v.id && x.canale === canale && x.stato !== 'libero');
    return p ? (suo(p) ? undefined : p) : v.app.find(a => a.nome === canale.split('-')[0] && a.stato !== 'da_fare');
  };

  /* ---- lettura e scrittura ---- */
  function prendi(d) {
    if (!d || !Array.isArray(d.posti)) return;
    dati = d; A().scrivi('videoteca.posti', JSON.stringify(d));
    if (!giorno || !d.posti.some(p => p.giorno === giorno)) giorno = d.oggi;
    disegna();
  }
  async function aggiorna() {
    if (!dati) { try { prendi(JSON.parse(A().leggi('videoteca.posti') || 'null')); } catch { /* si aspetta la rete */ } }
    try { prendi(await A().chiama('wilgo_posti')); } catch { disegna(); }
  }
  function esci() { dati = null; giorno = null; A().scrivi('videoteca.posti', null); }
  async function salva(nome, corpo, fatto) {
    try { prendi(await A().chiama(nome, corpo)); chiudiDaTasto(); A().avvisa(fatto); A().aggiorna(); return true; }
    catch (e) {
      A().avvisa(e.status === 409 ? 'Nel frattempo quel posto è cambiato: guarda com\'è adesso.' : 'Non sono riuscito a salvare. Controlla la rete e riprova.');
      await aggiorna(); return false;
    }
  }

  /* ---- la sezione Obiettivi ---- */
  function sceltaGiorno(giorni, attuale, nome, scegli) {
    const { nodo, bottone } = A(), d = nodo('div', 'ob-giorni');
    d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Giorno');
    for (const g of [...new Set(giorni)].sort()) { const b = bottone('', nome(g), () => scegli(g)); b.setAttribute('aria-pressed', g === attuale); d.append(b); }
    return d;
  }
  function carta(p) {
    const { nodo, bottone, disegno } = A(), c = bottone('ob-carta ' + p.stato, null, () => apriPosto(p)), v = p.video && A().video().find(x => x.id === p.video);
    if (v) c.append(immagine(v));
    if (p.stato === 'pubblicato') { const o = nodo('span', 'ob-tondo'); o.append(disegno(SPUNTA)); c.append(o); }
    if (p.stato === 'errore') c.append(nodo('span', 'ob-tondo', '!'));
    if (p.stato === 'libero') {
      const o = nodo('span', 'ob-piu');
      if (riempibile(p)) o.append(disegno(PIU)); else c.disabled = true;
      if (passato(p)) c.classList.add('tardi');
      c.append(o);
    }
    if (suo(p)) c.append(nodo('span', 'ob-auto', 'auto'));
    c.append(nodo('span', 'ob-ora', p.stato === 'in_corso' ? 'esce ora' : ora(p.uscito || p.ora)));
    c.setAttribute('aria-label', `${luogo(p)}, ${ora(p.uscito || p.ora)}: ` + ({ pubblicato: 'pubblicato, ', programmato: suo(p) ? 'scelto dal Direttore, ' : 'programmato, ', in_corso: 'sta uscendo, ', errore: 'non riuscito, ' }[p.stato] || 'da riempire') + (p.video ? titoloDi(p.video) : ''));
    return c;
  }
  function disegna() {
    const q = $('obiettivi');
    if (q.hidden) return;
    const { nodo, segno, APP } = A(), testa = nodo('header', 'ob-testa');
    testa.append(nodo('h1', '', 'Obiettivi'));
    if (!dati) { q.replaceChildren(testa, nodo('p', 'vuoto', 'Carico gli obiettivi…')); return; }
    const l = dati.posti.filter(p => p.giorno === giorno), con = (...s) => l.filter(p => s.includes(p.stato));
    const usciti = con('pubblicato'), dentro = con('programmato', 'in_corso'), errori = con('errore'), vuoti = con('libero');
    testa.append(sceltaGiorno(dati.posti.map(p => p.giorno), giorno, nomeGiorno, g => { giorno = g; disegna(); }));

    const conto = nodo('section', 'ob-conto'), cifra = nodo('p', 'ob-cifra'), barra = nodo('div', 'ob-barra'), voci = nodo('ul', 'ob-voci');
    cifra.append(nodo('b', '', usciti.length), ` di ${l.length} pubblicazioni${giorno === dati.oggi ? ' di oggi' : ''}`);
    barra.setAttribute('role', 'img'); barra.setAttribute('aria-label', `${usciti.length} fatte, ${dentro.length} programmate, ${vuoti.length} da riempire`);
    for (const p of [...usciti, ...dentro, ...errori, ...vuoti]) barra.append(nodo('i', p.stato));
    for (const [c, n, t] of [['pubblicato', usciti.length, usciti.length === 1 ? 'fatta' : 'fatte'], ['programmato', dentro.length, dentro.length === 1 ? 'programmata' : 'programmate'], ['errore', errori.length, errori.length === 1 ? 'non riuscita' : 'non riuscite'], ['libero', vuoti.length, 'da riempire']]) {
      if (!n && c === 'errore') continue;
      const v = nodo('li', c); v.append(nodo('b', '', n), ' ' + t); voci.append(v);
    }
    conto.append(cifra, barra, voci);

    const avvisi = [];
    if (dati.motore && Date.now() - new Date(dati.motore) > 20 * 60000) avvisi.push(`Il PC che pubblica non risponde dalle ${ora(dati.motore)}. Finché è spento non esce niente.`);
    for (const c of Object.keys(dati.fermi || {})) avvisi.push(c === 'coppie' ? `Coppie NoteGuide: ${dati.fermi.coppie}` : `${luogo({ canale: c })} è fermo dopo un errore: va controllato prima di ripartire.`);

    const sezioni = SOCIAL.map(s => [s, l.filter(p => social(p) === s)]).filter(([, suoi]) => suoi.length).map(([s, suoi]) => {
      const sez = nodo('section', 'ob-social'), h = nodo('h2'), righe = nodo('div', 'ob-paesi'), largo = Math.max(...['fr', 'us'].map(x => suoi.filter(p => paese(p) === x).length));
      h.append(segno({ nome: s, stato: 'uscito' }), nodo('span', '', APP[s]), nodo('em', '', `${suoi.filter(p => p.stato === 'pubblicato').length} di ${suoi.length}`));
      if (largo > 2) righe.classList.add('impilati');
      righe.style.setProperty('--n', largo > 5 ? Math.ceil(largo / 2) : Math.max(largo, 2));   // otto posti: due file da quattro
      for (const x of ['fr', 'us']) {
        const r = nodo('div', 'ob-paese'), f = nodo('div', 'ob-fila');
        f.append(...suoi.filter(p => paese(p) === x).map(carta)); r.append(nodo('h3', '', PAESI[x]), f); righe.append(r);
      }
      sez.append(h, righe);
      return sez;
    });
    q.replaceChildren(testa, conto, ...avvisi.map(t => nodo('p', 'ob-avviso', t)), ...proposte(), ...direttore(), ...sezioni);
  }
  /* ---- il Direttore: che cosa ha deciso, e i problemi che ha trovato con la soluzione che propone (Etto, 26/12: «la propone sempre a Squatto») ---- */
  let aperto = false;
  function direttore() {
    const { nodo, bottone } = A(), d = dati.direttore;
    if (!d || !d.testo) return [];
    const s = nodo('section', 'ob-dir'), h = nodo('h2'), t = nodo('p', aperto ? '' : 'corto', d.testo);
    const b = bottone('ob-altro', aperto ? 'Chiudi' : 'Leggi tutto', () => { aperto = !aperto; t.className = aperto ? '' : 'corto'; b.textContent = aperto ? 'Chiudi' : 'Leggi tutto'; });
    h.append('Il Direttore', nodo('em', '', A().giorno(d.quando, true))); s.append(h, t, b);
    return [s];
  }
  const ESITI = { si: 'Detto di sì', no: 'Detto di no', fatta: 'Fatto' };
  function proposte() {
    const { nodo, bottone } = A();
    return (dati.proposte || []).map(r => {
      const s = nodo('section', `ob-prop ${r.gravita} ${r.stato}`), h = nodo('h2', '', r.titolo), ol = nodo('ol');
      s.append(nodo('span', 'ob-per', r.stato === 'aperta' ? `Problema · per ${r.per}` : `${ESITI[r.stato]}${r.da ? ` da ${r.da[0].toUpperCase()}${r.da.slice(1)}` : ''}`), h);
      if (r.stato !== 'aperta') return s;
      ol.append(...(r.passi || []).map(x => nodo('li', '', x)));
      const az = nodo('div', 'ob-risp'), di = (stato, testo, fatto) => bottone(stato, testo, e => { e.currentTarget.disabled = true; salva('wilgo_rispondi', { p_id: r.id, p_stato: stato }, fatto); });
      az.append(di('fatta', 'Fatto', 'Segnato come fatto: il Direttore controlla.'), di('si', 'Va bene', 'Risposta mandata al Direttore.'), di('no', 'No', 'Va bene: il Direttore non lo ripropone.'));
      s.append(nodo('p', '', r.testo), ol, az);
      return s;
    });
  }

  /* ---- il foglio che sale dal basso: si chiude anche col tasto indietro del telefono ---- */
  let inChiusura = false;
  function foglio(titolo, ...figli) {
    const { nodo, bottone, disegno } = A(), c = $('foglio').querySelector('.foglio-corpo'), t = nodo('header', 'foglio-testa'), h = nodo('h2', '', titolo), x = bottone('foglio-x', null, chiudiDaTasto);
    h.id = 'foglio-titolo'; x.append(disegno(CROCE)); x.setAttribute('aria-label', 'Chiudi');
    t.append(h, x); c.replaceChildren(t, ...figli.filter(Boolean));
    if ($('foglio').hidden) { history.pushState({ foglio: true }, ''); $('foglio').hidden = false; document.body.classList.add('foglio-aperto'); }
    c.scrollTop = 0;
  }
  function chiudiDaTasto() { if (!$('foglio').hidden && !inChiusura) { inChiusura = true; history.back(); } }
  // La chiama app.js quando si torna indietro: vero se c'era un foglio da chiudere.
  function chiudiFoglio() {
    inChiusura = false;
    if ($('foglio').hidden) return false;
    $('foglio').hidden = true; document.body.classList.remove('foglio-aperto');
    return true;
  }
  $('foglio').querySelector('.foglio-fuori').onclick = chiudiDaTasto;
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('foglio').hidden) { e.stopImmediatePropagation(); chiudiDaTasto(); } }, true);

  /* ---- da un video: «Programma pubblicazione» ---- */
  function bottoneVideo(v) {
    const { nodo, bottone, disegno } = A(), b = bottone('programma', null, () => programma(v));
    b.append(disegno(OROLOGIO), nodo('span', '', 'Programma pubblicazione'));
    return b;
  }
  function programma(v) {
    const { nodo, bottone, segno, APP } = A();
    if (!dati) { A().avvisa('Sto ancora caricando gli obiettivi. Riprova tra un attimo.'); aggiorna(); return; }
    const altro = A().gemello(v), versioni = [v, altro].filter(Boolean);      // prima la lingua del video che si sta guardando
    const scelti = new Map();                                                 // canale → posto: lo stesso video va una volta sola su ogni canale
    let g = dati.posti.filter(riempibile).map(p => p.giorno).sort()[0] || dati.oggi;
    const corpo = nodo('div', 'pr-corpo'), piede = nodo('footer', 'pr-piede'), vai = bottone('pr-vai', '', manda);
    piede.append(vai);
    async function manda() {
      vai.disabled = true;
      const l = [...scelti.values()], testo = l.length === 1 ? `Programmato: ${luogo(l[0])}, ${quando(l[0])}.` : `Programmato in ${l.length} posti.`;
      const gruppi = versioni.map(x => [x, l.filter(p => lingua(p) === x.lingua)]).filter(([, y]) => y.length);
      for (const [i, [x, y]] of gruppi.entries()) {
        const richiesta = { p_video: x.id, p_posti: y.map(p => p.id) };
        if (i < gruppi.length - 1) {
          try { prendi(await A().chiama('wilgo_programma', richiesta)); y.forEach(p => scelti.delete(p.canale)); continue; }
          catch { A().avvisa('Non sono riuscito a salvare. Riprova.'); await aggiorna(); }
        } else if (await salva('wilgo_programma', richiesta, testo)) return;
        scelti.clear(); riempi(); return;
      }
    }
    function posto(x, s, pa) {
      const canale = `${s}-${pa}`, gia = giaSu(x, canale), liberi = dati.posti.filter(p => p.canale === canale && p.giorno === g && riempibile(p));
      if ((x.nonSu || []).includes(s)) return [nodo('span', 'pr-no', x.senzaTesto ? 'manca il testo del post' : 'qui non può uscire')];
      if (gia) {
        const fatto = gia.stato === 'pubblicato' || gia.stato === 'uscito', q = gia.uscito || gia.ora || gia.quando;
        return [nodo('span', fatto ? 'pr-gia' : 'pr-no', gia.stato === 'errore' ? 'non riuscito' : `${fatto ? 'uscito' : 'programmato'} ${q ? A().giorno(q) : ''}`)];
      }
      if (!liberi.length) return [nodo('span', 'pr-no', 'nessun posto libero')];
      return liberi.map(p => {
        const b = bottone('pr-ora', passato(p) ? 'Subito' : ora(p.ora), () => { if (scelti.get(canale)?.id === p.id) scelti.delete(canale); else scelti.set(canale, p); riempi(); });
        b.setAttribute('aria-pressed', scelti.get(canale)?.id === p.id); b.setAttribute('aria-label', `${luogo(p)}, ${quando(p)}` + (suo(p) ? `, al posto di ${titoloDi(p.video)}` : ''));
        if (suo(p)) b.classList.add('auto');
        return b;
      });
    }
    function riempi() {
      const n = x => [...scelti.values()].filter(p => p.giorno === x).length;
      const nota = altro ? '' : v.lingua === 'en' ? 'Questo video non c\'è in francese, quindi in Francia non può uscire.' : 'Questo video non c\'è in inglese, quindi negli USA non può uscire.';
      corpo.replaceChildren(
        sceltaGiorno(dati.posti.filter(p => p.giorno >= dati.oggi).map(p => p.giorno), g, x => nomeGiorno(x) + (n(x) ? ` · ${n(x)}` : ''), x => { g = x; riempi(); }),
        ...versioni.map(x => {
          const sez = nodo('section', 'pr-paese'), pa = x.lingua === 'fr' ? 'fr' : 'us';
          sez.append(nodo('h3', '', `${PAESI[pa]}, video in ${x.lingua === 'fr' ? 'francese' : 'inglese'}`), ...SOCIAL.map(s => {
            const r = nodo('div', 'pr-riga'), dove = nodo('div', 'pr-ore');
            dove.append(...posto(x, s, pa)); r.append(segno({ nome: s, stato: 'uscito' }), nodo('span', 'pr-nome', APP[s]), dove);
            return r;
          }));
          return sez;
        }), versioni.some(x => x.senzaTesto) ? nodo('p', 'pr-nota pr-manca', `A questo video manca ancora il testo del post: per questo non si può programmare. Scrivi a Claude in chat «prepara ${versioni.find(x => x.senzaTesto).titolo}» e poi lo programmi da qui.`) : '',
        dati.posti.some(p => p.giorno === g && suo(p)) ? nodo('p', 'pr-nota', 'Gli orari col bordo sono già riempiti dal Direttore: puoi prenderli, lui sposta il suo video.') : '',
        nota ? nodo('p', 'pr-nota', nota) : '');
      const l = [...scelti.values()];
      vai.disabled = !l.length;
      vai.textContent = !l.length ? 'Scegli dove e a che ora' : l.length === 1 ? `Programma ${luogo(l[0])}, ${quando(l[0])}` : `Programma in ${l.length} posti`;
    }
    riempi();
    foglio(v.titolo, corpo, piede);
  }

  /* ---- da un posto della sezione Obiettivi ---- */
  function apriPosto(p) {
    if (p.stato === 'libero') { scegliVideo(p); return; }
    const { nodo, bottone, APP } = A(), v = A().video().find(x => x.id === p.video), scheda = nodo('div', 'po-scheda'), testi = nodo('div'), azioni = nodo('div', 'po-azioni');
    if (v) scheda.append(immagine(v));
    testi.append(nodo('b', '', titoloDi(p.video)), nodo('span', '', ({ pubblicato: 'Pubblicato', programmato: suo(p) ? 'Scelto dal Direttore' : 'Programmato', in_corso: 'Sta uscendo adesso', errore: 'Non riuscito' }[p.stato]) + ` · ${nomeGiorno(p.giorno)}, ${ora(p.uscito || p.ora)}`));
    if (p.errore) testi.append(nodo('span', 'po-errore', p.errore));
    scheda.append(testi);
    if (/^https:\/\//.test(p.link || '')) { const a = nodo('a', 'pr-vai', 'Apri su ' + APP[social(p)]); a.href = p.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; azioni.append(a); }
    if (v) azioni.append(bottone('po-altro', 'Guarda il video', () => { chiudiDaTasto(); setTimeout(() => A().apri([v], 0), 120); }));
    if (suo(p)) azioni.append(bottone('po-altro', 'Metti un altro video', () => scegliVideo(p)));
    if (p.stato === 'programmato' || p.stato === 'errore') azioni.append(bottone('po-togli', 'Togli dal programma', e => { e.currentTarget.disabled = true; salva('wilgo_libera', { p_posto: p.id }, 'Tolto: il posto è di nuovo libero.').then(ok => { if (!ok) chiudiDaTasto(); }); }));
    foglio(luogo(p), scheda, azioni);
  }
  function scegliVideo(p) {
    const { nodo, bottone } = A(), s = social(p), griglia = nodo('div', 'sc-griglia'), piede = nodo('footer', 'pr-piede');
    const voto = v => Math.max(A().voto(v.id), v.versioneDi ? A().voto(v.versioneDi) : 0);
    const l = A().video().filter(v => !v.tolto && v.lingua === lingua(p) && !(v.nonSu || []).includes(s) && !giaSu(v, p.canale)).sort((a, b) => voto(b) - voto(a) || (b.aggiunto || '').localeCompare(a.aggiunto || '') || a.ordine - b.ordine);
    let scelto = null;
    const vai = bottone('pr-vai', 'Scegli un video', async () => {
      vai.disabled = true;
      if (!await salva('wilgo_programma', { p_video: scelto.id, p_posti: [p.id] }, `Programmato: ${luogo(p)}, ${quando(p)}.`)) chiudiDaTasto();
    });
    vai.disabled = true; piede.append(vai);
    griglia.append(...l.map(v => {
      const b = bottone('sc-video', null, () => { scelto = v; [...griglia.children].forEach(x => x.setAttribute('aria-pressed', x === b)); vai.disabled = false; vai.textContent = `Programma «${v.titolo}»`; });
      b.setAttribute('aria-pressed', false); b.append(immagine(v), nodo('span', '', v.titolo));
      if (voto(v)) b.append(nodo('em', '', '★ ' + voto(v)));
      return b;
    }));
    foglio(`${luogo(p)}, ${quando(p)}`, l.length ? griglia : nodo('p', 'pr-nota', 'Tutti i video in questa lingua sono già usciti o programmati qui.'), l.length ? piede : null);
  }

  window.Obiettivi = { aggiorna, disegna, esci, bottone: bottoneVideo, chiudiFoglio, foglio, chiudi: chiudiDaTasto };
})();
