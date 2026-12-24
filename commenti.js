/* Commenti ai video, scritti o a voce (Matteo, 23/12): sotto le stelle un tasto apre il foglio dove ognuno dice che cosa gli piace
   e che cosa cambierebbe. Li legge, insieme ai voti, chi sistema i video prima della pubblicazione (videoteca\commenti.py sul PC). */
(() => {
  'use strict';
  const A = () => window.App, $ = id => document.getElementById(id);
  const MAX = 120, PESO_MAX = 3000000;   // secondi e byte di un audio
  const FUMETTO = 'M4 5.5h16v10.5H10l-4.5 3.6V16H4z', MICROFONO = 'M12 3.2a3 3 0 0 0-3 3v5.6a3 3 0 0 0 6 0V6.2a3 3 0 0 0-3-3zM5.6 11.6a6.4 6.4 0 0 0 12.8 0M12 18v3', VIA = 'M6 3.5v17l15-8.5z', FERMO = 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z';
  let tutti = (() => { try { const l = JSON.parse(A().leggi('videoteca.commenti')); return Array.isArray(l) ? l : []; } catch { return []; } })();
  let aperto = null, ridisegna = null, suona = null, registratore = null;
  const di = id => tutti.filter(c => c.video === id);
  const tempo = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const quando = q => new Date(q).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fermaVideo = () => document.querySelector('#feed video')?.pause();

  function scritta(b) {
    const n = di(b.dataset.video).length, { nodo, disegno } = A();
    b.replaceChildren(disegno(FUMETTO), nodo('span', '', n ? `Commenti · ${n}` : 'Lascia un commento'));
  }
  const scritte = () => document.querySelectorAll('.commenti-btn').forEach(scritta);
  function bottone(v) {
    const b = A().bottone('commenti-btn', null, () => apri(v));
    b.dataset.video = v.id; scritta(b);
    return b;
  }
  async function leggi() {
    tutti = await A().chiama('videoteca_commenti', {});
    A().scrivi('videoteca.commenti', JSON.stringify(tutti));
    scritte(); ridisegna?.();
  }

  /* ---- ascoltare ---- */
  const indirizzi = new Map();
  function zitto() { if (suona) { suona.a.pause(); suona.b.classList.remove('suona'); suona = null; } }
  async function ascolta(c, b, conto) {
    if (suona?.b === b) return zitto();
    zitto(); fermaVideo();
    try {
      if (!indirizzi.has(c.id)) {
        const r = await A().chiama('videoteca_commento_audio', { p_id: c.id });
        indirizzi.set(c.id, URL.createObjectURL(new Blob([Uint8Array.from(atob(r.dati), x => x.charCodeAt(0))], { type: r.tipo })));
      }
      const a = new Audio(indirizzi.get(c.id));
      suona = { a, b }; b.classList.add('suona');
      a.ontimeupdate = () => { if (!b.isConnected) return zitto(); conto.textContent = tempo(a.currentTime) + ' / ' + tempo(c.durata); };
      a.onended = () => { conto.textContent = tempo(c.durata); if (suona?.a === a) zitto(); };
      a.onerror = () => { if (suona?.a === a) zitto(); A().avvisa('Questo audio su questo telefono non si sente.'); };
      await a.play();
    } catch { zitto(); A().avvisa(navigator.onLine ? 'Non riesco a far partire questo audio.' : 'Per ascoltare un audio serve internet.'); }
  }
  function tastoAscolta(fa) {
    const { bottone: bt, disegno } = A(), b = bt('cm-play', null, fa);
    b.append(disegno(VIA), disegno(FERMO)); b.setAttribute('aria-label', 'Ascolta o ferma');
    return b;
  }

  /* ---- il foglio ---- */
  function uno(c) {
    const { nodo, bottone: bt } = A(), r = nodo('div', 'cm-uno' + (c.mio ? ' mio' : '')), chi = nodo('div', 'cm-chi');
    chi.append(nodo('b', '', c.mio ? 'Tu' : (A().PERSONE[c.persona] || 'Qualcuno')), nodo('span', '', quando(c.quando)));
    if (c.mio) chi.append(bt('cm-togli', 'Togli', async () => {
      try { await A().chiama('videoteca_commento_togli', { p_id: c.id }); tutti = tutti.filter(x => x.id !== c.id); scritte(); ridisegna?.(); leggi().catch(() => {}); }
      catch { A().avvisa('Non riesco a toglierlo: riprova quando c\'è rete.'); }
    }));
    r.append(chi);
    if (c.testo) r.append(nodo('p', 'cm-testo', c.testo));
    if (c.audio) {
      const riga = nodo('div', 'cm-audio'), conto = nodo('span', 'cm-tempo', tempo(c.durata)), b = tastoAscolta(() => ascolta(c, b, conto));
      riga.append(b, nodo('span', 'cm-onda', 'Audio'), conto); r.append(riga);
      if (c.trascrizione) r.append(nodo('p', 'cm-trascr', '«' + c.trascrizione + '»'));
    }
    return r;
  }
  function apri(v) {
    const { nodo, bottone: bt, disegno } = A();
    const lista = nodo('div', 'cm-lista'), scrivi = nodo('div', 'cm-scrivi'), testo = nodo('textarea'), tasti = nodo('div', 'cm-tasti'), voce = nodo('div', 'cm-voce');
    let audio = null, durata = 0, t0 = 0, giro = null, mando = false;
    testo.rows = 3; testo.maxLength = 3000; testo.placeholder = 'Che cosa ti piace? Che cosa cambieresti?'; testo.setAttribute('aria-label', 'Il tuo commento');
    testo.value = A().leggi('videoteca.bozza.' + v.id) || '';
    const mic = bt('cm-mic', null, registra), invia = bt('cm-invia', 'Invia', manda);
    mic.append(disegno(MICROFONO), nodo('span', '', 'Registra un audio'));
    const stato = () => { invia.disabled = mando || !!registratore || !(testo.value.trim() || audio); mic.hidden = !!registratore || !!audio; invia.textContent = mando ? 'Invio…' : 'Invia'; };
    testo.oninput = () => { A().scrivi('videoteca.bozza.' + v.id, testo.value || null); stato(); };

    function butta() { if (audio) URL.revokeObjectURL(audio.url); audio = null; voce.replaceChildren(); stato(); }
    function smetti(tieni) {
      const r = registratore; registratore = null; clearInterval(giro);
      if (!r) return;
      r.tieni = tieni;
      try { r.rec.stop(); } catch { r.flusso.getTracks().forEach(t => t.stop()); }
    }
    async function registra() {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return A().avvisa('Qui l\'audio non si può registrare: scrivi il commento.');
      let flusso;
      try { flusso = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return A().avvisa('Per registrare serve il permesso di usare il microfono.'); }
      if (aperto !== v.id || !scrivi.isConnected) return flusso.getTracks().forEach(t => t.stop());
      zitto(); fermaVideo();
      const tipo = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
      let rec;
      try { rec = new MediaRecorder(flusso, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32000 }); }
      catch { flusso.getTracks().forEach(t => t.stop()); return A().avvisa('Qui l\'audio non si può registrare: scrivi il commento.'); }
      const pezzi = [], mio = registratore = { rec, flusso, tieni: true };
      rec.ondataavailable = e => { if (e.data.size) pezzi.push(e.data); };
      rec.onstop = () => {
        flusso.getTracks().forEach(t => t.stop());
        if (!mio.tieni || !scrivi.isConnected) return;
        const b = new Blob(pezzi, { type: (rec.mimeType || tipo || 'audio/webm').split(';')[0] });
        durata = (performance.now() - t0) / 1000;
        if (!b.size || durata < .4) { voce.replaceChildren(); stato(); return A().avvisa('Audio troppo corto: riprova.'); }
        audio = { blob: b, url: URL.createObjectURL(b) };
        const conto = nodo('span', 'cm-tempo', tempo(durata)), prova = new Audio(audio.url);
        const ascoltaMio = tastoAscolta(() => { if (prova.paused) { zitto(); fermaVideo(); prova.play().catch(() => {}); } else prova.pause(); });
        prova.onplay = () => ascoltaMio.classList.add('suona'); prova.onpause = prova.onended = () => ascoltaMio.classList.remove('suona');
        voce.className = 'cm-voce pronto'; voce.replaceChildren(ascoltaMio, nodo('span', 'cm-onda', 'Il tuo audio'), conto, bt('cm-togli', 'Butta via', () => { prova.pause(); butta(); }));
        stato();
      };
      rec.start(); t0 = performance.now();
      const conto = nodo('span', 'cm-tempo', '0:00');
      voce.className = 'cm-voce registra'; voce.replaceChildren(nodo('span', 'cm-punto'), nodo('span', 'cm-onda', 'Sto registrando…'), conto, bt('cm-ferma', 'Ferma', () => smetti(true)));
      giro = setInterval(() => {
        const s = (performance.now() - t0) / 1000;
        if (aperto !== v.id || !scrivi.isConnected) return smetti(false);   // foglio chiuso: l'audio si butta
        conto.textContent = tempo(s) + ' / ' + tempo(MAX);
        if (s >= MAX) smetti(true);
      }, 250);
      stato();
    }
    async function manda() {
      if (mando) return;
      const t = testo.value.trim();
      if (!t && !audio) return;
      if (audio && audio.blob.size > PESO_MAX) return A().avvisa('Questo audio è troppo lungo: registrane uno più corto.');
      mando = true; stato();
      try {
        const dati = audio && await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = no; f.readAsDataURL(audio.blob); });
        await A().chiama('videoteca_commenta', { p_video: v.id, p_testo: t || null, p_audio: dati || null, p_tipo: audio ? audio.blob.type : null, p_durata: audio ? Math.round(durata * 10) / 10 : null });
        testo.value = ''; A().scrivi('videoteca.bozza.' + v.id, null); butta();
        mando = false; stato();
        await leggi().catch(() => {});
        A().avvisa('Commento salvato.');
      } catch (e) {
        mando = false; stato();
        A().avvisa(e.status === 429 ? 'Troppi commenti per oggi.' : navigator.onLine ? 'Non riesco a salvarlo. Riprova tra poco.' : 'Senza internet non parte: il testo resta qui, riprova dopo.');
      }
    }

    tasti.append(mic, invia); scrivi.append(testo, voce, tasti);
    ridisegna = () => {
      if (aperto !== v.id || !lista.isConnected) { ridisegna = null; return; }
      const l = di(v.id).slice().reverse();   // dal più nuovo
      lista.replaceChildren(...(l.length ? l.map(uno) : [nodo('p', 'cm-vuoto', 'Ancora nessun commento su questo video.')]));
    };
    aperto = v.id;
    window.Obiettivi.foglio('Commenti · ' + window.App.nome(v), scrivi, lista);
    ridisegna(); stato();
    leggi().catch(() => {});
    const guardia = setInterval(() => { if (!scrivi.isConnected || $('foglio').hidden) { clearInterval(guardia); if (aperto === v.id) aperto = null; smetti(false); zitto(); } }, 400);
  }

  window.Commenti = { bottone, leggi, di };
})();
