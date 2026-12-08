// Sending Activity by Vanquished
// Version 1.0, 2026-12-08
//
// Run it on Tribe > Members > Troops (screen=ally&mode=members_troops) with no
// member picked. It reads the game's "active commands" column (the
// commands_outgoing icon) for every member of the tribe and shows, in a dialog:
//   - the totals: active commands, members sending, members without commands;
//   - every member and their active commands, the most first, with a link to
//     their profile and a mail icon that opens a new message to them;
//   - "Copy data": copies this reading as JSON text, for a tribe tool outside
//     the game where the player pastes it by hand to keep the tribe's history
//     and compare readings;
//   - "Copy BB code": copies this reading for the tribe forum or a mail.
//
// Read only: it reads the page that is open and copies text to the clipboard
// when one of the two buttons is clicked (on a page without the game's dialog,
// it copies the data at once instead). It sends no request, clicks nothing in
// the game, fills no game field and stores nothing. Any world and language:
// the column is found by its icon and the members by their profile links, so
// the unit set (with or without archers) and the page's total row make no
// difference.
//
// ################# Disclaimer #################
// By uploading a user-generated mod for use with Tribal Wars, the creator grants
// InnoGames a perpetual, irrevocable, worldwide, royalty-free, non-exclusive license
// to use, reproduce, distribute, publicly display, modify, and create derivative
// works of the mod. This license permits InnoGames to incorporate the mod into any
// aspect of the game and its related services, including promotional and commercial
// endeavors, without any requirement for compensation or attribution to the uploader.
// The uploader represents and warrants that they have the legal right to grant this
// license and that the mod does not infringe upon any third-party rights. German law applies.
//

