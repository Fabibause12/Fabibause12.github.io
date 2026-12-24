/* Mahjong gegen drei Bots, Hongkong-Regeln, mit Fan-Wertung,
   Lernhilfen und Mandarin-Aussprache. Die Regeln stecken in mahjong-regeln.js. */
(function () {
  "use strict";

  var tisch = document.getElementById("mjTisch");
  if (!tisch || !window.MahjongRegeln) return;

  var R = window.MahjongRegeln;
  var t = window.i18n.t;

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;";
    });
  }
  function nameVon(x) { var i = R.info(x); return t(i.de, i.en); }

  /* ---------- Einstellungen ---------- */

  var opt = { minFan: 3, sprechen: true, offen: false, tempo: "normal", hilfe: "viel", stimme: "aufnahme" };
  try {
    var gemerkt = JSON.parse(localStorage.getItem("mahjong") || "null");
    if (gemerkt) Object.keys(opt).forEach(function (k) { if (k in gemerkt) opt[k] = gemerkt[k]; });
  } catch (e) { /* privates Fenster */ }
  function merken() { try { localStorage.setItem("mahjong", JSON.stringify(opt)); } catch (e) { /* egal */ } }

  var TEMPO = { langsam: 1500, normal: 850, schnell: 350, test: 1 };
  function pause() {
    var ms = TEMPO[opt.tempo] || 850;
    if (opt.sprechen && ms < 900) ms = 900;
    return schlaf(ms);
  }

  /* ---------- Aussprache ---------- */

  var sprachOk = "speechSynthesis" in window;
  var stimme = null, stimmen = [], geraetStimme = false;

  /* ---------- Aufnahmen (klingen auf jedem Geraet gleich) ---------- */

  var TON = window.MahjongTon || [];
  var AC = window.AudioContext || window.webkitAudioContext;
  var audio = null, puffer = {}, quelle = null;
  // iOS: auch bei Stummschalter abspielen
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* egal */ }
  function audioStart() {
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state === "suspended") audio.resume();
  }
  document.addEventListener("touchend", audioStart, { passive: true });
  document.addEventListener("click", audioStart);
  function datei(i) { return "./assets/mahjong/ton/" + ("00" + i).slice(-3) + ".mp3"; }
  function lade(i) {
    if (!puffer[i]) {
      puffer[i] = fetch(datei(i)).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
        return new Promise(function (ok, nein) { audio.decodeAudioData(b, ok, nein); });
      });
      puffer[i].catch(function () { delete puffer[i]; });
    }
    return puffer[i];
  }
  function vorladen() { if (audio) for (var i = 0; i < 42 && i < TON.length; i++) lade(i); }
  function spieleTon(zh) {
    var i = TON.indexOf(zh);
    if (i < 0 || !AC) return false;
    audioStart();
    lade(i).then(function (buf) {
      if (quelle) { try { quelle.stop(); } catch (e) { /* schon fertig */ } }
      var q = audio.createBufferSource();
      q.buffer = buf; q.connect(audio.destination); q.start(0);
      quelle = q;
    }).catch(function () { /* keine Aufnahme, dann eben still */ });
    return true;
  }

  /* Natuerlich klingende Stimmen nach oben: Premium/Erweitert (iPhone, Mac),
     Natural/Online (Edge), Google (Chrome). Kantonesisch (zh-HK) nicht. */
  function stimmWert(v) {
    var n = v.name + " " + (v.voiceURI || ""), w = 0;
    if (/^zh[-_]CN|^cmn/i.test(v.lang)) w += 20;
    else if (/^zh[-_](TW|Hans|SG)/i.test(v.lang)) w += 10;
    if (/premium/i.test(n)) w += 40;
    if (/natural|neural/i.test(n)) w += 38;
    if (/enhanced|erweitert|verbessert/i.test(n)) w += 30;
    if (/google/i.test(n)) w += 25;
    if (/online/i.test(n)) w += 10;
    if (/compact|kompakt|eloquence/i.test(n)) w -= 15;
    if (v.localService === false) w += 2;
    return w;
  }

  function stimmeSuchen() {
    var vs = sprachOk ? speechSynthesis.getVoices() : [];
    stimmen = vs.filter(function (v) { return /^(zh|cmn)/i.test(v.lang) && !/HK|yue/i.test(v.lang); })
      .sort(function (a, b) { return stimmWert(b) - stimmWert(a); });
    var gewaehlt = stimmen.filter(function (v) { return v.voiceURI === opt.stimme; })[0];
    geraetStimme = !!gewaehlt;
    stimme = gewaehlt || stimmen[0] || null;
    var wahl = el("mjStimmeWahl");
    if (wahl) {
      wahl.innerHTML = '<option value="aufnahme"' + (geraetStimme ? "" : " selected") + ">" +
        t("Aufnahme (KI-Stimme, empfohlen)", "Recording (AI voice, recommended)") + "</option>" + stimmen.map(function (v) {
        return '<option value="' + esc(v.voiceURI) + '"' + (v === stimme ? " selected" : "") + ">" +
          t("Gerät: ", "Device: ") + esc(v.name.replace(/\s*\(.*?(Chinese|Chinesisch|China|中文).*?\)/i, "")) + " (" + esc(v.lang) + ")</option>";
      }).join("");
    }
  }
  if (sprachOk) speechSynthesis.onvoiceschanged = stimmeSuchen;
  function sprich(zh, immer) {
    if ((!opt.sprechen && !immer) || !zh) return;
    if (!geraetStimme && spieleTon(zh)) return;
    if (!sprachOk) return;
    if (speechSynthesis.speaking && !immer && speechSynthesis.pending) speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(zh);
    u.lang = "zh-CN";
    if (stimme) u.voice = stimme;
    u.rate = 0.85;
    speechSynthesis.speak(u);
  }

  /* ---------- Steine zeichnen ---------- */

  var LAGE = {
    1: [[30, 40]],
    2: [[30, 22], [30, 58]],
    3: [[17, 21], [30, 41], [43, 61]],
    4: [[18, 22], [42, 22], [18, 58], [42, 58]],
    5: [[17, 19], [43, 19], [30, 40], [17, 61], [43, 61]],
    6: [[19, 16], [41, 16], [19, 40], [41, 40], [19, 64], [41, 64]],
    7: [[15, 17], [30, 23], [45, 29], [19, 48], [41, 48], [19, 66], [41, 66]],
    8: [[19, 12], [41, 12], [19, 31], [41, 31], [19, 50], [41, 50], [19, 69], [41, 69]],
    9: [[15, 16], [30, 16], [45, 16], [15, 40], [30, 40], [45, 40], [15, 64], [30, 64], [45, 64]]
  };
  var BLAU = "#1d4f9c", GRUEN = "#17763a", ROT = "#c22a22";
  var KREIS_R = { 1: 15, 2: 11, 3: 9, 4: 9, 5: 8.5, 6: 8, 7: 6.8, 8: 6.6, 9: 6.8 };

  function kreisFarbe(n, i) {
    if (n === 1) return ROT;
    if (n === 3) return [BLAU, ROT, GRUEN][i];
    if (n === 5) return i === 2 ? ROT : (i % 3 ? BLAU : GRUEN);
    if (n === 6) return i < 2 ? GRUEN : ROT;
    if (n === 7) return i < 3 ? GRUEN : ROT;
    if (n === 9) return [BLAU, ROT, GRUEN][Math.floor(i / 3)];
    return i % 2 ? GRUEN : BLAU;
  }

  var WIND_KURZ = { de: ["O", "S", "W", "N"], en: ["E", "S", "W", "N"] };

  function steinSvg(x) {
    var innen = "", ecke = "";
    var lang = window.i18n.lang();
    if (x < 27) {
      var n = R.wert(x), f = R.farbe(x);
      ecke = String(n);
      if (f === 0) {
        innen = '<text x="30" y="40" class="zh" font-size="30" fill="#1b1b1b">' + ["一", "二", "三", "四", "伍", "六", "七", "八", "九"][n - 1] + "</text>" +
                '<text x="30" y="76" class="zh" font-size="30" fill="' + ROT + '">萬</text>';
      } else if (f === 1) {
        LAGE[n].forEach(function (p, i) {
          var r = KREIS_R[n], c = kreisFarbe(n, i);
          innen += '<circle cx="' + p[0] + '" cy="' + (p[1] + 4) + '" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + (r > 9 ? 3 : 2.2) + '"/>' +
                   '<circle cx="' + p[0] + '" cy="' + (p[1] + 4) + '" r="' + (r * 0.42) + '" fill="' + c + '"/>';
        });
      } else {
        if (n === 1) {
          // 1 Bambus: der Vogel (幺鸡 yāo jī) wie auf den meisten echten Saetzen
          innen = '<path d="M24 52 C14 58 9 68 8 78 C14 72 18 68 22 66 C18 72 17 78 18 82 C22 74 26 69 30 64 Z" fill="' + BLAU + '"/>' +
                  '<path d="M22 54 C15 62 13 70 13 76 C18 68 22 64 27 60 Z" fill="' + GRUEN + '"/>' +
                  '<ellipse cx="33" cy="48" rx="11" ry="15" transform="rotate(25 33 48)" fill="' + GRUEN + '"/>' +
                  '<path d="M27 42 C33 40 40 46 39 56 C34 56 28 52 27 42 Z" fill="' + ROT + '"/>' +
                  '<path d="M29 46 C33 46 36 49 36 53" fill="none" stroke="#fff" stroke-width="1.2"/>' +
                  '<circle cx="40" cy="28" r="7.5" fill="' + GRUEN + '"/>' +
                  '<path d="M37 21 C37 16 40 14 43 15 C41 17 41 19 42 21 Z" fill="' + ROT + '"/>' +
                  '<path d="M47 27 L54 29.5 L47 31.5 Z" fill="#e39a1a"/>' +
                  '<circle cx="42.5" cy="26.5" r="2.3" fill="#fff"/><circle cx="43" cy="26.6" r="1.2" fill="#1b1b1b"/>' +
                  '<path d="M33 62 L31 73 M38 61 L38 73" stroke="' + ROT + '" stroke-width="1.8" stroke-linecap="round"/>' +
                  '<rect x="18" y="73" width="32" height="5" rx="2.5" fill="' + GRUEN + '"/>' +
                  '<path d="M34 73v5" stroke="#fff" stroke-width="1"/>';
        } else {
          var h = n <= 4 ? 26 : n <= 6 ? 20 : n === 9 ? 18 : 15;
          LAGE[n].forEach(function (p, i) {
            var c = (n === 5 && i === 2) || (n === 7 && i === 0) || (n === 9 && i % 3 === 1) ? ROT : GRUEN;
            innen += '<rect x="' + (p[0] - 3.2) + '" y="' + (p[1] + 4 - h / 2) + '" width="6.4" height="' + h + '" rx="3" fill="' + c + '"/>' +
                     '<path d="M' + (p[0] - 3.2) + " " + (p[1] + 4) + "h6.4" + '" stroke="#fff" stroke-width="1.3"/>';
          });
        }
      }
    } else if (x < 34) {
      var e = R.info(x);
      if (x === 33) {
        innen = '<rect x="13" y="18" width="34" height="50" rx="3" fill="none" stroke="' + BLAU + '" stroke-width="3"/>' +
                '<rect x="18" y="23" width="24" height="40" rx="2" fill="none" stroke="' + BLAU + '" stroke-width="1.4"/>';
      } else {
        var farbeH = x === 31 ? ROT : x === 32 ? GRUEN : "#1b1b1b";
        innen = '<text x="30" y="60" class="zh" font-size="36" fill="' + farbeH + '">' + e.face + "</text>";
      }
      ecke = x < 31 ? WIND_KURZ[lang][x - 27] : "";
    } else {
      var b = R.info(x), num = (x - 34) % 4 + 1;
      innen = '<text x="30" y="58" class="zh" font-size="32" fill="' + (x < 38 ? ROT : BLAU) + '">' + b.face + "</text>";
      ecke = String(num);
    }
    return '<svg viewBox="0 0 60 88" aria-hidden="true">' +
      (ecke ? '<text x="6" y="13" class="ecke">' + ecke + "</text>" : "") + innen + "</svg>";
  }

  function stein(x, klasse, extra) {
    var i = R.info(x);
    return '<span class="tile' + (klasse ? " " + klasse : "") + '" data-t="' + x + '"' + (extra || "") +
      ' title="' + esc(t(i.de, i.en) + " · " + i.zh + " " + i.py) + '">' + steinSvg(x) + "</span>";
  }
  function ruecken(klasse) { return '<span class="tile back' + (klasse ? " " + klasse : "") + '"></span>'; }

  /* ---------- Spielzustand ---------- */

  var S = null;          // laufende Partie
  var lauf = 0;          // wird bei neuer Partie erhoeht, alte Schleifen brechen dann ab
  var warter = null;     // wartet auf eine Eingabe des Menschen
  var ABBRUCH = { abbruch: true };

  function schlaf(ms) {
    var meiner = lauf;
    return new Promise(function (ok, nein) {
      setTimeout(function () { if (meiner !== lauf) nein(ABBRUCH); else ok(); }, ms);
    });
  }
  function eingabe() {
    var meiner = lauf;
    return new Promise(function (ok, nein) {
      warter = function (v) { warter = null; if (meiner !== lauf || v === ABBRUCH) nein(ABBRUCH); else ok(v); };
    });
  }
  function antworte(v) { if (warter) warter(v); }

  function namen(i) {
    return [t("Du", "You"), t("Bot Rechts", "Bot right"), t("Bot Gegenüber", "Bot across"), t("Bot Links", "Bot left")][i];
  }
  function sitz(i) { return (i - S.geber + 4) % 4; }
  function windLabel(w) { return R.info(27 + w).face + " " + [t("Ost", "East"), t("Süd", "South"), t("West", "West"), t("Nord", "North")][w]; }

  function neuePartie() {
    lauf++;
    if (warter) antworte(ABBRUCH);
    S = { punkte: [0, 0, 0, 0], geber: 0, runde: 0, wechsel: 0, spielNr: 0, verlauf: [] };
    el("mjErgebnis").hidden = true;
    el("mjSpiel").hidden = false;
    starteSpiel();
  }

  function mischen(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  function starteSpiel() {
    var meiner = lauf;
    S.spielNr++;
    var mauer = [];
    for (var x = 0; x < 34; x++) mauer.push(x, x, x, x);
    for (var b = 34; b < 42; b++) mauer.push(b);
    S.mauer = mischen(mauer);
    S.spieler = [0, 1, 2, 3].map(function (i) {
      return { i: i, hand: [], offen: [], blumen: [], abwurf: [], bot: i !== 0, ruf: null };
    });
    S.dran = S.geber;
    S.letzterAbwurf = null;
    S.sauber = true;       // noch kein Ruf, kein Kong (fuer Himmel/Erde)
    S.abwuerfe = 0;
    S.gezogen = null;
    S.auswahl = null;
    S.modus = "warten";
    S.log = [];
    S.vorn = 0; S.hinten = 0; S.bruch = null; S.wurf = null;
    zeichne();
    ablauf().catch(function (e) {
      if (e !== ABBRUCH && meiner === lauf) { console.error(e); }
    });
  }

  function nimm(hinten) {
    var x = hinten ? S.mauer.pop() : S.mauer.shift();
    if (x != null) { if (hinten) S.hinten++; else S.vorn++; }
    return x;
  }

  async function ablauf() {
    await zeremonie();
    // Austeilen wie am echten Tisch: dreimal vier Steine, dann einer, der Geber nimmt zwei
    for (var runde = 0; runde < 3; runde++) {
      for (var d = 0; d < 4; d++) {
        var sp = S.spieler[(S.geber + d) % 4];
        for (var q = 0; q < 4; q++) sp.hand.push(nimm(false));
      }
    }
    for (var e = 0; e < 4; e++) S.spieler[(S.geber + e) % 4].hand.push(nimm(false));
    S.spieler[S.geber].hand.push(nimm(false));
    for (var k = 0; k < 4; k++) blumenTauschen(S.spieler[(S.geber + k) % 4], true);
    S.spieler.forEach(sortiere);
    S.gezogen = S.spieler[S.geber].hand[S.spieler[S.geber].hand.length - 1];
    notiz(t("Spiel ", "Hand ") + S.spielNr + " · " + t("Runde ", "Round ") + windLabel(S.runde) +
          " · " + t("Geber: ", "Dealer: ") + namen(S.geber), "庄家", "zhuāng jiā");
    S.modus = "warten";
    zeichne();
    await spielSchleife();
  }

  /* ---------- Wuerfeln vor dem Spiel ---------- */

  function dreiWuerfel() { return [1, 2, 3].map(function () { return 1 + Math.floor(Math.random() * 6); }); }
  function summe(w) { return w[0] + w[1] + w[2]; }

  async function zeremonie() {
    S.modus = "wuerfeln";
    if (S.spielNr === 1) {
      // Sitzplaetze: alle wuerfeln, die hoechste Summe wird Ost und damit Geber
      for (;;) {
        S.wurf = { art: "sitz", zeilen: [], knopf: "wuerfeln" };
        zeichne();
        await eingabe();
        S.wurf.knopf = null;
        S.wurf.zeilen.push({ i: 0, w: dreiWuerfel() });
        zeichne();
        for (var b = 1; b < 4; b++) {
          await schlaf(Math.min(TEMPO[opt.tempo] || 850, 700));
          S.wurf.zeilen.push({ i: b, w: dreiWuerfel() });
          zeichne();
        }
        var max = Math.max.apply(null, S.wurf.zeilen.map(function (z) { return summe(z.w); }));
        var beste = S.wurf.zeilen.filter(function (z) { return summe(z.w) === max; });
        if (beste.length === 1) { S.geber = beste[0].i; break; }
        S.wurf.gleich = true;
        S.wurf.knopf = "wuerfeln";
        zeichne();
        await eingabe();
      }
      S.wurf.fertig = true;
      S.wurf.knopf = "weiter";
      zeichne();
      await eingabe();
    }
    // Mauer aufbrechen: der Geber wuerfelt mit drei Wuerfeln
    S.wurf = { art: "mauer", zeilen: [], knopf: S.geber === 0 ? "wuerfeln" : null };
    zeichne();
    if (S.geber === 0) await eingabe();
    else await schlaf(Math.min(TEMPO[opt.tempo] || 850, 900));
    var w = dreiWuerfel(), n = summe(w);
    S.wurf.zeilen.push({ i: S.geber, w: w });
    var besitzer = (S.geber + n - 1) % 4;
    S.wurf.besitzer = besitzer;
    S.wurf.n = n;
    // Ring im Uhrzeigersinn: meine Mauer, dann links, gegenueber, rechts; je 18 Stapel
    var start = [0, 3, 2, 1].indexOf(besitzer) * 18;
    S.bruch = (start + Math.min(n, 17)) % 72;
    S.wurf.knopf = "verteilen";
    zeichne();
    await eingabe();
    S.wurf = null;
  }

  function sortiere(sp) { sp.hand.sort(function (a, b) { return a - b; }); }

  function blumenTauschen(sp, still) {
    var getauscht = false;
    for (;;) {
      var idx = -1;
      for (var i = 0; i < sp.hand.length; i++) if (R.istBlume(sp.hand[i])) { idx = i; break; }
      if (idx < 0) break;
      var b = sp.hand.splice(idx, 1)[0];
      sp.blumen.push(b);
      getauscht = true;
      var neu = nimm(true);
      if (neu == null) break;
      sp.hand.push(neu);
      if (!still) S.gezogen = neu;
    }
    if (getauscht) {
      sp.blumen.sort(function (a, b) { return a - b; });
      ruf(sp.i, "补花", "bǔ huā", t("Blume ersetzt", "Flower replaced"));
    }
    return getauscht;
  }

  /* Zieht einen Stein (hinten = Ersatzstein nach Kong/Blume). null, wenn die Mauer leer ist. */
  function ziehe(sp, hinten) {
    var x = nimm(hinten);
    if (x == null) return null;
    sp.hand.push(x);
    S.gezogen = x;
    if (R.istBlume(x)) blumenTauschen(sp);
    return R.istBlume(S.gezogen) ? null : S.gezogen;
  }

  /* ---------- Ansagen ---------- */

  function notiz(text, zh, py) {
    S.log.unshift({ text: text, zh: zh || "", py: py || "" });
    if (S.log.length > 40) S.log.length = 40;
  }
  function ruf(i, zh, py, text) {
    S.spieler[i].ruf = { zh: zh, py: py, n: Date.now() };
    notiz(namen(i) + ": " + text, zh, py);
    sprich(zh);
  }

  /* ---------- Sichtbare Steine (was jeder am Tisch sehen kann) ---------- */

  function sichtbar(ich) {
    var c = new Array(34).fill(0);
    S.spieler.forEach(function (sp) {
      sp.abwurf.forEach(function (a) { if (!a.genommen) c[a.t]++; });
      sp.offen.forEach(function (m) { m.steine.forEach(function (x) { c[x]++; }); });
    });
    if (ich) ich.hand.forEach(function (x) { c[x]++; });
    return c;
  }

  function sp4(sp) { return { offen: sp.offen, blumen: sp.blumen, sitz: sitz(sp.i) }; }

  function ohne(hand, x, n) {
    var h = hand.slice();
    for (var k = 0; k < (n || 1); k++) { var i = h.indexOf(x); if (i >= 0) h.splice(i, 1); }
    return h;
  }

  /* ---------- Bewertung von Abwuerfen (Bots und Tipp-Knopf) ---------- */

  function plan(sp) {
    var c = [0, 0, 0], ehren = 0;
    var alle = sp.hand.slice();
    sp.offen.forEach(function (m) { alle = alle.concat(m.steine); });
    alle.forEach(function (x) { if (x < 27) c[R.farbe(x)]++; else ehren++; });
    var f = c.indexOf(Math.max.apply(null, c));
    var andere = c[0] + c[1] + c[2] - c[f];
    var offeneFarben = {};
    sp.offen.forEach(function (m) { if (m.t < 27) offeneFarben[R.farbe(m.t)] = 1; });
    var farbeOk = Object.keys(offeneFarben).length <= 1 && (!Object.keys(offeneFarben).length || offeneFarben[f]);
    return { farbe: f, farbPlan: farbeOk && c[f] + ehren >= 8 && andere <= 5, andere: andere };
  }

  function wertvoll(sp, x) {
    return R.istDrache(x) || x === 27 + sitz(sp.i) || x === 27 + S.runde;
  }

  function gefahr() {
    // Spieler mit vielen offenen Saetzen sind vermutlich bald fertig
    return S.spieler.filter(function (sp) { return sp.offen.length >= 3; });
  }

  function abwurfListe(sp) {
    var sicht = sichtbar(sp);
    var m = sp.offen.length;
    var pl = plan(sp);
    var bedrohung = gefahr().filter(function (g) { return g !== sp; });
    var arten = [];
    sp.hand.forEach(function (x) { if (arten.indexOf(x) < 0) arten.push(x); });
    var liste = arten.map(function (x) {
      var rest = ohne(sp.hand, x);
      var c = R.zaehle(rest);
      var s = R.shanten(c, m);
      var nuetzlich = [], u = 0;
      for (var y = 0; y < 34; y++) {
        var frei = 4 - sicht[y] + (y === x ? 1 : 0);
        if (frei <= 0) continue;
        c[y]++;
        if (R.shanten(c, m) < s) { nuetzlich.push(y); u += frei; }
        c[y]--;
      }
      var wert = -s * 1000 + u * 8;
      var warten = null;
      if (s === 0) {
        warten = R.wartet(sp4(sp), rest, S.runde);
        var gut = warten.filter(function (w) { return w.fanSelbst >= opt.minFan; });
        wert += gut.length ? 250 + gut.length * 20 : -350;
      }
      var paarWert = R.zaehle(sp.hand)[x];
      if (wertvoll(sp, x) && paarWert >= 2) wert -= 90;
      if (opt.minFan > 0 && pl.farbPlan) {
        if (x < 27 && R.farbe(x) !== pl.farbe) wert += 70;
        if (R.istEhre(x) && paarWert >= 2) wert -= 30;
      }
      if (R.istEhre(x) && paarWert === 1) wert += sicht[x] >= 2 ? 25 : 10;
      if (bedrohung.length && s > 0) {
        var sicher = bedrohung.every(function (g) { return g.abwurf.some(function (a) { return a.t === x; }); });
        if (sicher) wert += 160;
        else if (R.istEhre(x) && sicht[x] >= 3) wert += 120;
      }
      return { t: x, shanten: s, ukeire: u, nuetzlich: nuetzlich, warten: warten, wert: wert };
    });
    liste.sort(function (a, b) { return b.wert - a.wert; });
    return liste;
  }

  function botAbwurf(sp) {
    var liste = abwurfListe(sp);
    // ein bisschen Zufall unter fast gleich guten Steinen
    var gut = liste.filter(function (e) { return e.wert >= liste[0].wert - 6; });
    return gut[Math.floor(Math.random() * gut.length)].t;
  }

  /* ---------- Was darf ein Spieler gerade? ---------- */

  function gewinnMoeglich(sp, gewinn, k) {
    var hand = k.selbst ? sp.hand : sp.hand.concat([gewinn]);
    var c = R.zaehle(hand);
    if (!R.istFertig(c, sp.offen.length)) return null;
    k.runde = S.runde;
    return R.bewerte(sp4(sp), hand, gewinn, k);
  }

  function kongOptionen(sp) {
    var raus = [];
    var c = R.zaehle(sp.hand);
    for (var x = 0; x < 34; x++) if (c[x] === 4) raus.push({ art: "verdeckt", t: x });
    sp.offen.forEach(function (m) {
      if (m.k === "pung" && c[m.t] >= 1) raus.push({ art: "dazu", t: m.t });
    });
    return raus;
  }

  function rufOptionen(sp, x, von) {
    var o = { gewinn: null, kong: false, pung: false, chows: [] };
    var k = { selbst: false, erde: S.sauber && S.abwuerfe === 1 && von === S.geber, letzter: false };
    var g = gewinnMoeglich(sp, x, k);
    if (g) o.gewinn = g;
    o.ungueltig = g && g.fan < opt.minFan;
    if (o.ungueltig) o.gewinn = null;
    if (!S.mauer.length) return o;
    var c = R.zaehle(sp.hand);
    if (x < 34) {
      if (c[x] >= 3) o.kong = true;
      if (c[x] >= 2) o.pung = true;
    }
    if (x < 27 && sp.i === (von + 1) % 4) {
      var w = R.wert(x);
      [[-2, -1], [-1, 1], [1, 2]].forEach(function (d) {
        var a = x + d[0], b = x + d[1];
        if (w + d[0] < 1 || w + d[1] > 9) return;
        if (c[a] && c[b]) o.chows.push([a, b, x].sort(function (p, q) { return p - q; }));
      });
    }
    return o;
  }

  /* Lohnt sich ein Ruf? Gleiche Logik fuer Bots und den Tipp. */
  function rufLohnt(sp, x, art, chow) {
    var m = sp.offen.length;
    var vorher = R.shanten(R.zaehle(sp.hand), m);
    var rest;
    if (art === "chow") {
      rest = sp.hand.slice();
      chow.forEach(function (y) { if (y !== x) rest = ohne(rest, y); });
      // der abgeworfene Stein steckt nur einmal in der Straße
    } else rest = ohne(sp.hand, x, art === "kong" ? 3 : 2);
    var nachher = 99;
    if (art === "kong") nachher = R.shanten(R.zaehle(rest), m + 1);
    else {
      var arten = [];
      rest.forEach(function (y) { if (arten.indexOf(y) < 0) arten.push(y); });
      arten.forEach(function (y) { nachher = Math.min(nachher, R.shanten(R.zaehle(ohne(rest, y)), m + 1)); });
    }
    var besser = art === "kong" ? nachher <= vorher : nachher < vorher;
    if (!besser) return { ja: false, grund: t("bringt dich nicht näher ans Ziel", "doesn't bring you closer") };
    if (wertvoll(sp, x) && art !== "chow") return { ja: true, grund: t("Drilling aus Drachen oder deinem Wind bringt 1 Fan", "a pung of dragons or your wind is worth 1 fan") };
    if (opt.minFan === 0) return { ja: true, grund: t("bringt dich näher an eine fertige Hand", "brings you closer to a complete hand") };
    var pl = plan(sp);
    var hatFan = sp.offen.some(function (mm) { return mm.k !== "chow" && wertvoll(sp, mm.t); });
    if (pl.farbPlan && (x >= 27 || R.farbe(x) === pl.farbe))
      return { ja: true, grund: t("passt zu deiner Farbe (halbe/reine Farbe bringt viele Fan)", "fits your suit (one-suit hands score many fan)") };
    var paare = R.zaehle(sp.hand).filter(function (n) { return n >= 2; }).length;
    if (art !== "chow" && paare + m >= 4 && sp.offen.every(function (mm) { return mm.k !== "chow"; }))
      return { ja: true, grund: t("Richtung „Nur Drillinge“ (3 Fan)", "heading for all pungs (3 fan)") };
    if (hatFan && opt.minFan <= 1) return { ja: true, grund: t("du hast schon Fan sicher", "you already have fan secured") };
    return { ja: false, grund: t("offen spielen kostet „Verdeckte Hand“, und es fehlt Fan für das Minimum", "going open loses 'concealed hand' and you'd lack the minimum fan") };
  }

  /* ---------- Hauptschleife ---------- */

  async function spielSchleife() {
    var cur = S.geber;
    var gezogen = true, nachKong = false;
    for (;;) {
      var sp = S.spieler[cur];
      S.dran = cur;
      var r;
      if (gezogen) r = await eigenerZug(sp, nachKong);
      else r = await nurAbwerfen(sp);
      if (r.gewinn) return ende({ sieger: cur, selbst: true, wertung: r.gewinn });
      if (r.raub) return ende({ sieger: r.raub.sieger, von: cur, wertung: r.raub.wertung, stein: r.raub.t });
      if (r.leer) return ende({ leer: true });

      // abwerfen
      var x = r.abwurf;
      sp.hand.splice(sp.hand.indexOf(x), 1);
      sortiere(sp);
      sp.abwurf.push({ t: x, genommen: false });
      S.letzterAbwurf = { t: x, von: cur };
      S.abwuerfe++;
      S.gezogen = null;
      var inf = R.info(x);
      ruf(cur, inf.zh, inf.py, t("wirft ", "discards ") + nameVon(x));
      zeichne();

      var a = await rufe(cur, x);
      if (a && a.art === "gewinn") return ende({ sieger: a.i, von: cur, wertung: a.wertung, stein: x });
      if (a) {
        var neu = S.spieler[a.i];
        sp.abwurf[sp.abwurf.length - 1].genommen = true;
        S.sauber = false;
        var steine;
        if (a.art === "chow") {
          steine = a.chow.slice();
          a.chow.forEach(function (y) { if (y !== x) neu.hand.splice(neu.hand.indexOf(y), 1); });
          neu.offen.push({ k: "chow", t: steine[0], steine: steine, offen: true, von: cur });
          ruf(a.i, "吃", "chī", t("Chow (Straße, 顺子 shùnzi)", "Chow (sequence, 顺子 shùnzi)"));
        } else {
          var n = a.art === "kong" ? 3 : 2;
          for (var q = 0; q < n; q++) neu.hand.splice(neu.hand.indexOf(x), 1);
          steine = new Array(n + 1).fill(x);
          neu.offen.push({ k: a.art, t: x, steine: steine, offen: true, von: cur });
          if (a.art === "kong") ruf(a.i, "杠", "gàng", t("Kong (Vierling, 杠子 gàngzi)", "Kong (four of a kind, 杠子 gàngzi)"));
          else ruf(a.i, "碰", "pèng", t("Pung (Drilling, 刻子 kèzi)", "Pung (triplet, 刻子 kèzi)"));
        }
        cur = a.i;
        S.letzterAbwurf = null;
        if (a.art === "kong") {
          zeichne();
          await pause();
          if (ziehe(neu, true) == null) return ende({ leer: true });
          sortiereMitGezogen(neu);
          gezogen = true; nachKong = true;
        } else { gezogen = false; nachKong = false; }
        zeichne();
        continue;
      }

      if (!S.mauer.length) return ende({ leer: true });
      cur = (cur + 1) % 4;
      await pause();
      if (ziehe(S.spieler[cur], false) == null) return ende({ leer: true });
      sortiereMitGezogen(S.spieler[cur]);
      gezogen = true; nachKong = false;
      zeichne();
    }
  }

  function sortiereMitGezogen(sp) { sortiere(sp); }

  /* Zug nach dem Ziehen: gewinnen, Kong ansagen oder abwerfen */
  async function eigenerZug(sp, nachKong) {
    for (;;) {
      var k = {
        selbst: true, nachKong: nachKong, letzter: S.mauer.length === 0,
        himmel: S.sauber && S.abwuerfe === 0 && sp.i === S.geber
      };
      var g = gewinnMoeglich(sp, S.gezogen, k);
      var gueltig = g && g.fan >= opt.minFan;
      var kongs = S.mauer.length ? kongOptionen(sp) : [];
      var wahl;
      if (sp.bot) {
        zeichne();
        await pause();
        if (gueltig) wahl = { art: "gewinn" };
        else {
          var kk = kongs.filter(function (o) {
            var vorher = R.shanten(R.zaehle(sp.hand), sp.offen.length);
            var nachher = o.art === "dazu" ? R.shanten(R.zaehle(ohne(sp.hand, o.t)), sp.offen.length)
                                           : R.shanten(R.zaehle(ohne(sp.hand, o.t, 4)), sp.offen.length + 1);
            return nachher <= vorher;
          })[0];
          wahl = kk ? { art: "kong", kong: kk } : { art: "abwurf", t: botAbwurf(sp) };
        }
      } else {
        S.modus = "zug";
        S.optionen = { gewinn: gueltig ? g : null, zuWenig: g && !gueltig ? g : null, kongs: kongs };
        S.auswahl = null;
        zeichne();
        wahl = await eingabe();
        S.modus = "warten";
      }

      if (wahl.art === "gewinn") {
        ruf(sp.i, "自摸", "zì mō", t("Mahjong, selbst gezogen!", "Mahjong, self-drawn!"));
        return { gewinn: g };
      }
      if (wahl.art === "abwurf") return { abwurf: wahl.t };

      // Kong
      var o = wahl.kong;
      S.sauber = false;
      if (o.art === "verdeckt") {
        for (var q = 0; q < 4; q++) sp.hand.splice(sp.hand.indexOf(o.t), 1);
        sp.offen.push({ k: "kong", t: o.t, steine: [o.t, o.t, o.t, o.t], offen: false });
        ruf(sp.i, "暗杠", "àn gàng", t("verdeckter Kong", "concealed kong"));
      } else {
        sp.hand.splice(sp.hand.indexOf(o.t), 1);
        var m = sp.offen.filter(function (mm) { return mm.k === "pung" && mm.t === o.t; })[0];
        m.k = "kong"; m.steine.push(o.t);
        ruf(sp.i, "加杠", "jiā gàng", t("legt den vierten Stein zum Pung", "adds the fourth tile to a pung"));
        zeichne();
        // Darf jemand den Kong rauben?
        var raub = await kongRaub(sp.i, o.t);
        if (raub) return { raub: raub };
      }
      zeichne();
      await pause();
      if (ziehe(sp, true) == null) return { leer: true };
      sortiere(sp);
      nachKong = true;
    }
  }

  async function kongRaub(von, x) {
    for (var d = 1; d < 4; d++) {
      var i = (von + d) % 4, sp = S.spieler[i];
      var g = gewinnMoeglich(sp, x, { selbst: false, raubKong: true });
      if (!g || g.fan < opt.minFan) continue;
      if (sp.bot) {
        ruf(i, "抢杠", "qiǎng gàng", t("raubt den Kong!", "robs the kong!"));
        return { sieger: i, wertung: g, t: x };
      }
      S.modus = "ruf";
      S.rufInfo = { stein: x, von: von, o: { gewinn: g, kong: false, pung: false, chows: [] }, raub: true };
      zeichne();
      var w = await eingabe();
      S.modus = "warten";
      if (w.art === "gewinn") {
        ruf(0, "抢杠", "qiǎng gàng", t("raubt den Kong!", "robs the kong!"));
        return { sieger: 0, wertung: g, t: x };
      }
    }
    return null;
  }

  /* Nach Pung oder Chow: kein Ziehen, nur abwerfen */
  async function nurAbwerfen(sp) {
    S.gezogen = null;
    if (sp.bot) {
      zeichne();
      await pause();
      return { abwurf: botAbwurf(sp) };
    }
    S.modus = "zug";
    S.optionen = { gewinn: null, kongs: [] };
    S.auswahl = null;
    zeichne();
    var w = await eingabe();
    S.modus = "warten";
    return { abwurf: w.t };
  }

  /* Wer will den Abwurf? Gewinn vor Pung/Kong vor Chow. */
  async function rufe(von, x) {
    var wuensche = [];
    for (var d = 1; d < 4; d++) {
      var i = (von + d) % 4, sp = S.spieler[i];
      var o = rufOptionen(sp, x, von);
      var nix = !o.gewinn && !o.kong && !o.pung && !o.chows.length;
      if (!sp.bot) {
        if (nix) {
          if (o.ungueltig) notiz(t("Du hättest mit dem Stein eine fertige Hand, aber zu wenig Fan.", "That tile would complete your hand, but with too few fan."));
          continue;
        }
        S.modus = "ruf";
        S.rufInfo = { stein: x, von: von, o: o };
        zeichne();
        var w = await eingabe();
        S.modus = "warten";
        if (w.art !== "passen") wuensche.push({ i: i, d: d, art: w.art, chow: w.chow, wertung: o.gewinn });
        continue;
      }
      if (nix) continue;
      if (o.gewinn) { wuensche.push({ i: i, d: d, art: "gewinn", wertung: o.gewinn }); continue; }
      if (o.kong && rufLohnt(sp, x, "kong").ja) { wuensche.push({ i: i, d: d, art: "kong" }); continue; }
      if (o.pung && rufLohnt(sp, x, "pung").ja) { wuensche.push({ i: i, d: d, art: "pung" }); continue; }
      var cb = o.chows.filter(function (ch) { return rufLohnt(sp, x, "chow", ch).ja; })[0];
      if (cb) wuensche.push({ i: i, d: d, art: "chow", chow: cb });
    }
    if (!wuensche.length) return null;
    var rang = { gewinn: 0, kong: 1, pung: 1, chow: 2 };
    wuensche.sort(function (a, b) { return rang[a.art] - rang[b.art] || a.d - b.d; });
    var a = wuensche[0];
    if (a.art === "gewinn") ruf(a.i, "胡了", "hú le", t("Mahjong!", "Mahjong!"));
    else await pause();
    return a;
  }

  /* ---------- Spielende und Abrechnung ---------- */

  function ende(e) {
    S.modus = "ende";
    S.ende = e;
    var zahlungen = [0, 0, 0, 0];
    if (e.leer) {
      ruf(S.dran, "流局", "liú jú", t("Die Mauer ist leer – unentschieden.", "The wall is empty – draw."));
    } else {
      var basis = R.PUNKTE[Math.min(e.wertung.fan, R.MAX_FAN)];
      if (e.selbst) {
        for (var i = 0; i < 4; i++) if (i !== e.sieger) { zahlungen[i] = -2 * basis; zahlungen[e.sieger] += 2 * basis; }
      } else {
        for (var j = 0; j < 4; j++) if (j !== e.sieger) {
          var b = j === e.von ? 2 * basis : basis;
          zahlungen[j] = -b; zahlungen[e.sieger] += b;
        }
      }
      for (var k = 0; k < 4; k++) S.punkte[k] += zahlungen[k];
      setTimeout(function () { sprich(e.wertung.fan + "番"); }, 900);
    }
    e.zahlungen = zahlungen;
    S.verlauf.push({ nr: S.spielNr, sieger: e.leer ? null : e.sieger, fan: e.leer ? 0 : e.wertung.fan, z: zahlungen });

    // Geber bleibt bei Gewinn des Gebers oder bei leerer Mauer
    e.geberBleibt = e.leer || e.sieger === S.geber;
    e.partieVorbei = false;
    if (!e.geberBleibt) {
      S.wechsel++;
      if (S.wechsel % 4 === 0) {
        if (S.runde === 3) e.partieVorbei = true;
      }
    }
    zeichne();
  }

  function weiter() {
    var e = S.ende;
    if (e.partieVorbei) { neuePartie(); return; }
    if (!e.geberBleibt) {
      S.geber = (S.geber + 1) % 4;
      if (S.wechsel % 4 === 0) S.runde = (S.runde + 1) % 4;
    }
    starteSpiel();
  }

  /* ---------- Darstellung ---------- */

  function meldHtml(m, klein) {
    var kl = klein ? "sm" : "";
    if (m.k === "kong" && !m.offen) {
      return '<span class="meld">' + ruecken(kl) + stein(m.t, kl) + stein(m.t, kl) + ruecken(kl) + "</span>";
    }
    return '<span class="meld">' + m.steine.map(function (x) { return stein(x, kl); }).join("") + "</span>";
  }

  function rufHtml(sp) {
    if (!sp.ruf || Date.now() - sp.ruf.n > 6000) return "";
        return '<button type="button" class="mj-ruf' + (Date.now() - sp.ruf.n < 400 ? " frisch" : "") + '" data-sprich="'  + esc(sp.ruf.zh) + '">' +
      '<span class="zh">' + esc(sp.ruf.zh) + '</span> <span class="py">' + esc(sp.ruf.py) + "</span></button>";
  }

  function abwurfHtml(sp) {
    var letzt = S.letzterAbwurf && S.letzterAbwurf.von === sp.i;
    var sichtbare = sp.abwurf.filter(function (a) { return !a.genommen; });
    if (!sichtbare.length) return '<p class="mj-leer">' + t("noch keine Abwürfe", "no discards yet") + "</p>";
    return sichtbare.map(function (a, n) {
      return stein(a.t, "sm" + (letzt && n === sichtbare.length - 1 ? " neu" : ""));
    }).join("");
  }

  function kopfHtml(sp) {
    var w = sitz(sp.i);
    return '<div class="mj-kopf">' +
      '<span class="mj-wind' + (w === 0 ? " geber" : "") + '" title="' + esc(windLabel(w)) + '">' + R.info(27 + w).face + "</span>" +
      "<strong>" + esc(namen(sp.i)) + "</strong>" +
      '<span class="muted">' + esc(windLabel(w).slice(2)) + (w === 0 ? " · " + t("Geber", "dealer") : "") + "</span>" +
      '<span class="mj-punkte">' + S.punkte[sp.i] + "</span>" +
      rufHtml(sp) +
      "</div>";
  }

  function gegnerHtml(sp) {
    var verdeckt;
    if (opt.offen || S.modus === "ende") verdeckt = sp.hand.map(function (x) { return stein(x, "sm"); }).join("");
    else verdeckt = sp.hand.map(function () { return ruecken("sm"); }).join("");
    return '<div class="mj-sitz' + (S.dran === sp.i && S.modus !== "ende" ? " dran" : "") + '">' +
      kopfHtml(sp) +
      '<div class="mj-reihe">' + verdeckt +
        (sp.offen.length ? '<span class="mj-luecke"></span>' + sp.offen.map(function (m) { return meldHtml(m, true); }).join("") : "") +
        (sp.blumen.length ? '<span class="mj-luecke"></span>' + sp.blumen.map(function (b) { return stein(b, "sm blume"); }).join("") : "") +
      "</div>" +
      '<div class="mj-abwurf">' + abwurfHtml(sp) + "</div>" +
      "</div>";
  }

  function steineListe(liste) {
    return liste.map(function (x) {
      var i = R.info(x);
      return '<button type="button" class="mj-chip" data-sprich="' + esc(i.zh) + '">' + stein(x, "xs") +
        " " + esc(nameVon(x)) + ' <span class="py">' + esc(i.py) + "</span></button>";
    }).join(" ");
  }

  function analyseHtml(sp) {
    if (S.modus !== "zug") return "";
    if (opt.hilfe !== "viel") {
      return S.tippText ? '<p class="hint">' + S.tippText + "</p>" : "";
    }
    var liste = abwurfListe(sp);
    var text = "";
    var o = S.optionen;
    gefahr().filter(function (g) { return g.i !== 0; }).forEach(function (g) {
      text += '<p class="mj-warn">' + t("Achtung: ", "Careful: ") + esc(namen(g.i)) +
        t(" hat schon drei offene Sätze und ist vermutlich kurz vorm Gewinnen. Steine, die er selbst abgeworfen hat, sind sicher.",
          " already has three open sets and is probably close to winning. Tiles it discarded itself are safe.") + "</p>";
    });
    if (o.gewinn) {
      text += '<p class="mj-gut"><strong>' + t("Du kannst gewinnen!", "You can win!") + "</strong> " +
        o.gewinn.fan + " Fan. " + t("Tipp auf „Mahjong!“.", "Tap 'Mahjong!'.") + "</p>";
    } else if (o.zuWenig) {
      text += '<p class="mj-warn">' + t("Deine Hand ist fertig, hat aber nur ", "Your hand is complete but only has ") + o.zuWenig.fan +
        t(" Fan – nötig sind mindestens ", " fan – you need at least ") + opt.minFan + ".</p>";
    }
    var gewaehlt = S.auswahl != null ? liste.filter(function (e) { return e.t === S.auswahl; })[0] : null;
    var e = gewaehlt || liste[0];
    if (!gewaehlt) {
      var best = liste[0].shanten;
      text += "<p>" + (best <= 0
        ? t("Mit dem richtigen Abwurf bist du <strong>Tenpai</strong> (听牌 tīng pái): dir fehlt nur noch ein Stein.", "With the right discard you are <strong>tenpai</strong> (听牌 tīng pái): only one tile missing.")
        : t("Dir fehlen noch mindestens <strong>", "You are at least <strong>") + best + t("</strong> Stein(e) bis Tenpai.", "</strong> tile(s) away from tenpai.")) +
        " " + t("Tipp einen Stein an, um zu sehen, was er bewirkt.", "Tap a tile to see what discarding it does.") + "</p>";
      return text;
    }
    text += "<p><strong>" + esc(nameVon(e.t)) + "</strong> " + t("abwerfen: ", "discard: ");
    if (e.shanten === 0) {
      text += t("du bist danach Tenpai und wartest auf ", "you'll be tenpai, waiting for ") + "</p><p>" +
        e.warten.map(function (w) {
          var ok = w.fanSelbst >= opt.minFan;
          return '<span class="mj-warte' + (ok ? "" : " schwach") + '">' + stein(w.t, "xs") + " " + esc(nameVon(w.t)) +
            " · " + w.fanAbwurf + "/" + w.fanSelbst + " Fan</span>";
        }).join(" ") + "</p><p class=\"hint\">" +
        t("Fan: erste Zahl bei Abwurf eines anderen, zweite bei selbst gezogen. Grau = unter dem Minimum.",
          "Fan: first number on someone's discard, second when self-drawn. Grey = below the minimum.") + "</p>";
    } else {
      text += t("danach fehlen noch ", "then you need ") + e.shanten + t(" bis Tenpai, ", " more until tenpai, ") +
        e.ukeire + t(" passende Steine sind noch im Spiel.", " useful tiles are still out there.") + "</p>";
    }
    var rang = liste.indexOf(e);
    if (rang === 0) text += '<p class="mj-gut">' + t("Das ist auch der Vorschlag der Bots.", "That's what the bots would play too.") + "</p>";
    else text += '<p class="hint">' + t("Die Bots würden eher ", "The bots would rather discard ") + "<strong>" + esc(nameVon(liste[0].t)) + "</strong>" + t(" abwerfen.", ".") + "</p>";
    return text;
  }

  function rufPanelHtml() {
    var r = S.rufInfo, o = r.o, x = r.stein, sp = S.spieler[0];
    var h = '<div class="mj-frage"><p>' +
      (r.raub ? esc(namen(r.von)) + t(" will einen Kong mit ", " wants to make a kong with ") : esc(namen(r.von)) + t(" wirft ", " discards ")) +
      stein(x, "xs") + " <strong>" + esc(nameVon(x)) + "</strong>" + (r.raub ? "." : t(" ab.", ".")) + "</p><div class=\"btn-row\">";
    if (o.gewinn) h += '<button class="btn btn-primary" data-akt="gewinn">' + t("Mahjong! ", "Mahjong! ") + "(" + o.gewinn.fan + " Fan) 胡</button>";
    if (o.kong) h += '<button class="btn btn-quiet" data-akt="kong">Kong 杠</button>';
    if (o.pung) h += '<button class="btn btn-quiet" data-akt="pung">Pung 碰</button>';
    o.chows.forEach(function (c, n) {
      h += '<button class="btn btn-quiet" data-akt="chow" data-chow="' + n + '">Chow 吃 ' +
        c.map(function (y) { return stein(y, "xs"); }).join("") + "</button>";
    });
    h += '<button class="btn btn-quiet" data-akt="passen">' + t("Passen", "Pass") + "</button></div>";
    // Erklaerung und Tipp
    if (opt.hilfe !== "viel") return h + "</div>";
    var tipps = [];
    if (o.gewinn) tipps.push(t("Gewinnen geht immer vor – nimm ihn!", "Winning always comes first – take it!"));
    if (o.pung) {
      var l = rufLohnt(sp, x, "pung");
      tipps.push("Pung (碰 pèng): " + t("zwei gleiche Steine aus deiner Hand plus dieser = offener Drilling. Tipp: ", "two matching tiles from your hand plus this one = an open triplet. Tip: ") +
        (l.ja ? t("lohnt sich, ", "worth it, ") : t("eher nicht, ", "rather not, ")) + l.grund + ".");
    }
    if (o.kong) tipps.push("Kong (杠 gàng): " + t("drei gleiche plus dieser = Vierling. Danach ziehst du einen Ersatzstein.", "three matching plus this one = four of a kind. You then draw a replacement tile."));
    if (o.chows.length) {
      var lc = rufLohnt(sp, x, "chow", o.chows[0]);
      tipps.push("Chow (吃 chī): " + t("nur vom linken Nachbarn erlaubt, ergibt eine offene Straße. Tipp: ", "only allowed from the player on your left, makes an open sequence. Tip: ") +
        (lc.ja ? t("lohnt sich, ", "worth it, ") : t("eher nicht, ", "rather not, ")) + lc.grund + ".");
    }
    h += '<ul class="mj-tipps">' + tipps.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ul></div>";
    return h;
  }

  function meinHtml() {
    var sp = S.spieler[0];
    var zug = S.modus === "zug";
    var hand = sp.hand.slice();
    var gez = zug && S.gezogen != null && hand.indexOf(S.gezogen) >= 0 ? S.gezogen : null;
    if (gez != null) hand = ohne(hand, gez);
    var tipp = S.tippZeigen && zug ? abwurfListe(sp)[0].t : null;
    function hs(x, extra) {
      var kl = "big" + (zug ? " klick" : "") + (S.auswahl === x ? " gewaehlt" : "") + (tipp === x ? " tipp" : "") + (extra || "");
      return stein(x, kl, zug ? ' role="button" tabindex="0"' : "");
    }
    var gesehen = {};
    var h = '<div class="mj-sitz ich' + (S.dran === 0 && S.modus !== "ende" ? " dran" : "") + '">' + kopfHtml(sp) +
      '<div class="mj-abwurf">' + abwurfHtml(sp) + "</div>" +
      (sp.offen.length || sp.blumen.length ? '<div class="mj-reihe">' + sp.offen.map(function (m) { return meldHtml(m, false); }).join("") +
        (sp.blumen.length ? '<span class="mj-luecke"></span>' + sp.blumen.map(function (b) { return stein(b, "sm blume"); }).join("") : "") + "</div>" : "") +
      '<div class="mj-hand">' + hand.map(function (x) { gesehen[x] = 1; return hs(x); }).join("") +
      (gez != null ? '<span class="mj-luecke"></span>' + hs(gez, " gezogen") : "") + "</div>";

    if (S.modus === "zug") {
      var o = S.optionen;
      h += '<div class="btn-row mj-knoepfe">';
      if (o.gewinn) h += '<button class="btn btn-primary" data-akt="selbst">Mahjong! 自摸</button>';
      o.kongs.forEach(function (k, n) {
        h += '<button class="btn btn-quiet" data-akt="kongselbst" data-n="' + n + '">Kong 杠 ' + stein(k.t, "xs") + "</button>";
      });
      h += '<button class="btn btn-primary" data-akt="abwerfen"' + (S.auswahl == null ? " disabled" : "") + ">" + t("Abwerfen", "Discard") + "</button>" +
           '<button class="btn btn-quiet" data-akt="tipp">' + t("Tipp", "Hint") + "</button></div>" +
           '<div class="mj-analyse">' + analyseHtml(sp) + "</div>";
    } else if (S.modus === "ruf") {
      h += rufPanelHtml();
    } else if (S.modus === "wuerfeln" && S.wurf) {
      h += wurfHtml();
    } else if (S.modus !== "ende" && S.modus !== "wuerfeln") {
      h += '<p class="hint mj-warten">' + esc(namen(S.dran)) + t(" ist dran …", " is playing …") + "</p>";
    }
    return h + "</div>";
  }

  function zerlegungHtml(w, sp) {
    if (w.waisen) return '<div class="mj-reihe">' + sp.hand.slice().sort(function (a, b) { return a - b; }).map(function (x) { return stein(x); }).join("") + "</div>";
    if (w.siebenPaare) return '<div class="mj-saetze">' + w.siebenPaare.map(function (x) {
      return '<figure class="mj-satz"><span class="meld">' + stein(x, "sm") + stein(x, "sm") + "</span><figcaption>" + t("Paar 对子", "Pair 对子") + "</figcaption></figure>";
    }).join("") + "</div>";
    var teile = w.zerlegung.map(function (s) {
      var steine = s.k === "chow" ? [s.t, s.t + 1, s.t + 2] : s.k === "kong" ? [s.t, s.t, s.t, s.t] : [s.t, s.t, s.t];
      var name = s.k === "chow" ? t("Straße 顺子", "Chow 顺子") : s.k === "kong" ? t("Vierling 杠子", "Kong 杠子") : t("Drilling 刻子", "Pung 刻子");
      return '<figure class="mj-satz"><span class="meld">' + steine.map(function (x) { return stein(x, "sm"); }).join("") + "</span><figcaption>" + name +
        (s.offen ? " · " + t("offen", "open") : "") + "</figcaption></figure>";
    });
    teile.push('<figure class="mj-satz"><span class="meld">' + stein(w.paar, "sm") + stein(w.paar, "sm") + "</span><figcaption>" + t("Paar 对子", "Pair 对子") + "</figcaption></figure>");
    return '<div class="mj-saetze">' + teile.join("") + "</div>";
  }

  function ergebnisHtml() {
    var e = S.ende;
    var h = '<div class="card mj-ende">';
    if (e.leer) {
      h += '<h3><span class="zh">流局</span> liú jú – ' + t("Unentschieden", "Draw") + "</h3><p>" +
        t("Die Mauer ist leer und niemand hat gewonnen. Der Geber bleibt.", "The wall is empty and nobody won. The dealer stays.") + "</p>";
    } else {
      var w = e.wertung, sp = S.spieler[e.sieger];
      h += "<h3>" + (e.sieger === 0 ? t("Du gewinnst!", "You win!") : esc(namen(e.sieger)) + t(" gewinnt", " wins")) +
        " – " + w.fan + " Fan" + (w.limit ? " (Limit)" : "") + "</h3><p>" +
        (e.selbst ? t("Selbst gezogen (自摸 zì mō).", "Self-drawn (自摸 zì mō).")
                  : (e.von === 0 ? t("Mit deinem Abwurf: ", "On your discard: ") : t("Mit dem Abwurf von ", "On the discard of ") + esc(namen(e.von)) + ": ") + esc(nameVon(e.stein)) + ".") + "</p>";
      h += zerlegungHtml(w, sp);
      if (sp.blumen.length) h += '<p class="mj-reihe">' + sp.blumen.map(function (b) { return stein(b, "sm blume"); }).join("") + "</p>";
      h += '<table class="mj-fan"><tbody>' + w.posten.map(function (p) {
        return "<tr><td><button type=\"button\" class=\"mj-chip\" data-sprich=\"" + esc(p.zh) + "\"><span class=\"zh\">" + esc(p.zh) + "</span> <span class=\"py\">" + esc(p.py) + "</span></button></td>" +
          "<td><strong>" + esc(t(p.de, p.en)) + (p.anzahl > 1 ? " ×" + p.anzahl : "") + "</strong><br><span class=\"muted\">" + esc(t(p.erkl_de, p.erkl_en)) + "</span></td>" +
          '<td class="zahl">' + (p.limit ? "Limit" : p.fan) + "</td></tr>";
      }).join("") + '<tr class="mj-summe"><td></td><td>' + t("Summe", "Total") + (w.fan >= R.MAX_FAN ? t(" (höchstens ", " (capped at ") + R.MAX_FAN + ")" : "") + '</td><td class="zahl">' + w.fan + "</td></tr></tbody></table>";
      var basis = R.PUNKTE[w.fan];
      h += '<p class="hint">' + w.fan + " Fan = " + basis + t(" Punkte Grundwert. ", " points base value. ") +
        (e.selbst ? t("Selbst gezogen: alle drei zahlen das Doppelte.", "Self-drawn: all three pay double.")
                  : t("Der Werfer zahlt das Doppelte, die anderen beiden den Grundwert.", "The discarder pays double, the other two the base value.")) + "</p>";
    }
    h += '<table class="mj-stand"><tbody>' + [0, 1, 2, 3].map(function (i) {
      var z = e.zahlungen[i];
      return "<tr><td>" + esc(namen(i)) + "</td><td class=\"zahl " + (z > 0 ? "plus" : z < 0 ? "minus" : "") + "\">" + (z > 0 ? "+" : "") + z +
        '</td><td class="zahl">' + S.punkte[i] + "</td></tr>";
    }).join("") + "</tbody></table>";
    h += '<div class="btn-row" style="justify-content:flex-start"><button class="btn btn-primary" data-akt="weiter">' +
      (e.partieVorbei ? t("Partie vorbei – neue Partie", "Game over – new game") : t("Nächstes Spiel", "Next hand")) + "</button></div>";
    if (e.partieVorbei) {
      var rang = [0, 1, 2, 3].sort(function (a, b) { return S.punkte[b] - S.punkte[a]; });
      h += "<p>" + t("Alle vier Windrunden sind gespielt. Sieger: ", "All four wind rounds are done. Winner: ") + "<strong>" + esc(namen(rang[0])) + "</strong>.</p>";
    }
    return h + "</div>";
  }

  var AUGEN = "<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>";
  function wuerfelHtml(w) {
    return '<span class="mj-wuerfel">' + w.map(function (z) { return '<span class="die" data-face="' + z + '">' + AUGEN + "</span>"; }).join("") + "</span>";
  }

  /* Die Mauer: 72 Stapel zu je zwei Steinen, rundherum vor jedem Spieler 18.
     Gezogen wird ab dem Bruch im Uhrzeigersinn, Ersatzsteine kommen vom anderen Ende. */
  function mauerHtml() {
    var stapel = new Array(72).fill(2);
    if (S.bruch != null) {
      var v = S.vorn, h = S.hinten, k;
      for (k = 0; k < Math.floor(v / 2); k++) stapel[(S.bruch + k) % 72] = 0;
      if (v % 2) stapel[(S.bruch + Math.floor(v / 2)) % 72] = 1;
      for (k = 0; k < Math.floor(h / 2); k++) stapel[(S.bruch - 1 - k + 720) % 72] = 0;
      if (h % 2) stapel[(S.bruch - 1 - Math.floor(h / 2) + 720) % 72] = 1;
    }
    var zellen = stapel.map(function (n, r) {
      var seite = Math.floor(r / 18), i = r % 18, zeile, spalte;
      if (seite === 0) { zeile = 19; spalte = 18 - i; }        // unten, rechts nach links
      else if (seite === 1) { spalte = 0; zeile = 18 - i; }    // links, unten nach oben
      else if (seite === 2) { zeile = 0; spalte = 1 + i; }     // oben, links nach rechts
      else { spalte = 19; zeile = 1 + i; }                     // rechts, oben nach unten
      var kl = "st st" + n + (S.bruch != null && (r === S.bruch) && S.vorn === 0 ? " bruch" : "") + (seite % 2 ? " quer" : "");
      return '<span class="' + kl + '" style="grid-row:' + (zeile + 1) + ";grid-column:" + (spalte + 1) + '"></span>';
    }).join("");
    var mitte = '<div class="mj-mitte"><span class="zh mj-rundenwind">' + R.info(27 + S.runde).face + "</span>" +
      "<span>" + t("Runde ", "Round ") + esc(windLabel(S.runde).slice(2)) + "</span>" +
      "<strong>" + S.mauer.length + "</strong><span>" + t("Steine in der Mauer", "tiles in the wall") + "</span></div>";
    return '<div class="mj-mauer" aria-label="' + esc(t("Mauer", "Wall")) + '">' + zellen + mitte + "</div>";
  }

  function wurfHtml() {
    var w = S.wurf, h = '<div class="mj-frage mj-wurf">';
    if (w.art === "sitz") {
      h += "<p><strong>" + t("Sitzplätze auslosen", "Choosing seats") + "</strong> · <span class=\"zh\">掷骰子</span> <span class=\"py\">zhì tóuzi</span></p>" +
        (opt.hilfe === "viel" ? '<p class="hint">' + t("Jeder würfelt mit drei Würfeln. Wer die höchste Summe hat, sitzt im Osten (东 dōng) und ist der erste Geber (庄家 zhuāngjiā). Die anderen folgen gegen den Uhrzeigersinn: Süd, West, Nord.",
          "Everyone rolls three dice. The highest total sits East (东 dōng) and is the first dealer (庄家 zhuāngjiā). The others follow counter-clockwise: South, West, North.") + "</p>" : "");
      w.zeilen.forEach(function (z) {
        h += '<div class="mj-wurfzeile"><span class="wer">' + esc(namen(z.i)) + "</span>" + wuerfelHtml(z.w) + "<strong>= " + summe(z.w) + "</strong></div>";
      });
      if (w.gleich) h += '<p class="mj-warn">' + t("Gleichstand ganz oben – alle würfeln noch einmal.", "A tie for the top – everyone rolls again.") + "</p>";
      if (w.fertig) h += '<p class="mj-gut"><strong>' + esc(namen(S.geber)) + "</strong>" + t(" hat die höchste Summe und wird Ost und Geber.", " has the highest total and becomes East and dealer.") + "</p>";
    } else {
      h += "<p><strong>" + t("Die Mauer aufbrechen", "Breaking the wall") + "</strong> · " + esc(namen(S.geber)) + t(" (Geber) würfelt", " (dealer) rolls") + "</p>";
      if (opt.hilfe === "viel") h += '<p class="hint">' + t("Die Summe von drei Würfeln bestimmt, wo die Mauer geöffnet wird: Man zählt vom Geber aus gegen den Uhrzeigersinn die Spieler ab (1 = Geber, 2 = rechts, 3 = gegenüber, 4 = links, 5 = wieder Geber …). Vor diesem Spieler zählt man von rechts so viele Stapel ab, wie die Summe zeigt, und bricht dort auf. Ab da wird im Uhrzeigersinn gezogen, Ersatzsteine für Kong und Blumen kommen vom anderen Ende.",
        "The total of three dice decides where the wall is opened: count the players counter-clockwise from the dealer (1 = dealer, 2 = right, 3 = across, 4 = left, 5 = dealer again …). In front of that player, count that many stacks from the right and break there. Tiles are drawn clockwise from that point; replacements for kongs and flowers come from the other end.") + "</p>";
      w.zeilen.forEach(function (z) {
        h += '<div class="mj-wurfzeile"><span class="wer">' + esc(namen(z.i)) + "</span>" + wuerfelHtml(z.w) + "<strong>= " + summe(z.w) + "</strong></div>";
      });
      if (w.n) h += '<p class="mj-gut">' + w.n + t(" → die Mauer vor ", " → the wall in front of ") + "<strong>" + (w.besitzer === 0 ? t("dir", "you") : esc(namen(w.besitzer))) + "</strong>" +
        t(" wird nach " + Math.min(w.n, 17) + " Stapeln geöffnet (gelb markiert). Dann bekommt jeder dreimal vier Steine und noch einen, der Geber zwei.",
          " is opened after " + Math.min(w.n, 17) + " stacks (marked yellow). Then everyone gets four tiles three times and one more, the dealer two.") + "</p>";
    }
    if (w.knopf === "wuerfeln") h += '<div class="btn-row"><button class="btn btn-primary" data-akt="wuerfeln">' + t("Würfeln", "Roll") + " 🎲</button></div>";
    if (w.knopf === "weiter") h += '<div class="btn-row"><button class="btn btn-primary" data-akt="wuerfeln">' + t("Weiter", "Continue") + "</button></div>";
    if (w.knopf === "verteilen") h += '<div class="btn-row"><button class="btn btn-primary" data-akt="wuerfeln">' + t("Steine verteilen", "Deal the tiles") + "</button></div>";
    if (!w.knopf) h += '<p class="hint">' + t("Es wird gewürfelt …", "Rolling …") + "</p>";
    return h + "</div>";
  }

  function zeichne() {
    if (!S || !S.spieler) return;
    var info = '<span>' + t("Runde ", "Round ") + "<strong>" + esc(windLabel(S.runde)) + "</strong></span>" +
      "<span>" + t("Spiel ", "Hand ") + S.spielNr + "</span>" +
      "<span>" + t("Mauer: ", "Wall: ") + "<strong>" + S.mauer.length + "</strong>" + t(" Steine", " tiles") + "</span>" +
      "<span>" + t("Mindestens ", "Minimum ") + opt.minFan + " Fan</span>" +
      '<button type="button" class="mj-schalter" data-akt="hilfe" role="switch" aria-checked="' + (opt.hilfe === "viel") + '">' +
        '<span class="knopf"></span>' + (opt.hilfe === "viel" ? t("Viel Hilfe", "Lots of help") : t("Wenig Hilfe", "Little help")) + "</button>";
    el("mjInfo").innerHTML = info;
    el("mjGegner").innerHTML =
      '<div class="pos-rechts">' + gegnerHtml(S.spieler[1]) + "</div>" +
      '<div class="pos-oben">' + gegnerHtml(S.spieler[2]) + "</div>" +
      '<div class="pos-links">' + gegnerHtml(S.spieler[3]) + "</div>" +
      '<div class="pos-mitte">' + mauerHtml() + "</div>";
    el("mjIch").innerHTML = S.modus === "ende" ? ergebnisHtml() + meinHtml() : meinHtml();
    el("mjLog").innerHTML = S.log.slice(0, 14).map(function (l) {
      return "<li>" + esc(l.text) + (l.zh ? ' <button type="button" class="mj-chip" data-sprich="' + esc(l.zh) + '"><span class="zh">' + esc(l.zh) + "</span> <span class=\"py\">" + esc(l.py) + "</span></button>" : "") + "</li>";
    }).join("");
  }

  /* ---------- Eingaben ---------- */

  tisch.addEventListener("click", function (ev) {
    var sprach = ev.target.closest("[data-sprich]");
    if (sprach) { sprich(sprach.getAttribute("data-sprich"), true); return; }
    if (!S) return;
    var akt = ev.target.closest("[data-akt]");
    if (akt) {
      var a = akt.getAttribute("data-akt");
      if (a === "weiter") { weiter(); return; }
      if (a === "hilfe") {
        opt.hilfe = opt.hilfe === "viel" ? "wenig" : "viel";
        var hk = el("mjHilfe"); if (hk) hk.checked = opt.hilfe === "viel";
        merken(); zeichne(); return;
      }
      if (S.modus === "zug") {
        if (a === "abwerfen" && S.auswahl != null) antworte({ art: "abwurf", t: S.auswahl });
        else if (a === "selbst") antworte({ art: "gewinn" });
        else if (a === "kongselbst") antworte({ art: "kong", kong: S.optionen.kongs[+akt.getAttribute("data-n")] });
        else if (a === "tipp") {
          var bester = abwurfListe(S.spieler[0])[0];
          S.tippZeigen = true; S.auswahl = bester.t;
          S.tippText = t("Tipp: ", "Hint: ") + "<strong>" + esc(nameVon(bester.t)) + "</strong>" + t(" abwerfen.", ".");
          zeichne(); S.tippZeigen = false; S.tippText = null;
        }
        return;
      }
      if (S.modus === "wuerfeln") { if (a === "wuerfeln") antworte({ art: a }); return; }
      if (S.modus === "ruf") {
        if (a === "chow") antworte({ art: "chow", chow: S.rufInfo.o.chows[+akt.getAttribute("data-chow")] });
        else antworte({ art: a });
      }
      return;
    }
    var st = ev.target.closest(".mj-hand .tile");
    if (st && S.modus === "zug") {
      var x = +st.getAttribute("data-t");
      var i = R.info(x);
      if (S.auswahl === x) { antworte({ art: "abwurf", t: x }); return; }
      S.auswahl = x;
      if (opt.sprechen) sprich(i.zh);
      zeichne();
    }
  });
  tisch.addEventListener("keydown", function (ev) {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList.contains("tile")) { ev.preventDefault(); ev.target.click(); }
  });

  /* ---------- Einstellungen, Lernteil ---------- */

  function einstellungen() {
    var mf = el("mjMinFan"), sp = el("mjSprechen"), of = el("mjOffen"), te = el("mjTempo"), hi = el("mjHilfe");
    hi.checked = opt.hilfe === "viel";
    stimmeSuchen();
    var sw = el("mjStimmeWahl");
    sw.addEventListener("change", function () {
      opt.stimme = sw.value; merken(); stimmeSuchen(); sprich("三万，碰", true);
    });
    hi.addEventListener("change", function () { opt.hilfe = hi.checked ? "viel" : "wenig"; merken(); zeichne(); });
    mf.value = String(opt.minFan); sp.checked = opt.sprechen; of.checked = opt.offen; te.value = opt.tempo;
    if (!sprachOk && !AC) { sp.checked = false; sp.disabled = true; }
    mf.addEventListener("change", function () { opt.minFan = +mf.value; merken(); zeichne(); });
    sp.addEventListener("change", function () { opt.sprechen = sp.checked; merken(); if (sp.checked) sprich("你好", true); });
    of.addEventListener("change", function () { opt.offen = of.checked; merken(); zeichne(); });
    te.addEventListener("change", function () { opt.tempo = te.value; merken(); });
  }

  var BEGRIFFE = [
    ["吃", "chī", "Chow – Straße vom linken Nachbarn nehmen", "Chow – take a sequence from the player on your left"],
    ["碰", "pèng", "Pung – Drilling mit einem Abwurf bilden", "Pung – make a triplet with a discard"],
    ["杠", "gàng", "Kong – Vierling", "Kong – four of a kind"],
    ["胡了", "hú le", "Gewonnen! (Mahjong)", "Won! (Mahjong)"],
    ["自摸", "zì mō", "Selbst gezogen", "Self-drawn"],
    ["补花", "bǔ huā", "Blume ablegen und Ersatz ziehen", "Set a flower aside and draw a replacement"],
    ["顺子", "shùn zi", "Straße, z. B. 3-4-5 einer Farbe", "Sequence, e.g. 3-4-5 of one suit"],
    ["刻子", "kè zi", "Drilling, drei gleiche Steine", "Triplet, three identical tiles"],
    ["杠子", "gàng zi", "Vierling, vier gleiche Steine", "Quad, four identical tiles"],
    ["对子", "duì zi", "Paar (das „Auge“ der Hand)", "Pair (the 'eyes' of the hand)"],
    ["听牌", "tīng pái", "Tenpai – nur noch ein Stein fehlt", "Tenpai – one tile away from winning"],
    ["番", "fān", "Fan – Wertungspunkt einer Hand", "Fan – a scoring point of a hand"],
    ["庄家", "zhuāng jiā", "Geber (sitzt im Osten)", "Dealer (sits East)"],
    ["流局", "liú jú", "Unentschieden, die Mauer ist leer", "Draw, the wall is empty"],
    ["麻将", "má jiàng", "Mahjong", "Mahjong"],
    ["牌", "pái", "Stein", "Tile"]
  ];

  function lernteil() {
    var gruppen = [
      [t("Zeichen (万 wàn)", "Characters (万 wàn)"), [0, 1, 2, 3, 4, 5, 6, 7, 8]],
      [t("Kreise (筒 tǒng)", "Dots (筒 tǒng)"), [9, 10, 11, 12, 13, 14, 15, 16, 17]],
      [t("Bambus (条 tiáo)", "Bamboo (条 tiáo)"), [18, 19, 20, 21, 22, 23, 24, 25, 26]],
      [t("Winde (风 fēng)", "Winds (风 fēng)"), [27, 28, 29, 30]],
      [t("Drachen (箭牌 jiàn pái)", "Dragons (箭牌 jiàn pái)"), [31, 32, 33]],
      [t("Blumen und Jahreszeiten (花 huā)", "Flowers and seasons (花 huā)"), [34, 35, 36, 37, 38, 39, 40, 41]]
    ];
    el("mjSteine").innerHTML = gruppen.map(function (g) {
      return "<h4>" + g[0] + '</h4><div class="mj-katalog">' + g[1].map(function (x) {
        var i = R.info(x);
        return '<button type="button" class="mj-karte" data-sprich="' + esc(i.zh) + '">' + stein(x) +
          '<span class="zh">' + i.zh + '</span><span class="py">' + i.py + "</span><span class=\"muted\">" + esc(t(i.de, i.en)) + "</span></button>";
      }).join("") + "</div>";
    }).join("");
    el("mjBegriffe").innerHTML = BEGRIFFE.map(function (b) {
      return '<button type="button" class="mj-chip gross" data-sprich="' + b[0] + '"><span class="zh">' + b[0] + '</span> <span class="py">' + b[1] +
        "</span> <span>" + esc(t(b[2], b[3])) + "</span></button>";
    }).join("");
    var ids = Object.keys(R.FAN);
    el("mjFanTabelle").innerHTML = "<tbody>" + ids.map(function (id) {
      var f = R.FAN[id];
      return '<tr><td><button type="button" class="mj-chip" data-sprich="' + f[1] + '"><span class="zh">' + f[1] + '</span> <span class="py">' + f[2] + "</span></button></td>" +
        "<td><strong>" + esc(t(f[3], f[4])) + "</strong><br><span class=\"muted\">" + esc(t(f[5], f[6])) + "</span></td>" +
        '<td class="zahl">' + (f[0] === "L" ? "Limit (" + R.MAX_FAN + ")" : f[0]) + "</td></tr>";
    }).join("") + "</tbody>";
    el("mjPunkteTabelle").innerHTML = "<tbody><tr><th>Fan</th>" + R.PUNKTE.map(function (p, i) { return "<td>" + i + "</td>"; }).join("") +
      "</tr><tr><th>" + t("Grundwert", "Base") + "</th>" + R.PUNKTE.map(function (p) { return "<td>" + p + "</td>"; }).join("") + "</tr></tbody>";
  }

  var lernBereich = document.querySelector(".mj-lernen");
  if (lernBereich) lernBereich.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-sprich]");
    if (b) sprich(b.getAttribute("data-sprich"), true);
  });

  el("mjStart").addEventListener("click", function () {
    audioStart(); vorladen();
    if (opt.sprechen) sprich("开始", true);   // iOS braucht den ersten Ton nach einem Tipp
    el("mjStart").textContent = t("Neue Partie", "New game");
    el("mjStart").setAttribute("data-en", "New game");
    neuePartie();
  });

  document.addEventListener("langchange", function () { lernteil(); zeichne(); });

  einstellungen();
  lernteil();

  // Fuer Tests: Zugriff auf den Zustand
  window.__mahjong = { zustand: function () { return S; }, opt: opt };
})();
