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

test("Underglow reuses parsed pulses only within the same overlay slot and bounds retained effects", () => {
    const filename = join(__dirname, "../assets/reference-layout.js");
    const source = ts.createSourceFile(filename, readFileSync(filename, "utf8"), ts.ScriptTarget.Latest);
    const names = new Set(["underglowRadius", "underglowDuration", "underglowSamples", "underglowEffects"]);
    const declarations = source.statements[0].expression.expression.body.statements;
    const code = declarations.filter(node => names.has(node.name?.text ??
        node.declarationList?.declarations[0]?.name.text)).map(node => node.getText(source)).join("\n");
    let compiled = 0;
    const effects = runInNewContext(code + "\nunderglowEffects", {
        KeyframeEffect: class {
            constructor(target, frames) {
                compiled++;
                this.target = target;
                this.frames = frames;
            }
        },
    });
    const slots = [0, 1].map(() => ({ effects: new Map(), pulses: [{}, {}] }));
    const shape = (width, origin) => ({ width, origin, shape: width + ":" + origin });
    const center = effects(slots[0], shape(200, 100));
    for (let i = 0; i < 24; i++) {
        const pair = effects(slots[i % 2], shape(i % 4 < 2 ? 200 : 160, i % 4 < 2 ? 100 : 60));
        assert.equal(pair[0].target, slots[i % 2].pulses[0]);
        assert.equal(pair[1].target, slots[i % 2].pulses[1]);
    }
    assert.equal(compiled, 8);
    assert.equal(effects(slots[0], shape(200, 100)), center);
    const edge = effects(slots[0], shape(200, 20));
    assert.notDeepEqual(edge[0].frames, center[0].frames);
    assert.equal(edge[0].frames.at(-1).opacity, 0);
    for (let width = 201; width <= 500; width++) effects(slots[0], shape(width, 100));
    assert.ok(slots[0].effects.size <= 6);
});
