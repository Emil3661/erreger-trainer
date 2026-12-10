// Bildschirme des Erreger-Trainers: Start, Lernrunde, Blitzrunde, Tabelle, Einstellungen.
// Liest die Erregerdaten aus ERREGER_DATEN, speichert den Lernstand im Browser des Handys.
(() => {
  const K = Kern;
  const SPEICHER = 'erreger_trainer_v1';
  const BEREICHE = ['Pilz', 'Parasit', 'Bakterium', 'Virus'];
  const BEREICH_NAME = { Pilz: 'Pilze', Parasit: 'Parasiten', Bakterium: 'Bakterien', Virus: 'Viren' };
  const FELD_NAME = { gruppe: 'Gruppe', gram: 'Gram', form: 'Form', test: 'Test', sero: 'Serogruppen', dia: 'Diagnostik', eig: 'Eigenschaften', krank: 'Krankheit', steck: 'Steckbrief', bild: 'Bild' };

  const SPEICHER_VOR_LOESCHEN = 'erreger_trainer_v1_vor_loeschen';
  const erreger = ERREGER_DATEN;
  const erregerNachId = new Map(erreger.map(e => [e.id, e]));

  // ---------- Lernstand laden und speichern ----------
  // Ist der Browserspeicher gesperrt, laeuft die Seite trotzdem und warnt auf dem Startbildschirm.
  let speicherOk = true;
  function laden() {
    const leer = { karten: {}, eingefuehrt: [], neuHeute: 0, neuAm: '', rekord: 0, verlauf: [], aus: { karten: [], erreger: [] }, einstellungen: { bereiche: [...BEREICHE], groesse: 12, neuProTag: 6, umfang: 'kern' } };
    try {
      const roh = localStorage.getItem(SPEICHER);
      return roh ? { ...leer, ...JSON.parse(roh) } : leer;
    } catch (e) {
      speicherOk = false;
      return leer;
    }
  }
  const stand = laden();
  function speichern() {
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(stand));
    } catch (e) {
      speicherOk = false;
    }
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- Aktiver Umfang ----------
  // Zeilen und Karten haengen von Umfang und Ausgeblendetem ab und werden bei Aenderung neu aufgebaut.
  // Der Lernstand je Karte bleibt dabei liegen, ein Wechsel des Umfangs verliert also nichts.
  let zeilen = [];
  let alleKarten = [];
  let kartenNachErreger = new Map();
  function aufbauen() {
    zeilen = K.zeilenFuer(erreger, stand.einstellungen.umfang || 'kern', stand.aus);
    alleKarten = K.kartenAus(zeilen, stand.aus);
    kartenNachErreger = new Map();
    for (const k of alleKarten) {
      if (!kartenNachErreger.has(k.erreger.id)) kartenNachErreger.set(k.erreger.id, []);
      kartenNachErreger.get(k.erreger.id).push(k);
    }
  }
  aufbauen();

  // ---------- Kleine Helfer fuer den Bildschirmaufbau ----------
  const app = document.getElementById('app');
  function el(tag, attrs = {}, ...kinder) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      // Stil ueber das style-Objekt, weil die Sicherheitsregel (CSP) style-Attribute sperrt.
      else if (k === 'style') n.style.cssText = v;
      else if (v !== false && v != null) n.setAttribute(k, v);
    }
    for (const c of kinder) if (c != null && c !== false) n.append(c);
    return n;
  }
  function zeigen(...kinder) {
    app.replaceChildren(...kinder.filter(Boolean));
    window.scrollTo(0, 0);
  }
  const knopf = (text, klick, klasse = '') => el('button', { class: 'knopf ' + klasse, type: 'button', text, onclick: klick });

  // Lizenztexte zum Verlinken; gemeinfreie Bilder haben keinen.
  const LIZENZ_TEXT = {
    'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
    'CC BY-SA 2.0': 'https://creativecommons.org/licenses/by-sa/2.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
    'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  };
  const link = (text, href) => el('a', { href, target: '_blank', rel: 'noopener', text });

  // Nachweis eines Bildes: Urheber, Lizenz mit Lizenztext, Link zur Herkunft.
  function nachweis(b) {
    const lizenz = LIZENZ_TEXT[b.lizenz] ? link(b.lizenz, LIZENZ_TEXT[b.lizenz]) : b.lizenz;
    return el('span', {}, b.urheber + ' · ', lizenz, ' · ', link('Wikimedia Commons', b.seite));
  }

  // Waehrend einer Bildfrage steht nur die Lizenz da, weil Bildtext und Link die Antwort verraten wuerden.
  function bildElement(e, mitQuelle) {
    if (!e.bild) return null;
    const bild = el('img', { src: e.bild.daten, alt: 'Mikroskopbild', class: 'mikro', loading: 'lazy', onclick: () => bild.classList.toggle('gross') });
    const unterschrift = mitQuelle
      ? el('figcaption', {}, e.bild.zeigt + ' · ', nachweis(e.bild))
      : el('figcaption', { text: e.bild.lizenz + ' · Nachweis nach der Antwort und unter Bildnachweise' });
    return el('figure', {}, bild, unterschrift);
  }

  // ---------- Bildnachweise ----------
  function bildnachweise() {
    const mitBild = erreger.filter(e => e.bild).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    zeigen(
      el('div', { class: 'leiste' }, knopf('Zurück', start, 'leise')),
      el('h1', { text: 'Bildnachweise' }),
      el('p', { class: 'unter', text: mitBild.length + ' Bilder von Wikimedia Commons, für die Seite verkleinert, sonst unverändert. Lernhilfe, keine medizinische Beratung.' }),
      el('ul', { class: 'atome klein-liste' }, ...mitBild.map(e => el('li', {}, el('strong', { text: e.name }), el('br'), e.bild.zeigt, el('br'), nachweis(e.bild)))));
  }

  // Vollstaendige Tabellenzeile eines Erregers, genutzt in Einfuehrung, Aufloesung und Tabelle.
  function zeileAnzeigen(e) {
    const reihe = (titel, inhalt) => inhalt ? el('div', { class: 'reihe' }, el('dt', { text: titel }), el('dd', { text: inhalt })) : null;
    return el('dl', { class: 'zeile' },
      reihe('Gruppe', e.gruppe.replace(' > ', ' · ')),
      reihe(e.bereich === 'Virus' ? 'Genom, Hülle' : 'Form', e.form.join(' · ')),
      reihe('Gram', e.gram),
      reihe('Tests', e.tests.map(t => t.name + ' ' + t.wert).join(' · ')),
      reihe('Serogruppen', e.sero.join(' · ')),
      reihe('Eigenschaften', e.eig.join(' · ')),
      reihe('Diagnostik', e.dia.join(' · ')),
      reihe('Krankheit', e.krank.join(' · ')),
      e.fragen ? reihe('Altfragen', e.fragen + ' Treffer, Mibi und Innere Teil 1') : null,
      // Amboss-Gewicht 1 bis 3 wird als Wort gezeigt, 0 bleibt leer
      reihe('Amboss', ['', 'erwähnt', 'eigene Zeile', 'Schwerpunkt'][e.amboss || 0]),
      e.quelle ? el('div', { class: 'reihe' }, el('dt', { text: 'Beleg' }), el('dd', {}, el('a', { href: e.quelle, target: '_blank', rel: 'noopener', text: new URL(e.quelle).hostname }))) : null);
  }

  // ---------- Startbildschirm ----------
  function start(meldung) {
    const opt = stand.einstellungen;
    // Klick-Ereignisse liefern ein Objekt, angezeigt wird nur echter Text.
    if (typeof meldung !== 'string') meldung = '';
    const runde = K.rundeBauen(alleKarten, stand, opt, Date.now());
    const blitz = K.blitzKarten(alleKarten, stand.karten);
    const balken = BEREICHE.filter(b => zeilen.some(e => e.bereich === b)).map(b => {
      const liste = zeilen.filter(e => e.bereich === b);
      const anteil = liste.reduce((n, e) => n + K.fortschritt(kartenNachErreger.get(e.id) || [], stand.karten), 0) / liste.length;
      return el('button', { class: 'balken', type: 'button', onclick: () => tabelle(b) },
        el('span', { class: 'balken-name', text: BEREICH_NAME[b] + ' · ' + liste.length }),
        el('span', { class: 'balken-spur' }, el('span', { class: 'balken-wert', style: 'width:' + Math.round(anteil * 100) + '%' })),
        el('span', { class: 'balken-zahl', text: Math.round(anteil * 100) + ' %' }));
    });
    const hinweis = runde.karten.length ? (runde.faellig ? runde.faellig + ' fällig' : (runde.einfuehren.length ? runde.einfuehren.length + ' neue Erreger' : 'Weiter üben')) : 'Für heute alles erledigt';
    const verlauf = stand.verlauf || [];
    const letzter = verlauf[verlauf.length - 1];
    lauf = null;
    zeigen(
      el('h1', { text: 'Erreger-Trainer' }),
      !speicherOk && el('p', { class: 'warnung', text: 'Der Browser sperrt den Speicher. Fortschritt über Einstellungen sichern.' }),
      meldung ? el('p', { class: 'unter', text: meldung }) : null,
      knopf('Runde starten', () => rundeStarten(), 'haupt' + (runde.karten.length ? '' : ' aus')),
      el('p', { class: 'unter', text: hinweis }),
      letzter ? knopf('Schritt zurück: ' + letzter.text, () => {
        const s = K.schrittZurueck(stand);
        speichern();
        aufbauen();
        start('Zurückgenommen: ' + s.text);
      }, 'leise') : null,
      blitz.length >= 8 ? knopf('Blitzrunde · 60 Sekunden', blitzStarten, 'zweit') : el('p', { class: 'unter', text: 'Blitzrunde ab 8 gelernten Karten, gerade ' + blitz.length }),
      stand.rekord ? el('p', { class: 'unter', text: 'Rekord: ' + stand.rekord }) : null,
      el('div', { class: 'balken-liste' }, ...balken),
      el('div', { class: 'leiste' }, knopf('Tabelle', () => tabelle(), 'leise'), knopf('Einstellungen', einstellungen, 'leise')),
      knopf('Bildnachweise', bildnachweise, 'leise'));
  }

  // ---------- Lernrunde ----------
  let lauf = null;
  function rundeStarten() {
    const runde = K.rundeBauen(alleKarten, stand, stand.einstellungen, Date.now());
    if (!runde.karten.length) return;
    lauf = { warteschlange: [...runde.karten], einfuehren: [...runde.einfuehren], richtig: 0, gesamt: 0, wiederholt: new Set(), rueck: [] };
    naechsteEinfuehrung();
  }

  // ---------- Zurueck innerhalb einer Runde ----------
  // Vor jedem Schritt wird die Warteschlange gesichert, dazu was gerade zu sehen war.
  function rundeSichern(gezeigt) {
    lauf.rueck.push({ warteschlange: [...lauf.warteschlange], einfuehren: [...lauf.einfuehren], richtig: lauf.richtig, gesamt: lauf.gesamt, wiederholt: [...lauf.wiederholt], gezeigt });
  }

  // Nimmt den letzten Schritt zurueck und zeigt wieder, was davor zu sehen war.
  function rundeZurueck() {
    const r = lauf.rueck.pop();
    if (!r) return start();
    K.schrittZurueck(stand);
    speichern();
    aufbauen();
    Object.assign(lauf, { warteschlange: r.warteschlange, einfuehren: r.einfuehren, richtig: r.richtig, gesamt: r.gesamt, wiederholt: new Set(r.wiederholt) });
    if (r.gezeigt.art === 'neu') return einfuehrungZeigen(r.gezeigt.erreger);
    return karteZeigen(r.gezeigt.karte);
  }

  // Leiste ueber jedem Rundenbildschirm: Schritt zurueck, sobald es einen gibt, und jederzeit beenden.
  function rundenLeiste() {
    return el('div', { class: 'leiste' }, lauf.rueck.length ? knopf('Schritt zurück', rundeZurueck, 'leise') : null, knopf('Beenden', start, 'leise'));
  }

  // Neue Erreger werden einmal als ganze Zeile gezeigt, bevor sie abgefragt werden.
  function naechsteEinfuehrung() {
    const e = lauf.einfuehren.shift();
    if (!e) return naechsteKarte();
    einfuehrungZeigen(e);
  }

  function einfuehrungZeigen(e) {
    zeigen(
      rundenLeiste(),
      el('p', { class: 'marke', text: 'Neu · ' + BEREICH_NAME[e.bereich] + (e.selten ? ' · selten' : '') }),
      el('h2', { text: e.name }),
      e.alias.length ? el('p', { class: 'unter', text: e.alias.join(' · ') }) : null,
      bildElement(e, true),
      zeileAnzeigen(e),
      knopf('Verstanden', () => {
        rundeSichern({ art: 'neu', erreger: e });
        K.einfuehrungBuchen(stand, e, Date.now());
        speichern();
        naechsteEinfuehrung();
      }, 'haupt'),
      knopf('Erreger ausblenden', () => ausblenden('erreger', e.id, e.name, { art: 'neu', erreger: e }), 'leise'));
  }

  function naechsteKarte() {
    const karte = lauf.warteschlange.shift();
    if (!karte) return rundeEnde();
    karteZeigen(karte);
  }

  function karteZeigen(karte) {
    const st = stand.karten[karte.id] || K.neuerStand();
    const mitWahl = st.s === 0 && karte.feld !== 'test' && karte.feld !== 'gram';
    frageZeigen(karte, st, mitWahl);
  }

  // Blendet eine Frage oder einen Erreger aus und entfernt sie aus der laufenden Runde.
  function ausblenden(typ, id, text, gezeigt) {
    rundeSichern(gezeigt);
    K.ausblendenBuchen(stand, typ, id, text);
    speichern();
    aufbauen();
    lauf.warteschlange = lauf.warteschlange.filter(k => (typ === 'karten' ? k.id !== id : k.erreger.id !== id));
    lauf.einfuehren = lauf.einfuehren.filter(e => !(typ === 'erreger' && e.id === id));
    naechsteEinfuehrung();
  }

  // Der obere Teil einer Frage: Name oder Steckbrief oder Bild.
  function frageKopf(karte) {
    const e = karte.erreger;
    const teile = [el('p', { class: 'marke', text: FELD_NAME[karte.feld] + ' · ' + BEREICH_NAME[e.bereich] + ' · noch ' + (lauf.warteschlange.length + 1) })];
    if (karte.feld === 'bild') teile.push(bildElement(e, false));
    teile.push(el('h2', { text: karte.frage }));
    if (karte.feld === 'steck') teile.push(el('p', { class: 'steck', text: K.steckbrief(e) }));
    return teile;
  }

  function frageZeigen(karte, st, mitWahl) {
    if (mitWahl) {
      const o = K.optionen(karte, zeilen);
      if (o && o.optionen.length >= 2) {
        return zeigen(rundenLeiste(), ...frageKopf(karte), el('div', { class: 'wahl' }, ...o.optionen.map(text => knopf(text, () => aufloesen(karte, st, text === o.richtig, text, [text === o.richtig ? text : null].filter(Boolean), null), 'option'))));
      }
    }
    const schnell = karte.feld === 'gram' || karte.feld === 'test';
    const eingabe = el('input', { class: 'eingabe', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', placeholder: 'Antwort tippen' });
    const absenden = () => {
      const text = eingabe.value.trim();
      if (!text) return;
      const r = K.bewerten(karte, text, st.s, erreger);
      aufloesen(karte, st, r.richtig, text, r.treffer, r.verwechselt);
    };
    const leiste = schnell && (karte.wert === '+' || karte.wert === '-' || karte.wert === 'positiv' || karte.wert === 'negativ')
      ? el('div', { class: 'wahl zwei' }, knopf('+', () => { eingabe.value = '+'; absenden(); }, 'option'), knopf('−', () => { eingabe.value = '-'; absenden(); }, 'option'))
      : null;
    const form = el('form', { onsubmit: (ev) => { ev.preventDefault(); absenden(); } }, eingabe, knopf('Prüfen', absenden, 'haupt'));
    zeigen(rundenLeiste(), ...frageKopf(karte), leiste, form, knopf('Weiß ich nicht', () => aufloesen(karte, st, false, '', [], null), 'leise'));
    if (!leiste) eingabe.focus();
  }

  // Zeigt die Aufloesung. Die Bewertung laesst sich von Hand korrigieren, solange noch nicht weiter getippt wurde.
  function aufloesen(karte, st, richtig, antwort, treffer, verwechselt) {
    const e = karte.erreger;
    const verbuchen = (wert) => {
      rundeSichern({ art: 'karte', karte });
      K.antwortBuchen(stand, karte, wert, Date.now(), e.name + ' · ' + FELD_NAME[karte.feld]);
      speichern();
      lauf.gesamt += 1;
      if (wert) lauf.richtig += 1;
      // Falsches kommt in derselben Runde einmal wieder, mit Abstand.
      else if (!lauf.wiederholt.has(karte.id)) {
        lauf.wiederholt.add(karte.id);
        lauf.warteschlange.splice(Math.min(3, lauf.warteschlange.length), 0, karte);
      }
      naechsteKarte();
    };
    const anderer = verwechselt ? erregerNachId.get(verwechselt) : null;
    const alsAtome = karte.atome && karte.atome.length
      ? el('ul', { class: 'atome' }, ...karte.atome.map(a => el('li', { class: treffer.includes(a) ? 'treffer' : '', text: a.replace(' > ', ' · ') })))
      : el('p', { class: 'loesung', text: karte.anzeige });
    zeigen(
      el('p', { class: 'urteil ' + (richtig ? 'gut' : 'schlecht'), text: richtig ? 'Richtig' : 'Nicht ganz' }),
      el('h2', { text: e.name }),
      antwort ? el('p', { class: 'unter', text: 'Deine Antwort: ' + antwort }) : null,
      alsAtome,
      anderer ? el('p', { class: 'warnung', text: 'Das wäre ' + anderer.name + '. Unten beide Zeilen.' }) : null,
      !richtig || karte.feld === 'bild' ? bildElement(e, true) : null,
      !richtig ? zeileAnzeigen(e) : null,
      anderer ? el('h3', { text: anderer.name }) : null,
      anderer ? zeileAnzeigen(anderer) : null,
      knopf('Weiter', () => verbuchen(richtig), 'haupt'),
      knopf(richtig ? 'War doch falsch' : 'War doch richtig', () => verbuchen(!richtig), 'leise'),
      // Noch nichts verbucht: Die Frage kommt einfach noch einmal.
      knopf('Zurück zur Frage', () => karteZeigen(karte), 'leise'),
      el('div', { class: 'leiste' },
        knopf('Frage ausblenden', () => ausblenden('karten', karte.id, e.name + ' · ' + FELD_NAME[karte.feld], { art: 'karte', karte }), 'leise'),
        knopf('Erreger ausblenden', () => ausblenden('erreger', e.id, e.name, { art: 'karte', karte }), 'leise')));
  }

  function rundeEnde() {
    const nochmal = K.rundeBauen(alleKarten, stand, stand.einstellungen, Date.now());
    zeigen(
      el('h1', { text: lauf.richtig + ' von ' + lauf.gesamt }),
      el('p', { class: 'unter', text: 'Runde beendet' }),
      nochmal.karten.length ? knopf('Noch eine Runde', rundeStarten, 'haupt') : null,
      lauf.rueck.length ? knopf('Schritt zurück', rundeZurueck, 'leise') : null,
      knopf('Zur Übersicht', start, nochmal.karten.length ? 'leise' : 'haupt'));
  }

  // ---------- Blitzrunde ----------
  // 60 Sekunden stimmt oder stimmt nicht. Fehler machen die Karte sofort wieder faellig.
  function blitzStarten() {
    const karten = K.blitzKarten(alleKarten, stand.karten);
    let punkte = 0;
    let serie = 0;
    let ende = Date.now() + 60000;
    let uhr = null;
    const fehler = [];
    const anzeige = el('p', { class: 'marke' });
    const aussageEl = el('h2', { class: 'blitz' });
    let aktuell = null;
    const naechste = () => {
      const karte = karten[Math.floor(Math.random() * karten.length)];
      aktuell = { karte, ...K.blitzAussage(karte, zeilen) };
      aussageEl.textContent = aktuell.text;
    };
    const antwort = (wert) => {
      if (wert === aktuell.stimmt) {
        serie += 1;
        punkte += 1 + Math.floor(serie / 5);
      } else {
        serie = 0;
        fehler.push(aktuell.karte);
        const st = stand.karten[aktuell.karte.id];
        K.schrittMerken(stand, { art: 'karte', id: aktuell.karte.id, alt: st, text: aktuell.karte.erreger.name + ' · Blitzrunde' });
        stand.karten[aktuell.karte.id] = { ...st, due: Date.now(), luecken: st.luecken + 1 };
      }
      malen();
      naechste();
    };
    const malen = () => { anzeige.textContent = Math.max(0, Math.ceil((ende - Date.now()) / 1000)) + ' s · ' + punkte + ' Punkte · Serie ' + serie; };
    const schluss = () => {
      clearInterval(uhr);
      const neuerRekord = punkte > (stand.rekord || 0);
      if (neuerRekord) stand.rekord = punkte;
      speichern();
      zeigen(
        el('h1', { text: punkte + ' Punkte' }),
        el('p', { class: 'unter', text: neuerRekord ? 'Neuer Rekord' : 'Rekord: ' + stand.rekord }),
        fehler.length ? el('ul', { class: 'atome' }, ...[...new Set(fehler)].map(k => el('li', { text: k.erreger.name + ': ' + k.anzeige.replace(' > ', ' · ') }))) : null,
        knopf('Nochmal', blitzStarten, 'haupt'),
        knopf('Zur Übersicht', start, 'leise'));
    };
    naechste();
    malen();
    zeigen(anzeige, aussageEl, el('div', { class: 'wahl zwei' }, knopf('Stimmt', () => antwort(true), 'option gut'), knopf('Stimmt nicht', () => antwort(false), 'option schlecht')));
    uhr = setInterval(() => { if (Date.now() >= ende) schluss(); else malen(); }, 250);
  }

  // ---------- Tabelle zum Nachschlagen ----------
  function tabelle(bereich) {
    const liste = el('div', {});
    const suche = el('input', { class: 'eingabe', type: 'search', placeholder: 'Suchen: Name, Test, Krankheit', autocomplete: 'off', oninput: () => malen() });
    const malen = () => {
      const f = K.normal(suche.value);
      // Ohne Suche der aktive Umfang; beim Suchen die ganze Tabelle, damit jeder Erreger auffindbar bleibt.
      const aktiv = new Map(zeilen.map(e => [e.id, e]));
      const treffer = erreger.filter(e => (!bereich || e.bereich === bereich) && (f ? K.normal(JSON.stringify([e.name, e.alias, e.gruppe, e.form, e.tests, e.sero, e.eig, e.dia, e.krank])).includes(f) : aktiv.has(e.id)));
      liste.replaceChildren(...treffer.map(voll => {
        const e = aktiv.get(voll.id) || voll;
        const anteil = K.fortschritt(kartenNachErreger.get(e.id) || [], stand.karten);
        const hatDetails = e.kernAnsicht && Object.values(e.detail || {}).some(d => d.length);
        return el('details', { class: 'tabelle-zeile' },
          el('summary', {}, el('span', { text: e.name }), el('span', { class: 'prozent', text: aktiv.has(e.id) ? Math.round(anteil * 100) + ' %' : 'nicht im Umfang' })),
          e.alias.length ? el('p', { class: 'unter', text: e.alias.join(' · ') }) : null,
          bildElement(e, true),
          zeileAnzeigen(e),
          hatDetails ? el('details', { class: 'mehr' }, el('summary', { text: 'Alle Details' }), zeileAnzeigen(voll)) : null);
      }));
    };
    malen();
    zeigen(el('div', { class: 'leiste' }, knopf('Zurück', start, 'leise')), el('h1', { text: bereich ? BEREICH_NAME[bereich] : 'Alle Erreger' }), suche, liste);
  }

  // ---------- Einstellungen und Sicherung ----------
  function einstellungen() {
    const opt = stand.einstellungen;
    const haken = BEREICHE.map(b => el('label', { class: 'haken' }, el('input', { type: 'checkbox', checked: opt.bereiche.includes(b) ? 'checked' : null, onchange: (ev) => {
      opt.bereiche = BEREICHE.filter(x => (x === b ? ev.target.checked : opt.bereiche.includes(x)));
      if (!opt.bereiche.length) opt.bereiche = [b];
      speichern();
    } }), BEREICH_NAME[b]));
    const zahl = (titel, feld, min, max) => el('label', { class: 'zahl' }, titel, el('input', { type: 'number', min, max, value: opt[feld], inputmode: 'numeric', onchange: (ev) => {
      opt[feld] = Math.min(max, Math.max(min, parseInt(ev.target.value, 10) || min));
      speichern();
    } }));
    const feld = el('textarea', { class: 'code', rows: 4, placeholder: 'Sicherung hier einfügen' });
    const meldung = el('p', { class: 'unter' });
    const anzahlKern = erreger.filter(e => e.kern).length;
    const wahlUmfang = (wert, text) => el('label', { class: 'haken' }, el('input', { type: 'radio', name: 'umfang', value: wert, checked: (opt.umfang || 'kern') === wert ? 'checked' : null, onchange: () => {
      opt.umfang = wert;
      speichern();
      aufbauen();
    } }), text);
    const ausAnzahl = (stand.aus.karten || []).length + (stand.aus.erreger || []).length;
    const sicherungDa = (() => {
      try {
        return !!localStorage.getItem(SPEICHER_VOR_LOESCHEN);
      } catch (e) {
        return false;
      }
    })();
    zeigen(
      el('div', { class: 'leiste' }, knopf('Zurück', start, 'leise')),
      el('h1', { text: 'Einstellungen' }),
      el('h3', { text: 'Umfang' }),
      wahlUmfang('kern', 'Kern: ' + anzahlKern + ' Erreger, nur die wichtigen Fakten'),
      wahlUmfang('alles', 'Alles: ' + erreger.length + ' Erreger mit allen Details'),
      ausAnzahl ? knopf('Ausgeblendete zurückholen (' + ausAnzahl + ')', () => {
        stand.aus = { karten: [], erreger: [] };
        stand.verlauf = (stand.verlauf || []).filter(s => s.art !== 'aus');
        speichern();
        aufbauen();
        einstellungen();
      }, 'zweit') : null,
      el('h3', { text: 'Bereiche' }), ...haken,
      el('h3', { text: 'Tempo' }), zahl('Karten je Runde', 'groesse', 5, 40), zahl('Neue Erreger pro Tag', 'neuProTag', 0, 20),
      el('h3', { text: 'Sicherung' }),
      knopf('Stand in die Zwischenablage', async () => {
        const text = JSON.stringify(stand);
        feld.value = text;
        try {
          await navigator.clipboard.writeText(text);
          meldung.textContent = 'Kopiert.';
        } catch (e) {
          meldung.textContent = 'Kopieren gesperrt, Text steht im Feld.';
        }
      }, 'zweit'),
      feld,
      knopf('Sicherung einspielen', () => {
        try {
          const neu = JSON.parse(feld.value);
          if (!neu.karten) throw new Error('kein Lernstand');
          Object.assign(stand, neu);
          speichern();
          aufbauen();
          meldung.textContent = 'Eingespielt.';
        } catch (e) {
          meldung.textContent = 'Das ist keine gültige Sicherung.';
        }
      }, 'zweit'),
      meldung,
      el('h3', { text: 'Neu anfangen' }),
      knopf('Gesamten Lernstand löschen', loeschenFragen, 'zweit'),
      sicherungDa ? knopf('Löschen rückgängig machen', () => {
        try {
          Object.assign(stand, JSON.parse(localStorage.getItem(SPEICHER_VOR_LOESCHEN)));
          localStorage.removeItem(SPEICHER_VOR_LOESCHEN);
          speichern();
          aufbauen();
          start('Lernstand wiederhergestellt.');
        } catch (e) {
          meldung.textContent = 'Wiederherstellen ging nicht.';
        }
      }, 'zweit') : null,
      el('p', { class: 'unter klein', text: zeilen.length + ' Erreger · ' + alleKarten.length + ' Karten im Umfang · Stand ' + ERREGER_STAND }));
  }

  // Eigener Bildschirm statt Browser-Dialog, damit nichts durch einen schnellen Tipp verloren geht.
  function loeschenFragen() {
    const anzahl = Object.keys(stand.karten).length;
    zeigen(
      el('h1', { text: 'Wirklich alles löschen?' }),
      el('p', { class: 'unter', text: anzahl + ' beantwortete Karten, ' + stand.eingefuehrt.length + ' eingeführte Erreger und der Rekord werden gelöscht. Umfang und Einstellungen bleiben.' }),
      knopf('Ja, alles löschen', () => {
        // Der alte Stand bleibt einmal liegen, damit ein Versehen rueckgaengig zu machen ist.
        try {
          localStorage.setItem(SPEICHER_VOR_LOESCHEN, JSON.stringify(stand));
        } catch (e) {
          speicherOk = false;
        }
        K.zuruecksetzen(stand);
        speichern();
        aufbauen();
        start('Lernstand gelöscht. Rückgängig unter Einstellungen.');
      }, 'schlecht-knopf'),
      knopf('Abbrechen', einstellungen, 'leise'));
  }

  // Offline-Faehigkeit nur, wenn die Seite von einem Server kommt; als Datei geht das nicht.
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  start();
})();
