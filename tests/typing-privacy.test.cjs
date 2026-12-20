const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const filename = join(__dirname, '../assets/reference-layout.js');
const source = ts.createSourceFile(filename, readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest);
const declarations = source.statements[0].expression.expression.body.statements;
const testDeclarations = new Set([
    'typingTarget', 'typingTargetProps', 'typingTargetListeners', 'managerPatch', 'previewInputTypes', 'privateAutocomplete', 'typed',
    'selectionAnchor', 'previewCaret', 'lastCommitted',
    'firstSpaceAt', 'capitalizeNext', 'previewGraphemes', 'publicTextEditor',
    'syncTypingTarget', 'resetInputTarget', 'resetTyping', 'resetPreview', 'watchManager',
    'readPreviewField', 'isQwerty', 'smartTypingEnabled', 'privateInputHint', 'privateKeyboardProps',
    'externalPreviewApp', 'mirrorExternalKey', 'lastKeyboardTouch',
]);
function extract(names) {
    return declarations.filter(node => names.has(node.name?.text ??
        node.declarationList?.declarations[0]?.name.text)).map(node => node.getText(source)).join('\n');
}
const hook = extract(testDeclarations);

function textEditor(type = 'text', autocomplete = '', text) {
    return {
        localName: 'input', type, isConnected: true, style: {},
        getAttribute: name => name === 'autocomplete' ? autocomplete : null,
        addEventListener() {},
        get value() {
            if (text === undefined) assert.fail('Typing preview must not read this editor value');
            return text;
        },
    };
}

function setup(field, props, previewStrip = null) {
    const sent = [];
    const previewRequests = [];
    let smartCount = 0;
    const manager = {
        m_ownerWindow: { document: { activeElement: field } },
        m_ActiveElementProps: props,
        HandleVirtualKeyDown: key => sent.push(key),
    };
    const sandbox = {
        typingPreview: true,
        previewDismissed: false,
        externalPreview: undefined,
        performance: { now: () => 100 },
        AbortController,
        MutationObserver: class { observe() {} disconnect() {} },
        Node: { TEXT_NODE: 3 },
        typingSettings: { sentence_capitalization: true },
        previewId: 'masterkeyboard-typing-preview',
        document: { getElementById: () => previewStrip },
        state: () => ({}),
        clearSpaceGesture() {},
        removePreview() { previewStrip?.remove(); },
        stopExternalPreview() {},
        queuePreviewUpdate() {},
        requestExternalPreview(delay, edited) { previewRequests.push({ delay, edited, sent: sent.slice() }); },
        unwatchManager() {},
        typeText(key, shift, send) {
            smartCount++;
            return send(key, shift);
        },
    };
    const { watchManager, snapshot, resetInputTarget, externalPreviewApp, mirrorExternalKey, markTouch } = runInNewContext(
        `${hook}\n({watchManager, resetInputTarget, externalPreviewApp, mirrorExternalKey, markTouch: () => {lastKeyboardTouch = 100}, snapshot: manager => {
            const field = syncTypingTarget(manager);
            return field ? readPreviewField(field) : null;
        }})`, sandbox,
    );
    watchManager({
        props: { VirtualKeyboardManager: manager }, m_keyboardDiv: { isConnected: true },
        state: { standardLayout: { name: 'qwerty' }, layoutState: 0 },
    });
    return { manager, sent, preview: () => snapshot(manager), resetInputTarget, externalPreviewApp, mirrorExternalKey,
        smartCount: () => smartCount, previewRequests, markTouch,
        connectExternalPreview(app) { sandbox.externalPreview = { manager, app }; } };
}

const validProps = { BIsElementValidForInput: () => true };

test('an editor locked while focused immediately bypasses smart typing', () => {
    for (const flag of ['readOnly', 'disabled']) {
        const field = textEditor('text', '', 'example');
        const keyboard = setup(field, validProps);
        assert.equal(keyboard.preview()[0], 'example');
        field[flag] = true;
        keyboard.manager.HandleVirtualKeyDown('a', false);
        assert.equal(keyboard.smartCount(), 0);
        assert.deepEqual(keyboard.sent, ['a']);
        assert.equal(keyboard.preview(), null);
    }
});