(function () {
    "use strict";

    var DIALOG_ID = "sending_activity";

    var TEXTS = {
        en: {
            title: "Sending activity",
            noColumn: "This page has no active-commands column: open Tribe › Members › Troops with no member picked.",
            noMembers: "No members on this page: open Tribe › Members › Troops with no member picked.",
            reading: "Reading",
            commands: "Active commands",
            sending: "Members sending",
            idle: "Without commands",
            player: "Player",
            mail: "Message",
            mailTitle: "Send a message to {name}",
            copyRecord: "Copy data",
            copyBb: "Copy BB code",
            hint: "Click Copy data, then paste it in your tribe tool.",
            copied: "Data copied: paste it in your tribe tool.",
            bbCopied: "BB code copied.",
            manual: "The browser did not allow the copy: select the text below and copy it.",
            bbTitle: "SENDING ACTIVITY",
            bbMeasurement: "Measurement",
            bbCommands: "Active commands",
            bbPlayers: "Players sending",
            bbActive: "PLAYERS SENDING",
            bbIdle: "NO ACTIVE COMMANDS"
        },
        es: {
            title: "Actividad de envío",
            noColumn: "Esta página no tiene la columna de órdenes activas: abre Tribu › Miembros › Tropas sin elegir miembro.",
            noMembers: "No hay miembros en esta página: abre Tribu › Miembros › Tropas sin elegir miembro.",
            reading: "Lectura",
            commands: "Órdenes activas",
            sending: "Miembros enviando",
            idle: "Sin órdenes",
            player: "Jugador",
            mail: "Mensaje",
            mailTitle: "Enviar mensaje a {name}",
            copyRecord: "Copiar datos",
            copyBb: "Copiar código BB",
            hint: "Pulsa Copiar datos y pégalos en tu herramienta de tribu.",
            copied: "Datos copiados: pégalos en tu herramienta de tribu.",
            bbCopied: "Código BB copiado.",
            manual: "El navegador no ha permitido copiar: selecciona el texto de abajo y cópialo.",
            bbTitle: "ACTIVIDAD DE ENVÍO",
            bbMeasurement: "Medición",
            bbCommands: "Órdenes activas",
            bbPlayers: "Jugadores enviando",
            bbActive: "JUGADORES ENVIANDO",
            bbIdle: "SIN ÓRDENES ACTIVAS"
        }
    };

    // The game's language: Spanish on Spanish servers, English everywhere else.
    var locale = window.game_data && game_data.locale ? String(game_data.locale) : "";
    var T = /^es/i.test(locale) ? TEXTS.es : TEXTS.en;

    // ---------------------------------------------------------------- reading

    // The members and their active commands: { players: [{ id, name, count, href }] },
    // or { error: "noColumn" } / { error: "noMembers" }.
    function readPage(doc) {
        var icon = doc.querySelector('th img[src*="commands_outgoing"]');
        var th = icon && icon.closest("th");
        var table = th && th.closest("table");
        if (!table) return { error: "noColumn" };
        var col = Array.prototype.indexOf.call(th.parentNode.children, th);
        var players = [];
        var seen = {};
        var rows = table.querySelectorAll("tr");
        for (var i = 0; i < rows.length; i++) {
            var link = rows[i].querySelector('td a[href*="screen=info_player"]');
            if (!link) continue; // the header and the page's total row
            var href = link.getAttribute("href") || "";
            var match = /[?&]id=(\d+)/.exec(href);
            var id = match ? Number(match[1]) : 0;
            if (!(id > 0) || seen[id]) continue; // a member listed twice keeps the first row
            seen[id] = true;
            var cell = rows[i].children[col];
            var count = cell ? parseInt(cell.textContent.replace(/[^\d]/g, ""), 10) : NaN;
            players.push({ id: id, name: link.textContent.trim(), count: isNaN(count) ? 0 : count, href: href });
        }
        return players.length ? { players: players } : { error: "noMembers" };
    }

    // The game's clock in milliseconds, or null when the page doesn't have it.
    function serverClock() {
        try {
            if (window.Timing && typeof Timing.getCurrentServerTime === "function") {
                var t = Number(Timing.getCurrentServerTime());
                if (t > 0) return Math.round(t);
            }
        } catch (e) {
            // no clock on this page: the data carries the browser's time only
        }
        return null;
    }

    function pad(n) {
        return (n < 10 ? "0" : "") + n;
    }

    // The reading's time as the game shows the server's ("08/12/2026 14:05:31"),
    // else this browser's in the same form.
    function readingTime(doc) {
        var date = doc.getElementById("serverDate");
        var time = doc.getElementById("serverTime");
        if (date && time && date.textContent.trim() && time.textContent.trim()) {
            return date.textContent.trim() + " " + time.textContent.trim();
        }
        var now = new Date();
        return pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear() + " " +
            pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
    }

    // Most commands first, then by name, then by id.
    function byCount(a, b) {
        return b.count - a.count || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id - b.id;
    }

    // ------------------------------------------------------------------ texts

    // The reading as data (kind "sending-activity", version 1): the game's host,
    // the server's clock (or null), this browser's clock and every member with
    // their id, name and count.
    function dataText(players) {
        return JSON.stringify({
            kind: "sending-activity",
            v: 1,
            server: location.host,
            serverTime: serverClock(),
            capturedAt: new Date().toISOString(),
            players: players.map(function (p) {
                return { id: p.id, name: p.name, count: p.count };
            })
        });
    }

    // A name as BB text: without [ and ], which could close or open a tag, and
    // without control, line-separator or text-direction characters.
    function bbName(name) {
        return name.replace(/[[\]\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, "");
    }

    function bbText(sorted, totals, time) {
        var lines = [
            "[b]" + T.bbTitle + "[/b]",
            "[b]" + T.bbMeasurement + ":[/b] " + time,
            "[b]" + T.bbCommands + ":[/b] " + totals.commands,
            "[b]" + T.bbPlayers + ":[/b] " + totals.sending + "/" + sorted.length,
            "",
            "[b]" + T.bbActive + "[/b]"
        ];
        var n = 0;
        sorted.forEach(function (p) {
            if (p.count > 0) lines.push(++n + ". [b]" + bbName(p.name) + "[/b] - " + p.count);
        });
        lines.push("", "[b]" + T.bbIdle + "[/b]");
        lines.push(sorted.filter(function (p) {
            return p.count === 0;
        }).map(function (p) {
            return bbName(p.name);
        }).join(", "));
        return lines.join("\n");
    }

    function esc(s) {
        return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    // -------------------------------------------------------------- clipboard

    // Copies text; done(true) once the clipboard has it, done(false) when the
    // browser refuses or has no clipboard.
    function copy(text, done) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                navigator.clipboard.writeText(text).then(function () {
                    done(true);
                }, function () {
                    done(false);
                });
                return;
            }
        } catch (e) {
            // fall through: no clipboard
        }
        done(false);
    }

    // ----------------------------------------------------------------- dialog

    // rootId: this run's own id, so a second run never wires the first run's dialog.
    function dialogHtml(rootId, sorted, totals, time) {
        var html = '<div id="' + rootId + '" class="sa-root" style="max-width:560px">' +
            "<h3>" + esc(T.title) + "</h3>" +
            "<p>" + esc(T.reading) + ": <b>" + esc(time) + "</b></p>" +
            "<p>" + esc(T.commands) + ": <b>" + totals.commands + "</b> &middot; " +
            esc(T.sending) + ": <b>" + totals.sending + "/" + sorted.length + "</b> &middot; " +
            esc(T.idle) + ": <b>" + (sorted.length - totals.sending) + "</b></p>" +
            '<p><button type="button" class="btn" data-sa="record">' + esc(T.copyRecord) + "</button> " +
            '<button type="button" class="btn" data-sa="bb">' + esc(T.copyBb) + "</button></p>" +
            '<p data-sa-part="status">' + esc(T.hint) + "</p>" +
            '<div data-sa-part="manual" style="display:none">' +
            '<textarea data-sa-part="manual-text" readonly rows="6" style="width:100%;box-sizing:border-box"></textarea></div>' +
            '<div style="max-height:50vh;overflow:auto">' +
            '<table class="vis" style="width:100%">' +
            '<tr><th>#</th><th>' + esc(T.player) + '</th><th style="text-align:right">' + esc(T.commands) + "</th>" +
            "<th>" + esc(T.mail) + "</th></tr>";
        sorted.forEach(function (p, i) {
            var mailTitle = T.mailTitle.replace("{name}", function () { return p.name; });
            html += "<tr><td>" + (i + 1) + "</td>" +
                '<td><a href="' + esc(p.href) + '">' + esc(p.name) + "</a></td>" +
                '<td style="text-align:right' + (p.count === 0 ? ";color:#999" : "") + '">' + p.count + "</td>" +
                '<td style="text-align:center"><a href="' + esc(mailHref(p.href, p.id)) + '" title="' + esc(mailTitle) + '">' +
                mailIcon(mailTitle) + "</a></td></tr>";
        });
        return html + "</table></div></div>";
    }

    // The game's new-message screen addressed to the member: their profile link
    // with screen=mail&mode=new and player=<id>, so the page's other parameters
    // (the village, and a sitter's t=) stay as the game wrote them.
    function mailHref(profileHref, id) {
        return profileHref.replace(/([?&])screen=info_player\b/, "$1screen=mail&mode=new")
            .replace(/([?&])id=\d+/, "$1player=" + id);
    }

    // The game's mail icon where the page defines its image folder, else a word.
    function mailIcon(label) {
        if (typeof window.image_base === "string" && window.image_base) {
            return '<img src="' + esc(window.image_base + "mail.webp") + '" alt="' + esc(label) + '" style="vertical-align:middle">';
        }
        return esc(T.mail);
    }

    // The dialog's two buttons. The game's Dialog.show puts the dialog on the
    // page at once; should it ever come later, this looks again every 50 ms
    // for up to a second.
    function wireDialog(rootId, copies, tries) {
        var root = document.getElementById(rootId);
        if (!root) {
            if (tries > 0) setTimeout(function () { wireDialog(rootId, copies, tries - 1); }, 50);
            return;
        }
        var status = root.querySelector('[data-sa-part="status"]');
        var manual = root.querySelector('[data-sa-part="manual"]');
        var manualText = root.querySelector('[data-sa-part="manual-text"]');
        root.addEventListener("click", function (e) {
            var button = e.target.closest ? e.target.closest("[data-sa]") : null;
            if (!button || !root.contains(button)) return;
            var which = button.getAttribute("data-sa");
            var text = which === "bb" ? copies.bb : copies.record;
            copy(text, function (ok) {
                if (ok) {
                    manual.style.display = "none";
                    status.textContent = which === "bb" ? T.bbCopied : T.copied;
                } else {
                    // shown to select by hand; never focused or selected by the script
                    manualText.value = text;
                    manual.style.display = "";
                    status.textContent = T.manual;
                }
            });
        });
    }

    function showError(text) {
        if (window.UI && typeof UI.ErrorMessage === "function") UI.ErrorMessage(esc(text), 8000);
        else alert(text);
    }

    // ------------------------------------------------------------------- main

    var read = readPage(document);
    if (read.error) {
        showError(read.error === "noColumn" ? T.noColumn : T.noMembers);
        return;
    }

    var sorted = read.players.slice().sort(byCount);
    var totals = { commands: 0, sending: 0 };
    sorted.forEach(function (p) {
        totals.commands += p.count;
        if (p.count > 0) totals.sending++;
    });
    var time = readingTime(document);
    var copies = { record: dataText(read.players), bb: bbText(sorted, totals, time) };

    // Without the game's dialog (a page that lacks it) there are no buttons:
    // copy the data, then say so, or show it to copy by hand.
    if (!window.Dialog || typeof Dialog.show !== "function") {
        copy(copies.record, function (ok) {
            if (ok) alert(T.copied);
            else prompt(T.manual, copies.record);
        });
        return;
    }

    var n = 0;
    while (document.getElementById("sa-root-" + n)) n++;
    var rootId = "sa-root-" + n;
    Dialog.show(DIALOG_ID, dialogHtml(rootId, sorted, totals, time));
    wireDialog(rootId, copies, 20);
})();
