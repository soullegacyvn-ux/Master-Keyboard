const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

const read = filename => readFileSync(join(__dirname, "..", filename), "utf8");
const loader = read("main.py").match(/THEME_IMAGE_URLS = r"""([\s\S]*?)"""/)[1];
const square = read("assets/theme/square-textures.css");
function textures(decode = () => Promise.resolve()) {
    const probes = [], revoked = [], decoded = [];
    let id = 0;
    const load = runInNewContext(loader, {
        atob, Blob, setTimeout, clearTimeout,
        URL: {
            createObjectURL: () => "blob:" + ++id,
            revokeObjectURL: url => revoked.push(url),
        },
        Image: class {
            decode() { decoded.push(this); probes.push(this.src); return decode(this.src); }
        },
    });
    return { probes, revoked, decoded, load };
}

test("Square keeps the four decoded keycap images available between openings", async () => {
    let ready;
    const pending = new Promise(resolve => { ready = resolve; });
    const { probes, revoked, decoded, load } = textures(() => pending);
    const result = load(square + square);
    assert.equal(probes.length, 4);
    ready();
    const [compact, urls, images] = await result;
    assert.equal(images.length, 4);
    images.forEach((image, i) => assert.equal(image, decoded[i]));
    assert.deepEqual(Array.from(urls), probes);
    assert.doesNotMatch(compact, /data:image/);
    assert.equal((compact.match(/blob:/g) || []).length, 8);
    assert.deepEqual(revoked, []);
});

test("Blocked or stalled images keep the embedded skin and release all object URLs", async () => {
    for (const decode of [() => Promise.reject(Error("blocked")), () => new Promise(() => {})]) {
        const { probes, revoked, load } = textures(decode);
        const [css, urls, images] = await load(square);
        assert.equal(images.length, 0);
        assert.equal(css, square);
        assert.equal(urls.length, 0);
        assert.deepEqual(revoked, probes);
    }
});

test("Preloading excludes large artwork and bounds the decoded pixels for additional themes", async () => {
    function image(width, height, id) {
        const data = Buffer.alloc(4096);
        data.writeUInt32BE(width, 16);
        data.writeUInt32BE(height, 20);
        data[30] = id;
        return "url(data:image/png;base64," + data.toString("base64") + ")";
    }
    const { probes, load } = textures();
    const [, urls, images] = await load(image(4096, 4096, 0) + Array.from({ length: 12 },
        (_, i) => image(512, 512, i)).join(" "));
    assert.equal(urls.length, 13);
    assert.deepEqual(Array.from(images, im => im.src), probes);
    assert.deepEqual(probes, ["blob:2", "blob:3", "blob:4", "blob:5"]);
    const largeOnly = textures();
    const [, largeUrls, largeImages] = await largeOnly.load(image(4096, 4096, 0));
    assert.equal(largeImages.length, 0);
    assert.deepEqual(Array.from(largeUrls), ["blob:1"]);
    assert.deepEqual(largeOnly.probes, ["blob:2"]);
    assert.deepEqual(largeOnly.revoked, largeOnly.probes);
});

const source = ts.createSourceFile("reference-layout.js", read("assets/reference-layout.js"), ts.ScriptTarget.Latest);
const statements = source.statements[0].expression.expression.body.statements;
const names = new Set(["state", "stateFor", "attach", "observer", "attachCandidate", "attachFrame", "patch",
    "previewBoard", "board", "layoutAttribute", "splitAttribute", "splitIcon", "hideIcon", "applySplitGeometry",
    "refreshKeyboardGraphics", "keyboardComponent"]);
const hooks = statements.filter(node => names.has(node.name?.text ??
    node.declarationList?.declarations[0]?.name.text)).map(node => node.getText(source)).join("\n");