test('unknown external targets forward raw keys and paste without storing preview text', () => {
    for (const [field, props] of [[null, null], [textEditor(), null], [null, validProps]]) {
        const keyboard = setup(field, props);
        keyboard.manager.HandleVirtualKeyDown('a', false);
        keyboard.manager.HandleVirtualKeyDown('VKPaste', false);
        assert.deepEqual(keyboard.sent, ['a', 'VKPaste']);
        assert.equal(keyboard.preview(), null);
        assert.equal(keyboard.smartCount(), 0);
    }
});

test('password, one-time code and masked fields use native input without preview or smart typing', () => {
    const maskedField = textEditor();
    maskedField.style.webkitTextSecurity = 'disc';
    const stylesheetMaskedField = textEditor();
    stylesheetMaskedField.ownerDocument = {
        defaultView: { getComputedStyle: () => ({ webkitTextSecurity: 'disc' }) },
    };
    for (const field of [
        textEditor('password'), textEditor('text', 'section-login one-time-code'), maskedField, stylesheetMaskedField,
    ]) {
        const keyboard = setup(field, validProps);
        keyboard.manager.HandleVirtualKeyDown('a', false);
        assert.deepEqual(keyboard.sent, ['a']);
        assert.equal(keyboard.preview(), null);
        assert.equal(keyboard.smartCount(), 0);
    }
});

test('sensitive labels suppress plain-text previews while ordinary numeric fields stay readable', () => {
    for (const hints of [
        { name: 'otp', inputMode: 'numeric' }, { id: 'accountPin' }, { id: 'userOTPField' },
        { 'aria-label': 'Enter PIN' }, { placeholder: 'Verification code' }, { title: 'Card CVV' },
        { 'aria-label': 'Nhập mật khẩu' }, { placeholder: 'Mã xác thực' }, { title: 'Mã xác minh' },
        { autocomplete: 'transaction-amount' }, { name: 'accountPassphrase' },
        { 'aria-labelledby': 'heading prompt' }, { labels: [{ textContent: 'Security code' }] },
    ]) {
        const field = Object.assign(textEditor(), hints, { getAttribute: name => hints[name] ?? null });
        const keyboard = setup(field, validProps);
        field.ownerDocument = keyboard.manager.m_ownerWindow.document;
        field.ownerDocument.getElementById = id => id === 'prompt' ? { textContent: 'PIN' } : null;
        assert.equal(keyboard.preview(), null);
        keyboard.manager.HandleVirtualKeyDown('7', false);
        assert.deepEqual(keyboard.sent, ['7']);
        assert.equal(keyboard.smartCount(), 0);
    }
    for (const name of ['shipping', 'spin', 'quantity', 'shopping_cart']) {
        const field = textEditor('text', '', '123');
        field.inputMode = 'numeric';
        field.getAttribute = attr => attr === 'name' ? name : null;
        assert.equal(setup(field, validProps).preview()[0], '123');
    }
});

test('sensitive web component hosts and shadow-root labels hide the nested editor', () => {
    const inner = textEditor();
    const host = Object.assign(textEditor(), { localName: 'otp-input', shadowRoot: { activeElement: inner } });
    const keyboard = setup(host, validProps);
    assert.equal(keyboard.preview(), null);
    host.localName = 'search-box';
    inner.getAttribute = name => name === 'aria-labelledby' ? 'title' : null;
    inner.getRootNode = () => ({ getElementById: () => ({ textContent: 'Mật khẩu' }) });
    assert.equal(keyboard.preview(), null);
});

test('public fields provide existing text and selection before typing and follow destination changes', () => {
    const field = textEditor('text', '', 'existing text');
    Object.assign(field, { selectionStart: 1, selectionEnd: 8, selectionDirection: 'backward' });
    const keyboard = setup(field, validProps);
    assert.deepEqual(Array.from(keyboard.preview()), ['existing text', 8, 1]);
    keyboard.manager.HandleVirtualKeyDown('a', false);
    keyboard.manager.m_ownerWindow.document.activeElement = textEditor('search', '', 'previous search');
    assert.deepEqual(Array.from(keyboard.preview()), ['previous search', 15, 15]);
    keyboard.manager.HandleVirtualKeyDown('b', false);
    keyboard.manager.m_ActiveElementProps = null;
    keyboard.manager.HandleVirtualKeyDown('c', false);
    assert.equal(keyboard.preview(), null);
    assert.equal(keyboard.smartCount(), 2);
    assert.deepEqual(keyboard.sent, ['a', 'b', 'c']);
});

