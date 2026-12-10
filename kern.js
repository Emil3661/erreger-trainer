// Lernlogik des Erreger-Trainers, ohne Bildschirmbezug und deshalb einzeln testbar.
// Rein: Erregerzeilen, Lernstand, Tippantworten. Raus: Karten, Runden, Bewertungen.
const Kern = (() => {
  const MIN = 60 * 1000;
  const TAG = 24 * 60 * MIN;

  // ---------- Text vergleichbar machen ----------
  // Gleicht Schreibvarianten an, damit Zystizerkose und Cysticercose dasselbe Wort sind.
  function normal(text) {
    return String(text).toLowerCase()
      .replace(/ß/g, 'ss').replace(/ä/g, 'e').replace(/ö/g, 'e').replace(/ü/g, 'u')
      .replace(/æ|ae/g, 'e').replace(/œ|oe/g, 'e').replace(/ue/g, 'u')
      .replace(/β/g, 'beta').replace(/α/g, 'alpha').replace(/γ/g, 'gamma')
      .replace(/ph/g, 'f').replace(/th/g, 't').replace(/rh/g, 'r')
      .replace(/c(?!h)/g, 'k').replace(/z/g, 'k').replace(/y/g, 'i')
      .replace(/[^a-z0-9+\-,. ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Woerter ohne Unterscheidungskraft zaehlen beim Vergleich nicht mit.
  const FUELL = new Set(['im', 'in', 'der', 'die', 'das', 'den', 'dem', 'des', 'mit', 'und', 'oder', 'bei', 'durch', 'aus', 'von', 'auf', 'nur', 'nach', 'an', 'am', 'als', 'zur', 'zum', 'zu', 'um', 'so', 'es', 'ein', 'eine', 'einer', 'dann', 'auch', 'meist', 'oft', 'beispiel', 'sehr', 'unter', 'uber', 'bis', 'fur', 'ab'].map(normal));
  // Verneinungen kehren eine Aussage um und werden deshalb am Folgewort vermerkt.
  const VERNEINT = new Set(['kein', 'keine', 'keinen', 'keiner', 'nicht', 'ohne', 'nie', 'kaum'].map(normal));
  // Sagen allein nichts aus: "Kokken" unterscheidet "Kokken in Haufen" nicht von "Kokken in Ketten".
  const ALLGEMEIN = new Set(['kokken', 'stabchen', 'hifen', 'sprosskellen', 'kolonien', 'ei', 'eier', 'larve', 'larven', 'wurm', 'kellen', 'form', 'hefen', 'hefe'].map(normal));
  // Gegenteile: Wer das eine nennt, hat das andere nicht getroffen.
  const GEGENTEIL = { positiv: 'negativ', negativ: 'positiv', aerob: 'anaerob', anaerob: 'aerob' };

  // Zerlegt in Stichwoerter; ein "!" davor heisst, das Wort steht verneint.
  function woerter(text) {
    const aus = [];
    let verneint = false;
    for (const w of normal(text).split(/[ ,.\-/]+/)) {
      if (!w || FUELL.has(w)) continue;
      if (VERNEINT.has(w)) { verneint = true; continue; }
      aus.push((verneint ? '!' : '') + w);
      verneint = false;
    }
    return aus;
  }

  // Harte Woerter tragen die Aussage allein: Zahlen, Einzelbuchstaben, Genomtypen.
  const GENOM = new Set(['ssrna', 'dsrna', 'ssdna', 'dsdna', 'rna', 'dna']);
  function istHart(w) {
    const k = w.replace(/^!/, '');
    if (ALLGEMEIN.has(k)) return false;
    return /\d/.test(k) || k.length <= 2 || GENOM.has(k);
  }

  // Gleichbedeutende Begriffe: Wer das rechte Wort tippt, trifft das linke.
  const GLEICH = {
    cestoden: ['bandwurm', 'bandwurmer', 'cestode'], trematoden: ['saugwurm', 'saugwurmer', 'egel', 'trematode'],
    nematoden: ['fadenwurm', 'fadenwurmer', 'rundwurm', 'rundwurmer', 'nematode'], flagellaten: ['geisseltierchen', 'flagellat'],
    amoben: ['rhisopoden', 'amobe', 'wurselfusser'], apikomplexa: ['sporosoen', 'apikomplexe', 'sporoso'],
    hefen: ['sprosspilke', 'sprosspils', 'hefe', 'hefepilke', 'hefepils'], schimmelpilke: ['schimmel', 'schimmelpils', 'fadenpilke'],
    dermatofiten: ['hautpilke', 'dermatofit'], pkr: ['naat', 'nukleinseure', 'nat'], naat: ['pkr'],
    serologie: ['antikorper', 'antikorpernachweis', 'igg', 'igm'], kultur: ['ankuchtung'], staf: ['staphilokokken'],
    bluthkultur: ['blutkultur'], stuhl: ['stuhlprobe'], parasiten: ['parasit'], ciliaten: ['wimperntierchen', 'ciliat'],
    milben: ['milbe'], lause: ['laus'], herpesviren: ['herpes', 'herpesvirus', 'orthoherpesviren'],
    reoviren: ['sedoreoviren'], flaviviren: ['hepaciviren'], deltaviren: ['kolmioviren'],
  };
  const GLEICH_NORMAL = {};
  for (const [k, v] of Object.entries(GLEICH)) GLEICH_NORMAL[normal(k)] = v.map(normal);

  // Tippfehlerabstand zwischen zwei Woertern.
  function abstand(a, b) {
    if (a === b) return 0;
    const z = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let vor = z[0];
      z[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const alt = z[j];
        z[j] = Math.min(z[j] + 1, z[j - 1] + 1, vor + (a[i - 1] === b[j - 1] ? 0 : 1));
        vor = alt;
      }
    }
    return z[b.length];
  }

  // Kurze Woerter muessen exakt stimmen, lange vertragen ein bis zwei Tippfehler.
  function wortPasst(getipptRoh, zielRoh) {
    if (getipptRoh === zielRoh) return true;
    // Verneintes passt nur zu Verneintem.
    if (getipptRoh.startsWith('!') !== zielRoh.startsWith('!')) return false;
    const getippt = getipptRoh.replace(/^!/, '');
    const ziel = zielRoh.replace(/^!/, '');
    if (getippt === ziel) return true;
    if (istHart(getippt) || istHart(ziel)) return false;
    // "unbehuellt" ist das Gegenteil von "behuellt", kein Tippfehler davon.
    if (getippt === 'un' + ziel || ziel === 'un' + getippt) return false;
    const n = ziel.length;
    if (n >= 5 && abstand(getippt, ziel) <= (n >= 10 ? 2 : 1)) return true;
    // Zusammengesetzte Woerter: Der getippte Teil muss den groessten Teil des Ziels abdecken.
    if (getippt.length >= 5 && ziel.includes(getippt) && getippt.length / n >= 0.6) return true;
    if (n >= 5 && getippt.includes(ziel) && n / getippt.length >= 0.6) return true;
    return false;
  }

  function trifftWort(getippteWoerter, ziel) {
    const verneint = ziel.startsWith('!') ? '!' : '';
    const varianten = [ziel, ...(GLEICH_NORMAL[ziel.replace(/^!/, '')] || []).map(v => verneint + v)];
    return getippteWoerter.some(g => varianten.some(v => wortPasst(g, v)));
  }

  // Ein Atom gilt als getroffen, wenn etwa die Haelfte seiner Stichwoerter genannt ist.
  // "erlaubt" nennt harte Woerter der uebrigen Atome derselben Karte, die in der Antwort stehen duerfen.
  function trifftAtom(antwort, atom, erlaubt = []) {
    const ziel = woerter(atom);
    const getippt = woerter(antwort);
    if (!ziel.length || !getippt.length) return false;
    // Ein genanntes Gegenteil schliesst das Atom aus: "ssRNA negativ" ist nicht "ssRNA positiv".
    if (ziel.some(w => GEGENTEIL[w] && getippt.includes(GEGENTEIL[w]))) return false;
    // Harte Woerter: die Haelfte muss stimmen, und kein getipptes darf fehl am Platz sein.
    // So gilt "Typ 1, 2" fuer "Typen 1, 2, 3", aber weder "Typ 2" fuer "Typ 3" noch "Lancefield B" fuer A.
    const hart = ziel.filter(istHart);
    if (hart.length) {
      const getipptHart = getippt.filter(istHart);
      if (getipptHart.some(w => !hart.includes(w) && !erlaubt.includes(w))) return false;
      if (hart.filter(w => getippt.includes(w)).length < Math.ceil(hart.length / 2)) return false;
    }
    // Weiche Woerter ohne Aussagekraft zaehlen nur, wenn das Atom aus nichts anderem besteht.
    const weich = ziel.filter(w => !istHart(w));
    const aussage = weich.filter(w => !ALLGEMEIN.has(w.replace(/^!/, '')));
    const zaehlt = aussage.length ? aussage : weich;
    if (!zaehlt.length) return true;
    const treffer = zaehlt.filter(w => trifftWort(getippt, w)).length;
    return treffer >= Math.max(1, Math.floor(zaehlt.length / 2));
  }

  // ---------- Antworten bewerten ----------
  // Plus/Minus und Empfindlichkeit, einschliesslich ausgeschriebener Formen.
  const WERTE = {
    '+': ['+', 'positiv', 'pos', 'ja', 'p'], '-': ['-', 'negativ', 'neg', 'nein', 'n'],
    empfindlich: ['empfindlich', 'sensibel', 's', 'e', 'sensitiv'], resistent: ['resistent', 'r'],
    alpha: ['alpha', 'a', 'vergrunend', 'grun'], beta: ['beta', 'b', 'vollstandig'], gamma: ['gamma', 'g', 'keine', 'kein', 'keine hemolise'],
    variabel: ['variabel', 'wechselnd', 'v', '+/-'], 'schwach +': ['schwach', 'schwach +', 'schwach positiv', '+', 'positiv'],
    positiv: ['+', 'positiv', 'pos', 'grampositiv', 'gram positiv'], negativ: ['-', 'negativ', 'neg', 'gramnegativ', 'gram negativ'],
    'säurefest': ['säurefest', 'saeurefest', 'saurefest', 'sauerfest', 'mikobakterien', 'ziehl neelsen'], labil: ['labil', 'gramlabil', 'variabel'],
    'nicht färbbar': ['nicht ferbbar', 'nicht anferbbar', 'nicht darstellbar', 'keine', 'nicht', 'ungeferbt', 'schlecht ferbbar'],
  };

  function wertPasst(antwort, wert) {
    const a = normal(antwort);
    const liste = WERTE[wert];
    if (liste) return liste.map(normal).includes(a) || liste.includes(antwort.trim());
    return trifftAtom(antwort, wert);
  }

  // Sucht in allen Erregern den Namen, dem die Eingabe am naechsten kommt.
  function namenVon(e) {
    const namen = [e.name, ...e.alias];
    const teile = e.name.split(' ');
    if (teile.length >= 2 && /^[A-Z][a-z]+$/.test(teile[0]) && !/spp\.$/.test(e.name)) namen.push(teile[0][0] + '. ' + teile.slice(1).join(' '));
    return namen;
  }

  function nameBewerten(antwort, ziel, alle) {
    const a = normal(antwort).replace(/\s+spp\.?$/, '');
    if (a.length < 2) return { richtig: false, verwechselt: null };
    let besterAbstand = Infinity;
    let beste = [];
    for (const e of alle) {
      for (const n of namenVon(e)) {
        const k = normal(n).replace(/\s+spp\.?$/, '');
        const d = abstand(a, k);
        if (d < besterAbstand) { besterAbstand = d; beste = [e]; } else if (d === besterAbstand && !beste.includes(e)) beste.push(e);
      }
    }
    const grenze = a.length >= 12 ? 2 : a.length >= 6 ? 1 : 0;
    if (besterAbstand <= grenze) {
      // Vergleich ueber die ID: Der Kernumfang arbeitet mit gekuerzten Kopien derselben Zeile.
      if (beste.some(e => e.id === ziel.id)) return { richtig: true, verwechselt: null };
      return { richtig: false, verwechselt: beste[0].id };
    }
    // Nur der Artname, sofern er eindeutig ist: "fumigatus" fuer Aspergillus fumigatus.
    const art = ziel.name.split(' ').slice(1).join(' ');
    if (art && a.length >= 5 && abstand(a, normal(art)) <= 1) {
      const auch = alle.filter(e => e.id !== ziel.id && abstand(a, normal(e.name.split(' ').slice(1).join(' '))) <= 1);
      if (!auch.length) return { richtig: true, verwechselt: null };
    }
    return { richtig: false, verwechselt: null };
  }

  // Bewertet eine Tippantwort. Ab Stufe 3 werden bei mehreren Merkmalen zwei verlangt.
  function bewerten(karte, antwort, stufe, alle) {
    const e = karte.erreger;
    if (karte.feld === 'steck' || karte.feld === 'bild') {
      const r = nameBewerten(antwort, e, alle);
      return { richtig: r.richtig, verwechselt: r.verwechselt, treffer: [] };
    }
    if (karte.feld === 'test' || karte.feld === 'gram') {
      return { richtig: wertPasst(antwort, karte.wert), verwechselt: null, treffer: [] };
    }
    const atome = karte.atome;
    const erlaubt = atome.flatMap(woerter).filter(istHart);
    const treffer = atome.filter(a => trifftAtom(antwort, a, erlaubt));
    const leicht = karte.feld === 'krank' || karte.feld === 'eig' || karte.feld === 'gruppe';
    // Im Kernumfang genuegt immer ein Merkmal.
    const noetig = !leicht && !e.kernAnsicht && stufe >= 3 ? Math.min(2, atome.length) : 1;
    return { richtig: treffer.length >= noetig, verwechselt: null, treffer };
  }

  // ---------- Umfang: Kern oder Alles ----------
  // Kopie einer Zeile ohne die Fakten, die nur zum vollen Umfang gehoeren.
  function kernZeile(e) {
    const d = e.detail || {};
    const ohne = (liste, weg) => liste.filter(a => !(weg || []).includes(a));
    return { ...e, kernAnsicht: true, form: ohne(e.form, d.form), sero: ohne(e.sero, d.sero), eig: ohne(e.eig, d.eig), dia: ohne(e.dia, d.dia), krank: ohne(e.krank, d.krank), tests: e.tests.filter(t => !(d.tests || []).includes(t.name)) };
  }

  // Die Zeilen des gewaehlten Umfangs, ohne von Hand ausgeblendete Erreger.
  function zeilenFuer(erreger, umfang, aus) {
    const weg = new Set((aus && aus.erreger) || []);
    const aktiv = erreger.filter(e => !weg.has(e.id));
    return umfang === 'alles' ? aktiv : aktiv.filter(e => e.kern).map(kernZeile);
  }

  // Karten dieser Zeilen. Zwei gleiche Steckbriefe waeren nicht zu beantworten und entfallen deshalb.
  function kartenAus(zeilen, aus) {
    const weg = new Set((aus && aus.karten) || []);
    const karten = zeilen.flatMap(kartenVon).filter(k => !weg.has(k.id));
    const haeufig = new Map();
    for (const k of karten) if (k.feld === 'steck') { const s = steckbrief(k.erreger); haeufig.set(s, (haeufig.get(s) || 0) + 1); }
    for (const k of karten) if (k.feld === 'test') k.schluesselName = k.id.split('|')[2];
    return karten.filter(k => k.feld !== 'steck' || haeufig.get(steckbrief(k.erreger)) === 1);
  }

  // ---------- Schritte zuruecknehmen und neu anfangen ----------
  const MAX_VERLAUF = 300;

  // Merkt sich, was ein Schritt ueberschrieben hat. Aeltestes faellt bei voller Liste heraus.
  function schrittMerken(stand, schritt) {
    stand.verlauf = stand.verlauf || [];
    stand.verlauf.push(schritt);
    if (stand.verlauf.length > MAX_VERLAUF) stand.verlauf.splice(0, stand.verlauf.length - MAX_VERLAUF);
  }

  // Beantwortete Karte eintragen und den alten Stand fuer das Zuruecknehmen sichern.
  function antwortBuchen(stand, karte, richtig, jetzt, text) {
    const alt = stand.karten[karte.id] || null;
    schrittMerken(stand, { art: 'karte', id: karte.id, alt, text: text || karte.erreger.name });
    stand.karten[karte.id] = eintragen(alt || neuerStand(), karte, richtig, jetzt);
  }

  // Neuer Erreger gilt ab jetzt als eingefuehrt; Tageszaehler wird fuer das Zuruecknehmen mitgesichert.
  function einfuehrungBuchen(stand, e, jetzt) {
    schrittMerken(stand, { art: 'neu', id: e.id, neuHeute: stand.neuHeute, neuAm: stand.neuAm, text: e.name + ' · neu' });
    const heute = tagVon(jetzt);
    stand.neuHeute = (stand.neuAm === heute ? stand.neuHeute : 0) + 1;
    stand.neuAm = heute;
    if (!stand.eingefuehrt.includes(e.id)) stand.eingefuehrt.push(e.id);
  }

  // Blendet eine Frage oder einen ganzen Erreger aus.
  function ausblendenBuchen(stand, typ, id, text) {
    stand.aus = stand.aus || { karten: [], erreger: [] };
    schrittMerken(stand, { art: 'aus', typ, id, text: text + ' · ausgeblendet' });
    if (!stand.aus[typ].includes(id)) stand.aus[typ].push(id);
  }

  // Nimmt den letzten Schritt zurueck und gibt ihn zurueck; ohne Verlauf kommt null.
  function schrittZurueck(stand) {
    const s = (stand.verlauf || []).pop();
    if (!s) return null;
    if (s.art === 'karte') {
      if (s.alt) stand.karten[s.id] = s.alt;
      else delete stand.karten[s.id];
    } else if (s.art === 'neu') {
      stand.eingefuehrt = stand.eingefuehrt.filter(id => id !== s.id);
      stand.neuHeute = s.neuHeute;
      stand.neuAm = s.neuAm;
    } else if (s.art === 'aus') {
      stand.aus[s.typ] = stand.aus[s.typ].filter(id => id !== s.id);
    }
    return s;
  }

  // Loescht den gesamten Lernstand. Einstellungen und ausgeblendete Fragen bleiben.
  function zuruecksetzen(stand) {
    Object.assign(stand, { karten: {}, eingefuehrt: [], neuHeute: 0, neuAm: '', rekord: 0, verlauf: [] });
  }

  // ---------- Karten aus den Erregerzeilen ----------
  // Stufe gibt an, wann eine Karte freigeschaltet wird: erst Einordnung, zuletzt das Erkennen.
  function kartenVon(e) {
    const k = [];
    const neu = (feld, stufe, extra) => k.push({ id: e.id + '|' + feld + (extra.schluessel ? '|' + extra.schluessel : ''), erreger: e, feld, stufe, ...extra });
    // Gefragt ist nur der letzte Teil der Gruppe, sonst zaehlte schon "Viren" als richtig.
    // "Matonaviren, früher Togaviren" laesst beide Namen gelten.
    neu('gruppe', 0, { frage: 'Zu welcher Gruppe gehört ' + e.name + '?', atome: gruppenNamen(e.gruppe), anzeige: e.gruppe });
    if (e.gram) neu('gram', 0, { frage: e.name + ': Gramverhalten?', wert: e.gram, anzeige: e.gram });
    if (e.form.length) neu('form', 0, { frage: e.bereich === 'Virus' ? e.name + ': Genom, Hülle, Gestalt?' : 'Wie sieht ' + e.name + ' aus?', atome: e.form, anzeige: e.form.join(' · ') });
    for (const t of e.tests) neu('test', 1, { schluessel: t.name, frage: e.name + ': ' + t.name + '?', wert: t.wert, anzeige: t.name + ' ' + t.wert });
    if (e.sero.length) neu('sero', 1, { frage: e.name + ': Serogruppen oder Typen?', atome: e.sero, anzeige: e.sero.join(' · ') });
    if (e.dia.length) neu('dia', 2, { frage: 'Wie weist man ' + e.name + ' nach?', atome: e.dia, anzeige: e.dia.join(' · ') });
    if (e.eig.length) neu('eig', 2, { frage: 'Was ist typisch für ' + e.name + '?', atome: e.eig, anzeige: e.eig.join(' · ') });
    if (e.krank.length) neu('krank', 2, { frage: 'Welche Krankheit macht ' + e.name + '?', atome: e.krank, anzeige: e.krank.join(' · ') });
    if (steckbrief(e)) neu('steck', 3, { frage: 'Welcher Erreger?', atome: [], anzeige: e.name });
    // Gefragt wird nur, wo das Bild den Erreger wirklich verraet; sonst dient es nur zum Ansehen.
    if (e.bild && e.bild.abfragen) neu('bild', 3, { frage: 'Was ist das?', atome: [], anzeige: e.name });
    return k;
  }

  function gruppenNamen(gruppe) {
    return letzterTeil(gruppe).split(', früher ').map(s => s.trim());
  }

  // Beschreibung ohne Namen fuer die Frage "Welcher Erreger?". Namen im Text werden geschwaerzt.
  function steckbrief(e) {
    const zeilen = [];
    if (e.gram) zeilen.push('Gram ' + e.gram);
    if (e.form.length) zeilen.push(e.form.join(' · '));
    if (e.tests.length) zeilen.push(e.tests.map(t => t.name + ' ' + t.wert).join(' · '));
    if (e.sero.length) zeilen.push(e.sero.join(' · '));
    // Eigenschaften machen nah verwandte Erreger unterscheidbar.
    if (e.eig.length) zeilen.push(e.eig.slice(0, 2).join(' · '));
    return schwaerzen(zeilen.join('\n'), e);
  }

  function schwaerzen(text, e) {
    let t = text;
    for (const n of namenVon(e)) {
      const muster = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      t = t.replace(new RegExp(muster, 'gi'), '…');
    }
    return t;
  }

  // ---------- Wiederholung planen ----------
  const STUFEN = [0, 10 * MIN, TAG, 3 * TAG, 7 * TAG];

  // Seltene Erreger kommen oefter, Krankheit ist nur grob gefragt und kommt seltener.
  function faktor(karte) {
    let f = 1;
    if (karte.erreger.selten) f *= 0.7;
    if (karte.feld === 'krank') f *= 1.3;
    return f;
  }

  function neuerStand() {
    return { s: 0, due: 0, iv: 0, ease: 2.3, luecken: 0, serie: 0, gesehen: 0, richtig: 0 };
  }

  // Schreibt das Ergebnis einer Antwort in den Lernstand der Karte.
  function eintragen(stand, karte, richtig, jetzt) {
    const st = { ...stand, gesehen: stand.gesehen + 1, zuletzt: jetzt };
    if (richtig) {
      st.richtig += 1;
      st.serie = 0;
      st.s += 1;
      const basis = st.s < STUFEN.length ? STUFEN[st.s] : Math.max(stand.iv, STUFEN[STUFEN.length - 1]) * st.ease;
      st.iv = st.s === 1 ? basis : basis * faktor(karte);
      st.due = jetzt + st.iv;
    } else {
      st.luecken += 1;
      st.serie = (stand.serie || 0) + 1;
      st.ease = Math.max(1.3, st.ease - 0.2);
      // Zweimal in Folge falsch: zurueck zur Einstiegsform mit Auswahl.
      st.s = st.serie >= 2 ? 0 : Math.max(1, st.s - 2);
      st.iv = 10 * MIN;
      st.due = jetzt + 10 * MIN;
    }
    return st;
  }

  // Dringlichkeit: Je weiter eine Karte relativ zu ihrem Abstand ueberfaellig ist, desto eher kommt sie.
  function dringlichkeit(karte, st, jetzt) {
    const ueber = (jetzt - st.due) / Math.max(st.iv, 10 * MIN);
    const gewicht = (karte.erreger.selten ? 1.25 : 1) * (1 + Math.min(st.luecken, 5) * 0.1) * (1 + Math.min(karte.erreger.rel || 0, 20) * 0.02);
    return ueber * gewicht + gewicht * 0.01;
  }

  // Reihenfolge fuer neue Erreger: zuerst die gewaehlten Bereiche im Wechsel, innerhalb nach Altfragen.
  function neueReihenfolge(erreger, bereiche) {
    const stapel = bereiche.map(b => erreger.filter(e => e.bereich === b).sort((x, y) => (y.rel || 0) - (x.rel || 0)));
    const aus = [];
    const paare = [[0, 1], [2], [3]];
    for (const gruppe of paare) {
      const aktive = gruppe.map(i => stapel[i]).filter(Boolean).map(s => [...s]);
      while (aktive.some(s => s.length)) for (const s of aktive) if (s.length) aus.push(s.shift());
    }
    return aus;
  }

  // Schaltet die naechste Kartenstufe frei, sobald alle bisherigen einmal richtig waren.
  function freieKarten(karten, staende) {
    let stufe = 0;
    for (let i = 0; i <= 3; i++) {
      const dieser = karten.filter(k => k.stufe === i);
      stufe = i;
      if (dieser.length && !dieser.every(k => (staende[k.id] && staende[k.id].richtig > 0))) break;
    }
    return karten.filter(k => k.stufe <= stufe);
  }

  function tagVon(ms) {
    const d = new Date(ms);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  // Baut eine Runde: Faelliges zuerst, dann Neues, aehnliche Erreger nebeneinander.
  function rundeBauen(alle, stand, opt, jetzt) {
    const groesse = opt.groesse || 12;
    const staende = stand.karten;
    const nachErreger = new Map();
    for (const k of alle) {
      if (!nachErreger.has(k.erreger.id)) nachErreger.set(k.erreger.id, []);
      nachErreger.get(k.erreger.id).push(k);
    }
    const bekannt = new Set(stand.eingefuehrt || []);
    const faellig = [];
    const bald = [];
    const offenNeu = [];
    for (const id of bekannt) {
      const karten = nachErreger.get(id);
      if (!karten || !opt.bereiche.includes(karten[0].erreger.bereich)) continue;
      for (const k of freieKarten(karten, staende)) {
        const st = staende[k.id];
        if (!st || !st.gesehen) offenNeu.push(k);
        else if (st.due <= jetzt) faellig.push(k);
        else if (st.due <= jetzt + TAG) bald.push(k);
      }
    }
    faellig.sort((a, b) => dringlichkeit(b, staende[b.id], jetzt) - dringlichkeit(a, staende[a.id], jetzt));

    // Neue Erreger nur, solange kein grosser Rueckstand besteht und das Tageslimit frei ist.
    // Ein Viertel der Runde bleibt dann fuer sie reserviert, sonst kaeme nie etwas Neues dazu.
    const heute = tagVon(jetzt);
    const heuteNeu = stand.neuAm === heute ? (stand.neuHeute || 0) : 0;
    const rueckstand = faellig.length > (opt.maxRueckstand || 60);
    const frei = rueckstand ? 0 : Math.max(0, (opt.neuProTag == null ? 6 : opt.neuProTag) - heuteNeu);
    const pool = frei ? neueReihenfolge([...nachErreger.values()].map(k => k[0].erreger).filter(e => opt.bereiche.includes(e.bereich) && !bekannt.has(e.id)), opt.bereiche) : [];
    const reserviert = pool.length ? Math.ceil(groesse / 4) : 0;

    const gewaehlt = faellig.slice(0, groesse - reserviert);

    // Freigeschaltete, aber noch nie gefragte Karten bekannter Erreger.
    for (const k of offenNeu) { if (gewaehlt.length >= groesse - reserviert) break; gewaehlt.push(k); }

    const einfuehren = [];
    for (const e of pool) {
      if (einfuehren.length >= Math.min(frei, 3) || gewaehlt.length >= groesse) break;
      einfuehren.push(e);
      for (const k of freieKarten(nachErreger.get(e.id), staende)) { if (gewaehlt.length < groesse) gewaehlt.push(k); }
    }

    // Aehnliche Erreger mischen: Restplaetze mit bald faelligen Nachbarn derselben Gruppe fuellen.
    const cluster = new Set(gewaehlt.flatMap(k => k.erreger.cluster));
    for (const k of bald) {
      if (gewaehlt.length >= groesse) break;
      if (k.erreger.cluster.some(c => cluster.has(c)) && !gewaehlt.includes(k)) gewaehlt.push(k);
    }
    return { karten: mischen(gewaehlt), einfuehren, faellig: faellig.length };
  }

  // Sortiert aehnliche Erreger nacheinander, ohne denselben Erreger zweimal direkt hintereinander.
  function mischen(karten) {
    const rest = [...karten].sort((a, b) => (a.erreger.cluster[0] || '').localeCompare(b.erreger.cluster[0] || ''));
    const aus = [];
    while (rest.length) {
      const letzte = aus[aus.length - 1];
      let i = letzte ? rest.findIndex(k => k.erreger !== letzte.erreger) : 0;
      if (i < 0) i = 0;
      aus.push(rest.splice(i, 1)[0]);
    }
    return aus;
  }

  // Auswahlfragen zum Einstieg: falsche Optionen aus aehnlichen Erregern, nie aus der eigenen Zeile.
  function optionen(karte, alleErreger, zufall = Math.random) {
    const e = karte.erreger;
    const richtigText = karte.feld === 'test' || karte.feld === 'gram' ? null : (karte.atome.length ? karte.atome[Math.floor(zufall() * karte.atome.length)] : e.name);
    if (!richtigText) return null;
    const naehe = alleErreger.filter(x => x !== e && x.cluster.some(c => e.cluster.includes(c)));
    const weit = alleErreger.filter(x => x !== e && x.bereich === e.bereich && !naehe.includes(x));
    const eigene = new Set((karte.atome.length ? karte.atome : [e.name]).map(normal));
    const auswahl = [];
    const quelle = (x) => {
      if (karte.feld === 'steck' || karte.feld === 'bild') return [x.name];
      if (karte.feld === 'gruppe') return gruppenNamen(x.gruppe).slice(0, 1);
      return x[karte.feld] || [];
    };
    for (const liste of [naehe, weit]) {
      const gemischt = [...liste].sort(() => zufall() - 0.5);
      for (const x of gemischt) {
        const kandidaten = quelle(x).filter(a => !eigene.has(normal(a)) && !auswahl.includes(a) && !karte.atome.some(o => trifftAtom(a, o)));
        if (kandidaten.length) auswahl.push(kandidaten[Math.floor(zufall() * kandidaten.length)]);
        if (auswahl.length >= 3) break;
      }
      if (auswahl.length >= 3) break;
    }
    const alleOpt = [richtigText, ...auswahl].sort(() => zufall() - 0.5);
    return { optionen: alleOpt, richtig: richtigText };
  }

  // ---------- Blitzrunde: nur Gelerntes, stimmt oder stimmt nicht ----------
  // Falsche Aussagen entstehen nur aus sicheren Gegenteilen: Testergebnis gedreht,
  // Gramverhalten gedreht, Gruppe eines anderen Zweiges. So entsteht keine falsche Falschaussage.
  function blitzKarten(alle, staende) {
    return alle.filter(k => (staende[k.id] && staende[k.id].s >= 3) && ((k.feld === 'test' && (k.wert === '+' || k.wert === '-')) || (k.feld === 'gram' && (k.wert === 'positiv' || k.wert === 'negativ')) || k.feld === 'gruppe'));
  }

  function blitzAussage(karte, alleErreger, zufall = Math.random) {
    const stimmt = zufall() < 0.5;
    const e = karte.erreger;
    if (karte.feld === 'test') {
      const name = karte.wert === '+' ? '-' : '+';
      return { text: e.name + ': ' + karte.schluesselName + ' ' + (stimmt ? karte.wert : name), stimmt };
    }
    if (karte.feld === 'gram') {
      const gegen = karte.wert === 'positiv' ? 'negativ' : 'positiv';
      return { text: e.name + ': gram' + (stimmt ? karte.wert : gegen), stimmt };
    }
    if (stimmt) return { text: e.name + ': ' + letzterTeil(e.gruppe), stimmt };
    const andere = alleErreger.filter(x => x.bereich === e.bereich && letzterTeil(x.gruppe) !== letzterTeil(e.gruppe));
    if (!andere.length) return { text: e.name + ': ' + letzterTeil(e.gruppe), stimmt: true };
    return { text: e.name + ': ' + letzterTeil(andere[Math.floor(zufall() * andere.length)].gruppe), stimmt: false };
  }

  function letzterTeil(gruppe) {
    return gruppe.split(' > ').pop();
  }

  // Lernfortschritt je Erreger von 0 bis 1 fuer die Uebersicht.
  function fortschritt(karten, staende) {
    if (!karten.length) return 0;
    const summe = karten.reduce((n, k) => n + Math.min((staende[k.id] ? staende[k.id].s : 0), 4) / 4, 0);
    return summe / karten.length;
  }

  return { kernZeile, zeilenFuer, kartenAus, schrittMerken, antwortBuchen, einfuehrungBuchen, ausblendenBuchen, schrittZurueck, zuruecksetzen, MIN, TAG, normal, woerter, abstand, trifftAtom, wertPasst, nameBewerten, bewerten, kartenVon, steckbrief, schwaerzen, neuerStand, eintragen, rundeBauen, neueReihenfolge, freieKarten, optionen, blitzKarten, blitzAussage, letzterTeil, fortschritt, tagVon };
})();
if (typeof module !== 'undefined') module.exports = Kern;
