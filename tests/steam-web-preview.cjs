// Run with xvfb-run -a node tests/steam-web-preview.cjs /path/to/electron
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const assert = require("node:assert/strict");

if (!process.versions.electron) {
    const profile = mkdtempSync(join(tmpdir(), "mk-preview-"));
    try {
        const result = require("node:child_process").spawnSync(process.argv[2] || "electron", [
            "--disable-gpu", "--ozone-platform=x11", __filename,
        ], { env: { ...process.env, TEST_ELECTRON_PROFILE: profile }, stdio: "inherit", timeout: 15000 });
        if (result.error) throw result.error;
        process.exitCode = result.status ?? 1;
    } finally {
        rmSync(profile, { recursive: true, force: true });
    }
    return;
}

const { app, BrowserWindow } = require("electron");
app.setPath("userData", process.env.TEST_ELECTRON_PROFILE);

function exercise(preview) {
    const main = document.querySelector("main");
    function run(markup, wrapper) {
        main.innerHTML = wrapper || markup;
        const root = wrapper ? main.firstChild.attachShadow({ mode: "open" }) : main;
        if (wrapper) root.innerHTML = markup;
        const field = root.querySelector("input, textarea, [contenteditable]");
        field.focus();
        if (field.isContentEditable) {
            const text = field.firstChild;
            document.getSelection().setBaseAndExtent(text, 5, text, 2);
        } else {
            field.value = "existing";
            if (field.type !== "email") field.setSelectionRange(5, 7, "backward");
        }
        return preview(location.href);
    }
    const publicField = run("<input type=search>");
    const shadow = run("<textarea></textarea>", "<search-field></search-field>");
    const editable = run('<div contenteditable="plaintext-only">hello 🌊</div>');
    document.getSelection().removeAllRanges();
    const noCaret = preview(location.href);
    const blocked = [
        run('<input type="password">'),
        run('<input name="accountPin">'),
        run('<input id="userOTPField">'),
        run('<input placeholder="Mã xác minh">'),
        run('<input autocomplete="one-time-code">'),
        run('<input aria-labelledby="label"><span id="label">Security code</span>', "<x-field></x-field>"),
        run("<input>", '<x-field aria-label="PIN"></x-field>'),
        run("<input>", "<otp-input></otp-input>"),
        run('<input style="-webkit-text-security:disc">'),
        run('<input style="opacity:0">'),
        run('<form><input name="user"><input type="password"></form>'),
        run('<div contenteditable aria-label="authCode">hello</div>'),
        run('<div contenteditable>hello<span hidden>hidden</span></div>'),
        run('<div contenteditable aria-readonly="true">hello</div>'),
        preview("https://invalid.test/"),
    ];
    main.innerHTML = "<textarea></textarea>";
    const long = main.firstChild;
    long.value = "a" + "🌊".repeat(300);
    long.focus();
    long.setSelectionRange(201, 202, "backward");
    const clipped = preview(location.href);
    long.setAttribute("aria-label", "Verification code");
    const switched = preview(location.href);
    return { publicField, shadow, editable, noCaret, blocked, clipped, switched };
}

app.whenReady().then(async () => {
    const win = new BrowserWindow({ width: 480, height: 320, webPreferences: { sandbox: true } });
    const source = readFileSync(join(__dirname, "../assets/steam-web-preview.js"), "utf8");
    await win.loadURL("data:text/html;charset=UTF-8,<main></main>");
    win.focus();
    const result = await win.webContents.executeJavaScriptInIsolatedWorld(1001, [
        { code: "(" + exercise + ")((" + source + "))" },
    ]);
    assert.deepStrictEqual(result.publicField, { text: "existing", anchor: 7, caret: 5 });
    assert.deepStrictEqual(result.shadow, result.publicField);
    assert.deepStrictEqual(result.editable, { text: "hello 🌊", anchor: 5, caret: 2 });
    assert.equal(result.noCaret, null);
    assert.equal(result.switched, null);
    result.blocked.forEach((value, index) => assert.equal(value, null, "private field " + index));
    assert.equal(result.clipped.text, "🌊".repeat(200));
    assert.equal(result.clipped.caret, 200);
    console.log("Steam web preview passed for search, web components, editable text, selection, bounds and privacy.");
    app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