test('single-node contenteditable uses native selection offsets without constructing DOM ranges', () => {
    const node = { nodeType: 3 };
    const field = {
        localName: 'div', isContentEditable: true, isConnected: true,
        textContent: 'a𠀀bc', firstChild: node, lastChild: node,
        addEventListener() {}, getAttribute() { return null; },
    };
    const keyboard = setup(field, validProps);
    const ownerDocument = field.ownerDocument = keyboard.manager.m_ownerWindow.document;
    ownerDocument.addEventListener = () => {};
    ownerDocument.getSelection = () => ({ anchorNode: node, focusNode: node, anchorOffset: 3, focusOffset: 1 });
    ownerDocument.createRange = () => assert.fail('A single text node needs no range');
    assert.deepEqual(Array.from(keyboard.preview()), ['a𠀀bc', 3, 1]);
});

test('Steam inline keyboard can use the active native focus tree when document focus is virtual', () => {
    const keyboard = setup(null, null);
    const owner = keyboard.manager.m_ownerWindow;
    const field = textEditor('text', '', 'already here');
    const tree = {
        Window: owner,
        BIsActiveFocus: () => true,
        BUseVirtualFocus: () => false,
        GetLastFocusedNode: () => ({ Element: field }),
    };
    const instance = {
        BrowserWindow: owner,
        BRouteMatch: () => false,
        GetFocusNavContext: () => ({ m_LastActiveFocusNavTree: tree }),
    };
    keyboard.manager.m_Instance = instance;
    keyboard.manager.IsShowingVirtualKeyboard = { Value: true };
    assert.deepEqual(Array.from(keyboard.preview()), ['already here', 12, 12]);
    tree.BUseVirtualFocus = () => true;
    assert.equal(keyboard.preview(), null);
    tree.BUseVirtualFocus = () => false;
    tree.Window = {};
    assert.equal(keyboard.preview(), null);
    tree.Window = owner;
    keyboard.manager.m_ActiveElementProps = { BIsElementValidForInput: () => false };
    assert.equal(keyboard.preview(), null);
    keyboard.manager.m_ActiveElementProps = null;
    instance.BRouteMatch = route => route === '/keyboard';
    assert.equal(keyboard.preview(), null);
});

test('Steam Search follows only the focused native search input when its header ref is stale', () => {
    const field = textEditor('search', '', 'steam');
    const props = { BIsElementValidForInput: () => false };
    const keyboard = setup(field, props);
    const owner = keyboard.manager.m_ownerWindow;
    field.ownerDocument = owner.document;
    let route = '/search';
    keyboard.manager.m_Instance = { BrowserWindow: owner, BRouteMatch: path => path === route };
    keyboard.manager.IsShowingVirtualKeyboard = { Value: true };
    owner.document.hasFocus = () => true;
    field.matches = selector => selector === ':focus';
    assert.deepEqual(Array.from(keyboard.preview()), ['steam', 5, 5]);
    for (route of ['/home', '/keyboard', '/gameapiosk']) assert.equal(keyboard.preview(), null);
    route = '/search';
    props.onTextEntered = () => {};
    assert.equal(keyboard.preview(), null);
    delete props.onTextEntered;
    field.type = 'text';
    assert.equal(keyboard.preview(), null);
    field.type = 'search';
    field.style.webkitTextSecurity = 'disc';
    assert.equal(keyboard.preview(), null);
    field.style.webkitTextSecurity = 'none';
    field.matches = () => false;
    assert.equal(keyboard.preview(), null);
    field.matches = () => true;
    owner.document.hasFocus = () => false;
    assert.equal(keyboard.preview(), null);
});

