const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

test("Steam keyboard renders reuse the layout until a layout option changes", () => {
    const filename = join(__dirname, "../assets/reference-layout.js");
    const source = ts.createSourceFile(filename, readFileSync(filename, "utf8"), ts.ScriptTarget.Latest);
    const declarations = source.statements[0].expression.expression.body.statements;
    const cachedLayout = declarations.find(node => node.name?.text === "renderLayoutFor").getText(source);
    let builds = 0;
    const sandbox = {
        splitMode: false,
        layoutFor(_layout, options, layer) {
            builds++;
            layer.splitRows = sandbox.splitMode ? [options.Paste] : null;
            return { build: builds };
        },
    };
    const renderLayoutFor = runInNewContext(`${cachedLayout};renderLayoutFor`, sandbox);
    const layer = { secondary: false, symbols: false };
    const native = {};
    const component = { GetLayoutOptions: () => ({ Paste: true, NativeManager: {} }) };
    const first = renderLayoutFor(component, native, layer);
    for (let i = 0; i < 100; i++) assert.equal(renderLayoutFor(component, native, layer), first);
    assert.equal(builds, 1);

    component.GetLayoutOptions = () => ({ Paste: false });
    const noPaste = renderLayoutFor(component, native, layer);
    assert.notEqual(noPaste, first);
    layer.secondary = true;
    assert.notEqual(renderLayoutFor(component, native, layer), noPaste);
    sandbox.splitMode = true;
    const split = renderLayoutFor(component, native, layer);
    layer.splitRows = null;
    assert.equal(renderLayoutFor(component, native, layer), split);
    assert.deepEqual(layer.splitRows, [false]);
    layer.symbols = true;
    assert.notEqual(renderLayoutFor(component, native, layer), split);
    assert.equal(builds, 5);
});
