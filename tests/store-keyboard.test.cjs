const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const source = readFileSync(join(__dirname, "..", "main.py"), "utf8");
const setup = source.match(/STORE_KEYBOARD_SETUP = r"""([\s\S]*?)"""/)[1];
const target = source.match(/STORE_BROWSER_TARGET = r"""([\s\S]*?)"""/)[1];

function store() {
    const browser = new EventEmitter();
    const counters = { opened: 0 };
    const focus = { m_activeBrowserView: "Store", BIsActive: () => true };
    const view = {
        name: "Store", URL: "https://store.steampowered.com/search/",
        m_browserView: browser,
        m_refKeyboard: { ShowVirtualKeyboard() { counters.opened++; } },
        m_gamepadBridge: { BClientManagesVirtualKeyboard: () => true },
    };
    const main = {
        m_StoreBrowser: view, GetFocusNavContext: () => focus,
        BRouteMatch: path => path === "/store",
        VirtualKeyboardManager: { IsShowingVirtualKeyboard: { Value: false } },
    };
    const timers = new Map();
    let seq = 0;
    const env = {
        URL, SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: main } },
        setTimeout(callback) { timers.set(++seq, callback); return seq; },
        clearTimeout(id) { timers.delete(id); },
    };
    const install = enabled => runInNewContext(setup + "(" + enabled + "," + target + ")", env);
    install(true);
    return {
        browser, main, view, focus, counters, install,
        search: () => browser.emit("node-has-focus", 1, "INPUT", "search", "search", true),
        flush() {
            for (const callback of timers.values()) callback();
            timers.clear();
        },
    };
}

test("Store fallback opens once for an active search and leaves native requests alone", () => {
    const { browser, counters, install, search, flush, main } = store();
    install(true);
    assert.equal(browser.listenerCount("node-has-focus"), 1);
    search();
    search();
    flush();
    assert.equal(counters.opened, 1);
    search();
    main.VirtualKeyboardManager.IsShowingVirtualKeyboard.Value = true;
    flush();
    main.VirtualKeyboardManager.IsShowingVirtualKeyboard.Value = false;
    for (const value of [false, undefined, "false"]) {
        browser.emit("node-has-focus", 1, "INPUT", "search", "search", value);
        flush();
    }
    search();
    browser.emit("node-has-focus", 2, "DIV", "", "", true);
    flush();
    search();
    install(false);
    flush();
    assert.equal(counters.opened, 1);
    assert.equal(browser.listenerCount("node-has-focus"), 0);
    assert.equal(browser.listenerCount("focus-changed"), 0);
});

test("Pending Store opens require the same focused, active, loaded Store browser", () => {
    for (const [name, cancel] of Object.entries({
        lostView: ({ focus }) => { focus.m_activeBrowserView = undefined; },
        otherView: ({ focus }) => { focus.m_activeBrowserView = "Chat"; },
        background: ({ focus }) => { focus.BIsActive = () => false; },
        loading: ({ view }) => { view.BIsLoadingURL = () => true; },
        replacedBrowser: ({ view }) => { view.m_browserView = new EventEmitter(); },
        menu: ({ main }) => { main.MenuStore = { IsAnySideMenuVisible: () => true }; },
        navigation: ({ view }) => { view.URL += "?page=2"; },
        route: ({ main }) => { main.BRouteMatch = () => false; },
    })) {
        const page = store();
        page.search();
        cancel(page);
        page.flush();
        assert.equal(page.counters.opened, 0, name);
    }
});

test("Focus during a page load or side menu cannot arm a later Store popup", () => {
    const { counters, main, view, search, flush } = store();
    view.BIsLoadingURL = () => true;
    search();
    view.BIsLoadingURL = () => false;
    flush();
    main.MenuStore = { IsAnySideMenuVisible: () => true };
    search();
    main.MenuStore = undefined;
    flush();
    assert.equal(counters.opened, 0);
    search();
    flush();
    assert.equal(counters.opened, 1);
});

test("An active unnamed Store context still accepts taps, and a browser blur cancels a pending tap", () => {
    const { browser, counters, focus, search, flush } = store();
    focus.m_activeBrowserView = undefined;
    search();
    flush();
    assert.equal(counters.opened, 1);
    search();
    browser.emit("focus-changed", false);
    browser.emit("focus-changed", true);
    flush();
    assert.equal(counters.opened, 1);
    search();
    focus.m_activeBrowserView = "Store";
    flush();
    assert.equal(counters.opened, 2);
});