test('focus loss removes the preview box without leaving a status message', () => {
    let visible = true;
    const strip = { remove: () => { visible = false; } };
    const keyboard = setup(textEditor('text', '', 'existing text'), validProps, strip);
    keyboard.preview();
    keyboard.manager.HandleVirtualKeyDown('a', false);
    visible = true;
    keyboard.resetInputTarget();
    assert.equal(visible, false);
});

test('external compatibility tracks only new keys and rejects explicitly sensitive destinations', () => {
    const keyboard = setup(null, {});
    keyboard.manager.m_Instance = { MainRunningAppID: 23, BRouteMatch: route => route === '/keyboard' };
    assert.equal(keyboard.externalPreviewApp(keyboard.manager), 23);
    keyboard.manager.m_ActiveElementProps = { isPassword: true };
    assert.equal(keyboard.externalPreviewApp(keyboard.manager), 0);
    keyboard.manager.m_ActiveElementProps = { fieldType: 'one-time-code' };
    assert.equal(keyboard.externalPreviewApp(keyboard.manager), 0);
    keyboard.manager.m_Instance.BRouteMatch = route => route === '/externalweb';
    keyboard.manager.m_ActiveElementProps = { onTextEntered() {} };
    assert.equal(keyboard.externalPreviewApp(keyboard.manager), 'steam-web');

    const session = { value: { text: '', anchor: 0, caret: 0 } };
    for (const key of ['a', '👍', 'Backspace', 'b', 'ArrowLeft', 'c']) keyboard.mirrorExternalKey(session, key);
    assert.deepEqual({ ...session.value }, { text: 'acb', anchor: 2, caret: 2 });
    keyboard.mirrorExternalKey(session, 'VKPaste');
    assert.deepEqual({ ...session.value }, { text: '', anchor: 0, caret: 0 });
});

test('a touch key forwards to Steam before requesting a next-frame external preview', () => {
    const keyboard = setup(null, {});
    keyboard.manager.m_Instance = { MainRunningAppID: 23, BRouteMatch: route => route === '/keyboard' };
    keyboard.connectExternalPreview(23);
    keyboard.markTouch();
    keyboard.manager.HandleVirtualKeyDown('a', false);
    keyboard.manager.HandleVirtualKeyDown('b', false);
    assert.deepEqual(keyboard.previewRequests, [
        { delay: 16, edited: true, sent: ['a'] },
        { delay: undefined, edited: true, sent: ['a', 'b'] },
    ]);
});

function previewScheduler() {
    const names = new Set(['requestExternalPreview', 'stopExternalPreview', 'externalPreviewInFlight', 'lastExternalPreviewRead']);
    const scheduler = extract(names);
    let time = 0;
    let nextTimer = 0;
    const timers = new Map();
    const reads = [];
    let paints = 0;
    const sandbox = {
        externalPreview: undefined,
        toolbarRow: { isConnected: true },
        performance: { now: () => time },
        setTimeout(fn, delay) { timers.set(++nextTimer, { fn, at: time + delay }); return nextTimer; },
        clearTimeout(id) { timers.delete(id); },
        previewShown: () => true,
        externalPreviewApp: manager => manager.app,
        queuePreviewUpdate() { paints++; },
        updatePreviewToggle() {},
    };
    const api = runInNewContext(`${scheduler}\n({requestExternalPreview,stopExternalPreview})`, sandbox);
    const newState = app => ({ app, manager: { app }, retryAfter: 0, editRevision: 0, opening: true,
        read: () => new Promise(resolve => reads.push({ resolve, time })) });
    function advance(until) {
        for (;;) {
            const next = Array.from(timers).sort((a, b) => a[1].at - b[1].at)[0];
            if (!next || next[1].at > until) break;
            timers.delete(next[0]);
            time = next[1].at;
            next[1].fn();
        }
        time = until;
    }
    const flush = () => new Promise(setImmediate);
    return { api, sandbox, newState, advance, reads, flush, paintCount: () => paints };
}

