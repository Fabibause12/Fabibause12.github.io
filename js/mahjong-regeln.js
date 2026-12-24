/* Mahjong (Hongkong-Stil): Steine, Saetze, Shanten und Fan-Wertung.
   Reine Logik ohne Seitenzugriff, damit sie auch ohne Browser testbar ist.
   Steine sind Zahlen:
     0-8   Zeichen (萬) 1-9      9-17  Kreise (筒) 1-9     18-26 Bambus (條) 1-9
     27-30 Winde Ost Sued West Nord
     31 roter Drache (中)  32 gruener Drache (發)  33 weisser Drache (白)
     34-37 Blumen 1-4 (梅蘭菊竹)  38-41 Jahreszeiten 1-4 (春夏秋冬) */
(function (wurzel) {
  "use strict";

  var MAX_FAN = 10;
  // Halber Betrag je Fan (Hongkong "Halb-scharf"-Tabelle); der volle Betrag ist das Doppelte.
  var PUNKTE = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128];

  var NUM_ZH = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
  var NUM_PY = ["yī", "èr", "sān", "sì", "wǔ", "liù", "qī", "bā", "jiǔ"];
  var WAISEN = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

  function farbe(x) { return x < 27 ? Math.floor(x / 9) : -1; }
  function wert(x) { return x % 9 + 1; }
  function istEhre(x) { return x >= 27 && x < 34; }
  function istEndstein(x) { return x < 27 && (x % 9 === 0 || x % 9 === 8); }
  function istBlume(x) { return x >= 34; }
  function istDrache(x) { return x >= 31 && x <= 33; }
  function istWind(x) { return x >= 27 && x <= 30; }

  /* Namen: zh = vereinfacht fuers Vorlesen, face = traditionell wie auf echten Steinen. */
  var EHREN = [
    { zh: "东风", face: "東", py: "dōng fēng", de: "Ostwind", en: "East wind" },
    { zh: "南风", face: "南", py: "nán fēng", de: "Südwind", en: "South wind" },
    { zh: "西风", face: "西", py: "xī fēng", de: "Westwind", en: "West wind" },
    { zh: "北风", face: "北", py: "běi fēng", de: "Nordwind", en: "North wind" },
    { zh: "红中", face: "中", py: "hóng zhōng", de: "Roter Drache", en: "Red dragon" },
    { zh: "发财", face: "發", py: "fā cái", de: "Grüner Drache", en: "Green dragon" },
    { zh: "白板", face: "白", py: "bái bǎn", de: "Weißer Drache", en: "White dragon" }
  ];
  var BLUMEN = [
    { zh: "梅花", face: "梅", py: "méi huā", de: "Blume 1 (Pflaume)", en: "Flower 1 (plum)" },
    { zh: "兰花", face: "蘭", py: "lán huā", de: "Blume 2 (Orchidee)", en: "Flower 2 (orchid)" },
    { zh: "菊花", face: "菊", py: "jú huā", de: "Blume 3 (Chrysantheme)", en: "Flower 3 (chrysanthemum)" },
    { zh: "竹子", face: "竹", py: "zhú zi", de: "Blume 4 (Bambus)", en: "Flower 4 (bamboo)" },
    { zh: "春天", face: "春", py: "chūn tiān", de: "Jahreszeit 1 (Frühling)", en: "Season 1 (spring)" },
    { zh: "夏天", face: "夏", py: "xià tiān", de: "Jahreszeit 2 (Sommer)", en: "Season 2 (summer)" },
    { zh: "秋天", face: "秋", py: "qiū tiān", de: "Jahreszeit 3 (Herbst)", en: "Season 3 (autumn)" },
    { zh: "冬天", face: "冬", py: "dōng tiān", de: "Jahreszeit 4 (Winter)", en: "Season 4 (winter)" }
  ];
  var FARBEN = [
    { zh: "万", py: "wàn", de: "Zeichen", en: "Characters" },
    { zh: "筒", py: "tǒng", de: "Kreise", en: "Dots" },
    { zh: "条", py: "tiáo", de: "Bambus", en: "Bamboo" }
  ];

  function info(x) {
    if (x < 27) {
      var f = FARBEN[farbe(x)], r = wert(x);
      return { zh: NUM_ZH[r - 1] + f.zh, py: NUM_PY[r - 1] + " " + f.py,
               de: r + " " + f.de, en: r + " " + f.en };
    }
    if (x < 34) return EHREN[x - 27];
    return BLUMEN[x - 34];
  }

  /* Fan-Tabelle: [Fan oder "L" fuer Limit, Zeichen, Pinyin, Name de, Name en, Erklaerung de, Erklaerung en] */
  var FAN = {
    jihu:       [0, "鸡胡", "jī hú", "Hühnerhand", "Chicken hand", "Fertige Hand ohne jedes Fan.", "A complete hand without any fan."],
    pinghu:     [1, "平胡", "píng hú", "Nur Straßen", "All chows", "Alle vier Sätze sind Straßen (Chows).", "All four sets are chows."],
    duiduihu:   [3, "对对胡", "duì duì hú", "Nur Drillinge", "All pungs", "Alle vier Sätze sind Drillinge oder Vierlinge.", "All four sets are pungs or kongs."],
    hunyise:    [3, "混一色", "hùn yī sè", "Halbe Farbe", "Mixed one suit", "Nur eine Farbe, dazu Winde oder Drachen.", "One suit plus winds or dragons."],
    qingyise:   [7, "清一色", "qīng yī sè", "Reine Farbe", "Pure one suit", "Alle Steine aus einer einzigen Farbe, keine Winde oder Drachen.", "Every tile from a single suit, no honours."],
    qidui:      [4, "七对", "qī duì", "Sieben Paare", "Seven pairs", "Sieben verschiedene Paare statt vier Sätzen und einem Paar. Nur verdeckt möglich.", "Seven different pairs instead of four sets and a pair. Concealed only."],
    hunyaojiu:  [1, "混幺九", "hùn yāo jiǔ", "Nur Einsen, Neunen und Ehren", "Mixed terminals", "Jeder Satz und das Paar besteht aus 1ern, 9ern, Winden oder Drachen.", "Every set and the pair is made of 1s, 9s, winds or dragons."],
    menqianqing:[1, "门前清", "mén qián qīng", "Verdeckte Hand", "Concealed hand", "Du hast keinen Stein von anderen genommen (verdeckte Kongs sind erlaubt).", "You claimed no tile from others (concealed kongs are fine)."],
    zimo:       [1, "自摸", "zì mō", "Selbst gezogen", "Self-drawn", "Der Gewinnstein kam aus der Mauer.", "The winning tile came from the wall."],
    wuhua:      [1, "无花", "wú huā", "Keine Blumen", "No flowers", "Du hast keine einzige Blume oder Jahreszeit.", "You hold no flower or season."],
    zhenghua:   [1, "正花", "zhèng huā", "Eigene Blume", "Own flower", "Blume oder Jahreszeit mit der Nummer deines Sitzes (Ost 1, Süd 2, West 3, Nord 4). Zählt je Stein.", "Flower or season with your seat's number (East 1, South 2, West 3, North 4). Counts per tile."],
    yitaihua:   [2, "一台花", "yī tái huā", "Alle vier Blumen", "Full flower set", "Alle vier Blumen oder alle vier Jahreszeiten.", "All four flowers or all four seasons."],
    jianke:     [1, "箭刻", "jiàn kè", "Drachen-Drilling", "Dragon pung", "Drilling oder Vierling aus Drachen, je Satz.", "Pung or kong of dragons, per set."],
    menfeng:    [1, "门风", "mén fēng", "Eigener Wind", "Seat wind", "Drilling deines Sitzwindes.", "Pung of your seat wind."],
    quanfeng:   [1, "圈风", "quān fēng", "Rundenwind", "Prevailing wind", "Drilling des Windes der laufenden Runde.", "Pung of the current round's wind."],
    xiaosanyuan:[5, "小三元", "xiǎo sān yuán", "Kleine drei Drachen", "Small three dragons", "Zwei Drachen-Drillinge und ein Drachen-Paar.", "Two dragon pungs and a dragon pair."],
    dasanyuan:  [8, "大三元", "dà sān yuán", "Große drei Drachen", "Great three dragons", "Drillinge aller drei Drachen.", "Pungs of all three dragons."],
    xiaosixi:   [6, "小四喜", "xiǎo sì xǐ", "Kleine vier Winde", "Small four winds", "Drei Wind-Drillinge und ein Wind-Paar.", "Three wind pungs and a wind pair."],
    gangkai:    [1, "杠上开花", "gàng shàng kāi huā", "Gewinn nach Kong", "Win after a kong", "Gewonnen mit dem Ersatzstein nach einem Kong.", "Won with the replacement tile after a kong."],
    haidi:      [1, "海底捞月", "hǎi dǐ lāo yuè", "Letzter Stein", "Last tile", "Gewonnen mit dem allerletzten Stein der Mauer.", "Won with the very last tile of the wall."],
    qianggang:  [1, "抢杠", "qiǎng gàng", "Kong geraubt", "Robbing a kong", "Gewonnen mit dem Stein, den jemand zu seinem Kong legen wollte.", "Won with the tile someone tried to add to a kong."],
    dasixi:     ["L", "大四喜", "dà sì xǐ", "Große vier Winde", "Great four winds", "Drillinge aller vier Winde.", "Pungs of all four winds."],
    ziyise:     ["L", "字一色", "zì yī sè", "Nur Ehrensteine", "All honours", "Nur Winde und Drachen.", "Only winds and dragons."],
    qingyaojiu: ["L", "清幺九", "qīng yāo jiǔ", "Nur Einsen und Neunen", "All terminals", "Nur 1er und 9er, keine Winde oder Drachen.", "Only 1s and 9s, no honours."],
    shisanyao:  ["L", "十三幺", "shí sān yāo", "Dreizehn Waisen", "Thirteen orphans", "Je eine 1 und 9 jeder Farbe, alle Winde und Drachen, einer davon doppelt.", "One of every 1, 9, wind and dragon, one of them twice."],
    jiulian:    ["L", "九莲宝灯", "jiǔ lián bǎo dēng", "Neun Tore", "Nine gates", "1112345678999 einer Farbe, verdeckt, plus ein Stein derselben Farbe.", "1112345678999 of one suit, concealed, plus one more tile of that suit."],
    sianke:     ["L", "四暗刻", "sì àn kè", "Vier verdeckte Drillinge", "Four concealed pungs", "Vier Drillinge, die du alle selbst gezogen hast.", "Four pungs you drew all by yourself."],
    shibaluohan:["L", "十八罗汉", "shí bā luó hàn", "Vier Kongs", "Four kongs", "Vier Vierlinge, 18 Steine in der Hand.", "Four kongs, 18 tiles in the hand."],
    tianhu:     ["L", "天胡", "tiān hú", "Himmlische Hand", "Heavenly hand", "Der Geber gewinnt mit seinen ersten 14 Steinen.", "The dealer wins with the first 14 tiles."],
    dihu:       ["L", "地胡", "dì hú", "Irdische Hand", "Earthly hand", "Gewonnen mit dem allerersten Abwurf des Gebers.", "Won on the dealer's very first discard."]
  };

  function zaehle(steine) {
    var c = new Array(34).fill(0);
    for (var i = 0; i < steine.length; i++) if (steine[i] < 34) c[steine[i]]++;
    return c;
  }

  /* ---------- Zerlegen einer fertigen Hand in Paar + Saetze ---------- */

  function zerlegeRest(c, i, saetze, raus) {
    while (i < 34 && c[i] === 0) i++;
    if (i >= 34) { raus.push(saetze.slice()); return; }
    if (c[i] >= 3) {
      c[i] -= 3; saetze.push({ k: "pung", t: i });
      zerlegeRest(c, i, saetze, raus);
      saetze.pop(); c[i] += 3;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
      c[i]--; c[i + 1]--; c[i + 2]--; saetze.push({ k: "chow", t: i });
      zerlegeRest(c, i, saetze, raus);
      saetze.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
    }
  }

  function zerlege(c) {
    var raus = [];
    var n = 0;
    for (var k = 0; k < 34; k++) n += c[k];
    if (n % 3 !== 2) return raus;
    for (var p = 0; p < 34; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2;
      var teile = [];
      zerlegeRest(c, 0, [], teile);
      c[p] += 2;
      teile.forEach(function (s) { raus.push({ paar: p, saetze: s }); });
    }
    return raus;
  }

  function istWaisen(c) {
    var doppelt = 0, summe = 0;
    for (var i = 0; i < 34; i++) summe += c[i];
    if (summe !== 14) return false;
    for (var j = 0; j < WAISEN.length; j++) {
      var n = c[WAISEN[j]];
      if (n === 0) return false;
      if (n === 2) doppelt++;
      if (n > 2) return false;
    }
    return doppelt === 1;
  }

  function istSiebenPaare(c) {
    var paare = 0;
    for (var i = 0; i < 34; i++) {
      if (c[i] === 2) paare++;
      else if (c[i] !== 0) return false;
    }
    return paare === 7;
  }

  function istFertig(c, offeneSaetze) {
    if (offeneSaetze === 0 && (istWaisen(c) || istSiebenPaare(c))) return true;
    return zerlege(c).length > 0;
  }

  /* ---------- Shanten: wie viele Steine fehlen bis "fertig bis auf einen" (Tenpai)
     0 = Tenpai, -1 = schon gewonnen. Nur normale Haende (4 Saetze + Paar). */

  function shantenOhneKopf(c, saetze) {
    var best = 8;
    function rek(i, s, p) {
      while (i < 34 && c[i] === 0) i++;
      if (i >= 34) {
        var pp = s + p > 4 ? 4 - s : p;
        var v = 8 - 2 * s - pp;
        if (v < best) best = v;
        return;
      }
      if (c[i] >= 3) { c[i] -= 3; rek(i, s + 1, p); c[i] += 3; }
      if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; rek(i, s + 1, p); c[i]++; c[i + 1]++; c[i + 2]++;
      }
      if (s + p < 4) {
        if (c[i] >= 2) { c[i] -= 2; rek(i, s, p + 1); c[i] += 2; }
        if (i < 27 && i % 9 <= 7 && c[i + 1]) { c[i]--; c[i + 1]--; rek(i, s, p + 1); c[i]++; c[i + 1]++; }
        if (i < 27 && i % 9 <= 6 && c[i + 2]) { c[i]--; c[i + 2]--; rek(i, s, p + 1); c[i]++; c[i + 2]++; }
      }
      c[i]--; rek(i, s, p); c[i]++;
    }
    rek(0, saetze, 0);
    return best;
  }

  function shanten(c, saetze) {
    var best = shantenOhneKopf(c, saetze);
    for (var i = 0; i < 34; i++) {
      if (c[i] >= 2) {
        c[i] -= 2;
        var v = shantenOhneKopf(c, saetze) - 1;
        c[i] += 2;
        if (v < best) best = v;
      }
    }
    if (saetze === 0) {
      // Dreizehn Waisen
      var arten = 0, paar = 0;
      for (var j = 0; j < WAISEN.length; j++) {
        if (c[WAISEN[j]]) arten++;
        if (c[WAISEN[j]] >= 2) paar = 1;
      }
      var w = 13 - arten - paar;
      if (w < best) best = w;
      // Sieben Paare
      var paare = 0, sorten = 0;
      for (var q = 0; q < 34; q++) { if (c[q]) sorten++; if (c[q] >= 2) paare++; }
      var sp7 = 6 - paare + Math.max(0, 7 - sorten);
      if (sp7 < best) best = sp7;
    }
    return best;
  }

  /* ---------- Fan-Wertung ----------
     sp: { offen: [Meld], blumen: [Stein], sitz: 0-3 (0 = Ost) }
     hand: verdeckte Steine inklusive Gewinnstein
     k: { selbst, nachKong, letzter, raubKong, himmel, erde, runde (0-3) } */

  function posten(id, anzahl) {
    var f = FAN[id];
    return { id: id, fan: f[0] === "L" ? MAX_FAN : f[0] * (anzahl || 1), limit: f[0] === "L",
             zh: f[1], py: f[2], de: f[3], en: f[4], erkl_de: f[5], erkl_en: f[6], anzahl: anzahl || 1 };
  }

  function blumenPosten(sp, liste) {
    var nr = sp.sitz + 1;
    if (!sp.blumen.length) { liste.push(posten("wuhua")); return; }
    var bl = sp.blumen.filter(function (b) { return b < 38; });
    var jz = sp.blumen.filter(function (b) { return b >= 38; });
    var eigen = 0;
    if (bl.length === 4) liste.push(posten("yitaihua"));
    else if (bl.indexOf(33 + nr) >= 0) eigen++;
    if (jz.length === 4) liste.push(posten("yitaihua"));
    else if (jz.indexOf(37 + nr) >= 0) eigen++;
    if (eigen) liste.push(posten("zhenghua", eigen));
  }

  function bewerteZerlegung(sp, z, gewinn, k) {
    var verdeckt = sp.offen.every(function (m) { return !m.offen; });
    var saetze = sp.offen.map(function (m) {
      return { k: m.k, t: m.t, offen: m.offen, aufgedeckt: true };
    });
    // Bei Gewinn durch Abwurf gilt der damit vollendete Satz als offen.
    var gewinnSitzt = k.selbst || z.paar === gewinn ||
      z.saetze.some(function (s) { return s.k === "chow" && gewinn >= s.t && gewinn <= s.t + 2; });
    var offenGemacht = false;
    z.saetze.forEach(function (s) {
      var off = false;
      if (!gewinnSitzt && !offenGemacht && s.k === "pung" && s.t === gewinn) { off = true; offenGemacht = true; }
      saetze.push({ k: s.k, t: s.t, offen: off, aufgedeckt: false });
    });

    var alle = [];
    saetze.forEach(function (s) {
      if (s.k === "chow") alle.push(s.t, s.t + 1, s.t + 2);
      else alle.push(s.t, s.t, s.t);
    });
    alle.push(z.paar, z.paar);

    var drillinge = saetze.filter(function (s) { return s.k !== "chow"; });
    var kongs = saetze.filter(function (s) { return s.k === "kong"; });
    var verdeckteDrillinge = drillinge.filter(function (s) { return !s.offen; });
    var drachenDr = drillinge.filter(function (s) { return istDrache(s.t); }).length;
    var windDr = drillinge.filter(function (s) { return istWind(s.t); }).length;

    var liste = [];
    // Limit-Haende
    if (alle.every(istEhre)) liste.push(posten("ziyise"));
    if (alle.every(istEndstein)) liste.push(posten("qingyaojiu"));
    if (windDr === 4) liste.push(posten("dasixi"));
    if (verdeckteDrillinge.length === 4) liste.push(posten("sianke"));
    if (kongs.length === 4) liste.push(posten("shibaluohan"));
    if (sp.offen.length === 0 && alle.every(function (x) { return x < 27 && farbe(x) === farbe(alle[0]); })) {
      var c = zaehle(alle), basis = farbe(alle[0]) * 9, muster = [3, 1, 1, 1, 1, 1, 1, 1, 3], extra = 0, ok = true;
      for (var i = 0; i < 9; i++) { var d = c[basis + i] - muster[i]; if (d < 0) ok = false; extra += d; }
      if (ok && extra === 1) liste.push(posten("jiulian"));
    }
    if (k.himmel) liste.push(posten("tianhu"));
    if (k.erde) liste.push(posten("dihu"));
    if (liste.length) return { posten: liste, fan: MAX_FAN, limit: true, zerlegung: saetze, paar: z.paar };

    // Normale Fan
    if (saetze.every(function (s) { return s.k !== "chow"; })) liste.push(posten("duiduihu"));
    if (saetze.every(function (s) { return s.k === "chow"; })) liste.push(posten("pinghu"));

    var farben = {};
    alle.forEach(function (x) { if (x < 27) farben[farbe(x)] = 1; });
    var anzFarben = Object.keys(farben).length, ehren = alle.some(istEhre);
    if (anzFarben === 1 && !ehren) liste.push(posten("qingyise"));
    else if (anzFarben === 1 && ehren) liste.push(posten("hunyise"));

    if (alle.every(function (x) { return istEhre(x) || istEndstein(x); }) && ehren) liste.push(posten("hunyaojiu"));

    if (drachenDr === 3) liste.push(posten("dasanyuan"));
    else if (drachenDr === 2 && istDrache(z.paar)) liste.push(posten("xiaosanyuan"));
    else if (drachenDr) liste.push(posten("jianke", drachenDr));

    if (windDr === 3 && istWind(z.paar)) liste.push(posten("xiaosixi"));
    else {
      if (drillinge.some(function (s) { return s.t === 27 + sp.sitz; })) liste.push(posten("menfeng"));
      if (drillinge.some(function (s) { return s.t === 27 + (k.runde || 0); })) liste.push(posten("quanfeng"));
    }

    if (verdeckt) liste.push(posten("menqianqing"));
    if (k.selbst) liste.push(posten("zimo"));
    if (k.nachKong) liste.push(posten("gangkai"));
    if (k.letzter) liste.push(posten("haidi"));
    if (k.raubKong) liste.push(posten("qianggang"));
    blumenPosten(sp, liste);

    var fan = liste.reduce(function (a, p) { return a + p.fan; }, 0);
    if (fan === 0) liste.push(posten("jihu"));
    return { posten: liste, fan: Math.min(fan, MAX_FAN), limit: false, zerlegung: saetze, paar: z.paar };
  }

  function siebenPaareWertung(sp, c, k) {
    var alle = [];
    for (var i = 0; i < 34; i++) if (c[i]) alle.push(i, i);
    var paare = [];
    for (var j = 0; j < 34; j++) if (c[j]) paare.push(j);
    var liste = [];
    if (alle.every(istEhre)) liste.push(posten("ziyise"));
    if (k.himmel) liste.push(posten("tianhu"));
    if (k.erde) liste.push(posten("dihu"));
    if (liste.length) return { posten: liste, fan: MAX_FAN, limit: true, siebenPaare: paare, zerlegung: [], paar: null };
    liste.push(posten("qidui"));
    var farben = {};
    alle.forEach(function (x) { if (x < 27) farben[farbe(x)] = 1; });
    var anz = Object.keys(farben).length, ehren = alle.some(istEhre);
    if (anz === 1 && !ehren) liste.push(posten("qingyise"));
    else if (anz === 1 && ehren) liste.push(posten("hunyise"));
    if (alle.every(function (x) { return istEhre(x) || istEndstein(x); }) && ehren) liste.push(posten("hunyaojiu"));
    if (k.selbst) liste.push(posten("zimo"));
    if (k.nachKong) liste.push(posten("gangkai"));
    if (k.letzter) liste.push(posten("haidi"));
    if (k.raubKong) liste.push(posten("qianggang"));
    blumenPosten(sp, liste);
    var fan = liste.reduce(function (a, p) { return a + p.fan; }, 0);
    return { posten: liste, fan: Math.min(fan, MAX_FAN), limit: false, siebenPaare: paare, zerlegung: [], paar: null };
  }

  function bewerte(sp, hand, gewinn, k) {
    k = k || {};
    var c = zaehle(hand);
    var best = null;
    if (sp.offen.length === 0 && istWaisen(c)) {
      var l = [posten("shisanyao")];
      if (k.himmel) l.push(posten("tianhu"));
      if (k.erde) l.push(posten("dihu"));
      best = { posten: l, fan: MAX_FAN, limit: true, waisen: true, zerlegung: [], paar: null };
    }
    if (sp.offen.length === 0 && istSiebenPaare(c)) {
      var r7 = siebenPaareWertung(sp, c, k);
      if (!best || r7.fan > best.fan) best = r7;
    }
    zerlege(c).forEach(function (z) {
      var r = bewerteZerlegung(sp, z, gewinn, k);
      if (!best || r.fan > best.fan || (r.fan === best.fan && r.posten.length > best.posten.length)) best = r;
    });
    return best;
  }

  /* Worauf wartet eine Hand mit 13 (bzw. 13 - 3*Saetze) Steinen? */
  function wartet(sp, hand, runde) {
    var raus = [];
    for (var x = 0; x < 34; x++) {
      var h = hand.concat([x]);
      var c = zaehle(h);
      if (c[x] > 4) continue;
      if (!istFertig(c, sp.offen.length)) continue;
      var ab = bewerte(sp, h, x, { selbst: false, runde: runde });
      var se = bewerte(sp, h, x, { selbst: true, runde: runde });
      raus.push({ t: x, fanAbwurf: ab ? ab.fan : 0, fanSelbst: se ? se.fan : 0 });
    }
    return raus;
  }

  var api = {
    MAX_FAN: MAX_FAN, PUNKTE: PUNKTE, FAN: FAN, NUM_PY: NUM_PY,
    farbe: farbe, wert: wert, istEhre: istEhre, istEndstein: istEndstein, istBlume: istBlume,
    istDrache: istDrache, istWind: istWind, info: info,
    zaehle: zaehle, zerlege: zerlege, istFertig: istFertig, shanten: shanten,
    bewerte: bewerte, wartet: wartet, posten: posten
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else wurzel.MahjongRegeln = api;
})(this);
