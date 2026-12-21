// Run with xvfb-run -a node tests/typing-gestures.cjs /path/to/electron
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const assert = require("node:assert/strict");

if (!process.versions.electron) {
    const profile = mkdtempSync(join(tmpdir(), "mk-gestures-"));
    try {
        const child = require("node:child_process").spawnSync(process.argv[2] || "electron", [
            "--disable-gpu", "--ozone-platform=x11", __filename,
        ], { env: { ...process.env, TEST_ELECTRON_PROFILE: profile }, stdio: "inherit", timeout: 30000 });
        if (child.error) throw child.error;
        process.exitCode = child.status ?? 1;
    } finally {
        rmSync(profile, { recursive: true, force: true });
    }
    return;
}

const { app, BrowserWindow } = require("electron");
app.setPath("userData", process.env.TEST_ELECTRON_PROFILE);
const layout = readFileSync(join(__dirname, "../assets/reference-layout.js"), "utf8")
    .replace('"__MK_BACKEND_NAME__"', '"Master Keyboard"')
    .replace('"__MK_KEY_CAP_CLASS__"', '"key-cap"')
    .replace('["__MK_CAP_STYLE_CLASSES__"]', '["touched","toggle","once"]')
    .replace('["__MK_EFFECT_LEGEND_HINTS__"]', '["shifted","inactive","alt"]')
    .replace('"__MK_SHIFT_ACTIVE_CLASS__"', '"active"');