test('touch snapshots coalesce and stale reads do not update a newer edit or field', async () => {
    const { api, sandbox, newState, advance, reads, flush, paintCount } = previewScheduler();
    const first = sandbox.externalPreview = newState(23);
    api.requestExternalPreview(16, true);
    advance(16);
    assert.equal(reads.length, 1);
    advance(31);
    api.requestExternalPreview(16, true);
    api.requestExternalPreview(16, true);
    reads[0].resolve({ text: 'stale edit', anchor: 10, caret: 10 });
    await flush();
    assert.equal(paintCount(), 0);
    advance(106);
    assert.equal(reads.length, 2);

    api.stopExternalPreview();
    const second = sandbox.externalPreview = newState(42);
    api.requestExternalPreview(0);
    advance(130);
    assert.equal(reads.length, 2);
    reads[1].resolve({ text: 'previous field', anchor: 0, caret: 0 });
    await flush();
    assert.equal(first.value, undefined);
    assert.equal(paintCount(), 0);
    advance(196);
    assert.equal(reads.length, 3);
    reads[2].resolve({ text: 'current field', anchor: 0, caret: 0 });
    await flush();
    assert.equal(second.value.text, 'current field');
    assert.equal(paintCount(), 1);
    advance(700);
    assert.deepEqual(reads.map(read => read.time), [16, 106, 196]);

    api.requestExternalPreview(16, true);
    advance(716);
    reads[3].resolve({ text: 'current field', anchor: 0, caret: 0 });
    await flush();
    advance(836);
    reads[4].resolve({ text: 'updated after touch', anchor: 19, caret: 19 });
    await flush();
    advance(1500);
    assert.deepEqual(reads.map(read => read.time), [16, 106, 196, 716, 836]);
    assert.equal(second.value.text, 'updated after touch');
});

test('edits during a provider cooldown schedule one read unless the keyboard closes', async () => {
    for (const close of [false, true]) {
        const { api, sandbox, newState, advance, reads, flush, paintCount } = previewScheduler();
        sandbox.externalPreview = newState(20);
        api.requestExternalPreview(0);
        advance(0);
        reads[0].resolve(null);
        await flush();
        advance(180);
        reads[1].resolve(null);
        await flush();
        for (const time of [240, 320, 400]) {
            advance(time);
            api.requestExternalPreview(16, true);
        }
        if (close) api.stopExternalPreview();
        advance(779);
        assert.equal(reads.length, 2);
        advance(780);
        if (!close) {
            assert.equal(reads[2].time, 780);
            reads[2].resolve({ text: 'new', anchor: 3, caret: 3 });
            await flush();
        }
        advance(3000);
        assert.equal(reads.length, close ? 2 : 3);
        assert.equal(paintCount(), close ? 0 : 1);
    }
});

test('a second thumb commits a pending Space exactly once, excluding swipes and changed targets', () => {
    const functions = extract(new Set(['startSpaceTouch', 'clearSpaceGesture', 'keyHitSelector', 'spaceKey', 'shiftKey', 'heldAttribute']));
    const typed = [];
    const hit = { isConnected: true, removeAttribute() {} };
    const field = {};
    const component = { TypeKey(key) { typed.push(key); } };
    const sandbox = {
        typingSettings: { space_cursor_swipe: true }, typingPreview: true, previewDismissed: false,
        managerPatch: { component }, isQwerty: () => true, typingTarget: field, selectionOwner: () => field,
    };
    const start = runInNewContext(functions + '\nstartSpaceTouch', sandbox);
    const second = { identifier: 2, target: { closest: selector =>
        selector === '[data-key][data-key-row]' ? { dataset: { key: 'a' } } : null } };
    const event = { changedTouches: [second], touches: [{ identifier: 1 }, second] };
    for (const extra of [{}, { axis: 'horizontal' }, { axis: 'vertical' }, { selecting: true }]) {
        sandbox.spaceGesture = { hit, component, owner: field, ...extra };
        start(event);
        assert.equal(sandbox.spaceGesture, undefined);
    }
    sandbox.spaceGesture = { hit, component, owner: field };
    sandbox.selectionOwner = () => ({});
    start(event);
    assert.deepEqual(typed, [hit]);
});

