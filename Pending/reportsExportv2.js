/*
Disclaimer
By uploading a user-generated mod for use with Tribal Wars, the creator grants InnoGames a perpetual, irrevocable, worldwide, royalty-free, non-exclusive license to use, reproduce, distribute, publicly display, modify, and create derivative works of the mod. This license permits InnoGames to incorporate the mod into any aspect of the game and its related services, including promotional and commercial endeavors, without any requirement for compensation or attribution to the uploader. The uploader represents and warrants that they have the legal right to grant this license and that the mod does not infringe upon any third-party rights. German law applies.
*/

// NeilBReportsToClipboard — batch battle-report exporter (reports overview -> JSON)
//
// Original script created by NeilB (Tribal Wars .net). This copy was hotfixed by
// Vanquished so it also works on the Spanish servers (guerrastribales.es); the
// exporter's behaviour and output format are NeilB's. Changes, all parsing-side:
//   - world id read from the first hostname label on any TW domain (not only .net)
//   - ES date format (DD.MM.YY HH:MM:SS) accepted next to the EN one
//   - localized labels: Hora de batalla / Enviado, Cantidad / Pérdidas rows found
//     by position instead of by English text; matches anchored to the exact cell
//     so the outer layout rows (whole report as one blob) can't match by accident
//   - any continent letter in village names (K64 on .net, C64 on .es)
//   - luck sign taken from the clover icon (klee / klee_grau) rather than its alt text
// Hotfix 2026-08-02. That version was approved by the Tribal Wars .es support team (ticket #20659456).
//
// "Export everything", 2026-12-16 (Vanquished): each report gets ONE new field, `extra`, last in its record, with what the
// page says and the fields before it leave out: signed luck, milliseconds, sent / return / forwarded times, flags, bonuses,
// damage, loyalty, haul, the scouted relic, and every row nothing else recognises as text (see parseExtra). Every field
// from before is unchanged. It reads more of the same report page: no new request, nothing new in the panel.
// *** NOT YET APPROVED by the .es support team when this was published (2026-12-16): ticket #20659456 is for the version before it. ***
(function () {

  /* ── Constants ── */

  // Server-agnostic world parser (id is the first hostname label on every TW domain -> en130.tribalwars.net, es100.guerrastribales.es, de245.die-staemme.de, ...)
  const worldMatch = location.hostname.match(/^(\w+)\./);
  const world = worldMatch ? worldMatch[1] : null;

  const MONTHS = {Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
  const DELAY_MS = 200; // 5 reports/second

  /* ── Parsing Helpers ── */

  function parseTWDate(str) {
    const s = str.replace(/\s+/g,' ').trim();
    // EN date format: "Mar 3, 2026 14:12:33"
    let m = s.match(/(\w{3})\s+(\d+),\s+(\d{4})\s+(\d+):(\d+):(\d+)/);
    if (m && m[1] in MONTHS) {
      return Date.UTC(+m[3], MONTHS[m[1]], +m[2], +m[4], +m[5], +m[6]);
    }
    // ES date format: "02.08.26 17:48:39" (DD.MM.YY, optional trailing :ms)
    m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})\s+(\d+):(\d+):(\d+)/);
    if (m) {
      const year = +m[3] < 100 ? 2000 + +m[3] : +m[3];
      return Date.UTC(year, +m[2] - 1, +m[1], +m[4], +m[5], +m[6]);
    }
    return null;
  }

  // Only returns units with count > 0; returns null if nothing found
  function extractUnits(container) {
    if (!container) return null;
    const u = {};
    container.querySelectorAll('[data-unit-count]').forEach(td => {
      const cls = [...td.classList].find(c => c.startsWith('unit-item-') && c !== 'unit-item');
      if (!cls) return;
      const n = parseInt(td.dataset.unitCount) || 0;
      if (n > 0) u[cls.replace('unit-item-', '')] = n;
    });
    return Object.keys(u).length ? u : null;
  }

  // A scout run is spies, optionally with a token ram/catapult escort for fakes at slower speeds.
  function isScoutRun(troops) {
    if (!troops || !troops.spy) return false;
    if (Object.keys(troops).some(u => u !== 'spy' && u !== 'ram' && u !== 'catapult')) return false;
    return (troops.ram || 0) + (troops.catapult || 0) <= 5;
  }

  // Drop keys whose value is null, undefined, empty string, or empty object
  function clean(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === null || v === undefined || v === '') continue;
      if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) continue;
      out[k] = v;
    }
    return out;
  }

  /* ── Report Parser ── */
  // Parameterized on a Document so it can run against fetch()-ed report pages instead of only window.document.

  function parseParticipant(doc, r, tblId, unitTblId, pfx) {
    const tbl = doc.getElementById(tblId);
    if (!tbl) return;

    const anch = tbl.querySelector('.village_anchor');
    const vid = anch ? parseInt(anch.dataset.id) : null;
    if (vid) r[pfx + 'VillageId'] = vid;

    const vLink = anch?.querySelector('a');
    if (vLink) {
      const txt = vLink.textContent || '';
      const cm = txt.match(/\((\d+)\|(\d+)\)/);
      if (cm) { r[pfx + 'X'] = parseInt(cm[1]); r[pfx + 'Y'] = parseInt(cm[2]); }
      const name = txt.replace(/\s*\(\d+\|\d+\)\s*[A-Z]\d+/, '').trim();
      if (name) r[pfx + 'VillageName'] = name;
    }

    const pLink = tbl.querySelector('th a[href*="info_player"]');
    if (pLink) {
      const name = pLink.textContent?.trim();
      if (name) r[pfx + 'PlayerName'] = name;
      const pm = (pLink.getAttribute('href') || '').match(/id=(\d+)/);
      if (pm) r[pfx + 'PlayerId'] = parseInt(pm[1]);
    }

    const unitTbl = doc.getElementById(unitTblId);
    if (unitTbl) {
      // Row labels are localized ("Quantity:"/"Cantidad:"...), but the row order is fixed: first unit-count row = quantity, second = losses.
      const rows = [...unitTbl.querySelectorAll('tr')]
        .filter(row => row.querySelector('[data-unit-count]'));
      const troops = extractUnits(rows[0]);
      if (troops) r[pfx + 'Troops'] = troops;
      const losses = extractUnits(rows[1]);
      if (losses) r[pfx + 'Losses'] = losses;
    }
  }

  // The text of an element as separate lines: a <br> or a block element ends a line, a cell is set off by a space, white space is
  // collapsed. `skip(el)` leaves an element out, `instead(el)` gives the line to write in its place. White space is spelled out everywhere below because \s and trim() are not the same
  // set in JavaScript and in the Python port, and players write some of these texts.
  function textLines(root, skip, instead) {
    let out = '';
    const walk = node => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) out += n.data.replace(/[ \t\n\r\f\u00a0]+/g, ' ');
        if (n.nodeType !== 1 || /^(?:script|style|textarea|select)$/i.test(n.tagName) || (skip && skip(n))) continue;
        const line = instead ? instead(n) : '';
        if (line) { out += '\n' + line + '\n'; continue; }
        const gap = /^t[dh]$/i.test(n.tagName) ? ' ' : /^(?:br|p|div|li|tr|table|h[1-6])$/i.test(n.tagName) ? '\n' : '';
        out += gap;
        walk(n);
        out += gap;
      }
    };
    walk(root);
    return out.split('\n').map(s => s.replace(/ +/g, ' ').replace(/^ | $/g, '')).filter(Boolean);
  }

  // Everything else the page says: the record's `extra` (the keys and their order are the object below; a key nothing was found for is
  // left out). It anchors on ids, classes, icon files and <b> numbers; words only where there is nothing else, in Spanish (read off
  // real pages) and in English. NO SAMPLE HAS CONFIRMED THE ENGLISH WORDS ("battle time" is the one NeilB's original already looked for).
  // A row no key recognises goes to `lines` as "label: text", so another language or a new kind of row loses its key, never its text.
  // Recognised means nothing is left over: a row or sentence with more text than what was read is kept as a line too.
  // Not exported on purpose, because they say what is true when the page is OPENED, not at the battle: the player link's tribe
  // tooltip, and the village's CURRENT owner (data-player on .village_anchor, another player after a conquest).
  function parseExtra(doc) {
    const x = {
      luck: null, outcome: null, dot: null, heading: null, title: null, ms: null, sentAt: null, returnAt: null, forwardedAt: null,
      forwardedBy: null, forwardedById: null, attackerFlag: null, defenderFlag: null, attackerBonus: null, defenderBonus: null,
      attackerBonusUnits: null, defenderBonusUnits: null, hidden: null, awayNone: null, detected: null, ram: null, catapult: null,
      loyalty: null, haul: null, relic: null, lines: null,
    };
    const lines = [];
    const keep = line => { if (line) lines.push(line); };
    // Fills a key once: a second row for the same key is not recognised, so it goes to `lines`.
    const set = (key, value) => {
      if (x[key] !== null || value === null || value === '') return false;
      x[key] = value;
      return true;
    };
    const written = el => el.textContent.replace(/^[ \t\n\r\f\u00a0]+|[ \t\n\r\f\u00a0]+$/g, '');   // as written: only the ends trimmed
    const src = img => (img && img.getAttribute('src')) || '';
    const plain = el => (el ? textLines(el).join(' ') : '');
    // A table's own rows, not those of a table inside it (the outer layout rows hold the whole report).
    const ownRows = table => (table ? [...table.querySelectorAll('tr')].filter(tr => tr.closest('table') === table) : []);
    const read = tr => {
      const cells = [...tr.children].filter(c => /^t[dh]$/i.test(c.tagName));
      const texts = cells.map(plain);
      const label = texts.length > 1 ? texts[0].replace(/ *: *$/, '') : '';
      const text = texts.slice(label ? 1 : 0).filter(Boolean).join(' ');
      return { cells, label, text, line: label && text ? label + ': ' + text : label || text };
    };

    // Unit counts with nothing but their number in the cell: "3792 (+120 heridos)" says more than parseReportDoc reads.
    const countsRead = el => [...el.querySelectorAll('[data-unit-count]')].every(td => {
      const text = plain(td).replace(/[ .,'\u2019\u2009\u202f]/g, '');
      return !text || text === td.getAttribute('data-unit-count');
    });

    // A time of the page. One that cannot exist (99.99.99, 31.02.26, 24:00:00) is no date: parseTWDate rolls it over to another day, and
    // the Python port's raises on month 13, so both check here that the numbers are still the ones in the text.
    const dateOf = text => {
      const t = parseTWDate(text);
      const m = text.match(/([0-9]{1,2})(?:\.([0-9]{1,2})\.[0-9]{2,4}|, [0-9]{4}) ([0-9]+):([0-9]+):([0-9]+)/);
      const d = new Date(t);
      return t > 0 && m && +m[1] === d.getUTCDate() && (!m[2] || +m[2] === d.getUTCMonth() + 1)
        && +m[3] === d.getUTCHours() && +m[4] === d.getUTCMinutes() && +m[5] === d.getUTCSeconds() ? t : null;
    };
    const onlyDate = /^(?:[a-z]{3} [0-9]{1,2}, [0-9]{4}|[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{2,4}) [0-9]+:[0-9]+:[0-9]+(?:[:.][0-9]{1,3})?$/i;

    // Luck, SIGNED (the old `luck` loses the minus): the number carries its own; only one without it needs the greyed clover.
    const luckBold = doc.querySelector('#attack_luck b');
    const pct = luckBold ? parseFloat(luckBold.textContent.replace(',', '.')) : NaN;
    if (!isNaN(pct)) {
      const greyed = [...doc.querySelectorAll('#attack_luck img')].some(img => src(img).includes('klee_grau'));
      x.luck = pct > 0 && greyed ? -pct : pct;
    }
    const luckTable = doc.getElementById('attack_luck');
    const luckRead = /^[+-]?[0-9]+(?:[.,][0-9]+)? ?%$/.test(plain(luckTable));

    // Outcome: the desktop layout's picture (the mobile layout has none).
    const image = doc.querySelector('.report_image');
    const outcome = image && [...image.classList].find(c => c.startsWith('image_'));
    if (outcome) x.outcome = outcome.slice('image_'.length);

    // The cell that holds the report, inside the header table's last row (by its class, else the cell around the attacker's table).
    // Heading: "Ana ha ganado".
    const attTable = doc.getElementById('attack_info_att');
    const body = doc.querySelector('[class*="report_Report"]') || (attTable && attTable.closest('td'));
    const h3 = (body || doc).querySelector('h3');
    if (h3) set('heading', written(h3));

    // Unit names in the page's language, from the report's own unit icons (title= on fetched pages, data-title= on pages saved by a
    // browser). Not from the whole page: a quickbar item can show a unit icon under any name.
    const unitNames = new Map();
    (body || doc).querySelectorAll('img[src*="/unit_"]').forEach(img => {
      const id = (src(img).match(/\/unit_([a-z]+)/) || [])[1];
      for (const attr of ['title', 'data-title', 'alt']) {
        const name = img.getAttribute(attr);
        if (id && name && !unitNames.has(name)) unitNames.set(name, id);
      }
    });
    // The unit a bonus line is about: the whole text before its colon, never a part of it ("Amplificador de Noble (+2)" is not about "Noble").
    const unitOf = line => unitNames.get(line.split(':')[0].replace(/ +$/, '')) || '';

    // Building names: the page's own spy tables first, then the built-in ones. Spanish ones seen on real pages, except iglesia, primera
    // iglesia and torre de vigilancia; no English one has been.
    const buildingIds = new Map();
    doc.querySelectorAll('#attack_spy_buildings_left tr, #attack_spy_buildings_right tr').forEach(tr => {
      const id = (src(tr.querySelector('img')).match(/buildings\/([a-z_]+)\.(?:webp|png)/) || [])[1];
      const name = read(tr).label.toLowerCase();
      if (id && name) buildingIds.set(name, id);
    });
    const BUILDINGS = {
      main: ['edificio principal', 'village headquarters', 'headquarters'], barracks: ['cuartel', 'barracks'], stable: ['cuadra', 'stable'],
      garage: ['taller', 'workshop'], church: ['iglesia', 'church'], church_f: ['primera iglesia', 'first church'],
      watchtower: ['torre de vigilancia', 'watchtower'], snob: ['corte', 'academy'], smith: ['herrería', 'smithy'],
      place: ['plaza de reuniones', 'rally point'], statue: ['estatua', 'statue'], market: ['mercado', 'market'],
      wood: ['leñador', 'timber camp'], stone: ['barrera', 'clay pit'], iron: ['mina de hierro', 'iron mine'], farm: ['granja', 'farm'],
      storage: ['almacén', 'warehouse'], hide: ['escondrijo', 'hiding place'], wall: ['muralla', 'wall'],
    };
    for (const [id, names] of Object.entries(BUILDINGS)) {
      for (const name of names) if (!buildingIds.has(name)) buildingIds.set(name, id);
    }
    // "Muralla dañada de nivel 14 a nivel 8." / "Herrería se ha dañado y pasa del nivel 20 al 16.": the name is what comes before the
    // verb, the id when it is known, else as written; with another wording, a known name the sentence starts with.
    const buildingOf = text => {
      const m = text.match(/^(?:the )?(.+?) (?:se ha dañado|dañad[oa]|has been damaged|was damaged|damaged) /i);
      if (m) return buildingIds.get(m[1].toLowerCase()) || m[1];
      const low = text.toLowerCase();
      const name = [...buildingIds.keys()].filter(n => low.startsWith(n + ' ')).sort((a, b) => b.length - a.length)[0];
      return name ? buildingIds.get(name) : null;
    };

    // Header rows: subject, times, forwarding.
    const DATES = [
      ['sentAt', /^(?:hora de envío|time sent|sent time|launch time)$/i],
      ['returnAt', /^(?:tiempo de regreso|return time|time of return)$/i],
      ['forwardedAt', /^(?:reenviado el|forwarded(?: on| at)?)$/i],
    ];
    const subject = doc.querySelector('.quickedit-label');
    const anchor = body || subject;
    const header = ownRows(anchor && anchor.closest('table')).filter(tr => !(body && tr.contains(body)));   // not the row that holds the report
    const playerOf = tr => tr.querySelector('a[href*="info_player"]');
    // Who forwarded the report: the row that says so, else (another language) the header's first player link.
    const by = header.find(tr => /^(?:reenviado por|forwarded by)$/i.test(read(tr).label)) || header.find(playerOf);
    for (const tr of header) {
      // The coloured dot beside the subject: green, yellow, red, red_yellow, red_blue, others exist. It depends on WHOSE COPY of the report this is: for an
      // attack won without losses, the defender's copy says red (fixture 100100743) and an attacker's says green (100032035).
      const dot = src(tr.querySelector('img[src*="/dots/"]')).match(/\/dots\/([a-z_]+)(?:@[a-z0-9]+)?\.(?:webp|png)/);
      if (dot) set('dot', dot[1]);
      const row = read(tr);
      if (subject && tr.contains(subject)) {
        set('title', written(subject));
        if (plain(subject) !== row.text) keep(row.line);
        continue;
      }
      if (tr === by) {
        const player = playerOf(tr);
        if (set('forwardedBy', player ? written(player) : row.text)) {
          const id = player && (player.getAttribute('href') || '').match(/[?&]id=([0-9]{1,15})(?![0-9])/);
          if (id) x.forwardedById = parseInt(id[1], 10);
          if (player && plain(player) !== row.text) keep(row.line);
          continue;
        }
      }
      const date = dateOf(row.text);
      const key = (DATES.find(([, re]) => re.test(row.label)) || [])[0];
      if (date !== null && /^(?:hora de batalla|battle time)$/i.test(row.label)) {   // the time itself is reportTimestamp
        const ms = row.text.match(/[0-9]:[0-9]+:[0-9]+[:.]([0-9]{1,3})(?![0-9])/);
        if (ms) set('ms', parseInt(ms[1], 10));
        if (!onlyDate.test(row.text)) keep(row.line);
      } else if (!(key && date !== null && set(key, date) && onlyDate.test(row.text))) keep(row.line);
    }

    // Attacker / defender tables: flag, bonuses, whatever else stands there.
    for (const [side, id] of [['attacker', 'attack_info_att'], ['defender', 'attack_info_def']]) {
      const tbl = doc.getElementById(id), unitTbl = doc.getElementById(id + '_units');
      const hidden = side === 'defender' && !!tbl && !unitTbl;   // nothing is known of the defending troops
      if (hidden) x.hidden = true;
      // What parseParticipant reads: the FIRST village link and the FIRST player link. Another row with one is a row like any other.
      const village = tbl && tbl.querySelector('.village_anchor');
      const links = tbl ? [village && village.querySelector('a'), tbl.querySelector('th a[href*="info_player"]')] : [];
      for (const tr of ownRows(tbl)) {
        if (unitTbl && tr.contains(unitTbl)) { textLines(tr, el => el === unitTbl).forEach(keep); continue; }
        const row = read(tr);
        if (links.some(el => el && tr.contains(el) && plain(el) === row.text)) continue;
        if (!tr.querySelector('td') && /^-+$/.test(row.text)) continue;   // "Defensor: ---": nobody, a barbarian village
        if (/^(?:bandera|flag)$/i.test(row.label) && set(side + 'Flag', row.text)) continue;
        if (/^bonus(?:es)?$/i.test(row.label) && row.text) {   // as written, in order, never summed: a unit can appear twice
          x[side + 'Bonus'] = (x[side + 'Bonus'] || []).concat(...row.cells.slice(1).map(c => textLines(c)));
          x[side + 'BonusUnits'] = x[side + 'Bonus'].map(unitOf);
          continue;
        }
        if (hidden && /^(?:ninguno de tus guerreros ha vuelto con vida\.?(?: no se ha obtenido información sobre la fuerza de las tropas enemigas\.?)?|none of your troops have returned\.?(?: no information about the strength of your enemy's army could be collected\.?)?)$/i.test(row.line)) continue;
        keep(row.line);
      }
      let counted = 0;   // the unit table: parseParticipant reads its first two rows of numbers (quantity, losses)
      for (const tr of ownRows(unitTbl)) {
        if (tr.querySelector('[data-unit-count]') && ++counted <= 2 && countsRead(tr)) continue;
        keep(read(tr).line);
      }
    }

    // Anything else in the report's cell that is not one of the blocks read here or by parseReportDoc: an unknown heading, text or table.
    const BLOCKS = '#attack_info_att, #attack_info_def, #attack_spy_resources, #attack_spy_buildings_left, #attack_spy_buildings_right, #attack_spy_away, #attack_results, #attack_info, .no-preview';
    const morale = [...doc.querySelectorAll('h4')].find(h4 => /Moral(?:e)?:\s*[0-9]/.test(h4.textContent));   // the one parseReportDoc reads
    // An h4 is a block's title only where the real pages have one: right before the luck table and the first scouting block. Anywhere else
    // ("Bono nocturno activo" before the attacker's table) it says something.
    const titles = [luckRead && luckTable, body && body.querySelector('[id^="attack_spy_"]')].map(el => el && el.previousElementSibling);
    const known = el => el === h3 || el.matches(BLOCKS) || (luckRead && el === luckTable)
      || (/^h4$/i.test(el.tagName) && (titles.includes(el) || (el === morale && /^Morale?: ?[0-9]+ ?%?$/.test(plain(el)))));
    // A row of unit icons without a word heads a table of bare numbers (a conquest lists every village the defender's troops were in):
    // the units' ids in the icons' order, or nobody can tell which number is which.
    const iconRow = el => (/^tr$/i.test(el.tagName) && !plain(el)
      ? [...el.querySelectorAll('img[src*="/unit_"]')].map(img => (src(img).match(/\/unit_([a-z]+)/) || [])[1]).filter(Boolean).join(' ') : '');
    if (body) textLines(body, known, iconRow).forEach(keep);

    // Scouted relic (its name is `relic`) and resources: parseReportDoc reads the first of each. Any other row of that table has no key
    // ("Recursos espiados: ningún"), nor has a building row it cannot read (an unknown icon, no level).
    const spyTable = doc.getElementById('attack_spy_resources');
    const relic = spyTable && spyTable.querySelector('.inline-relic');
    if (relic) x.relic = (src(relic.querySelector('img')).match(/\/([a-z0-9_]+)(?:@[a-z0-9]+)?\.(?:webp|png)/i) || [])[1] || null;
    const stock = ['.icon.wood', '.icon.stone', '.icon.iron'].map(q => spyTable && spyTable.querySelector(q)).filter(Boolean);
    for (const tr of ownRows(spyTable)) {
      const row = read(tr);
      const pieces = relic && tr.contains(relic) ? [relic] : stock.filter(el => tr.contains(el)).map(el => el.closest('.nowrap'));
      if (!pieces.length || pieces.map(plain).join(' ') !== row.text) keep(row.line);
    }
    for (const id of ['attack_spy_buildings_left', 'attack_spy_buildings_right']) {
      ownRows(doc.getElementById(id)).forEach((tr, i) => {
        if (i === 0 && !tr.querySelector('td')) return;   // "Edificio | Nivel"
        const row = read(tr);
        const level = plain(row.cells[row.cells.length - 1]);
        if (!/buildings\/[a-z0-9_]+\.(?:webp|png)/.test(src(tr.querySelector('img'))) || !/^[0-9]+$/.test(level)) keep(row.line);
      });
    }

    // Units outside: only zeros means the scouts saw that nothing was out. defenderTroopsAway leaves zeros out, so without this key it
    // looks the same as not scouted. A table without numbers, or with more text than its title, goes to `lines`.
    const away = doc.getElementById('attack_spy_away');
    const counts = away ? [...away.querySelectorAll('[data-unit-count]')].map(td => parseInt(td.getAttribute('data-unit-count'), 10)) : [];
    if (counts.length && counts.every(n => n === 0)) x.awayNone = true;
    const awayText = away ? textLines(away, el => /^table$/i.test(el.tagName) && !!el.querySelector('[data-unit-count]') && countsRead(el)) : [];
    if (away && (!counts.length || awayText.length > 1)) keep(awayText.join(' '));

    // Results: EVERY row goes to `lines`, the ones read into a key too. Damage can be several rows and applies in order (rams 14→8, then
    // catapults 8→4).
    const SIEGE = [['catapult', /catapult/], ['ram', /ariete|(?:^| )rams?(?: |$)/]];
    for (const tr of ownRows(doc.getElementById('attack_results'))) {
      const row = read(tr);
      keep(row.line);
      // Haul: each resource from its own box, total and max from what is left of the cells ("315.189/315.189"; a space or an apostrophe can
      // stand for the dot, between groups of three digits). A resource the row does not show is 0; one it shows without a box cannot be
      // read and is left out, and must not be joined into the total: nobody carries more than the max.
      const icons = ['wood', 'stone', 'iron'].map(cls => tr.querySelector('.icon.' + cls));
      const boxes = icons.map(el => el && el.closest('.nowrap'));
      const count = text => { const digits = text.replace(/[^0-9]/g, ''); return /^[0-9]{1,15}$/.test(digits) ? parseInt(digits, 10) : null; };
      const load = row.cells.flatMap(c => textLines(c, el => boxes.includes(el))).map(l => l.split('/'))
        .find(p => p.length === 2 && p.every(n => /^ *(?:[0-9]{1,3}(?:[ .,'\u2019\u2009\u202f][0-9]{3}){0,4}|[0-9]{1,15}) *$/.test(n)) && count(p[0]) <= count(p[1]));
      if (icons.some(Boolean) || (load && /^(?:botín|haul)$/i.test(row.label))) {
        const [wood, clay, iron] = icons.some(Boolean) ? icons.map((el, i) => (el ? (boxes[i] ? count(boxes[i].textContent) : null) : 0)) : [];
        set('haul', clean({ wood, clay, iron, total: load && count(load[0]), max: load && count(load[1]) }));
        continue;
      }
      const levels = [...tr.querySelectorAll('b')].map(written).filter(t => /^-?[0-9]{1,15}$/.test(t)).map(t => parseInt(t, 10));
      if (levels.length !== 2) continue;
      const [from, to] = levels;
      const label = row.label.toLowerCase();
      if (/lealtad|loyalty/.test(label)) { set('loyalty', { from, to }); continue; }
      // "Daños por arietes", "Daño por catapultas": the label names the unit, in the page's language too
      const siege = (SIEGE.find(([id, re]) => re.test(label) || [...unitNames].some(([name, unit]) => unit === id && label.includes(name.toLowerCase()))) || [])[0];
      const building = siege ? buildingOf(row.text) : null;
      if (building) set(siege, { building, from, to });
    }

    // "Información importante:"
    let infoTitle = '';
    for (const tr of ownRows(doc.getElementById('attack_info'))) {
      const line = read(tr).line;
      if (!tr.querySelector('td')) infoTitle = line.replace(/ *: *$/, '');
      else {
        if (/^(?:tus tropas han sido detectadas|your troops have been detected)/i.test(line)) x.detected = true;
        if (line && !/^(?:tus tropas han sido detectadas por el enemigo|your troops have been detected by the enemy)\.?$/i.test(line)) keep(infoTitle ? infoTitle + ': ' + line : line);
      }
    }

    x.lines = lines.length ? lines : null;
    return clean(x);
  }

  function parseReportDoc(doc, reportId) {
    const r = {};
    if (world) r.world = world;
    if (reportId) r.reportId = reportId;

    if (!r.reportId) {
      const ridM = (doc.querySelector('.no-preview a[href*="report_id="]')?.href || '')
        .match(/report_id=(\d+)/);
      if (ridM) r.reportId = ridM[1];
      else {
        const qe = doc.querySelector('.quickedit[data-id]');
        if (qe?.dataset.id) r.reportId = qe.dataset.id;
      }
    }

    // Timestamp. Direct-child cells + exact label match only: outer layout rows contain the whole report as one blob, where a loose match would pick up the first date on the page (e.g. "Hora de envío" = launch time).
    outer: for (const row of doc.querySelectorAll('tr')) {
      const cells = [...row.querySelectorAll(':scope > td')];
      if (cells.length >= 2
          && /^(?:battle\s+time|hora\s+de\s+batalla):?$/i.test(cells[0].textContent.trim())) {
        const ts = parseTWDate(cells[1].textContent);
        if (ts) { r.reportTimestamp = ts; break; }
      }
      for (const td of cells) {
        // Anchored, so "Reenviado el:" (forwarded) and blob cells can't match
        const m = td.textContent.trim().match(/^(?:Sent|Enviado):\s*(.+)/i);
        if (m) {
          const ts = parseTWDate(m[1]);
          if (ts) { r.reportTimestamp = ts; break outer; }
        }
      }
    }

    // Luck — the clover icon: klee.webp = positive luck, klee_grau.webp (greyed out) = negative.
    const luckBold = doc.querySelector('#attack_luck b');
    if (luckBold) {
      const pct = parseFloat(luckBold.textContent);
      if (!isNaN(pct)) {
        const negative = [...doc.querySelectorAll('#attack_luck img')]
          .some(img => (img.getAttribute('src') || '').includes('klee_grau'));
        r.luck = negative ? -pct : pct;
      }
    }

    // Morale
    for (const h4 of doc.querySelectorAll('h4')) {
      const m = h4.textContent.match(/Moral(?:e)?:\s*(\d+)/);
      if (m) { r.morale = parseInt(m[1]); break; }
    }

    // Attacker / Defender
    parseParticipant(doc, r, 'attack_info_att', 'attack_info_att_units', 'attacker');
    parseParticipant(doc, r, 'attack_info_def', 'attack_info_def_units', 'defender');

    // Report type — h3 wording is localized (and lost on renamed reports), so derive it from the attack itself. Must run after the participants are parsed: it reads attackerTroops.
    if (r.attackerTroops) {
      r.reportType = isScoutRun(r.attackerTroops) ? 'scout' : 'attack';
    } else if (doc.querySelector('h3')) {
      r.reportType = 'combat';
    }

    // Troops away from village
    const awayTbl = doc.getElementById('attack_spy_away');
    if (awayTbl) {
      const u = extractUnits(awayTbl);
      if (u) r.defenderTroopsAway = u;
    }

    // Buildings — hidden JSON input when present, otherwise the visible spy tables (building id taken from the icon path, which isn't localized)
    const bldInput = doc.getElementById('attack_spy_building_data');
    if (bldInput?.value) {
      try {
        const parsed = JSON.parse(bldInput.value);
        if (Array.isArray(parsed) && parsed.length) {
          r.buildings = {};
          for (const b of parsed) {
            if (b.id && b.level != null) r.buildings[b.id] = parseInt(b.level);
          }
          if (!Object.keys(r.buildings).length) delete r.buildings;
        }
      } catch (_) {}
    }
    if (!r.buildings) {
      const bld = {};
      doc.querySelectorAll('#attack_spy_buildings_left tr, #attack_spy_buildings_right tr')
        .forEach(row => {
          const src = row.querySelector('img')?.getAttribute('src') || '';
          const idM = src.match(/buildings\/(\w+)\.(?:webp|png)/);
          const lvl = parseInt(row.querySelector('td:last-child')?.textContent);
          if (idM && !isNaN(lvl)) bld[idM[1]] = lvl;
        });
      if (Object.keys(bld).length) r.buildings = bld;
    }

    // Resources + relic
    const resTbl = doc.getElementById('attack_spy_resources');
    if (resTbl) {
      // Icon classes (wood/stone/iron) are locale-independent.
      const get = cls => resTbl.querySelector(`.icon.${cls}`)?.closest('.nowrap');
      const parse = el => el ? parseInt(el.textContent.replace(/\D/g, '')) || 0 : 0;
      const w = get('wood'), c = get('stone'), ir = get('iron');
      if (w || c || ir) r.resources = { wood: parse(w), clay: parse(c), iron: parse(ir) };
      const relicEl = resTbl.querySelector('.inline-relic');
      if (relicEl) {
        const relic = relicEl.textContent?.trim();
        if (relic) r.relic = relic;
      }
    }

    // Everything else the page says, last in the record. Best effort: whatever goes wrong in there, the fields above stay as they are.
    try {
      r.extra = parseExtra(doc);
    } catch (_) {}

    return clean(r);
  }

  /* ── Page Guard ── */

  const reportList = document.getElementById('report_list');
  if (!reportList) {
    if (confirm('Reports To Clipboard must be run from the Reports Overview page.\n\nWould you like to be redirected there now?')) {
      try {
        window.location.href = window.location.origin + window.location.pathname + '?screen=report';
      } catch (e) {
        alert('Could not redirect. Please navigate to the Reports overview page.');
      }
    }
    return;
  }

  /* ── Row Detection ── */

  // Attacks, defenses AND scout runs carry an attack-size icon (all 65 "espía a" rows of a real es103 list page do, beside the spy icon).
  // Rows without one are no battle page: visits, trade, system rows and "Tu apoyo de X ha sido atacado" (no attacker/defender tables).
  function isCombatRow(row) {
    return !!row.querySelector('img[src*="attack_small.webp"], img[src*="attack_medium.webp"], img[src*="attack_large.webp"]');
  }

  function getCheckedLinks() {
    const links = [];
    reportList.querySelectorAll('tbody tr').forEach(row => {
      const checkbox = row.querySelector('input[type="checkbox"][name^="id_"]');
      if (!checkbox || !checkbox.checked || !isCombatRow(row)) return;
      const link = row.querySelector('a.report-link[href*="view="]');
      if (!link) return;
      const reportId = link.dataset.id || (link.href.match(/view=(\d+)/) || [])[1];
      links.push({ reportId, url: link.href, row });
    });
    return links;
  }

  /* ── UI Build ── */

  const existing = document.getElementById('neils_reports_clipboard_ui');
  if (existing) existing.remove();

  const panel = document.createElement('div');
  panel.id = 'neils_reports_clipboard_ui';
  panel.style.cssText = 'position:relative;background:#f4e4bc;border:2px solid #7d510f;padding:5px;margin-bottom:15px;border-radius:5px;font-family:Arial,Helvetica,sans-serif;';
  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <div>
        <strong style="color:#7d510f;font-size:16px;">Reports To Clipboard</strong>
        <span id="nrc_count" style="color:#666;margin-left:10px;font-size:12px;"></span>
      </div>
      <div>
        <button id="nrc_settingsBtn" type="button" title="Settings" style="cursor:pointer;padding:1px 7px;background:#2a2a2a;color:#fff;border:1px solid #4a4a4a;border-radius:3px;font-size:12px;font-weight:bold;line-height:1.4;">⚙</button>
        <button id="nrc_helpBtn" type="button" title="Help" style="cursor:pointer;padding:1px 7px;background:#1a2a1a;color:#3a3;border:1px solid #2a4a2a;border-radius:3px;font-size:12px;font-weight:bold;line-height:1.4;margin-left:4px;">?</button>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:5px;margin-bottom:8px;">
      <button id="nrc_copyBtn" type="button" style="padding:6px 12px;background:#7d510f;color:#fff;border:none;border-radius:4px;cursor:pointer;">Copy Selected</button>
      <button id="nrc_saveBtn" type="button" style="padding:6px 12px;background:#7d510f;color:#fff;border:none;border-radius:4px;cursor:pointer;">Save to JSON</button>
      <button id="nrc_stopBtn" type="button" style="padding:6px 12px;background:#dc3545;color:#fff;border:none;border-radius:4px;cursor:pointer;display:none;">Stop</button>
    </div>
    <div id="nrc_status" title="Click to view message history" style="font-size:12px;color:#666;cursor:pointer;box-sizing:border-box;width:100%;padding:6px 10px;background:#fff8ec;border:1px solid #7d510f;border-radius:4px;"></div>
    <div style="text-align:right;font-size:10px;color:#a89066;margin-top:6px;">Created by NeilB</div>
    <div id="nrc_settingsPanel" style="display:none;position:absolute;right:5px;top:34px;background:#fff8ec;border:1px solid #7d510f;border-radius:4px;padding:10px 12px;box-shadow:0 4px 10px rgba(0,0,0,0.3);z-index:10;">
      <label id="nrc_saveAsLabel" style="display:flex;align-items:center;gap:6px;font-size:12px;color:#333;cursor:pointer;white-space:nowrap;">
        <input type="checkbox" id="nrc_saveAsCheckbox"> Use "Save As..." dialog
      </label>
    </div>
  `;
  reportList.parentNode.insertBefore(panel, reportList);

  const countEl = panel.querySelector('#nrc_count');
  const statusEl = panel.querySelector('#nrc_status');
  const helpBtn = panel.querySelector('#nrc_helpBtn');
  const copyBtn = panel.querySelector('#nrc_copyBtn');
  const saveBtn = panel.querySelector('#nrc_saveBtn');
  const settingsBtn = panel.querySelector('#nrc_settingsBtn');
  const settingsPanel = panel.querySelector('#nrc_settingsPanel');
  const saveAsCheckbox = panel.querySelector('#nrc_saveAsCheckbox');
  const stopBtn = panel.querySelector('#nrc_stopBtn');

  /* ── Settings ── */

  const SETTINGS_KEY = 'nrc_settings';
  function loadSettings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveSettings(patch) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSettings(), ...patch })); } catch (e) {}
  }

  saveAsCheckbox.checked = !!loadSettings().useSaveAsDialog;
  saveAsCheckbox.addEventListener('change', () => {
    saveSettings({ useSaveAsDialog: saveAsCheckbox.checked });
  });

  const supportsSaveAs = typeof window.showSaveFilePicker === 'function';
  if (!supportsSaveAs) {
    saveAsCheckbox.disabled = true;
    panel.querySelector('#nrc_saveAsLabel').title = 'Not supported in this browser';
  }

  settingsBtn.onclick = e => {
    e.stopPropagation();
    settingsPanel.style.display = settingsPanel.style.display === 'none' ? 'block' : 'none';
  };
  document.addEventListener('click', e => {
    if (settingsPanel.style.display !== 'none' && !settingsPanel.contains(e.target) && e.target !== settingsBtn) {
      settingsPanel.style.display = 'none';
    }
  });

  /* ── Help Overlay ── */

  const existingHelp = document.getElementById('nrc_help_overlay');
  if (existingHelp) existingHelp.remove();

  const helpOverlay = document.createElement('div');
  helpOverlay.id = 'nrc_help_overlay';
  helpOverlay.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;background:rgba(0,0,0,0.75);z-index:200000;display:none;align-items:center;justify-content:center;';
  helpOverlay.innerHTML = `
    <div style="background:#1a1a1a;color:#fff;padding:24px;border-radius:8px;border:2px solid #444;max-width:420px;width:90%;font-family:Arial,Helvetica,sans-serif;">
      <div style="font-size:16px;font-weight:bold;margin-bottom:12px;color:#e0e0e0;">Reports To Clipboard</div>
      <div style="font-size:13px;color:#bbb;line-height:1.7;margin-bottom:16px;">
        Reads the reports you check below, fetches each one, and extracts the battle data
        (troops, losses, resources, morale, luck, etc.) into JSON &mdash; one report per line
        &mdash; which you can copy to the clipboard or save to a file.
        <br><br>
        Reports other than <b>Attack</b> and <b>Defense</b> reports are disregarded, even if checked.
      </div>
      <div style="display:flex;justify-content:center;">
        <button id="nrc_helpCloseBtn" type="button" style="cursor:pointer;padding:8px 24px;background:#444;color:#fff;border:1px solid #666;border-radius:4px;">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(helpOverlay);

  const helpCloseBtn = helpOverlay.querySelector('#nrc_helpCloseBtn');
  helpCloseBtn.onclick = () => { helpOverlay.style.display = 'none'; };
  helpOverlay.addEventListener('click', e => {
    if (e.target === helpOverlay) helpOverlay.style.display = 'none';
  });

  helpBtn.onclick = () => { helpOverlay.style.display = 'flex'; };

  /* ── Message History Overlay ── */

  const existingMsgHistory = document.getElementById('nrc_msg_history_overlay');
  if (existingMsgHistory) existingMsgHistory.remove();

  const msgHistoryOverlay = document.createElement('div');
  msgHistoryOverlay.id = 'nrc_msg_history_overlay';
  msgHistoryOverlay.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;background:rgba(0,0,0,0.75);z-index:200000;display:none;align-items:center;justify-content:center;';
  msgHistoryOverlay.innerHTML = `
    <div style="background:#1a1a1a;color:#fff;padding:20px;border-radius:8px;border:2px solid #444;max-width:480px;width:90%;max-height:60vh;display:flex;flex-direction:column;font-family:Arial,Helvetica,sans-serif;">
      <div style="font-size:16px;font-weight:bold;margin-bottom:12px;color:#e0e0e0;flex-shrink:0;">Message History</div>
      <div id="nrc_msgHistoryList" style="overflow-y:auto;flex:1;"></div>
      <div style="display:flex;justify-content:center;margin-top:12px;flex-shrink:0;">
        <button id="nrc_msgHistoryCloseBtn" type="button" style="cursor:pointer;padding:8px 24px;background:#444;color:#fff;border:1px solid #666;border-radius:4px;">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(msgHistoryOverlay);

  const msgHistoryList = msgHistoryOverlay.querySelector('#nrc_msgHistoryList');
  const msgHistoryCloseBtn = msgHistoryOverlay.querySelector('#nrc_msgHistoryCloseBtn');
  msgHistoryCloseBtn.onclick = () => { msgHistoryOverlay.style.display = 'none'; };
  msgHistoryOverlay.addEventListener('click', e => {
    if (e.target === msgHistoryOverlay) msgHistoryOverlay.style.display = 'none';
  });

  /* ── Message System ── */

  const messageHistory = [];

  function showMessage(msg) {
    messageHistory.push({ text: msg, time: new Date() });
    statusEl.textContent = msg;
  }

  statusEl.addEventListener('click', () => {
    msgHistoryList.innerHTML = messageHistory.length === 0
      ? '<div style="color:#888;padding:8px;">No messages yet</div>'
      : messageHistory.slice().reverse().map(e => {
          const t = e.time;
          const ts = ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2) + ':' + ('0' + t.getSeconds()).slice(-2);
          return '<div style="padding:6px 4px;border-bottom:1px solid #2a2a2a;font-size:12px;">' +
            '<span style="color:#555;margin-right:8px;">' + ts + '</span>' +
            '<span style="color:#ddd;">' + e.text + '</span></div>';
        }).join('');
    msgHistoryOverlay.style.display = 'flex';
  });

  showMessage('Check reports below, then click Copy Selected or Save to JSON.');

  /* ── Utilities ── */

  function timestamp() {
    return new Date().toISOString().replace(/[:.]/g, '-');
  }

  function refreshCount() {
    countEl.textContent = `${getCheckedLinks().length} selected`;
  }
  refreshCount();
  reportList.addEventListener('change', e => {
    if (e.target.matches('input[type="checkbox"]')) refreshCount();
  });

  /* ── Batch Processing ── */

  let processing = false;

  async function fetchAndParse(links) {
    processing = true;
    const results = [];
    let done = 0, failed = 0;

    for (const link of links) {
      if (!processing) {
        showMessage(`Stopped at ${done}/${links.length} (${failed} failed).`);
        break;
      }

      link.row.style.backgroundColor = '#fff3cd';

      try {
        const res = await fetch(link.url);
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        results.push(parseReportDoc(doc, link.reportId));
        link.row.style.backgroundColor = '#d4edda';
      } catch (e) {
        console.error(`Failed to fetch/parse report ${link.reportId}:`, e);
        failed++;
        link.row.style.backgroundColor = '#f8d7da';
      }

      done++;
      showMessage(`Processing ${done}/${links.length} (${failed} failed)...`);

      if (done < links.length && processing) {
        await new Promise(r => setTimeout(r, DELAY_MS));
      }
    }

    processing = false;
    return { results, failed };
  }

  function resetButtons() {
    stopBtn.style.display = 'none';
    copyBtn.disabled = false;
    copyBtn.textContent = 'Copy Selected';
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save to JSON';
  }

  /* ── Output (Clipboard / File) ── */

  // A valid JSON array, but with each report on its own line for readability.
  function toJsonLines(results) {
    if (!results.length) return '[]';
    return '[\n' + results.map(r => JSON.stringify(r)).join(',\n') + '\n]';
  }

  function copyToClipboard(results, failed) {
    if (!results.length) { showMessage('No reports copied.'); return; }

    const json = toJsonLines(results);
    console.log('=== Reports To Clipboard ===');
    console.log(`${results.length} report(s), ${failed} failed`);
    console.log(json);

    navigator.clipboard.writeText(json).then(() => {
      showMessage(`Copied ${results.length} report${results.length !== 1 ? 's' : ''} to clipboard${failed ? ` (${failed} failed)` : ''}.`);
    }).catch(() => {
      showMessage('Done, but clipboard write failed — copy manually from the prompt.');
      prompt('Clipboard blocked — copy manually:', json);
    });
  }

  async function saveToFile(results, failed, fileHandle) {
    if (!results.length) { showMessage('No reports saved.'); return; }

    const json = toJsonLines(results);
    console.log('=== Reports To Clipboard ===');
    console.log(`${results.length} report(s), ${failed} failed`);

    if (fileHandle) {
      try {
        const writable = await fileHandle.createWritable();
        await writable.write(json);
        await writable.close();
        showMessage(`Saved ${results.length} report${results.length !== 1 ? 's' : ''} to file${failed ? ` (${failed} failed)` : ''}.`);
        return;
      } catch (e) {
        console.error('Save As write failed, falling back to automatic download:', e);
      }
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tw-reports-${timestamp()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    showMessage(`Saved ${results.length} report${results.length !== 1 ? 's' : ''} to file${failed ? ` (${failed} failed)` : ''}.`);
  }

  const SAVE_AS_CANCELLED = Symbol('save-as-cancelled');

  // Must run before any await in the click handler so the picker still has user activation.
  async function prepareSaveAs() {
    if (!saveAsCheckbox.checked || !supportsSaveAs) return null;
    try {
      return await window.showSaveFilePicker({
        suggestedName: `tw-reports-${timestamp()}.json`,
        types: [{ description: 'JSON file', accept: { 'application/json': ['.json'] } }]
      });
    } catch (e) {
      if (e.name === 'AbortError') return SAVE_AS_CANCELLED;
      console.error('Save As picker failed, falling back to automatic download:', e);
      return null;
    }
  }

  /* ── Event Wiring ── */

  async function runBatch(activeBtn, prepare, outputFn) {
    if (processing) return;
    const links = getCheckedLinks();
    if (!links.length) {
      alert('No reports selected. Check the boxes next to the reports you want first.');
      return;
    }

    let context = null;
    if (prepare) {
      context = await prepare();
      if (context === SAVE_AS_CANCELLED) return;
    }

    copyBtn.disabled = true;
    saveBtn.disabled = true;
    activeBtn.textContent = 'Processing...';
    stopBtn.style.display = 'inline-block';
    stopBtn.disabled = false;
    stopBtn.textContent = 'Stop';

    const { results, failed } = await fetchAndParse(links);
    resetButtons();
    await outputFn(results, failed, context);
  }

  copyBtn.onclick = () => runBatch(copyBtn, null, copyToClipboard);
  saveBtn.onclick = () => runBatch(saveBtn, prepareSaveAs, saveToFile);

  stopBtn.onclick = () => {
    processing = false;
    stopBtn.disabled = true;
    stopBtn.textContent = 'Stopping...';
  };

  console.log('[Reports To Clipboard] Ready. ' + getCheckedLinks().length + ' report(s) currently selected.');
})();