// Minimal Steam component and external editor. The input events come from Chromium.
function setup(mode, initial) {
    const board = document.querySelector("#board");
    const rich = mode === "editable";
    const external = mode === "external" || mode === "steam-web";
    const field = rich ? document.querySelector("div[contenteditable]") : document.querySelector("input");
    const remote = { text: initial, anchor: initial.length, caret: initial.length };
    let contacts = 0, reads = 0, arrows = 0;
    const pressed = new Set();
    const typed = [];
    let delivered;
    const strip = () => document.getElementById("masterkeyboard-typing-preview");
    document.addEventListener("touchstart", event => {
        if (event.isTrusted) contacts += event.changedTouches.length;
    }, { capture: true, passive: true });
    if (rich) {
        field.innerHTML = "Alpha <b>bravo</b> tango";
        field.focus();
        document.getSelection().collapse(field.lastChild, field.lastChild.length);
    } else if (!external) {
        field.value = initial;
        field.focus();
        field.setSelectionRange(initial.length, initial.length);
    }

    function arrow(direction, extend) {
        if (!external) throw Error("Local editor should move its own selection");
        const { text, anchor, caret } = remote;
        const next = !extend && anchor !== caret
            ? (direction < 0 ? Math.min(anchor, caret) : Math.max(anchor, caret))
            : Math.min(text.length, Math.max(0, caret + direction));
        remote.caret = next;
        if (!extend) remote.anchor = next;
        arrows++;
    }
    window.SteamClient = { Input: { ControllerKeyboardSetKeyState(code, down) {
        if (!down) { pressed.delete(code); return; }
        pressed.add(code);
        if (code === 79 || code === 80) arrow(code === 80 ? -1 : 1, pressed.has(101));
        else if (code !== 101) throw Error("Unexpected Steam key " + code);
    } } };
    window.DeckyBackend = { callable: route => (_plugin, method) => {
        const expected = mode === "steam-web" ? "get_steam_web_preview" : "get_gamescope_external_preview";
        if (route !== "loader/call_plugin_method" || !external || method !== expected) throw Error("Unexpected read");
        delivered = [remote.anchor, remote.caret];
        reads++;
        return { ...remote };
    } };
    const manager = {
        m_ownerWindow: window,
        IsShowingVirtualKeyboard: { Value: true },
        m_Instance: { MainRunningAppID: 42, BRouteMatch: route =>
            external && route === (mode === "steam-web" ? "/store" : "/keyboard") },
        m_ActiveElementProps: external ? { onTextEntered() {} } : { BIsElementValidForInput: () => true },
        HandleVirtualKeyDown(key, shifted) {
            if (key === "ArrowLeft" || key === "ArrowRight") return arrow(key === "ArrowLeft" ? -1 : 1, shifted);
            typed.push(key);
            if (external) {
                const lo = Math.min(remote.anchor, remote.caret), hi = Math.max(remote.anchor, remote.caret);
                remote.text = remote.text.slice(0, lo) + key + remote.text.slice(hi);
                remote.caret = remote.anchor = lo + key.length;
            } else {
                field.setRangeText(key, field.selectionStart, field.selectionEnd, "end");
                field.dispatchEvent(new InputEvent("input", { data: key, bubbles: true }));
            }
        },
    };
    class Key { constructor(key) { this.key = this.label = key; } }
    const rows = [[..."1234567890-=[", "Backspace"], [..."qwertyuiop", "Enter"], [..."asdfghjkl", "Enter"],
        ["Shift", ..."zxcvbnm", "Shift"], ["VKEmoji", "VKMove", " ", "VKPaste", "VKClose"]];
    const native = { name: "qwerty", rgLayout: () => rows.map(row => row.map(key => new Key(key))),
        rgKeycodes: rows.map(row => row.map((_, i) => i + 1)) };
    class Keyboard {
        m_keyboardDiv = board;
        state = { standardLayout: native, layoutState: 0, toggleStates: { Shift: 0 } };
        props = { VirtualKeyboardManager: manager };
        GetLayoutOptions() { return { Paste: true }; }
        TypeKey(hit) { return this.TypeKeyInternal({ strKey: hit.dataset.key }); }
        TypeKeyInternal({ strKey }) { manager.HandleVirtualKeyDown(strKey, false); }
        RenderStandardKeyboard(data) { return data.rgLayout(this.GetLayoutOptions()); }
        forceUpdate() {
            board.replaceChildren();
            this.RenderStandardKeyboard(native).forEach((row, i) => {
                const line = document.createElement("div");
                line.role = "row";
                for (const { key } of row) {
                    const cell = document.createElement("div");
                    cell.role = "gridcell";
                    const hit = document.createElement("button");
                    hit.dataset.key = key;
                    hit.dataset.keyRow = i;
                    hit.innerHTML = '<span class="key-cap"><span></span></span>';
                    hit.firstChild.firstChild.textContent = key;
                    cell.append(hit);
                    line.append(cell);
                }
                board.append(line);
            });
            this.componentDidUpdate?.();
        }
    }
    const component = new Keyboard();
    board.__reactFiber$fixture = { stateNode: component };
    component.forceUpdate();
    // Steam handles key releases that reach its touch handlers.
    const down = new Map();
    board.addEventListener("touchstart", event => {
        event.preventDefault();
        for (const point of event.changedTouches) down.set(point.identifier, point.target.closest("[data-key]"));
    }, { passive: false });
    board.addEventListener("touchend", event => {
        for (const point of event.changedTouches) {
            const hit = down.get(point.identifier);
            down.delete(point.identifier);
            if (hit && hit.dataset.key !== "Shift") component.TypeKey(hit);
        }
    });
    function offset(root, node, index) {
        const range = document.createRange();
        range.selectNodeContents(root);
        range.setEnd(node, index);
        return range.toString().length;
    }
    function state() {
        const preview = strip();
        const sel = document.getSelection();
        const caret = preview?.querySelector("[data-mk-preview-caret]");
        const order = field.selectionDirection === "backward";
        return {
            text: external ? remote.text : rich ? field.textContent : field.value,
            anchor: external ? remote.anchor : rich ? offset(field, sel.anchorNode, sel.anchorOffset)
                : order ? field.selectionEnd : field.selectionStart,
            caret: external ? remote.caret : rich ? offset(field, sel.focusNode, sel.focusOffset)
                : order ? field.selectionStart : field.selectionEnd,
            preview: preview?.textContent, mark: preview?.querySelector("mark")?.textContent,
            cursor: caret && offset(preview, caret, 0),
            focus: external || document.activeElement === field, held: !!board.querySelector("[data-masterkeyboard-held]"),
            contacts, delivered, typed, reads, arrows, pressed: [...pressed], split: board.hasAttribute("data-mk-split"),
        };
    }
    function point(target) {
        if (typeof target === "string") {
            const hit = [...board.querySelectorAll("[data-key]")].find(el => el.dataset.key === target);
            const r = hit.getBoundingClientRect();
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            if (document.elementFromPoint(x, y)?.closest("[data-key]") !== hit) throw Error("Missed key " + target);
            return { x, y };
        }
        // Target a boundary in the actual rendered text, including spans on either side of the caret.
        const preview = strip();
        const walker = document.createTreeWalker(preview, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (target <= node.length && node.length) {
                const range = document.createRange();
                range.setStart(node, target);
                range.collapse(true);
                const r = range.getBoundingClientRect();
                return { x: r.left, y: r.top + r.height / 2 };
            }
            target -= node.length;
        }
        throw Error("Preview boundary not found");
    }
    window.fixture = { state, point };
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function exercise(wc, mode, split) {
    const text = "Alpha bravo tango";
    const title = mode + (split ? " split" : " full");
    const html = `<style>
        #board {position:fixed;top:155px;inset-inline:20px;display:grid;gap:3px;}
        [role=row] {display:flex;justify-content:center;gap:3px;}
        button {touch-action:manipulation;width:39px;height:42px;}
        [data-key=" "] {width:58px}
        </style><input><div contenteditable></div>
        <div><div id="board" class="DefaultTheme Layout_qwerty" role="grid"></div></div>`;
    await wc.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const run = expression => wc.executeJavaScript(expression);
    await run("(" + setup + ")(" + JSON.stringify(mode) + "," + JSON.stringify(text) + ")");
    const settings = { split_available: true, split_keyboard: split, space_cursor_swipe: true,
        double_space_period: false, sentence_capitalization: false };
    await run(layout + "('qwerty','test+preview',true," + JSON.stringify(settings) + ")");
    const point = target => run("fixture.point(" + JSON.stringify(target) + ")");
    const touch = (type, ...touchPoints) => wc.debugger.sendCommand("Input.dispatchTouchEvent", { type, touchPoints });
    const snapshot = () => run("fixture.state()");
    const remote = mode === "external" || mode === "steam-web";
    let reads = 0;
    async function check(anchor, caret, message, expected = text) {
        const selected = expected.slice(Math.min(anchor, caret), Math.max(anchor, caret));
        let s;
        for (let attempt = 0; attempt < 80; attempt++) {
            await delay(15);
            s = await snapshot();
            // Wait for the provider's real snapshot as well as the immediate preview feedback.
            if (remote && (s.reads <= reads || s.delivered[0] !== anchor || s.delivered[1] !== caret)) continue;
            if (s.anchor === anchor && s.caret === caret && s.cursor === caret && s.focus && s.text === expected &&
                s.preview === expected && s.mark === selected && !s.held && !s.pressed.length && s.split === split) {
                reads = s.reads;
                return s;
            }
        }
        assert.fail(title + " " + message + " expected " + [anchor, caret] + ", got " + JSON.stringify(s));
    }
    await check(17, 17, "initial preview");
    await delay(100);
    const space = { ...await point(" "), id: 1 };
    const shift = { ...await point("Shift"), id: 2 };
    const end = () => touch("touchEnd");
    async function swipe(distance, withShift = false) {
        const held = withShift ? [shift] : [];
        if (withShift) await touch("touchStart", shift);
        await touch("touchStart", ...held, space);
        await touch("touchMove", ...held, { ...space, x: space.x + distance });
        await end();
    }
    await swipe(-45);
    await check(14, 14, "Space swipe");
    await swipe(-45, true);
    await check(14, 11, "Shift + Space");
    await touch("touchStart", await point(3));
    await end();
    await check(3, 3, "tap preview");
    await touch("touchStart", await point(11));
    await touch("touchMove", await point(6));
    await end();
    const selected = await check(11, 6, "drag over bravo");
    assert.ok(selected.contacts >= 5, title + " trusted contacts");
    assert.deepEqual(selected.typed, []);
    if (remote) assert.ok(selected.reads && selected.arrows);
    else assert.equal(selected.arrows, 0);
    if (mode === "input") {
        await touch("touchStart", space);
        await end();
        await check(7, 7, "Space replaces selection", "Alpha   tango");
        await touch("touchStart", space);
        await touch("touchStart", space, { ...await point("a"), id: 3 });
        await end();
        const result = await check(9, 9, "two thumbs", "Alpha   a tango");
        assert.deepEqual(result.typed, [" ", " ", "a"]);
        // An editor can be reused for verification without a focus change or an input event.
        const settle = () => run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
        await settle();
        await run('document.querySelector("input").autocomplete = "one-time-code"');
        await settle();
        const hidden = await snapshot();
        assert.ok(hidden.focus, "the editor retained focus");
        assert.equal(hidden.preview, undefined, "stale preview cleared on a sensitive field");
    }
    if (mode === "editable") {
        // Some Gamescope clients deliver touchscreen motion as a mouse drag.
        const mouse = (type, dx, modifiers) => wc.debugger.sendCommand("Input.dispatchMouseEvent", {
            type, x: space.x + dx, y: space.y, button: "left", modifiers,
            buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1,
        });
        for (const modifiers of [0, 8]) {
            const dx = modifiers ? 45 : -45;
            await mouse("mousePressed", 0, modifiers);
            await mouse("mouseMoved", dx, modifiers);
            await mouse("mouseReleased", dx, modifiers);
            await check(4, modifiers ? 7 : 4, "mouse Space drag");
        }
    }
    console.log(title + " touch gestures passed");
}

// Steam animates every direct child of its clipped inline panel, including a
// sibling popover. Exercise actual layout and hit boxes after each paint.
async function exerciseToolbar(wc) {
    const html = `<style>
        #panel { position:fixed;inset:0;display:flex;flex-direction:column;justify-content:flex-end }
        #panel.top { justify-content:flex-start }
        #host { position:relative;overflow:clip }
        #host.open > * { animation:slide 300ms }
        @keyframes slide { from { transform:translateY(200px) } to { transform:none } }
        [role=row] { display:flex }
        [data-key-row] { height:48px }
        </style><input><div contenteditable></div>
        <div id="panel"><div id="host"><div id="board" class="DefaultTheme Layout_qwerty" role="grid"></div></div></div>`;
    await wc.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const run = code => wc.executeJavaScript(code);
    await run("(" + setup + ")('input','Sample')");
    await run(layout + "('qwerty','test+preview',true,{split_available:true,split_keyboard:true})");

    async function verify() {
        const board = document.getElementById("board");
        const host = board.parentElement;
        const panel = host.parentElement;
        const painted = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
        const check = async label => {
            await painted();
            const grid = board.getBoundingClientRect();
            for (const id of ["typing-preview-toggle", "split-toggle", "typing-preview"]) {
                const control = document.getElementById("masterkeyboard-" + id);
                const rect = control.getBoundingClientRect();
                const visible = getComputedStyle(control).visibility === "visible";
                if (grid.top >= innerHeight) {
                    if (visible) throw Error(label + " showed " + id + " before the keyboard entered");
                } else if (!visible || !rect.height || rect.top < 0 || rect.bottom > innerHeight ||
                    (rect.bottom > grid.top && rect.top < grid.bottom)) {
                    throw Error(label + " misplaced " + id + " at " + rect.top + " for grid at " + grid.top);
                }
            }
        };
        await painted();
        await check("initial");
        host.classList.add("open");
        const motion = board.getAnimations()[0];
        if (!motion) throw Error("missing slide animation");
        for (let i = 0; i < 60 && motion.playState === "running"; i++) await check("slide");
        await check("settled");
        document.getElementById("masterkeyboard-split-toggle").click();
        await check("split to full");
        if (board.hasAttribute("data-mk-split")) throw Error("split did not switch");
        panel.style.transform = "translateY(-70px)";
        await check("panel move");
        panel.style.transform = "";
        panel.classList.add("top");
        await check("top dock");
        panel.classList.remove("top");
        await check("bottom dock");
        window[Symbol.for("masterkeyboard.referenceLayout")].restore();
        return !document.getElementById("masterkeyboard-keyboard-controls");
    }
    assert.equal(await run("(" + verify + ")()"), true, "toolbar removed on unload");
    console.log("Preview and Split controls stayed clear of the keys");
}

app.whenReady().then(async () => {
    const win = new BrowserWindow({ width: 1120, height: 660, webPreferences: { sandbox: true, backgroundThrottling: false } });
    win.focus();
    const wc = win.webContents;
    wc.debugger.attach("1.3");
    for (const [mode, split] of [["input", false], ["editable", true], ["external", true], ["steam-web", false]]) {
        await exercise(wc, mode, split);
    }
    await exerciseToolbar(wc);
    wc.debugger.detach();
    app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