test('Space swipes step over graphemes and collapse selections without enumerating a whole draft', () => {
    const functions = extract(new Set(['previewRange', 'movePreviewCaret']));
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const text = 'a'.repeat(50000) + 'o\u0302\u0301👩‍💻';
    const sandbox = {
        typingPreview: true, previewDismissed: false, managerPatch: {}, syncTypingTarget: () => true,
        typed: text, previewCaret: null, selectionAnchor: null, queuePreviewUpdate() {},
        previewGraphemes: { segment(value) {
            const segments = segmenter.segment(value);
            return { containing: position => segments.containing(position) };
        } },
    };
    const move = runInNewContext(functions + '\nmovePreviewCaret', sandbox);
    assert.equal(move(-1), 1);
    assert.equal(sandbox.previewCaret, 50003);
    assert.equal(move(-1, true), 1);
    assert.equal(sandbox.selectionAnchor, 50003);
    assert.equal(sandbox.previewCaret, 50000);
    assert.equal(move(1), 1);
    assert.equal(sandbox.previewCaret, 50003);
    assert.equal(sandbox.selectionAnchor, null);
    assert.equal(move(20), 1);
    assert.equal(sandbox.previewCaret, null);
    assert.equal(move(1), 0);
});

test('external selection skips ASCII segmentation and counts composed letters and emoji once', () => {
    const select = extract(new Set(['selectFromPreview']));
    for (const [typed, expected] of [['a'.repeat(180), 180], ['a👍o\u0302\u0301👩‍💻', 4]]) {
        const moves = [];
        const owner = { value: { text: typed, anchor: 0, caret: 0 } };
        const move = runInNewContext(select + '\nselectFromPreview', {
            typed, managerPatch: {}, typingTarget: null,
            previewGraphemes: {
                segment(value) {
                    assert.equal(expected, 4);
                    return new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value);
                },
            },
            sendArrows(_active, _owner, count, left, extend) {
                moves.push({ count, left, extend });
                return true;
            },
            syncGesturePreview() {},
        });
        move(owner, 0, typed.length);
        assert.deepEqual(moves, [{ count: expected, left: false, extend: true }]);
    }
});

test('only the unchanged caret echo within the pending reveal frame skips a preview read', () => {
    const source = extract(new Set(['samePreviewCaret', 'queuePreviewUpdate']));
    const field = textEditor();
    const owner = field.ownerDocument = { activeElement: field };
    field.selectionStart = field.selectionEnd = 4;
    const manager = { m_ActiveElementProps: validProps };
    let frames = 0;
    const sandbox = {
        previewShown: () => true, managerPatch: { manager }, typingTarget: field, typingTargetProps: validProps,
        previewUpdateFrame: 0, revealCaretFrame: 5, previewCaret: 4, selectionAnchor: null,
        requestAnimationFrame() { frames++; return 0; },
        Node: { TEXT_NODE: 3 },
    };
    const queue = runInNewContext(source + '\nqueuePreviewUpdate', sandbox);
    const change = { type: 'selectionchange' };
    queue(change);
    assert.equal(frames, 0);
    queue({ type: 'input' });
    queue([{ type: 'attributes' }]);
    queue({ type: 'select' });
    field.selectionStart = 1;
    queue(change);
    field.selectionEnd = 1;
    queue(change);
    field.selectionStart = field.selectionEnd = 4;
    manager.m_ActiveElementProps = { isPassword: true };
    queue(change);
    manager.m_ActiveElementProps = validProps;
    sandbox.revealCaretFrame = 0;
    queue(change);
    assert.equal(frames, 7);
    sandbox.revealCaretFrame = 5;
    field.isContentEditable = true;
    const node = field.firstChild = field.lastChild = { nodeType: 3 };
    const selection = { isCollapsed: true, focusNode: node, focusOffset: 4 };
    owner.getSelection = () => selection;
    queue(change);
    assert.equal(frames, 7);
    selection.focusOffset = 2;
    queue(change);
    selection.focusOffset = 4;
    selection.isCollapsed = false;
    queue(change);
    selection.isCollapsed = true;
    field.lastChild = { nodeType: 3 };
    queue(change);
    assert.equal(frames, 10);
});
