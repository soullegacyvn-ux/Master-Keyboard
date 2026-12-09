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
    'typingTarget', 'managerPatch', 'previewInputTypes', 'privateAutocomplete', 'typed',
    'selectionAnchor', 'previewCaret', 'segmentedText', 'caretStops', 'lastCommitted',
    'firstSpaceAt', 'capitalizeNext', 'previewGraphemes', 'publicTextEditor',
    'syncTypingTarget', 'resetInputTarget', 'resetTyping', 'resetPreview', 'watchManager',
    'previewRange', 'replacePreviewText', 'trackKey', 'isQwerty',
]);
const hook = declarations.filter(node => testDeclarations.has(node.name?.text ??
    node.declarationList?.declarations[0]?.name.text)).map(node => node.getText(source)).join('\n');

function textEditor(type = 'text', autocomplete = '') {
    return {
        localName: 'input', type, isConnected: true, style: {},
        getAttribute: name => name === 'autocomplete' ? autocomplete : null,
        get value() { assert.fail('Typing preview must not read the editor value'); },
    };
}

function setup(field, props) {
    const sent = [];
    let smartCount = 0;
    const manager = {
        m_ownerWindow: { document: { activeElement: field } },
        m_ActiveElementProps: props,
        HandleVirtualKeyDown: key => sent.push(key),
    };
    const sandbox = {
        typingPreview: true,
        typingSettings: { sentence_capitalization: true },
        state: () => ({}),
        clearSpaceGesture() {},
        removePreview() {},
        queuePreviewUpdate() {},
        unwatchManager() {},
        typeText(key, shift, send) {
            smartCount++;
            return send(key, shift);
        },
    };
    const { watchManager, preview } = runInNewContext(
        `${hook}\n({watchManager, preview: () => typed})`, sandbox,
    );
    watchManager({
        props: { VirtualKeyboardManager: manager }, m_keyboardDiv: { isConnected: true },
        state: { standardLayout: { name: 'qwerty' }, layoutState: 0 },
    });
    return { manager, sent, preview, smartCount: () => smartCount };
}

const validProps = { BIsElementValidForInput: () => true };

test('unknown external targets forward raw keys and paste without storing preview text', () => {
    for (const [field, props] of [[null, null], [textEditor(), null], [null, validProps]]) {
        const keyboard = setup(field, props);
        keyboard.manager.HandleVirtualKeyDown('a', false);
        keyboard.manager.HandleVirtualKeyDown('VKPaste', false);
        assert.deepEqual(keyboard.sent, ['a', 'VKPaste']);
        assert.equal(keyboard.preview(), '');
        assert.equal(keyboard.smartCount(), 0);
    }
});

test('password, one-time code and masked fields use native input without preview or smart typing', () => {
    const maskedField = textEditor();
    maskedField.style.webkitTextSecurity = 'disc';
    for (const field of [textEditor('password'), textEditor('text', 'section-login one-time-code'), maskedField]) {
        const keyboard = setup(field, validProps);
        keyboard.manager.HandleVirtualKeyDown('a', false);
        assert.deepEqual(keyboard.sent, ['a']);
        assert.equal(keyboard.preview(), '');
        assert.equal(keyboard.smartCount(), 0);
    }
});

test('public fields retain preview and clear old text on destination changes', () => {
    const keyboard = setup(textEditor(), validProps);
    keyboard.manager.HandleVirtualKeyDown('a', false);
    assert.equal(keyboard.preview(), 'a');
    keyboard.manager.m_ownerWindow.document.activeElement = textEditor('search');
    keyboard.manager.HandleVirtualKeyDown('b', false);
    assert.equal(keyboard.preview(), 'b');
    keyboard.manager.m_ActiveElementProps = null;
    keyboard.manager.HandleVirtualKeyDown('c', false);
    assert.equal(keyboard.preview(), '');
    assert.equal(keyboard.smartCount(), 2);
    assert.deepEqual(keyboard.sent, ['a', 'b', 'c']);
});