function steam(previewDismissed = false) {
    const frames = [], paint = [], manager = {};
    let grid;
    class Keyboard {
        constructor() {
            this.m_keyboardDiv = grid;
            this.state = { standardLayout: { name: "qwerty" } };
            this.props = { VirtualKeyboardManager: manager };
        }
        TypeKeyInternal(key) { return key; }
        RenderStandardKeyboard(layout) { return layout; }
        forceUpdate() {
            this.RenderStandardKeyboard(this.state.standardLayout);
            this.componentDidUpdate();
        }
    }
    const env = {
        document: { querySelector: () => grid },
        MutationObserver: class { constructor(notify) { this.notify = notify; } disconnect() {} },
        requestAnimationFrame: callback => frames.push(callback),
        renderLayoutFor(_component, layout, layer) {
            layer.layoutCache ??= { custom: true };
            layer.splitRows = layer.layoutCache.rows ??= [];
            return layer.layoutCache;
        },
        typingSettings: { split_available: true }, typingPreview: true, previewDismissed,
        typingTarget: previewDismissed ? null : {}, externalPreview: undefined,
        syncKeyIcons() { paint.push("icons"); },
        trackKeyFocus(keyboard) { env.focusKeyboard = keyboard; },
        watchManager(component) { env.managerPatch = { component, manager }; },
        showControls(keyboard) {
            env.toolbarRoot = keyboard;
            env.toolbarRow = { parentElement: keyboard.parentElement };
            paint.push("toolbar");
        },
        trackSpaceBands() {},
    };
    const observer = runInNewContext(hooks + "\nobserver", env);
    function open(lateFiber = false) {
        const attrs = new Map();
        grid = {
            isConnected: true, parentElement: {}, qwerty: true, children: [],
            matches: query => grid.qwerty || query.includes("[class*="),
            classList: { contains: () => grid.qwerty },
            querySelectorAll: () => [],
            hasAttribute: name => attrs.has(name),
            toggleAttribute: (name, on) => on ? attrs.set(name, "") : attrs.delete(name),
            setAttribute: (name, value) => attrs.set(name, value),
            getAttribute: name => attrs.get(name),
            removeAttribute: name => attrs.delete(name),
        };
        const keyboard = new Keyboard();
        const link = () => { grid.__reactFiber$fixture = { stateNode: keyboard }; };
        if (!lateFiber) link();
        keyboard.RenderStandardKeyboard(keyboard.state.standardLayout);
        if (keyboard.componentDidMount) keyboard.componentDidMount();
        else observer.notify([{ addedNodes: [grid] }]);
        if (lateFiber) link();
        return { keyboard, attrs };
    }
    return { open, paint, frames, frame: () => frames.splice(0).forEach(callback => callback()) };
}

test("First attachment and subsequent mounts set Split before a frame, without layout work on ordinary keys", () => {
    const { open, paint, frames, frame } = steam();
    for (let count = 1; count <= 2; count++) {
        const { keyboard, attrs } = open();
        assert.equal(attrs.get("data-mk-layout"), "typing");
        assert.equal(attrs.has("data-mk-split"), true);
        assert.equal(paint.at(-1), "icons");
        frame();
        assert.equal(paint.at(-1), "toolbar");
        for (let i = 0; i < 100; i++) keyboard.forceUpdate();
        assert.equal(frames.length, 0);
        assert.equal(paint.length, 2 * count);
    }
});

test("Dismissing preview stops toolbar refreshes on every keystroke without a target", () => {
    const { open, paint, frames, frame } = steam(true);
    const { keyboard } = open();
    frame();
    for (let i = 0; i < 100; i++) keyboard.forceUpdate();
    assert.equal(frames.length, 0);
    assert.deepEqual(paint, ["icons", "toolbar"]);
});

test("A delayed Steam component gets one retry and switching layouts clears Split immediately", () => {
    const { open, frame, frames } = steam();
    const { keyboard, attrs } = open(true);
    assert.equal(attrs.size, 0);
    assert.equal(frames.length, 1);
    frame();
    assert.equal(attrs.has("data-mk-split"), true);
    keyboard.m_keyboardDiv.qwerty = false;
    keyboard.state.standardLayout.name = "other";
    keyboard.forceUpdate();
    assert.equal(attrs.size, 0);
    keyboard.m_keyboardDiv.qwerty = true;
    keyboard.state.standardLayout.name = "qwerty";
    keyboard.forceUpdate();
    assert.equal(attrs.get("data-mk-layout"), "typing");
    assert.equal(attrs.has("data-mk-split"), true);
});
