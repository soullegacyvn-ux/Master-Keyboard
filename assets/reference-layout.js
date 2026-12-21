((mode, revision, typingPreview, settings = {}) => {
    const hook = Symbol.for("masterkeyboard.referenceLayout");
    if (!mode || !document.documentElement) {
        globalThis[hook]?.restore();
        return;
    }
    if (globalThis[hook]?.mode === mode && globalThis[hook]?.revision === revision) {
        globalThis[hook].setTypingSettings?.(settings);
        return;
    }
    globalThis[hook]?.restore();

    const board = '[role="grid"].DefaultTheme.Layout_qwerty';
    const previewBoard = '[role="grid"].DefaultTheme[class*="Layout_"]';
    const layerToggle = "MasterkeyboardFn";
    const layerReturn = "MasterkeyboardABC";
    const symbolToggle = "MasterkeyboardSplitSymbols";
    const ctrl = "MasterkeyboardCtrl";
    const alt = "MasterkeyboardAlt";
    const copy = "MasterkeyboardCopy";
    const paste = "MasterkeyboardPaste";
    const selectAll = "MasterkeyboardSelectAll";
    const editorKeys = {
        [copy]: "c", [paste]: "v", [selectAll]: "a", MasterkeyboardCut: "x", MasterkeyboardUndo: "z",
        MasterkeyboardRedo: "redo", MasterkeyboardPreviousWord: "previous-word",
        MasterkeyboardNextWord: "next-word", MasterkeyboardDeleteWord: "delete-word",
    };
    const editorShortcuts = {
        a: ["select-all", "a"], c: ["copy", "c"], x: ["cut", "x"], z: ["undo", "z"],
        redo: ["redo", "z", true], "previous-word": ["previous-word", "ArrowLeft"],
        "next-word": ["next-word", "ArrowRight"], "delete-word": ["delete-word", "Backspace"],
    };
    const ctrlCode = 103;
    const altCode = 100;
    const shiftCode = 101;
    const shiftTapMask = 0b011;
    const shiftOnce = 0b001;
    const shiftLocked = 0b010;
    const shiftTouch = 0b100;
    const shiftDoubleTapMs = 350;
    const spaceDoubleTapMs = 400;
    const punctuation = `-=[]\\;'\`,./`;
    const shifted = `_+{}|:"~<>?`;
    const punctuationCodes = [45, 46, 47, 48, 49, 51, 52, 53, 54, 55, 56];
    const specialKeys = {
        Enter: 40, Backspace: 42, Tab: 43, " ": 44,
        ArrowRight: 79, ArrowLeft: 80, ArrowDown: 81, ArrowUp: 82,
    };
    const systemKeys = {
        Escape: ["Esc", 41],
        PrintScreen: ["PrtSc", 70], ScrollLock: ["Scroll Lock", 71], Pause: ["Pause", 72],
        Insert: ["Insert", 73], Home: ["Home", 74], PageUp: ["PgUp", 75],
        Delete: ["Delete", 76], End: ["End", 77], PageDown: ["PgDn", 78],
        NumLock: ["Num Lock", 83], Menu: ["Menu", 106],
        ArrowLeft: ["←", 80], ArrowUp: ["↑", 82], ArrowDown: ["↓", 81], ArrowRight: ["→", 79],
    };
    const functionKeys = Array.from({ length: 12 }, (_, index) => {
        const label = `F${index + 1}`;
        return [label, [label, 58 + index]];
    });
    const extendedKeys = Object.fromEntries(
        [...Object.entries(systemKeys), ...functionKeys].map(([key, spec]) => [`Masterkeyboard${key}`, spec]),
    );
    const stateFor = new WeakMap();
    const heldAttribute = "data-masterkeyboard-held";
    const layoutAttribute = "data-mk-layout";
    const splitAttribute = "data-mk-split";
    const splitButtonId = "masterkeyboard-split-toggle";
    const paletteRow = "data-mk-palette-row";
    const paletteKey = "data-mk-palette-key";
    const splitIcon = "data-mk-split-icon";
    const hideIcon = "data-mk-hide-icon";
    const capSelector = ":first-child";
    const keyHitSelector = "[data-key][data-key-row]";
    const hitSelector = `[role="gridcell"] > ${keyHitSelector}`;
    const legacyKeys = {
        cap: "__MK_KEY_CAP_CLASS__",
        states: ["__MK_CAP_STYLE_CLASSES__"],
        legends: [...["__MK_EFFECT_LEGEND_HINTS__"], "__MK_SHIFT_ACTIVE_CLASS__"],
    };
    const steamKeys = "__MK_STEAM_KEYS__";
    let keyCapSelector, effectCapSelector, effectLegendSelector;
    let capTouchClass, capToggleClass, capOneShotClass;
    let shiftedLegend, inactiveLegend, altGrLegend, shiftActiveClass;
    // Select once when Steam mounts the keyboard, never during a keystroke.
    function useKeyClasses(keyboard) {
        const keys = steamKeys.board && keyboard.classList.contains(steamKeys.board) ? steamKeys : legacyKeys;
        keyCapSelector = `.${CSS.escape(keys.cap)}`;
        effectCapSelector = `:scope > ${keyCapSelector}`;
        [capTouchClass, capToggleClass, capOneShotClass] = keys.states;
        [shiftedLegend, inactiveLegend, altGrLegend, shiftActiveClass] = keys.legends;
        const hints = keys.legends.slice(0, 3).map(name => `.${CSS.escape(name)}`).join(", ");
        effectLegendSelector = `:scope > span:not(${hints}):not(:has(svg, img))`;
    }
    const effectAttribute = "data-mk-key-effect";
    const effectHostAttribute = "data-mk-key-effect-host";
    const flashLegendAttribute = "data-mk-key-flash-legend";
    const waveEdgeAttribute = "data-mk-key-wave-edge";
    const underglowSideAttribute = "data-mk-rgb-underglow-side";
    const underglowOverlayClass = "mk-rgb-underglow-overlay";
    const underglowRailClass = "mk-rgb-underglow-rail";
    const underglowPulseAttribute = "data-mk-rgb-underglow-pulse";
    const underglowBloomClass = "mk-rgb-underglow-bloom";
    const underglowRadius = 32;
    const underglowDuration = 380;
    const maxUnderglowTracks = 2;
    // Position and taper are sampled together so Chromium can animate the painted pulse's transform.
    const underglowSamples = [
        [0, 32, 0], [.275, 30, 0], [.36, 27.4, .505], [.44, 25, .96],
        [.53, 22.75, .89], [.62, 20.5, .82], [.72, 18, .74], [.81, 15, .595], [.9, 12, .45], [1, 8, 0],
    ].map(([offset, radius, opacity]) => ({ offset, radius, opacity, distance: offset * (.12 + .88 * offset) }));
    const keyEffects = {
        "RGB Flash": { duration: 325, frames: [
            { opacity: .74 }, { opacity: .95, offset: .17 }, { opacity: .56, offset: .49 }, { opacity: 0 },
        ] },
        Spring: { duration: 295, easing: "linear", frames: [
            { translate: "0 3.5%", scale: ".94 .86", easing: "cubic-bezier(.2, .75, .28, 1)" },
            { translate: "0 -1.25%", scale: ".992 .97", offset: .32, easing: "ease-in-out" },
            { translate: "0 1.6%", scale: ".975 .936", offset: .55, easing: "ease-out" },
            { translate: "0 -.45%", scale: ".998 .988", offset: .76 },
            { translate: "0 .3%", scale: ".997 .988", offset: .88 },
            { translate: "0 0", scale: "1" },
        ] },
        Spark: { duration: 350, frames: [
            { opacity: 0, transform: "scale(.45)" },
            { opacity: 1, transform: "scale(1)", offset: .24 },
            { opacity: .62, transform: "scale(1.27)", offset: .62 },
            { opacity: 0, transform: "scale(1.48)" },
        ] },
        "Edge Wave": { duration: 380, frames: [
            { opacity: .68, transform: "scale(.82)" },
            { opacity: .93, transform: "scale(1)", offset: .24 },
            { opacity: .54, transform: "scale(1.13)", offset: .58 },
            { opacity: 0, transform: "scale(1.24)" },
        ] },
    };
    const flashLegend = { duration: 365, frames: [
        { color: "#fff", textShadow: "-2px 0 2px #ff72ad, 2px 0 2px #73f3ff, 0 1px 5px #a783ff, 0 0 6px #fff" },
        { color: "#fff", textShadow: "-3px 0 3px #ff70bb, 3px 0 3px #6bf6e0, 0 -1px 7px #91a5ff, 0 0 4px #fff", offset: .2 },
        { color: "#effeff", textShadow: "-1px 0 2px #ff7fbd80, 1px 0 2px #7bf4e59c, 0 0 5px #9ca8ffa3, 0 0 2px #fff8", offset: .61 },
        { offset: 1 },
    ] };
    const waveEcho = { delay: 90, duration: 285, frames: [
        { opacity: 0, transform: "scale(.84)" },
        { opacity: .84, transform: "scale(1)", offset: .3 },
        { opacity: .40, transform: "scale(1.09)", offset: .7 },
        { opacity: 0, transform: "scale(1.17)" },
    ] };
    const effectName = value => value === "RGB Underglow" || Object.hasOwn(keyEffects, value) ? value : "Standard";
    const reducedEffect = { frames: [{ opacity: .86 }, { opacity: .77, offset: .42 }, { opacity: 0 }], duration: 230 };
    let underglowOverlay;
    let underglowTracks = new WeakMap();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const activeKeyEffects = new Map();
    const pendingKeyEffects = new Map();
    const maxVisualPressesPerFrame = 3;
    let keyEffectFrame = 0;
    const waveRectLifetime = 250;
    let waveKeyboard;
    let waveKeyboardRect;
    let waveRects = new WeakMap();
    let waveRectsUntil = 0;
    const waveStructure = new MutationObserver(waveLayoutChanged);
    const splitBoard = `${board}[${splitAttribute}]`;
    const splitIconKeys = ["Shift", "Backspace"];
    const splitIconTargets = splitIconKeys.map(key =>
        `${splitBoard} ${hitSelector}[data-key="${key}"] > ${capSelector} > [${splitIcon}="${key}"]`
    ).join(",\n        ");
    const glyphStroke = 2.35;
    const keyboardIcons = {
        shift: "M5 11.7l7-7 7 7h-4.1v7.1H9.1v-7.1z",
        backspace: "M9.1 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-10l-6-6z M12 9.5l5 5m0-5-5 5",
        hide: "M5 4.5h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z M7 8.9h.1m4.9 0h.1m4.9 0h.1 M8.5 17.1l3.5 3.5 3.5-3.5",
        eye: "M2.5 12s3.5-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.5 5.5-9.5 5.5S2.5 12 2.5 12z M14 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0z",
        eyeOff: "M3.5 3.5l17 17 M9.5 6.8c.8-.2 1.6-.3 2.5-.3 6 0 9.5 5.5 9.5 5.5a15.5 15.5 0 0 1-2.7 2.8 M6 8.5A14 14 0 0 0 2.5 12s3.5 5.5 9.5 5.5a10 10 0 0 0 3.4-.6",
        full: "M4.5 6.5h15a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z M6 10h1m4.5 0h1m4.5 0h1M7.5 14h9",
        split: "M4 6.5h4a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 8 17.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5z M16 6.5h4A1.5 1.5 0 0 1 21.5 8v8a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 16 6.5z M5.5 10h1m-1 4h1m11-4h1m-1 4h1",
    };
    const keyIconMask = path => `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="${glyphStroke}" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
    )}")`;
    const splitStyle = document.createElement("style");
    splitStyle.textContent = `
        ${board} ${hitSelector}[${effectHostAttribute}] {
            position: relative;
        }
        ${board} ${hitSelector}[${effectHostAttribute}]:not([${effectHostAttribute}="Spring"]) {
            overflow: visible !important;
            z-index: 3;
        }
        [${effectAttribute}] {
            position: absolute;
            inset: 5px;
            z-index: 8;
            border-radius: var(--retro-face-radius, 8px);
            pointer-events: none;
        }
        [${flashLegendAttribute}] {
            overflow: visible !important;
        }
        [${effectAttribute}="RGB Flash"] {
            border: 1px solid rgb(238 243 255 / .72);
            box-shadow: inset 3px 0 8px #f585c382, inset -3px 0 8px #7be9ff82, 0 0 5px #a89aff66;
        }
        .${underglowOverlayClass} {
            position: fixed;
            inset: 0 auto auto 0;
            width: 1px;
            height: 1px;
            margin: 0;
            padding: 0;
            border: 0;
            z-index: 2147483645;
            overflow: visible;
            background: none;
            pointer-events: none;
            contain: layout style;
        }
        [${effectAttribute}="RGB Underglow"] {
            inset: 0 auto auto 0;
            z-index: auto;
        }
        [${underglowSideAttribute}="top"] {
            scale: 1 -1;
        }
        .${underglowRailClass} {
            position: absolute;
            inset-inline: -7px;
            inset-block-end: -7.5px;
            height: 7px;
            overflow: clip;
        }
        [${underglowPulseAttribute}] {
            --mk-rgb-pulse-center: rgb(252 205 246 / .96);
            --mk-rgb-pulse-color: rgb(239 150 218 / .82);
            position: absolute;
            inset: 0 auto 0 0;
            width: ${2 * underglowRadius}px;
            opacity: 0;
            will-change: transform, opacity;
            background: radial-gradient(ellipse closest-side,
                color-mix(in srgb, var(--mk-rgb-pulse-color) 54%, transparent), transparent);
        }
        [${underglowPulseAttribute}="left"] {
            --mk-rgb-pulse-center: rgb(183 244 255 / .97);
            --mk-rgb-pulse-color: rgb(153 165 254 / .85);
        }
        [${underglowPulseAttribute}="right"] {
            --mk-rgb-pulse-center: rgb(255 223 177 / .97);
            --mk-rgb-pulse-color: rgb(230 152 241 / .85);
        }
        [${underglowPulseAttribute}="static"] {
            left: 50%;
            transform: translateX(-50%) scaleX(.5);
            opacity: 1;
        }
        [${underglowPulseAttribute}]::after {
            content: "";
            position: absolute;
            inset: 2.5px 0 auto;
            height: 2px;
            background: radial-gradient(ellipse 50% 145%,
                var(--mk-rgb-pulse-center) 16%, var(--mk-rgb-pulse-color) 52%, transparent 100%);
        }
        .${underglowBloomClass} {
            position: absolute;
            inset: auto -5px -10px;
            height: 26px;
            clip-path: inset(47% 0 0);
            opacity: 0;
            will-change: transform, opacity;
            transform-origin: 50% 65%;
            background:
                radial-gradient(ellipse 45% 34% at 50% 65%, rgb(250 196 255 / .87), transparent),
                radial-gradient(ellipse 29% 43% at 26% 60%, rgb(124 211 255 / .69), transparent),
                radial-gradient(ellipse 29% 43% at 74% 60%, rgb(252 197 151 / .65), transparent),
                radial-gradient(ellipse 49% 49% at 50% 54%, rgb(164 131 249 / .51), transparent);
        }
        [${effectAttribute}="Spark"] {
            inset: 0;
            filter: drop-shadow(0 0 2px #8e5e346e) drop-shadow(0 0 4px #ffce835e);
            background:
                radial-gradient(circle, #fff1d1 37%, transparent 65%) 67% 7% / 5px 5px no-repeat,
                radial-gradient(circle, #ffe1a4 37%, transparent 65%) 11% 70% / 5px 5px no-repeat,
                radial-gradient(circle, #fff7e8 37%, transparent 67%) 92% 34% / 4px 4px no-repeat;
        }
        [${effectAttribute}="Spark"]::before,
        [${effectAttribute}="Spark"]::after {
            content: "";
            position: absolute;
            width: 16px;
            height: 19px;
            left: 10%;
            top: 2%;
            background: linear-gradient(150deg, #fffefb 20%, #ffdf9f 93%);
            clip-path: polygon(50% 0, 61% 36%, 100% 50%, 61% 64%, 50% 100%, 39% 64%, 0 50%, 39% 36%);
            rotate: -13deg;
        }
        [${effectAttribute}="Spark"]::after {
            width: 12px;
            height: 14px;
            inset: auto 10% 8% auto;
            rotate: 17deg;
        }
        [${effectAttribute}="Spring"] {
            border-bottom: 3px solid #b8f1d3;
            box-shadow: inset 0 -4px 5px #99eab466, 0 2px 4px #244d3b88;
        }
        [${effectAttribute}="Edge Wave"] {
            --mk-wave-overhang: 8px;
            inset: 0;
            opacity: 0;
        }
        [${effectAttribute}="Edge Wave"]::before {
            content: "";
            position: absolute;
            inset: calc(0px - var(--mk-wave-overhang));
            background: radial-gradient(ellipse closest-side,
                rgb(236 245 255 / .53), rgb(222 236 255 / .37) 35%,
                rgb(187 211 244 / .16) 72%, transparent 100%);
        }
        [${waveEdgeAttribute}] {
            --mk-wave-padded-axis: calc(var(--mk-wave-axis) + var(--mk-wave-overhang));
            transform-origin: var(--mk-wave-ingress);
        }
        [${waveEdgeAttribute}]::before {
            background: radial-gradient(ellipse closest-side at var(--mk-wave-hotspot),
                rgb(235 246 255 / .68), rgb(215 232 254 / .40) 37%,
                rgb(177 207 247 / .13) 70%, transparent 100%);
        }
        [${waveEdgeAttribute}="left"] {
            --mk-wave-ingress: 0% var(--mk-wave-axis, 50%);
            --mk-wave-hotspot: 28% var(--mk-wave-padded-axis, 50%);
        }
        [${waveEdgeAttribute}="right"] {
            --mk-wave-ingress: 100% var(--mk-wave-axis, 50%);
            --mk-wave-hotspot: 72% var(--mk-wave-padded-axis, 50%);
        }
        [${waveEdgeAttribute}="top"] {
            --mk-wave-ingress: var(--mk-wave-axis, 50%) 0%;
            --mk-wave-hotspot: var(--mk-wave-padded-axis, 50%) 28%;
        }
        [${waveEdgeAttribute}="bottom"] {
            --mk-wave-ingress: var(--mk-wave-axis, 50%) 100%;
            --mk-wave-hotspot: var(--mk-wave-padded-axis, 50%) 72%;
        }
        ${board}[${splitAttribute}] {
            --background-color: transparent !important;
            --mk-custom-pressed-well: transparent !important;
            --mk-key-well-color: transparent !important;
            background: transparent !important;
            box-shadow: none !important;
        }
        ${board}[${splitAttribute}] > [role="row"] {
            display: grid !important;
            grid-template-columns: var(--mk-split-columns);
            grid-auto-flow: row;
            gap: 0 !important;
        }
        ${board}[${splitAttribute}] > [role="row"]::before {
            content: "";
            grid-area: 1 / var(--mk-split-gap);
            pointer-events: none;
        }
        ${board}[${splitAttribute}] > [role="row"] > [role="gridcell"] {
            display: contents !important;
        }
        ${splitBoard} ${hitSelector} {
            box-sizing: border-box;
            width: auto !important;
            min-width: 0 !important;
            max-width: none !important;
        }
        ${splitBoard} [${paletteRow}] {
            --mk-spectrum-index: var(--mk-palette-column);
            --mk-spectrum-steps: 13;
            --mk-spectrum-space-weight: 0;
        }
        ${splitBoard} [${paletteRow}="2"] { --mk-spectrum-steps: 12; }
        ${splitBoard} [${paletteRow}="3"] { --mk-spectrum-steps: 11; }
        ${splitBoard} [${paletteRow}="4"] { --mk-spectrum-steps: 10.4; }
        ${splitBoard} [${paletteRow}="4"][data-key=" "] { --mk-spectrum-space-weight: 1.7; }
        ${splitBoard} [${paletteRow}="4"]:is([data-key="VKClose"], [data-key="VKDone"]) {
            --mk-spectrum-space-weight: 3.4;
        }
        ${splitBoard} ${hitSelector}:is([data-key="Shift"], [data-key="Backspace"]) > ${capSelector}:has(> [${splitIcon}])
            > :not([${splitIcon}]) {
            visibility: hidden !important;
        }
        [${splitIcon}] { display: none; }
        ${splitIconTargets} {
            position: absolute;
            display: block;
            z-index: 3;
            inset: calc(50% - var(--mk-key-icon-rise, 3px)) auto auto var(--mk-split-icon-position, 50%);
            transform: translate(-50%, -50%);
            inline-size: min(var(--mk-key-icon-size, 20px), var(--mk-split-icon-max-size, 22px));
            aspect-ratio: 1;
            pointer-events: none;
            background: currentColor;
            mask: var(--mk-split-icon) center / contain no-repeat;
        }
        ${splitBoard} [${splitIcon}="Shift"] {
            --mk-split-icon: ${keyIconMask(keyboardIcons.shift)};
        }
        ${splitBoard} [${splitIcon}="Backspace"] {
            --mk-split-icon: ${keyIconMask(keyboardIcons.backspace)};
        }
        [${hideIcon}] { display: none; }
        ${board} ${hitSelector}[data-key="VKClose"] > ${capSelector}:has(> [${hideIcon}]) > span {
            opacity: 0 !important;
        }
        ${board} ${hitSelector}[data-key="VKClose"] > ${capSelector} > [${hideIcon}] {
            position: absolute;
            display: block;
            z-index: 3;
            left: 50%;
            top: calc(50% - var(--mk-key-icon-rise, 3px) + var(--mk-bottom-icon-offset, 0px));
            transform: translate(-50%, -50%);
            width: var(--mk-key-icon-size, 20px);
            aspect-ratio: 1;
            pointer-events: none;
            background-color: var(--mk-utility-icon-ink, currentColor);
            mask: var(--mk-key-glyph, ${keyIconMask(keyboardIcons.hide)}) center / contain no-repeat;
        }
    `;
    (document.head || document.documentElement).appendChild(splitStyle);
    let patch;
    let keyboardComponent;
    const controlsId = "masterkeyboard-keyboard-controls";
    let toolbarRoot;
    let toolbarRow;
    let toolbarPreviewButton;
    let toolbarSplitButton;
    let controlsFrame = 0;
    const controlsHeight = 38;
    const controlsGap = 6;
    const controlsResize = new ResizeObserver(positionControls);
    const controlsDock = new MutationObserver(positionControls);
    let controlsListeners;

    const bandColumns = ["c", "v", "b", "n"];
    const bandStops = [...Array.from({ length: 5 }, (_, index) => `--mk-space-band-${index}`),
        "--mk-space-band-aspect", "--mk-rt-y-band-light"];
    const bandResize = new ResizeObserver(queueSpaceBands);
    let bandKeyboard;
    let bandLayout;
    let bandFrame = 0;
    let paintedHits = new Set();

    function setBandStops(paint) {
        for (const hit of paintedHits) {
            if (!paint.has(hit)) bandStops.forEach(stop => hit.style.removeProperty(stop));
        }
        for (const [hit, values] of paint) {
            bandStops.forEach((stop, index) => {
                const value = values[index] ?? "";
                if (hit.style.getPropertyValue(stop) !== value) hit.style.setProperty(stop, value);
            });
        }
        paintedHits = new Set(paint.keys());
    }

    function queueSpaceBands() {
        if (bandFrame) return;
        bandFrame = requestAnimationFrame(() => {
            bandFrame = 0;
            const keyboard = bandKeyboard;
            if (!keyboard?.isConnected || !bandLayout) return;
            const columns = bandColumns.map(key =>
                keyboard.querySelector(`${hitSelector}[data-key="${key}" i]`)?.firstElementChild);
            if (columns.some(cap => !cap)) {
                setBandStops(new Map());
                return;
            }
            // Left and right Split Space clip the same set of x coordinates.
            const bounds = columns.map(cap => cap.getBoundingClientRect());
            const edges = [...bounds.map(rect => rect.left), bounds.at(-1).right];
            const paint = new Map();
            const row = bandLayout === "split" ? "3" : "4";
            for (const hit of keyboard.querySelectorAll(`${hitSelector}[data-key-row="${row}"]`)) {
                const cap = hit.firstElementChild;
                if (!cap) continue;
                const style = getComputedStyle(cap);
                if (style.getPropertyValue("--mk-space-band-target").trim() !== "1") continue;
                const capBounds = cap.getBoundingClientRect();
                if (!cap.offsetWidth || !cap.offsetHeight || !capBounds.width) continue;
                const scale = capBounds.width / cap.offsetWidth;
                const verticalScale = capBounds.height / cap.offsetHeight;
                const inset = style.getPropertyValue("--mk-space-band-surface").trim() === "before"
                    ? getComputedStyle(cap, "::before") : null;
                const leftBorder = parseFloat(style.borderLeftWidth) || 0;
                const rightBorder = parseFloat(style.borderRightWidth) || 0;
                const left = capBounds.left + (leftBorder + (parseFloat(inset?.left) || 0)) * scale;
                const width = capBounds.width - (leftBorder + rightBorder
                    + (parseFloat(inset?.left) || 0) + (parseFloat(inset?.right) || 0)) * scale;
                const topInset = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(inset?.top) || 0);
                const height = capBounds.height - (topInset
                    + (parseFloat(style.borderBottomWidth) || 0)
                    + (parseFloat(inset?.bottom) || 0)) * verticalScale;
                if (width > 0 && height > 0) {
                    const stops = edges.map(edge => `${(100 * (edge - left) / width).toFixed(3)}%`);
                    const tones = style.getPropertyValue("--mk-rt-y-band-tones").trim();
                    const badge = tones && (cap.querySelector('img[src$="/shared_color_button_y.svg"]')?.parentElement
                        ?? cap.querySelector(".mk-preview-space-badge"));
                    let badgeLight;
                    if (badge) {
                        const box = badge.getBoundingClientRect();
                        const slope = parseFloat(style.getPropertyValue("--mk-rt-y-band-slope")) || 0;
                        const y = box.top + box.height / 2 - capBounds.top - topInset * verticalScale;
                        const x = box.left + box.width / 2 - slope * y;
                        const band = edges.findIndex(edge => edge > x);
                        badgeLight = tones.split(/\s+/)[band < 0 ? edges.length : band];
                    }
                    paint.set(hit, [...stops, (height / width).toFixed(5), badgeLight]);
                }
            }
            setBandStops(paint);
        });
    }

    function refreshSpaceBands() {
        invalidateWaveRects();
        bandResize.disconnect();
        cancelAnimationFrame(bandFrame);
        bandFrame = 0;
        if (bandLayout && bandKeyboard?.isConnected
            && getComputedStyle(bandKeyboard).getPropertyValue("--mk-align-space-bands").trim() === "1") {
            bandResize.observe(bandKeyboard);
            queueSpaceBands();
        } else {
            setBandStops(new Map());
        }
    }

    function trackSpaceBands(keyboard, layer) {
        const layout = layer?.rendered === "typing" && !(layer.splitRows && layer.symbols)
            ? layer.splitRows ? "split" : "full"
            : null;
        if (keyboard === bandKeyboard && layout === bandLayout) return;
        bandKeyboard = keyboard;
        bandLayout = layout;
        refreshSpaceBands();
    }

    const spaceKey = '[data-key=" "][data-key-row]';
    const shiftKey = '[data-key="Shift"][data-key-row]';
    const spaceSwipeStep = 14;
    const layoutListeners = new AbortController();
    let spaceGesture;

    // Show the current text above the keyboard when it covers the field.
    const previewId = "masterkeyboard-typing-preview";
    let typed = "";
    let selectionAnchor = null;
    let previewDismissed = false;
    let previewCaret = null;
    let previewUpdateFrame = 0;
    let revealCaretFrame = 0;
    const previewGraphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    let managerPatch;
    let typingTarget = null;
    let typingTargetProps;
    let typingTargetListeners;
    let externalPreview;
    let externalPreviewInFlight = false;
    let lastExternalPreviewRead = -Infinity;
    let lastKeyboardTouch = -Infinity;
    let renderedPreview;
    const typingSettings = {
        shift_double_tap_lock: settings.shift_double_tap_lock !== false,
        double_space_period: settings.double_space_period !== false,
        sentence_capitalization: settings.sentence_capitalization !== false,
        space_cursor_swipe: settings.space_cursor_swipe === true,
        split_available: settings.split_available === true,
        split_keyboard: settings.split_keyboard === true,
        key_press_effect: effectName(settings.key_press_effect),
        full_key_press_motion: settings.full_key_press_motion === true,
    };
    let splitMode = typingSettings.split_available && typingSettings.split_keyboard;
    let lastCommitted = "";
    let firstSpaceAt;
    let capitalizeNext = false;

    function resetTyping() {
        lastCommitted = "";
        firstSpaceAt = undefined;
        capitalizeNext = false;
    }

    function setTypingSettings(next = {}) {
        let changed = false;
        const splitChanged = typingSettings.split_available !== (next.split_available === true) ||
            typingSettings.split_keyboard !== (next.split_keyboard === true);
        for (const key of Object.keys(typingSettings)) {
            if (key === "key_press_effect" || key === "full_key_press_motion") continue;
            const enabled = key === "space_cursor_swipe" || key.startsWith("split_")
                ? next[key] === true : next[key] !== false;
            changed ||= typingSettings[key] !== enabled;
            typingSettings[key] = enabled;
        }
        const nextEffect = effectName(next.key_press_effect);
        const fullMotion = next.full_key_press_motion === true;
        if (typingSettings.key_press_effect !== nextEffect || typingSettings.full_key_press_motion !== fullMotion) {
            typingSettings.key_press_effect = nextEffect;
            typingSettings.full_key_press_motion = fullMotion;
            clearKeyEffects();
        }
        if (changed) {
            trackSpaceGestures();
            resetTyping();
            const component = managerPatch?.component;
            if (component) state(component).lastShiftTap = undefined;
        }
        if (splitChanged) {
            splitMode = typingSettings.split_available && typingSettings.split_keyboard;
            if (keyboardComponent) {
                const layer = state(keyboardComponent);
                if (splitMode && layer.symbols && !layer.secondary) clearModifiers(keyboardComponent, layer);
                keyboardComponent.forceUpdate();
            }
            showControls();
        }
    }

    function clearKeyEffects() {
        cancelAnimationFrame(keyEffectFrame);
        keyEffectFrame = 0;
        pendingKeyEffects.clear();
        for (const hit of activeKeyEffects.keys()) stopKeyEffect(hit);
        clearUnderglowOverlay();
        trackWaveKeyboard(undefined);
    }

    function stopKeyEffect(hit) {
        const effect = activeKeyEffects.get(hit);
        if (!effect) return;
        effect.clean();
        effect.animation.cancel();
    }

    function measureWaveLayer(hit, face, edge, origin) {
        if (!face || !hit.offsetWidth || !hit.offsetHeight) return;
        const host = hit.getBoundingClientRect();
        if (!host.width || !host.height || !face.width || !face.height) return;

        // Position against the visible cap while keeping the glow outside its overflow clip.
        const scaleX = host.width / hit.offsetWidth;
        const scaleY = host.height / hit.offsetHeight;
        const style = {
            inset: "auto",
            left: `${(face.left - host.left) / scaleX - hit.clientLeft}px`,
            top: `${(face.top - host.top) / scaleY - hit.clientTop}px`,
            width: `${face.width / scaleX}px`,
            height: `${face.height / scaleY}px`,
        };
        if (!edge || !origin) return { style };

        // The facing glow follows the common edge even when two rows are staggered.
        const vertical = edge === "top" || edge === "bottom";
        const start = vertical ? face.left : face.top;
        const extent = vertical ? face.width : face.height;
        const overlapStart = Math.max(start, vertical ? origin.left : origin.top);
        const overlapEnd = Math.min(start + extent, vertical ? origin.right : origin.bottom);
        const position = (overlapStart + overlapEnd) / 2 - start;
        const offset = Math.min(extent * .8, Math.max(extent * .2, position));
        return { style, axis: `${offset / (vertical ? scaleX : scaleY)}px` };
    }

    function invalidateWaveRects() {
        waveKeyboardRect = undefined;
        waveRects = new WeakMap();
        underglowTracks = new WeakMap();
        waveRectsUntil = 0;
    }

    function waveLayoutChanged(records) {
        if (records.some(record => record.type === "attributes" || record.target === waveKeyboard
            || record.target.matches?.('[role="row"], [role="gridcell"]'))) {
            invalidateWaveRects();
        }
    }

    function trackWaveKeyboard(keyboard) {
        if (waveKeyboard === keyboard) return;
        waveStructure.disconnect();
        invalidateWaveRects();
        waveKeyboard = keyboard;
        if (keyboard) {
            waveStructure.observe(keyboard, {
                childList: true,
                subtree: true,
                attributeFilter: ["data-key", "data-key-row", "data-key-col", layoutAttribute, splitAttribute],
            });
        }
    }

    function waveRect(hit) {
        let rect = waveRects.get(hit);
        if (!rect) {
            rect = hit.getBoundingClientRect();
            if (rect.width && rect.height) waveRects.set(hit, rect);
        }
        return rect;
    }

    function sameWaveRect(first, second) {
        return first && first.left === second.left && first.top === second.top
            && first.width === second.width && first.height === second.height;
    }

    function waveRowNeighbors(hit, rect, reach, measure) {
        const cell = hit.parentElement;
        const neighbors = [];
        const maxGap = Math.max(12, rect.height * .52);
        for (const siblingKey of ["previousElementSibling", "nextElementSibling"]) {
            let sibling = cell[siblingKey];
            let from = rect;
            for (let distance = 0; sibling && distance < reach; distance++, sibling = sibling[siblingKey]) {
                const candidate = sibling.querySelector(`:scope > ${keyHitSelector}`);
                if (!candidate) break;
                const box = measure(candidate);
                const gap = Math.max(from.left - box.right, box.left - from.right);
                if (!box.width || !box.height || gap > maxGap) break;
                neighbors.push([candidate, box.left < from.left ? "right" : "left", box]);
                from = box;
            }
        }
        return neighbors;
    }

    function measureUnderglow(keyboard, hit, reduced) {
        trackWaveKeyboard(keyboard);
        waveLayoutChanged(waveStructure.takeRecords());
        const now = performance.now();
        if (now >= waveRectsUntil) {
            const bounds = keyboard.getBoundingClientRect();
            if (!sameWaveRect(waveKeyboardRect, bounds)) invalidateWaveRects();
            waveKeyboardRect = bounds;
            waveRectsUntil = now + waveRectLifetime;
        }
        const cached = underglowTracks.get(hit);
        if (cached?.reduced === reduced) return cached;

        const rect = waveRect(hit);
        if (rect.width <= 8 || rect.height <= 7) return;
        let { left, right } = rect;
        if (!reduced && hit.parentElement.parentElement?.matches('[role="row"]')) {
            for (const [, , box] of waveRowNeighbors(hit, rect, 2, waveRect)) {
                left = Math.min(left, box.left);
                right = Math.max(right, box.right);
            }
        }
        const width = right - left;
        const origin = rect.left + rect.width / 2 - left;
        const x = rect.left + 4;
        const track = { x, y: rect.top, reduced, keyWidth: rect.width - 8, keyHeight: rect.height - 7,
            left: left - x, width, origin, shape: `${width}:${origin}` };
        underglowTracks.set(hit, track);
        return track;
    }

    function waveNeighbors(hit, keyboard) {
        const row = hit.parentElement.parentElement;
        if (!row?.matches('[role="row"]')) return [];
        trackWaveKeyboard(keyboard);
        waveLayoutChanged(waveStructure.takeRecords());
        // Keep the keyboard and pressed key fresh so a layout or position change
        // cannot mix old viewport coordinates with new ones.
        const rect = hit.getBoundingClientRect();
        if (!rect.width || !rect.height) return [];
        const keyboardRect = keyboard.getBoundingClientRect();
        const previous = waveRects.get(hit);
        const now = performance.now();
        if (now >= waveRectsUntil || !sameWaveRect(waveKeyboardRect, keyboardRect)
            || previous && !sameWaveRect(previous, rect)) {
            invalidateWaveRects();
            waveRectsUntil = now + waveRectLifetime;
        }
        waveKeyboardRect = keyboardRect;
        waveRects.set(hit, rect);

        const neighbors = waveRowNeighbors(hit, rect, 1, waveRect);
        const maxGap = Math.max(12, rect.height * .52);
        for (const [adjacent, edge] of [[row.previousElementSibling, "bottom"], [row.nextElementSibling, "top"]]) {
            if (!adjacent?.matches('[role="row"]')) continue;
            let closest;
            let shortest = Infinity;
            for (const candidate of adjacent.querySelectorAll(hitSelector)) {
                const box = waveRect(candidate);
                if (!box.width || !box.height) continue;
                const overlap = Math.min(box.right, rect.right) - Math.max(box.left, rect.left);
                const gap = Math.max(rect.top - box.bottom, box.top - rect.bottom);
                if (overlap < Math.min(box.width, rect.width) * .24 || gap > maxGap) continue;
                const distance = Math.abs(box.left + box.right - rect.left - rect.right);
                if (distance < shortest) {
                    shortest = distance;
                    closest = candidate;
                }
            }
            if (closest) neighbors.push([closest, edge]);
        }
        return neighbors;
    }

    function clearUnderglowOverlay() {
        if (!underglowOverlay) return;
        for (const { animations } of underglowOverlay.slots) {
            for (const animation of animations) animation.cancel();
        }
        underglowOverlay.root.remove();
        underglowOverlay = undefined;
    }

    function createUnderglowSlot(root, reduced) {
        const layer = document.createElement("span");
        layer.setAttribute(effectAttribute, "RGB Underglow");
        const rail = document.createElement("span");
        rail.className = underglowRailClass;
        layer.append(rail);
        root.append(layer);
        const animate = (element, frames, options) =>
            new Animation(new KeyframeEffect(element, frames, options), document.timeline);
        if (reduced) {
            const pulse = document.createElement("span");
            pulse.setAttribute(underglowPulseAttribute, "static");
            rail.append(pulse);
            layer.style.opacity = "0";
            const fade = animate(layer, reducedEffect.frames, { duration: reducedEffect.duration, easing: "ease-out" });
            return { layer, rail, animations: [fade] };
        }

        const bloom = document.createElement("span");
        bloom.className = underglowBloomClass;
        layer.append(bloom);
        const opening = animate(bloom, [
            { opacity: .74, transform: "scale(.9)" },
            { opacity: 1, transform: "scale(1)", offset: .625 },
            { opacity: 0, transform: "scale(1.12)" },
        ], { duration: underglowDuration * .44 });
        const pulses = ["left", "right"].map(direction => {
            const pulse = document.createElement("span");
            pulse.setAttribute(underglowPulseAttribute, direction);
            rail.append(pulse);
            return pulse;
        });
        const animations = [opening, new Animation(), new Animation()];
        return { layer, rail, animations, pulses, effects: new Map() };
    }

    function underglowEffects(slot, track) {
        // Translation and the rail position belong to the key. Pulse timing and taper only
        // depend on distances to the two edges. Reuse Chromium's parsed keyframes per slot.
        const { shape, width, origin } = track;
        const cached = slot.effects.get(shape);
        if (cached) return cached;
        const travel = Math.max(origin, width - origin) + 8;
        const effects = slot.pulses.map((pulse, index) => {
            const frames = underglowSamples.map(({ offset, radius, opacity, distance }) => {
                const center = origin + (index ? 1 : -1) * travel * distance;
                const toEdge = index ? width - center : center;
                return { offset,
                    transform: `translateX(${center - underglowRadius}px) scaleX(${radius / underglowRadius})`,
                    opacity: opacity * Math.min(1, Math.max(0, (toEdge + radius * .5) / radius)),
                };
            });
            return new KeyframeEffect(pulse, frames, { duration: underglowDuration });
        });
        if (slot.effects.size >= 6) slot.effects.delete(slot.effects.keys().next().value);
        slot.effects.set(shape, effects);
        return effects;
    }

    function playUnderglow(keyboard, hit, reduced) {
        const track = measureUnderglow(keyboard, hit, reduced);
        if (!track || !document.body) return;
        if (!underglowOverlay || !underglowOverlay.root.isConnected ||
            underglowOverlay.keyboard !== keyboard || underglowOverlay.reduced !== reduced) {
            clearUnderglowOverlay();
            const root = document.createElement("div");
            root.className = underglowOverlayClass;
            root.setAttribute("aria-hidden", "true");
            if (typeof root.showPopover === "function") root.setAttribute("popover", "manual");
            document.body.append(root);
            underglowOverlay = { root, keyboard, reduced, slots: [], next: 0 };
            try {
                root.showPopover?.();
            } catch {
                root.removeAttribute("popover");
            }
        }
        const { root, slots, next } = underglowOverlay;
        const slot = slots[next] ||= createUnderglowSlot(root, reduced);
        underglowOverlay.next = (next + 1) % maxUnderglowTracks;

        const { layer, rail, animations, pulses } = slot;
        const top = !reduced && Math.random() < .5;
        if (slot.top !== top) {
            layer.setAttribute(underglowSideAttribute, top ? "top" : "bottom");
        }
        if (slot.track !== track || slot.top !== top) {
            layer.style.translate = `${track.x}px ${track.y + (top ? 3 : 4)}px`;
            slot.top = top;
        }
        if (slot.track !== track) {
            if (slot.track?.keyWidth !== track.keyWidth) layer.style.width = `${track.keyWidth}px`;
            if (slot.track?.keyHeight !== track.keyHeight) layer.style.height = `${track.keyHeight}px`;
            if (pulses) {
                if (!slot.track) rail.style.right = "auto";
                if (slot.track?.left !== track.left) rail.style.left = `${track.left}px`;
                if (slot.track?.width !== track.width) rail.style.width = `${track.width}px`;
                if (slot.track?.shape !== track.shape) {
                    const effects = underglowEffects(slot, track);
                    animations[1].effect = effects[0];
                    animations[2].effect = effects[1];
                }
            }
            slot.track = track;
        }
        for (const animation of animations) {
            // Restart the warm slot in place so rapid presses keep its compositor layer.
            animation.currentTime = 0;
            animation.play();
        }
    }

    function queueKeyEffect(component, target) {
        if (typingSettings.key_press_effect === "Standard") return;
        const hit = target?.closest?.(hitSelector);
        if (!hit) return;
        pendingKeyEffects.delete(hit);
        pendingKeyEffects.set(hit, component);
        const maxPending = typingSettings.key_press_effect === "RGB Underglow" ? 1 : maxVisualPressesPerFrame;
        if (pendingKeyEffects.size > maxPending) {
            pendingKeyEffects.delete(pendingKeyEffects.keys().next().value);
        }
        if (!keyEffectFrame) keyEffectFrame = requestAnimationFrame(() => {
            keyEffectFrame = 0;
            const pending = [...pendingKeyEffects];
            pendingKeyEffects.clear();
            for (const [key, owner] of pending) {
                if (!key.isConnected) continue;
                try {
                    playKeyEffect(owner, key);
                } catch {
                    // Visual effects must not interfere with native input.
                }
            }
        });
    }

    function playKeyEffect(component, hit) {
        const name = typingSettings.key_press_effect;
        if (name === "Standard" || hit.closest(board) !== component.m_keyboardDiv) return;
        const reduced = reduceMotion.matches && !typingSettings.full_key_press_motion;
        if (name === "RGB Underglow") {
            playUnderglow(component.m_keyboardDiv, hit, reduced);
            return;
        }
        const cap = hit.querySelector(effectCapSelector);
        if (!cap) return;
        if (name !== "Edge Wave") {
            showKeyEffect(hit, cap, name, reduced);
            return;
        }
        const neighbors = reduced ? [] : waveNeighbors(hit, component.m_keyboardDiv);
        const origin = cap.getBoundingClientRect();
        const appearance = measureWaveLayer(hit, origin);
        const echoes = neighbors.filter(([neighbor]) => {
            const current = activeKeyEffects.get(neighbor);
            return !current || current.edge;
        }).map(([neighbor, edge]) => {
            const face = neighbor.querySelector(effectCapSelector)?.getBoundingClientRect();
            return [neighbor, edge, measureWaveLayer(neighbor, face, edge, origin)];
        });
        showKeyEffect(hit, cap, name, reduced, { appearance });
        for (const [neighbor, edge, echo] of echoes) {
            showKeyEffect(neighbor, null, name, reduced, { edge, appearance: echo });
        }
    }

    function showKeyEffect(hit, cap, name, reduced, { edge, appearance } = {}) {
        const current = activeKeyEffects.get(hit);
        if (edge && current && !current.edge) return;
        stopKeyEffect(hit);
        if (activeKeyEffects.size >= 10) {
            let echo;
            for (const [key, effect] of activeKeyEffects) {
                if (!effect.edge) continue;
                echo = key;
                break;
            }
            if (edge && !echo) return;
            stopKeyEffect(echo ?? activeKeyEffects.keys().next().value);
        }

        let legend;
        if (name === "RGB Flash" && !cap.querySelector(`:scope > [${splitIcon}], :scope > [${hideIcon}]`)) {
            legend = [...cap.querySelectorAll(effectLegendSelector)].find(candidate => {
                const length = candidate.textContent.trim().length;
                return length > 0 && length <= 4;
            });
        }
        const layer = legend || (name === "Spring" && !reduced) ? null : document.createElement("span");
        if (layer) {
            layer.setAttribute(effectAttribute, name);
            if (appearance) {
                Object.assign(layer.style, appearance.style);
                if (appearance.axis) layer.style.setProperty("--mk-wave-axis", appearance.axis);
            }
            if (edge) layer.setAttribute(waveEdgeAttribute, edge);
            layer.setAttribute("aria-hidden", "true");
            hit.append(layer);
        }
        let effect = edge ? waveEcho : keyEffects[name];
        if (legend) effect = flashLegend;
        else if (reduced) effect = reducedEffect;
        const { frames, duration, easing = "ease-out", delay = 0 } = effect;
        hit.setAttribute(effectHostAttribute, name);
        legend?.setAttribute(flashLegendAttribute, "");
        let animation;
        try {
            animation = (legend ?? layer ?? cap).animate(frames, { duration, delay, easing, fill: "backwards" });
            const deadline = window.setTimeout(() => {
                if (activeKeyEffects.get(hit)?.animation === animation) stopKeyEffect(hit);
            }, delay + duration + 60);
            const clean = () => {
                clearTimeout(deadline);
                layer?.remove();
                if (activeKeyEffects.get(hit)?.animation === animation) {
                    activeKeyEffects.delete(hit);
                    hit.removeAttribute(effectHostAttribute);
                    legend?.removeAttribute(flashLegendAttribute);
                }
            };
            activeKeyEffects.set(hit, { animation, clean, edge });
            void animation.finished.then(clean, clean);
        } catch {
            animation?.cancel();
            layer?.remove();
            hit.removeAttribute(effectHostAttribute);
            legend?.removeAttribute(flashLegendAttribute);
        }
    }

    const previewInputTypes = new Set(["text", "search", "email", "url", "tel"]);
    const privateAutocomplete = /(?:^|\s)(?:current-password|new-password|one-time-code|cc-[\w-]+|transaction-(?:amount|currency)|webauthn)(?=\s|$)/i;

    function privateInputHint(value) {
        if (!value) return false;
        const label = value.slice(0, 256).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
        return /pass[\s_-]*(?:w|code|phrase)|one[\s_-]*time[\s_-]*code|(?:verification|security|auth)[\s_-]*code|masked|sensitive|credit[\s_-]*card|card[\s_-]*(?:number|expiry|expiration|code)|(?:^|[^a-z])(?:otp|pin|cvv|cvc|csc|iban)(?:[^a-z]|$)|mật khẩu|mã xác (?:minh|thực)|contraseña|mot de passe|kennwort/i.test(label);
    }

    function privateKeyboardProps(props) {
        return Object.entries(props ?? {}).some(([name, value]) =>
            (value && typeof value !== "function" && privateInputHint(name)) ||
            (typeof value === "string" && privateInputHint(value)));
    }

    function publicTextEditor(manager) {
        try {
            const props = manager?.m_ActiveElementProps;
            const validate = props?.BIsElementValidForInput;
            const owner = manager?.m_ownerWindow;
            if (!owner) return null;
            const instance = manager.m_Instance;
            if (instance?.BRouteMatch?.("/gameapiosk")) return null;
            const localInline = instance?.BrowserWindow === owner && !instance.BRouteMatch?.("/keyboard") &&
                manager.IsShowingVirtualKeyboard?.Value === true;
            if (typeof validate !== "function" && !localInline) return null;
            let field = owner.document?.activeElement;
            if (typeof validate === "function" && !validate.call(props)) {
                // Opening Steam Search can replace the header input while its old ref still owns
                // the keyboard. Only follow the focused native search field on that route.
                if (!localInline || props.onTextEntered || field?.localName !== "input" ||
                    field.type !== "search" || field.ownerDocument !== owner.document ||
                    !instance.BRouteMatch?.("/search") || !owner.document.hasFocus?.() ||
                    !field.matches?.(":focus")) return null;
            }
            if (localInline && (!field || field === owner.document.body)) {
                const tree = instance.GetFocusNavContext?.()?.m_LastActiveFocusNavTree;
                if (tree?.Window === owner && tree.BIsActiveFocus?.() && tree.BUseVirtualFocus?.() === false) {
                    field = tree.GetLastFocusedNode?.()?.Element;
                }
            }
            for (let depth = 0; field?.shadowRoot?.activeElement; depth++) {
                if (depth >= 8 || privateInputHint(field.localName) || privateInputHint(field.getAttribute("aria-label")) ||
                    privateAutocomplete.test(field.getAttribute("autocomplete") ?? "")) return null;
                field = field.shadowRoot.activeElement;
            }
            if (!field?.isConnected || field.ownerDocument && field.ownerDocument !== owner.document ||
                field.disabled || field.readOnly) return null;
            const textEditor = field.localName === "input" ? previewInputTypes.has(field.type) :
                field.localName === "textarea" || field.isContentEditable;
            if (!textEditor || privateAutocomplete.test(field.getAttribute("autocomplete") ?? "")) return null;
            // A PIN may use a plain text input. Numeric input alone also covers harmless quantities.
            for (const name of ["name", "id", "aria-label", "placeholder", "title"]) {
                if (privateInputHint(field.getAttribute(name))) return null;
            }
            const labels = field.labels;
            for (let i = 0; i < 8 && labels?.[i]; i++) {
                if (privateInputHint(labels[i].textContent)) return null;
            }
            const labelledBy = field.getAttribute("aria-labelledby");
            if (labelledBy) {
                for (const id of labelledBy.slice(0, 256).split(/\s+/, 8)) {
                    const label = (field.getRootNode?.() ?? field.ownerDocument)?.getElementById(id);
                    if (label && label !== field && privateInputHint(label.textContent)) return null;
                }
            }
            const textSecurity = field.ownerDocument?.defaultView?.getComputedStyle(field).webkitTextSecurity ??
                field.style?.webkitTextSecurity;
            if (textSecurity && textSecurity !== "none") return null;
            return privateKeyboardProps(props) ? null : field;
        } catch {
            return null;
        }
    }

    function syncTypingTarget(manager) {
        const target = publicTextEditor(manager);
        if (target !== typingTarget) {
            resetInputTarget();
            typingTarget = target;
            if (target && typingPreview && !previewDismissed) {
                typingTargetListeners = new AbortController();
                const options = { signal: typingTargetListeners.signal };
                target.addEventListener("input", queuePreviewUpdate, options);
                target.addEventListener("select", queuePreviewUpdate, options);
                target.addEventListener("selectionchange", queuePreviewUpdate, options);
                target.addEventListener("blur", resetInputTarget, options);
                if (target.isContentEditable) {
                    target.ownerDocument.addEventListener("selectionchange", queuePreviewUpdate, options);
                }
                // Steam can reuse the focused editor for a private prompt without sending input or blur.
                // Watch only this editor and coalesce changes with its next preview frame.
                const privacy = new MutationObserver(queuePreviewUpdate);
                privacy.observe(target, { attributeFilter: ["type", "autocomplete", "readonly", "disabled",
                    "contenteditable", "name", "id", "aria-label", "aria-labelledby", "placeholder",
                    "title", "style", "class"] });
                options.signal.addEventListener("abort", () => privacy.disconnect(), { once: true });
            }
        }
        typingTargetProps = target ? manager.m_ActiveElementProps : undefined;
        return target;
    }

    function readPreviewField(field) {
        if (!field.isContentEditable) {
            const text = field.value;
            const start = field.selectionStart ?? text.length;
            const end = field.selectionEnd ?? start;
            return field.selectionDirection === "backward" ? [text, end, start] : [text, start, end];
        }
        const plainText = field.textContent;
        const child = field.firstChild;
        const singleTextNode = child?.nodeType === Node.TEXT_NODE && child === field.lastChild;
        const text = singleTextNode ? plainText : field.innerText;
        const selection = field.ownerDocument.getSelection();
        if (singleTextNode && selection?.anchorNode === child && selection.focusNode === child) {
            return [text, selection.anchorOffset, selection.focusOffset];
        }
        if (!field.contains(selection?.anchorNode) || !field.contains(selection?.focusNode) ||
            text !== plainText) return [text, text.length, text.length];
        const range = field.ownerDocument.createRange();
        const offset = (node, position) => {
            range.selectNodeContents(field);
            range.setEnd(node, position);
            return range.toString().length;
        };
        if (selection.isCollapsed) {
            const caret = offset(selection.focusNode, selection.focusOffset);
            return [text, caret, caret];
        }
        return [text, offset(selection.anchorNode, selection.anchorOffset), offset(selection.focusNode, selection.focusOffset)];
    }

    const toggleId = "masterkeyboard-typing-preview-toggle";

    function externalPreviewApp(manager) {
        const instance = manager?.m_Instance;
        const props = manager?.m_ActiveElementProps;
        if ((instance?.BRouteMatch?.("/externalweb") || instance?.BRouteMatch?.("/steamweb") || instance?.BRouteMatch?.("/store")) &&
            typeof props?.BIsElementValidForInput !== "function" && typeof props?.onTextEntered === "function" &&
            !privateKeyboardProps(props)) {
            return "steam-web";
        }
        if (instance?.BRouteMatch?.("/keyboard") && typeof props?.BIsElementValidForInput !== "function" &&
            !privateKeyboardProps(props)) {
            return instance.MainRunningAppID >>> 0;
        }
        return 0;
    }

    function stopExternalPreview() {
        if (externalPreview) clearTimeout(externalPreview.timer);
        externalPreview = undefined;
    }

    function requestExternalPreview(delay = 95, edited = false) {
        const state = externalPreview;
        if (!state || !state.read || state.mirroring) return;
        if (edited) {
            state.editRevision++;
            state.verifyTouchEdit = delay === 16;
        }
        const now = performance.now();
        if (!state.pending) state.pendingSince = now;
        state.pending = true;
        state.delay = delay;
        if (externalPreviewInFlight) return;
        clearTimeout(state.timer);
        const active = () => externalPreview === state && toolbarRow?.isConnected && previewShown() &&
            !state.mirroring && externalPreviewApp(state.manager) === state.app;
        // Keep one trailing read for edits made while a provider was unavailable.
        const wait = Math.max(0, state.retryAfter - now, lastExternalPreviewRead + 90 - now,
            Math.min(delay, state.pendingSince + 220 - now));
        state.timer = setTimeout(async () => {
            state.timer = 0;
            if (!active()) return;
            if (externalPreviewInFlight) return;
            state.pending = false;
            externalPreviewInFlight = true;
            lastExternalPreviewRead = performance.now();
            const revision = state.editRevision;
            let value = null;
            let deadline;
            try {
                value = await Promise.race([
                    state.read("__MK_BACKEND_NAME__", state.app === "steam-web"
                        ? "get_steam_web_preview" : "get_gamescope_external_preview"),
                    new Promise(resolve => { deadline = setTimeout(() => resolve(null), 900); }),
                ]);
            } catch {
                // The optional provider can exit while the keyboard is open.
            } finally {
                clearTimeout(deadline);
                externalPreviewInFlight = false;
            }
            if (active()) {
                const current = state.editRevision === revision;
                const changed = value?.text !== state.value?.text || value?.anchor !== state.value?.anchor ||
                    value?.caret !== state.value?.caret;
                // Keep an in-flight snapshot from replacing a newer edit. An unavailable field clears immediately.
                if ((!value || current) && changed) {
                    state.value = value;
                    queuePreviewUpdate();
                }
                // The first read can precede overlay focus. Retry once during opening.
                const retry = !value && state.opening;
                // A fast touch read may also beat the app's delivery of the dispatched key.
                const recheckTouch = value && current && !changed && state.verifyTouchEdit && !state.pending;
                if (current) state.verifyTouchEdit = false;
                if (!value || current) state.opening = false;
                state.retryAfter = value || retry ? 0 : performance.now() + 600;
                updatePreviewToggle();
                if (retry && !state.pending) requestExternalPreview(180);
                if (recheckTouch) requestExternalPreview(120);
            }
            const next = externalPreview;
            if (next?.pending && !next.timer) requestExternalPreview(next.delay);
        }, wait);
    }

    function externalPreviewFor(manager, app) {
        const backend = sharedWindow().DeckyBackend;
        if (!app) {
            stopExternalPreview();
            return null;
        }
        if (externalPreview?.manager !== manager || externalPreview.app !== app) {
            stopExternalPreview();
            externalPreview = { manager, app, value: null, timer: 0, editRevision: 0, pending: false,
                opening: typeof backend?.callable === "function", retryAfter: 0,
                read: backend?.callable?.("loader/call_plugin_method"), mirroring: false };
            if (externalPreview.opening) requestExternalPreview(0);
        }
        const value = externalPreview.value;
        return value ? [value.text, value.anchor, value.caret] : null;
    }

    function mirrorExternalKey(state, key) {
        if (typeof key !== "string") return;
        let { text, anchor, caret } = state.value;
        const start = Math.min(anchor, caret);
        const end = Math.max(anchor, caret);
        if (key === "ArrowLeft" || key === "ArrowRight") {
            const left = key === "ArrowLeft";
            const previous = left ? caret - 1 : caret;
            const segment = previewGraphemes.segment(text).containing(previous);
            caret = start !== end ? left ? start : end : segment ?
                (left ? segment.index : segment.index + segment.segment.length) : caret;
        } else if (key === "Backspace" || key === "Delete") {
            const left = key === "Backspace";
            const segment = start === end ? previewGraphemes.segment(text).containing(left ? start - 1 : start) : null;
            caret = left && segment ? segment.index : start;
            const endOfDeletion = !left && segment ? segment.index + segment.segment.length : end;
            text = text.slice(0, caret) + text.slice(endOfDeletion);
        } else if (["VKPaste", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) {
            // The buffer has no way to tell where the external app moved the cursor.
            text = "";
            caret = 0;
        } else if (key.length && String.fromCodePoint(key.codePointAt(0)) === key && !/[\u0000-\u001f\u007f]/.test(key)) {
            text = text.slice(0, start) + key + text.slice(end);
            caret = start + key.length;
        } else {
            return;
        }
        const trim = Math.max(0, caret - 400);
        state.value = { text: text.slice(trim, trim + 800), anchor: caret - trim, caret: caret - trim };
        queuePreviewUpdate();
    }

    function updatePreviewToggle() {
        if (!toolbarPreviewButton) return;
        const mayMirror = !previewDismissed && typeof externalPreview?.app === "number" &&
            !externalPreview.opening && !externalPreview.value;
        const pressed = !previewDismissed && !mayMirror;
        setControl(toolbarPreviewButton, mayMirror ? "external" : pressed ? "on" : "off",
            mayMirror ? "Show new keys for this session. Use only in non-private fields." :
                pressed ? "Hide typing preview" : "Show typing preview",
            pressed ? keyboardIcons.eye : keyboardIcons.eyeOff, pressed);
    }

    function cancelPreviewFrames() {
        cancelAnimationFrame(previewUpdateFrame);
        previewUpdateFrame = 0;
        cancelAnimationFrame(revealCaretFrame);
        revealCaretFrame = 0;
    }

    function removePreview() {
        cancelPreviewFrames();
        renderedPreview = undefined;
        document.getElementById(previewId)?.remove();
    }

    function resetPreview() {
        typed = "";
        selectionAnchor = null;
        previewCaret = null;
        removePreview();
    }

    // Keep taps on the preview controls away from Steam, which would treat them
    // as a tap outside the keyboard.
    function shield(node, onTap) {
        for (const type of ["pointerdown", "mousedown", "touchstart", "click"]) {
            node.addEventListener(type, event => {
                event.preventDefault();
                event.stopPropagation();
                if (type === "pointerdown") onTap(event);
            });
        }
    }

    function makeControl(id, onTap) {
        const button = document.createElement("button");
        button.id = id;
        button.type = "button";
        button.style.cssText = "display:grid;place-items:center;flex:0 0 34px;width:34px;height:30px;" +
            "padding:0;border-radius:8px;border:1px solid #ffffff30;background:#101216f0;" +
            "color:#f3f5f8;pointer-events:auto;cursor:pointer;";
        shield(button, onTap);
        button.addEventListener("click", event => {
            if (!event.detail && !event.pointerType && !event.sourceCapabilities?.firesTouchEvents) onTap();
        });
        return button;
    }

    function setControl(button, mode, label, path, pressed) {
        if (!button || button.dataset.mode === mode) return;
        button.dataset.mode = mode;
        button.title = label;
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(pressed));
        button.innerHTML = `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="${glyphStroke}" stroke-linecap="round"
            stroke-linejoin="round"><path d="${path}"/></svg>`;
    }

    function removeControls() {
        controlsResize.disconnect();
        controlsDock.disconnect();
        controlsListeners?.abort();
        controlsListeners = undefined;
        stopExternalPreview();
        cancelAnimationFrame(controlsFrame);
        controlsFrame = 0;
        toolbarRow?.remove();
        toolbarRow = undefined;
        toolbarRoot = undefined;
        toolbarPreviewButton = undefined;
        toolbarSplitButton = undefined;
    }

    function positionControls() {
        const root = toolbarRoot;
        const row = toolbarRow;
        const host = row?.parentElement;
        if (!root?.isConnected || !host || root.parentElement !== host) {
            if (row) row.style.visibility = "hidden";
            return;
        }
        // The Steam panel slides in with a CSS animation. Track only the moving
        // containers, never the keycap animations, and stop as soon as they settle.
        const moving = element => element?.getAnimations().some(animation =>
            animation.playState === "running" && animation.effect?.getTiming().iterations !== Infinity);
        const bounds = root.getBoundingClientRect();
        if (!controlsFrame && (moving(root) || moving(host) || moving(host.parentElement))) {
            controlsFrame = requestAnimationFrame(() => {
                controlsFrame = 0;
                positionControls();
            });
        }
        const space = controlsHeight + controlsGap;
        const above = bounds.top >= space;
        const left = Math.max(0, bounds.left) + 10;
        const right = Math.min(innerWidth, bounds.right) - 10;
        if (bounds.height <= 0 || bounds.top >= innerHeight || bounds.bottom <= 0 || right <= left ||
            (!above && bounds.bottom + space > innerHeight) || getComputedStyle(root).visibility !== "visible") {
            row.style.visibility = "hidden";
            return;
        }
        // A clipped inline panel needs the top layer. A top-docked keyboard
        // needs the same clearance below it, including the taller preview strip.
        let top = above ? bounds.top - space : bounds.bottom + controlsGap;
        if (row.hasAttribute("popover")) {
            row.style.left = `${left}px`;
            row.style.right = `${innerWidth - right}px`;
        } else {
            const parent = row.offsetParent;
            if (parent) top -= parent.getBoundingClientRect().top + parent.clientTop - parent.scrollTop;
        }
        row.style.top = `${top}px`;
        row.style.visibility = "";
    }

    function trackControls(root, host) {
        controlsListeners = new AbortController();
        const { signal } = controlsListeners;
        const panel = host.parentElement ?? host;
        const start = event => {
            if (event.target === root || event.target === host || event.target === panel) positionControls();
        };
        panel.addEventListener("animationstart", start, { signal });
        panel.addEventListener("transitionrun", start, { signal });
        window.addEventListener("resize", positionControls, { signal });
        // ResizeObserver runs before paint, so growing from Split to Full never
        // leaves the previous toolbar position over the new first row for a frame.
        for (const element of [root, host, panel]) {
            controlsResize.observe(element);
            controlsDock.observe(element, { attributeFilter: ["class", "style", "hidden"] });
        }
    }

    function showControls(root = document.querySelector(previewBoard)) {
        const host = root?.parentElement;
        const canSplit = typingSettings.split_available && root?.matches(board) && keyboardComponent;
        if (!host || (!typingPreview && !canSplit)) {
            removeControls();
            return;
        }
        let row = toolbarRow;
        if (row?.parentElement !== host || row.dataset.splitAvailable !== String(!!canSplit) ||
            toolbarRoot !== root) {
            removeControls();
            row = document.createElement("div");
            row.id = controlsId;
            row.dataset.splitAvailable = String(!!canSplit);
            row.style.cssText = `position:absolute;left:10px;right:10px;height:${controlsHeight}px;z-index:6;` +
                "visibility:hidden;animation:none!important;transition:none!important;transform:none!important;" +
                "display:flex;align-items:center;gap:6px;pointer-events:none;";
            if (typeof row.showPopover === "function") {
                row.setAttribute("popover", "manual");
                row.style.cssText += "position:fixed;inset:auto;margin:0;border:0;padding:0;" +
                    "background:transparent;width:auto;overflow:visible;";
            }
            if (typingPreview) {
                toolbarPreviewButton = makeControl(toggleId, () => {
                    const external = externalPreview;
                    if (!previewDismissed && typeof external?.app === "number" && !external.opening && !external.value &&
                        externalPreviewApp(external.manager) === external.app) {
                        external.mirroring = true;
                        external.value = { text: "", anchor: 0, caret: 0 };
                        clearTimeout(external.timer);
                    } else {
                        previewDismissed = !previewDismissed;
                        resetInputTarget();
                        trackSpaceGestures();
                    }
                    updatePreviewToggle();
                    showPreview();
                    if (previewDismissed && smartTypingEnabled()) queuePreviewUpdate();
                });
                row.appendChild(toolbarPreviewButton);
            }
            if (canSplit) {
                toolbarSplitButton = makeControl(splitButtonId, () => {
                    if (!typingSettings.split_available || !keyboardComponent) return;
                    splitMode = !splitMode;
                    state(keyboardComponent).symbols = false;
                    clearSpaceGesture();
                    keyboardComponent.forceUpdate();
                });
                row.appendChild(toolbarSplitButton);
            }
            host.appendChild(row);
            row.showPopover?.();
            toolbarRoot = root;
            toolbarRow = row;
            trackControls(root, host);
            showPreview();
        }
        updatePreviewToggle();
        setControl(toolbarSplitButton, splitMode ? "split" : "full",
            splitMode ? "Switch to full keyboard" : "Switch to split keyboard",
            splitMode ? keyboardIcons.full : keyboardIcons.split, splitMode);
        if (typingPreview && !typingTarget && !externalPreview) queuePreviewUpdate();
        return row;
    }

    function showPreview() {
        cancelAnimationFrame(previewUpdateFrame);
        previewUpdateFrame = 0;
        const host = toolbarRow?.isConnected ? toolbarRow : null;
        if (!previewShown()) {
            stopExternalPreview();
            removePreview();
            return;
        }
        const manager = managerPatch?.manager;
        const target = syncTypingTarget(manager);
        const app = target ? 0 : externalPreviewApp(manager);
        if (target) stopExternalPreview();
        const snapshot = target ? readPreviewField(target) : externalPreviewFor(manager, app);
        updatePreviewToggle();
        if (snapshot) {
            const [text, anchor, caret] = snapshot;
            typed = text;
            selectionAnchor = anchor === caret ? null : anchor;
            previewCaret = text ? caret : null;
        } else {
            typed = "";
            selectionAnchor = null;
            previewCaret = null;
        }
        if (!typed) {
            removePreview();
            return;
        }
        let strip = renderedPreview?.strip ?? document.getElementById(previewId);
        if (strip === renderedPreview?.strip && strip?.parentElement === host && renderedPreview.text === typed &&
            renderedPreview.anchor === selectionAnchor && renderedPreview.caret === previewCaret) return;
        if (!strip || strip.parentElement !== host) {
            strip?.remove();
            strip = document.createElement("div");
            strip.id = previewId;
            strip.setAttribute("aria-hidden", "true");
            strip.style.cssText = "position:absolute;left:50%;transform:translateX(-50%);z-index:5;" +
                "box-sizing:border-box;max-width:min(calc(100% - 280px),960px);" +
                "contain:layout paint;overflow:hidden;padding:7px 14px;border-radius:10px;border:1px solid #ffffff2e;" +
                "background:#101216f0;color:#f3f5f8;font:600 16px/1.3 system-ui,sans-serif;" +
                "white-space:pre;pointer-events:auto;touch-action:none;user-select:none;cursor:text;";
            const caret = document.createElement("span");
            caret.setAttribute("data-mk-preview-caret", "");
            caret.style.cssText = "display:inline-block;position:relative;inline-size:0;";
            const bar = document.createElement("span");
            bar.style.cssText = "position:absolute;inset-inline-start:-1px;inset-block-start:-.83em;" +
                "inline-size:2px;block-size:1em;border-radius:1px;background:currentColor;";
            caret.appendChild(bar);
            const selected = document.createElement("mark");
            selected.style.cssText = "background:#3d6092;color:inherit;";
            selected.appendChild(document.createTextNode(""));
            strip.append(document.createTextNode(""), caret, selected, document.createTextNode(""));
            enablePreviewSelection(strip);
            host.appendChild(strip);
        }
        const previous = renderedPreview?.strip === strip ? renderedPreview : null;
        const caret = previous?.caretNode ?? strip.querySelector("[data-mk-preview-caret]");
        const mark = previous?.selectionNode ?? strip.querySelector("mark");
        renderedPreview = { strip, caretNode: caret, selectionNode: mark, text: typed,
            anchor: selectionAnchor, caret: previewCaret };
        const offset = previewCaret ?? typed.length;
        const start = Math.max(0, Math.min(offset - 200, typed.length - 400));
        const limit = start + 400;
        const [selectionStart, selectionEnd] = previewRange();
        const low = Math.max(start, selectionStart);
        const high = Math.min(limit, selectionEnd);
        renderedPreview.start = start;
        const parts = [
            [strip.firstChild, typed.slice(start, low)],
            [mark.firstChild, typed.slice(low, high)],
            [strip.lastChild, typed.slice(high, limit)],
        ];
        for (const [node, text] of parts) {
            const line = text.replaceAll("\n", "↵");
            if (node.data !== line) node.data = line;
        }
        const afterCaret = offset === selectionStart ? mark : strip.lastChild;
        if (caret.nextSibling !== afterCaret) strip.insertBefore(caret, afterCaret);
        if (!revealCaretFrame) {
            revealCaretFrame = requestAnimationFrame(() => {
                revealCaretFrame = 0;
                if (strip.scrollWidth <= strip.clientWidth && !strip.scrollLeft) return;
                const bounds = strip.getBoundingClientRect();
                const bar = caret.firstElementChild.getBoundingClientRect();
                if (bar.left < bounds.left + 14) strip.scrollLeft -= bounds.left + 14 - bar.left;
                else if (bar.right > bounds.right - 14) strip.scrollLeft += bar.right - bounds.right + 14;
            });
        }
    }

    function previewShown() {
        return typingPreview && !previewDismissed && toolbarRow?.isConnected;
    }

    function smartTypingEnabled() {
        return typingSettings.double_space_period || typingSettings.sentence_capitalization;
    }

    function samePreviewCaret() {
        // Chromium can report the caret move one frame after input already painted it.
        // Only fold that immediate echo into the pending reveal. Never read editor text here.
        const field = typingTarget;
        if (!revealCaretFrame || !field || field.ownerDocument?.activeElement !== field ||
            managerPatch?.manager.m_ActiveElementProps !== typingTargetProps ||
            selectionAnchor !== null || previewCaret === null) return false;
        if (!field.isContentEditable) {
            return field.selectionStart === previewCaret && field.selectionEnd === previewCaret;
        }
        const node = field.firstChild;
        if (node?.nodeType !== Node.TEXT_NODE || node !== field.lastChild) return false;
        const selection = field.ownerDocument.getSelection();
        return selection?.isCollapsed && selection.focusNode === node && selection.focusOffset === previewCaret;
    }

    function queuePreviewUpdate(event) {
        if (!previewUpdateFrame && (previewShown() || (managerPatch && smartTypingEnabled()))) {
            if (event?.type === "selectionchange" && samePreviewCaret()) return;
            previewUpdateFrame = requestAnimationFrame(() => {
                previewUpdateFrame = 0;
                if (previewShown()) showPreview();
                else if (managerPatch && smartTypingEnabled()) syncTypingTarget(managerPatch.manager);
            });
        }
    }

    function previewRange() {
        const caret = previewCaret ?? typed.length;
        const anchor = selectionAnchor ?? caret;
        return [Math.min(caret, anchor), Math.max(caret, anchor)];
    }

    function movePreviewCaret(steps, extend = false, owner = syncTypingTarget(managerPatch?.manager)) {
        if (!steps || !typingPreview || previewDismissed || !owner || !typed) return 0;
        const [low, high] = previewRange();
        const collapse = !extend && low !== high;
        const left = steps < 0;
        const origin = collapse ? (left ? low : high) : (previewCaret ?? typed.length);
        // The first arrow collapses a selection. Visit only the graphemes the swipe crosses.
        const segments = previewGraphemes.segment(typed);
        let next = origin;
        let presses = Number(collapse);
        while (presses < Math.abs(steps)) {
            const segment = segments.containing(left ? next - 1 : next);
            if (!segment) break;
            next = left ? segment.index : segment.index + segment.segment.length;
            presses++;
        }
        const caret = next === typed.length ? null : next;
        const anchor = extend ? (selectionAnchor ?? origin) : null;
        if (previewCaret !== caret || selectionAnchor !== anchor) {
            previewCaret = caret;
            selectionAnchor = anchor;
            queuePreviewUpdate();
        }
        return presses;
    }

    function activeTextField(manager) {
        const field = publicTextEditor(manager);
        return typeof field?.selectionStart === "number" && typeof field.setSelectionRange === "function" ? field : null;
    }

    function selectionOwner() {
        const manager = managerPatch?.manager;
        if (!manager || !previewShown()) return null;
        const field = syncTypingTarget(manager);
        if (field) return field;
        // A provider snapshot is different from an opt-in echo of new keystrokes.
        // Only a confirmed editor can receive cursor commands.
        const remote = externalPreview;
        return remote?.manager === manager && !remote.mirroring && remote.value?.text &&
            remote.app === externalPreviewApp(manager) ? remote : null;
    }

    function selectLocal(field, anchor, caret) {
        if (typeof field.selectionStart === "number" && typeof field.setSelectionRange === "function") {
            if (field.value !== typed) return false;
            field.setSelectionRange(Math.min(anchor, caret), Math.max(anchor, caret),
                caret < anchor ? "backward" : "forward");
            return true;
        }
        if (!field.isContentEditable || field.textContent !== typed) return false;
        const doc = field.ownerDocument;
        const nodes = doc.createTreeWalker(field, NodeFilter.SHOW_TEXT);
        let base, edge, start = 0;
        for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
            const end = start + node.length;
            if (!base && anchor <= end) base = [node, anchor - start];
            if (!edge && caret <= end) edge = [node, caret - start];
            if (base && edge) {
                doc.getSelection().setBaseAndExtent(...base, ...edge);
                return true;
            }
            start = end;
        }
        return false;
    }

    function sendArrows(active, owner, count, left, extend) {
        const direction = left ? "ArrowLeft" : "ArrowRight";
        const input = extend && sharedWindow().SteamClient?.Input;
        if (extend && typeof input?.ControllerKeyboardSetKeyState !== "function") return false;
        for (let index = 0; index < count; index++) {
            if (managerPatch !== active || (owner !== typingTarget && owner !== externalPreview)) return false;
            if (extend) sendChord(input, specialKeys[direction], [shiftCode]);
            else active.original.call(active.manager, direction, false);
        }
        return true;
    }

    function syncGesturePreview(owner, anchor, caret) {
        if (owner === externalPreview) {
            owner.value = { text: typed, anchor, caret };
            // Invalidate an older in-flight read and reconcile with the app after the gesture.
            requestExternalPreview(60, true);
        }
        queuePreviewUpdate();
    }

    function previewOffset(strip, x) {
        const view = renderedPreview;
        if (!view || view.strip !== strip || view.text !== typed) return null;
        const box = strip.getBoundingClientRect();
        const y = box.top + box.height / 2;
        const hit = document.caretRangeFromPoint?.(Math.max(box.left + 1, Math.min(x, box.right - 1)), y);
        const nodes = [strip.firstChild, view.selectionNode.firstChild, strip.lastChild];
        let offset = view.start;
        for (const node of nodes) {
            if (hit?.startContainer === node) {
                offset += hit.startOffset;
                break;
            }
            if (node.length && !nodes.includes(hit?.startContainer)) {
                // Padding, the selection mark or the caret bar may intercept the hit.
                const range = document.createRange();
                range.selectNodeContents(node);
                const bounds = range.getBoundingClientRect();
                if (x <= bounds.left) break;
                if (x < bounds.right) {
                    let low = 0, high = node.length;
                    while (low < high) {
                        const mid = (low + high) >> 1;
                        range.setStart(node, mid);
                        range.setEnd(node, mid + 1);
                        const glyph = range.getBoundingClientRect();
                        if (x < (glyph.left + glyph.right) / 2) high = mid;
                        else low = mid + 1;
                    }
                    offset += low;
                    break;
                }
            }
            offset += node.length;
        }
        const glyph = previewGraphemes.segment(typed).containing(offset);
        return glyph && glyph.index < offset
            ? (offset - glyph.index < glyph.segment.length / 2 ? glyph.index : glyph.index + glyph.segment.length)
            : offset;
    }

    function selectFromPreview(owner, anchor, caret) {
        if (owner === typingTarget) {
            if (selectLocal(owner, anchor, caret)) queuePreviewUpdate();
            return;
        }
        const prior = owner.value;
        if (!prior || prior.text !== typed || (prior.anchor === anchor && prior.caret === caret)) return;
        const active = managerPatch;
        const move = (from, to, extend) => {
            const text = typed.slice(Math.min(from, to), Math.max(from, to));
            // Printable ASCII always advances one grapheme per code unit.
            let count = text.length;
            if (/[^ -~]/.test(text)) {
                const segments = previewGraphemes.segment(text)[Symbol.iterator]();
                count = 0;
                while (!segments.next().done) count++;
            }
            return sendArrows(active, owner, count, to < from, extend);
        };
        let from = prior.caret;
        if (prior.anchor !== anchor || (anchor === caret && prior.anchor !== prior.caret)) {
            if (prior.anchor !== prior.caret) {
                const low = Math.min(from, prior.anchor), high = Math.max(from, prior.anchor);
                const left = Math.abs(anchor - low) <= Math.abs(anchor - high);
                if (!sendArrows(active, owner, 1, left, false)) return;
                from = left ? low : high;
            }
            if (!move(from, anchor, false)) return;
            from = anchor;
        }
        if (move(from, caret, true)) syncGesturePreview(owner, anchor, caret);
    }

    function enablePreviewSelection(strip) {
        let drag;
        shield(strip, event => {
            if (!typingSettings.space_cursor_swipe || event.button !== 0 || event.isPrimary === false) return;
            const owner = selectionOwner();
            if (!owner || !typed) return;
            const anchor = previewOffset(strip, event.clientX);
            if (anchor === null) return;
            clearSpaceGesture();
            resetTyping();
            drag = { id: event.pointerId, anchor, caret: anchor, owner, text: typed };
            strip.setPointerCapture(event.pointerId);
            selectFromPreview(owner, anchor, anchor);
        });
        const sweep = event => {
            if (!drag || event.pointerId !== drag.id) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.type === "pointercancel" || event.type === "lostpointercapture" ||
                drag.owner !== selectionOwner() || typed !== drag.text) {
                drag = undefined;
                return;
            }
            const caret = previewOffset(strip, event.clientX);
            if (caret !== null && caret !== drag.caret) {
                drag.caret = caret;
                selectFromPreview(drag.owner, drag.anchor, caret);
            }
            if (event.type === "pointerup") drag = undefined;
        };
        for (const type of ["pointermove", "pointerup", "pointercancel", "lostpointercapture"]) {
            strip.addEventListener(type, sweep);
        }
    }

    function moveInputCaret(steps) {
        const active = managerPatch;
        const gesture = spaceGesture;
        const owner = selectionOwner();
        if (!owner || owner !== gesture?.owner || !spaceGesture) return clearSpaceGesture();
        const extend = gesture.selecting;
        const presses = movePreviewCaret(steps, extend, owner);
        if (!presses) return;
        const caret = previewCaret ?? typed.length;
        const anchor = selectionAnchor ?? caret;
        if (owner === typingTarget && selectLocal(owner, anchor, caret)) return;
        if (sendArrows(active, owner, presses, steps < 0, extend)) syncGesturePreview(owner, anchor, caret);
    }

    function resetOnOutsidePointer(event) {
        if (focusKeyboard?.isConnected && !focusKeyboard.contains(event.target) &&
            !toolbarRow?.contains(event.target)) {
            refreshInputTarget();
        }
    }

    function noteKeyboardTouch(event) {
        if (externalPreview && event.isTrusted && (event.pointerType === "touch" || event.type.startsWith("touch")) &&
            event.target?.closest?.(keyHitSelector) && toolbarRoot?.contains(event.target)) {
            lastKeyboardTouch = performance.now();
        }
    }

    function clearSpaceGesture() {
        const gesture = spaceGesture;
        spaceGesture = undefined;
        if (!gesture) return;
        gesture.hit.removeAttribute(heldAttribute);
        if (gesture.pointer && gesture.hit.hasPointerCapture(gesture.id)) {
            gesture.hit.releasePointerCapture(gesture.id);
        }
    }

    function resetInputTarget() {
        stopExternalPreview();
        typingTargetListeners?.abort();
        typingTargetListeners = undefined;
        typingTarget = null;
        typingTargetProps = undefined;
        clearSpaceGesture();
        resetPreview();
        resetTyping();
    }

    function refreshInputTarget() {
        resetInputTarget();
        queuePreviewUpdate();
    }

    function startSpaceGesture(event, point, pointer, shiftTarget = null) {
        if (!typingSettings.space_cursor_swipe || !typingPreview || previewDismissed) return;
        clearSpaceGesture();
        const hit = point?.target.closest?.(spaceKey);
        const component = managerPatch?.component;
        if (!event.cancelable || !hit ||
            !component?.m_keyboardDiv?.contains(hit) || !isQwerty(component) ||
            typeof component.TypeKey !== "function") return;
        const owner = selectionOwner();
        if (!owner) return;
        const layer = state(component);
        if (layer.ctrl || layer.alt) return;

        // Defer Space until release so a drag cannot also submit a character.
        event.preventDefault();
        event.stopPropagation();
        spaceGesture = {
            hit, component, owner, pointer, id: pointer ? point.pointerId : point.identifier,
            x: point.clientX, y: point.clientY, anchorX: point.clientX, axis: null,
            selecting: Boolean(shiftTarget || event.shiftKey || component.state.toggleStates?.Shift),
            shiftTarget,
        };
        if (pointer && hit.isConnected) hit.setPointerCapture(point.pointerId);
        hit.setAttribute(heldAttribute, "");
    }

    function startSpaceTouch(event) {
        if (!typingSettings.space_cursor_swipe || !typingPreview || previewDismissed) return;
        if (event.touches.length === 1) {
            startSpaceGesture(event, event.changedTouches[0], false);
            return;
        }
        // The second thumb can reach a letter before the first thumb releases Space.
        const gesture = spaceGesture;
        if (gesture && event.touches.length === 2 && !gesture.pointer && !gesture.axis && !gesture.selecting &&
            gesture.hit.isConnected && gesture.component === managerPatch?.component && isQwerty(gesture.component) &&
            Array.prototype.some.call(event.changedTouches, touch => {
                const key = touch.target.closest?.(keyHitSelector)?.dataset.key;
                return key?.length === 1 && key !== " ";
            })) {
            const originalTarget = gesture.owner;
            clearSpaceGesture();
            if (originalTarget && originalTarget === selectionOwner()) {
                gesture.component.TypeKey(gesture.hit);
            }
            return;
        }
        const point = Array.from(event.changedTouches).find(touch => touch.target.closest?.(spaceKey));
        const other = Array.from(event.touches).filter(touch => touch.identifier !== point?.identifier);
        const shift = other.length === 1 && other[0].target.closest?.(shiftKey);
        if (point && (!other.length || shift)) startSpaceGesture(event, point, false, shift && other[0].target);
        else clearSpaceGesture();
    }

    function startSpacePointer(event) {
        // Gamescope can present a screen contact as a mouse drag.
        if (event.pointerType === "mouse" && event.button === 0) startSpaceGesture(event, event, true);
    }

    function updateSpaceGesture(event) {
        const gesture = spaceGesture;
        if (!gesture) return;
        const pointer = event.type.startsWith("pointer") || event.type === "lostpointercapture";
        if (pointer !== gesture.pointer) return;
        const point = pointer
            ? event.pointerId === gesture.id && event
            : Array.prototype.find.call(event.changedTouches, touch => touch.identifier === gesture.id);
        if (!point) return;
        event.preventDefault();
        // Steam still has to clear its Shift touch when both fingers lift together.
        if (event.type !== "touchend" || event.changedTouches.length === 1) event.stopPropagation();
        if (["touchcancel", "pointercancel", "lostpointercapture"].includes(event.type) || !gesture.hit.isConnected ||
            gesture.component !== managerPatch?.component || !isQwerty(gesture.component)) {
            clearSpaceGesture();
            return;
        }

        const horizontal = Math.abs(point.clientX - gesture.x);
        const vertical = Math.abs(point.clientY - gesture.y);
        if (!gesture.axis && Math.max(horizontal, vertical) >= spaceSwipeStep) {
            gesture.axis = horizontal > vertical ? "horizontal" : "vertical";
            if (gesture.axis === "vertical") gesture.hit.removeAttribute(heldAttribute);
            if (gesture.axis === "horizontal" && gesture.selecting) {
                const component = gesture.component;
                component.m_mapTouched?.delete(gesture.shiftTarget);
                if (component.state.toggleStates?.Shift & shiftOnce) {
                    component.setState(({ toggleStates }) => ({
                        toggleStates: { ...toggleStates, Shift: toggleStates.Shift & ~shiftOnce },
                    }));
                    state(component).lastShiftTap = undefined;
                }
            }
            resetTyping();
        }
        if (gesture.axis === "horizontal") {
            const steps = Math.trunc((point.clientX - gesture.anchorX) / spaceSwipeStep);
            if (steps) {
                gesture.anchorX += steps * spaceSwipeStep;
                moveInputCaret(steps);
            }
        }
        if (event.type === "touchend" || event.type === "pointerup") {
            clearSpaceGesture();
            if (!gesture.axis && gesture.owner === selectionOwner()) gesture.component.TypeKey(gesture.hit);
        }
    }

    let spaceGestureKeyboard;
    let spaceGestureListeners;

    function trackSpaceGestures() {
        // Only the visible keyboard's optional space gesture can cancel native touch events.
        const keyboard = typingSettings.space_cursor_swipe && typingPreview && !previewDismissed
            ? focusKeyboard : undefined;
        if (spaceGestureKeyboard === keyboard) return;
        spaceGestureListeners?.abort();
        spaceGestureListeners = undefined;
        spaceGestureKeyboard = keyboard;
        clearSpaceGesture();
        if (!keyboard) return;
        spaceGestureListeners = new AbortController();
        const options = { capture: true, passive: false, signal: spaceGestureListeners.signal };
        keyboard.addEventListener("touchstart", startSpaceTouch, options);
        keyboard.addEventListener("pointerdown", startSpacePointer, options);
        for (const type of ["touchmove", "touchend", "touchcancel",
            "pointermove", "pointerup", "pointercancel", "lostpointercapture"]) {
            keyboard.addEventListener(type, updateSpaceGesture, options);
        }
    }

    function typeText(key, shift, send) {
        if (key === " ") {
            const now = performance.now();
            const replace = typingSettings.double_space_period && firstSpaceAt !== undefined &&
                now - firstSpaceAt <= spaceDoubleTapMs;
            firstSpaceAt = typingSettings.double_space_period && /^[\p{L}\p{N}]$/u.test(lastCommitted) ? now : undefined;
            capitalizeNext ||= replace || lastCommitted === ".";
            lastCommitted = " ";
            if (replace) {
                send("Backspace", false);
                send(".", false);
            }
            return send(key, shift);
        }
        if (typeof key === "string" && Array.from(key).length === 1) {
            if (typingSettings.sentence_capitalization && capitalizeNext && !shift) {
                key = key.toLocaleUpperCase();
            }
            resetTyping();
            lastCommitted = key;
        } else {
            resetTyping();
        }
        return send(key, shift);
    }

    function unwatchManager() {
        if (!managerPatch) return;
        const { manager, original, owned, wrapped, changed, clicked } = managerPatch;
        changed?.Unregister?.();
        clicked?.Unregister?.();
        if (manager.HandleVirtualKeyDown === wrapped) {
            if (owned) manager.HandleVirtualKeyDown = original;
            else delete manager.HandleVirtualKeyDown;
        }
        managerPatch = undefined;
        resetInputTarget();
    }

    function watchManager(component) {
        const manager = component.props.VirtualKeyboardManager;
        if (managerPatch && managerPatch.manager === manager) {
            managerPatch.component = component;
            return;
        }
        if (typeof manager?.HandleVirtualKeyDown !== "function") return;
        unwatchManager();
        const original = manager.HandleVirtualKeyDown;
        const owned = Object.hasOwn(manager, "HandleVirtualKeyDown");
        const wrapped = function(key, shift) {
            const hasDeadKey = !!this.m_strDeadKeyPending;
            const send = (text, shiftedKey) => {
                const touch = externalPreview?.manager === this && performance.now() - lastKeyboardTouch < 220;
                lastKeyboardTouch = -Infinity;
                const result = original.call(this, text, shiftedKey);
                const external = externalPreview;
                if (external?.manager === this && key !== "VKClose" && key !== "VKDone") {
                    if (key === "Tab" || key === "Enter" || key === "Escape" || externalPreviewApp(this) !== external.app) {
                        refreshInputTarget();
                    } else if (external.mirroring) {
                        if (!(hasDeadKey && this.m_strDeadKeyNext?.includes(key))) mirrorExternalKey(external, text);
                    } else if (typeof key === "string" && (key.length <= 2 || key === "Backspace" || key === "Delete" ||
                        key.startsWith("Arrow") || key === "VKPaste" || key === "Home" || key === "End")) {
                        requestExternalPreview(key === "VKPaste" ? 140 : touch ? 16 : undefined, true);
                    }
                }
                return result;
            };
            const active = managerPatch?.component;
            if (!active?.m_keyboardDiv?.isConnected || this.IsShowingVirtualKeyboard?.Value === false ||
                !isQwerty(active) || state(active).secondary ||
                hasDeadKey || !smartTypingEnabled() || !typingTarget?.isConnected ||
                typingTarget.disabled || typingTarget.readOnly ||
                this.m_ActiveElementProps !== typingTargetProps ||
                this.m_ownerWindow?.document?.activeElement !== typingTarget ||
                (typingTarget.localName === "input" && !previewInputTypes.has(typingTarget.type)) ||
                privateAutocomplete.test(typingTarget.getAttribute("autocomplete") ?? "") ||
                (typingTarget.style?.webkitTextSecurity && typingTarget.style.webkitTextSecurity !== "none")) {
                resetTyping();
                return send(key, shift);
            }
            return typeText(key, shift, send);
        };
        manager.HandleVirtualKeyDown = wrapped;
        const changed = manager.OnActiveElementChanged?.Register?.(refreshInputTarget);
        const clicked = manager.OnActiveElementClicked?.Register?.(refreshInputTarget);
        managerPatch = { manager, component, original, owned, wrapped, changed, clicked };
        queuePreviewUpdate();
    }

    function keyName(cap) {
        const primary = Array.isArray(cap) ? cap[0] : cap;
        return typeof primary === "string" ? primary : primary?.key;
    }

    function keyCode(key) {
        if (Object.hasOwn(specialKeys, key)) return specialKeys[key];
        if (/^[a-z]$/i.test(key)) return key.toUpperCase().charCodeAt(0) - 61;
        const digit = "1234567890".indexOf(key);
        if (key.length === 1 && digit !== -1) return 30 + digit;
        const shiftedDigit = "!@#$%^&*()".indexOf(key);
        if (key.length === 1 && shiftedDigit !== -1) return 30 + shiftedDigit;
        const index = Math.max(punctuation.indexOf(key), shifted.indexOf(key));
        return key.length === 1 && index !== -1 ? punctuationCodes[index] : undefined;
    }

    function state(component) {
        if (!stateFor.has(component)) stateFor.set(component, { secondary: false, ctrl: false, alt: false });
        return stateFor.get(component);
    }

    function isQwerty(component) {
        return component.state.standardLayout?.name === "qwerty" && component.state.layoutState === 0;
    }

    function fullPaletteKey(name, sources) {
        if (!sources || sources.has(name)) return name;
        const digit = "!@#$%^&*()".indexOf(name);
        if (digit >= 0) return "1234567890"[digit];
        const symbol = shifted.indexOf(name);
        return symbol >= 0 ? punctuation[symbol] : name;
    }

    function splitLayout(layout, layer, halves, paletteSources) {
        layer.splitRows = halves.map(([left, right]) => {
            const weights = (keys, side) => keys.map(([cap]) => {
                const name = keyName(cap);
                if (name === " ") return side === 0 ? 1.35 : 1.5;
                if (name === "Shift" || name === "Backspace" || name === "Enter") return 1.25;
                return 1;
            });
            const columns = halves => {
                const total = halves.reduce((sum, weight) => sum + weight, 0);
                return halves.map(weight => `minmax(0, ${weight * 5 / total}fr)`);
            };
            return {
                leftCount: left.length,
                columns: [...columns(weights(left, 0)), "25%", ...columns(weights(right, 1))].join(" "),
                palette: paletteSources && [...left, ...right].map(([cap]) => {
                    const name = fullPaletteKey(keyName(cap), paletteSources);
                    return paletteSources.get(name) || { row: 4, column: 2, name };
                }),
            };
        });
        const rows = halves.map(([left, right]) => [...left, ...right]);
        const caps = rows.map(row => row.map(([cap]) => cap));
        return {
            ...layout,
            rgLayout: () => caps,
            rgKeycodes: rows.map(row => row.map(([, code]) => code)),
        };
    }

    function setPaletteSource(hit, source) {
        if (!source) {
            if (hit.hasAttribute(paletteRow)) {
                hit.removeAttribute(paletteRow);
                hit.removeAttribute(paletteKey);
                hit.style.removeProperty("--mk-palette-column");
            }
            return;
        }
        const row = String(source.row);
        const column = String(source.column);
        if (hit.getAttribute(paletteRow) !== row) hit.setAttribute(paletteRow, row);
        if (hit.getAttribute(paletteKey) !== source.name) hit.setAttribute(paletteKey, source.name);
        if (hit.style.getPropertyValue("--mk-palette-column") !== column)
            hit.style.setProperty("--mk-palette-column", column);
    }

    function addKeyIcon(hit, attribute, value = "") {
        const cap = hit?.firstElementChild;
        if (!cap || cap.querySelector(`:scope > [${attribute}]`)) return;
        const icon = document.createElement("i");
        icon.setAttribute(attribute, value);
        icon.setAttribute("aria-hidden", "true");
        cap.appendChild(icon);
    }

    function syncKeyIcons(keyboard, split) {
        // Steam can reuse the same cap element for a different key after a layer change.
        for (const icon of keyboard.querySelectorAll(`[${splitIcon}], [${hideIcon}]`)) {
            const key = icon.parentElement?.parentElement?.dataset.key;
            const matches = icon.hasAttribute(hideIcon)
                ? key === "VKClose"
                : split && splitIconKeys.includes(key) && icon.getAttribute(splitIcon) === key;
            if (!matches) icon.remove();
        }
        if (split) {
            for (const key of splitIconKeys) {
                for (const hit of keyboard.querySelectorAll(`${hitSelector}[data-key="${key}"]`))
                    addKeyIcon(hit, splitIcon, key);
            }
        }
        addKeyIcon(keyboard.querySelector(`${hitSelector}[data-key="VKClose"]`), hideIcon);
    }

    function clearModifiers(component, layer) {
        if (!layer.ctrl && !layer.alt && !layer.marked) return;
        for (const key of [ctrl, alt]) {
            component.m_keyboardDiv?.querySelector(`[data-key="${key}"][data-key-row]`)
                ?.removeAttribute(heldAttribute);
        }
        layer.ctrl = layer.alt = layer.marked = false;
    }

    function applySplitGeometry(keyboard, rows) {
        if (!keyboard || (!rows && !keyboard.hasAttribute(splitAttribute))) return;
        let geometryChanged = false;
        keyboard.toggleAttribute(splitAttribute, !!rows);
        Array.from(keyboard.children).filter(row => row.getAttribute("role") === "row")
            .forEach((row, index) => {
                const spec = rows?.[index];
                if (spec) {
                    if (row.style.getPropertyValue("--mk-split-columns") !== spec.columns) {
                        row.style.setProperty("--mk-split-columns", spec.columns);
                        geometryChanged = true;
                    }
                    const gap = String(spec.leftCount + 1);
                    if (row.style.getPropertyValue("--mk-split-gap") !== gap) {
                        row.style.setProperty("--mk-split-gap", gap);
                        geometryChanged = true;
                    }
                    row.querySelectorAll(hitSelector).forEach((hit, col) => setPaletteSource(hit, spec.palette?.[col]));
                } else if (row.style.getPropertyValue("--mk-split-columns")) {
                    row.style.removeProperty("--mk-split-columns");
                    row.style.removeProperty("--mk-split-gap");
                    geometryChanged = true;
                    row.querySelectorAll(`[${paletteRow}]`).forEach(hit => setPaletteSource(hit, null));
                }
            });
        if (geometryChanged && keyboard === waveKeyboard) invalidateWaveRects();
    }

    function layoutFor(layout, options, layer) {
        const rows = layout.rgLayout(options);
        if (!Array.isArray(rows) || rows.length !== 5 || rows[0]?.length !== 14 ||
            !Array.isArray(layout.rgKeycodes) || rows[4]?.findIndex(cap => keyName(cap) === " ") !== 2) return layout;
        if (!rows[4].some(cap => ["VKClose", "VKDone"].includes(keyName(cap)))) return layout;
        // Steam checks keycap specs with instanceof Object in its own JS realm.
        const KeySpec = rows[4][2].constructor;
        const customKey = (key, label) => [Object.assign(new KeySpec(), { key, label, type: 4 }), 0];
        const existing = (row, index) => [rows[row][index], layout.rgKeycodes[row]?.[index] || 0];
        const control = customKey(ctrl, "Ctrl");
        const alternate = customKey(alt, "Alt");
        const space = existing(4, 2);
        const selectAllKey = customKey(selectAll, "Select All");
        const steamControls = rows[4].slice(3).map((cap, index) =>
            keyName(cap) === "VKPaste" ? selectAllKey : existing(4, index + 3));
        const layerKey = layer.secondary ? customKey(layerReturn, "ABC") : customKey(layerToggle, "Fn");
        const bottom = [control, alternate, layerKey, space, ...steamControls];
        const rightShift = keyName(rows[3][0]) === "Shift"
            ? rows[3].findLastIndex((cap, index) => index > 0 && keyName(cap) === "Shift")
            : -1;
        const clipboardKeys = [customKey(copy, "Copy"), customKey(paste, "Paste")];
        const keyIn = (row, key) => {
            const index = rows[row].findIndex(cap => keyName(cap) === key);
            return index < 0 ? null : existing(row, index);
        };
        if (splitMode && !layer.secondary) {
            const keyMap = new Map(rows.slice(0, 4).flatMap((row, index) =>
                row.map((cap, column) => [keyName(cap), existing(index, column)])));
            const keys = sequence => Array.from(sequence, key => {
                const native = keyMap.get(key);
                return native && !Array.isArray(native[0]) ? native : [key, keyCode(key)];
            });
            const hide = steamControls.find(([cap]) => ["VKClose", "VKDone"].includes(keyName(cap)));
            const backspace = keyIn(0, "Backspace");
            const enter = keyIn(2, "Enter");
            if (hide && backspace && enter) {
                const paletteSources = new Map();
                rows.slice(0, 4).forEach((row, rowIndex) => row.forEach((cap, column) => {
                    const name = keyName(cap);
                    if (name && !paletteSources.has(name)) paletteSources.set(name, { row: rowIndex, column, name });
                }));
                bottom.forEach(([cap], column) => {
                    const name = keyName(cap);
                    paletteSources.set(name, { row: 4, column, name });
                });
                const symbols = !!layer.symbols;
                const top = symbols ? [keys("12345"), keys("67890")] : [keys("qwert"), keys("yuiop")];
                const middle = symbols ? [keys("!@#$%"), keys("^&*()")] : [keys("asdfg"), keys("ghjkl")];
                const lower = symbols ? [keys("-=[]+"), [...keys(";',."), backspace]]
                    : [[existing(3, 0), ...keys("zxcv")], [...keys("vbnm"), backspace]];
                const modifiers = symbols ? keys("/\\") : [control, alternate];
                return splitLayout(layout, layer, [top, middle, lower, [
                    [customKey(symbolToggle, symbols ? "ABC" : "123"), ...modifiers, layerKey, space],
                    [space, ...keys(symbols ? "?" : "."), enter, hide],
                ]], paletteSources);
            }
        }
        if (!layer.secondary) {
            // Steam already prepared the typing rows. Only rebuild rows with custom keys.
            const typing = rows.slice(0, 4);
            const codes = typing.map((row, index) =>
                row.map((_, column) => layout.rgKeycodes[index]?.[column] || 0));
            if (rightShift >= 0) {
                typing[3] = typing[3].slice();
                typing[3].splice(rightShift, 1, ...clipboardKeys.map(([key]) => key));
                codes[3].splice(rightShift, 1, 0, 0);
            }
            typing.push(bottom.map(([key]) => key));
            codes.push(bottom.map(([, code]) => code));
            return { ...layout, rgLayout: () => typing, rgKeycodes: codes };
        }

        const extra = key => {
            const name = `Masterkeyboard${key}`;
            return customKey(name, extendedKeys[name][0]);
        };
        const result = [
            functionKeys.map(([key]) => extra(key)),
            [extra("Escape"), extra("Insert"), extra("Delete"), extra("PrintScreen"), extra("ScrollLock"),
                extra("Pause"), extra("NumLock"), extra("Menu"), keyIn(0, "Backspace")],
            [extra("Home"), extra("End"), extra("PageUp"), extra("PageDown"),
                extra("ArrowLeft"), extra("ArrowUp"), extra("ArrowDown"), extra("ArrowRight"), keyIn(2, "Enter")],
            [existing(3, 0), customKey("MasterkeyboardCut", "Cut"), ...clipboardKeys,
                customKey("MasterkeyboardUndo", "Undo"), customKey("MasterkeyboardRedo", "Redo"),
                customKey("MasterkeyboardPreviousWord", "Word ←"), customKey("MasterkeyboardNextWord", "Word →"),
                customKey("MasterkeyboardDeleteWord", "Del Word")],
            bottom,
        ];
        const available = result.map(row => row.filter(Boolean));
        if (splitMode) {
            return splitLayout(layout, layer, available.map((row, index) => {
                const midpoint = index === available.length - 1 ? 4 : Math.ceil(row.length / 2);
                return [row.slice(0, midpoint), row.slice(midpoint)];
            }));
        }
        const caps = available.map(row => row.map(([cap]) => cap));
        return {
            ...layout,
            rgLayout: () => caps,
            rgKeycodes: available.map(row => row.map(([, code]) => code)),
        };
    }

    function renderLayoutFor(component, layout, layer) {
        const options = component.GetLayoutOptions();
        const controls = (options.Arrows ? 1 : 0) | (options.Paste ? 2 : 0) |
            (options.DoneInsteadOfHide ? 4 : 0) | (options.AllowMove ? 8 : 0);
        const previous = layer.layoutCache;
        const symbols = !!layer.symbols;
        if (previous?.native === layout && previous.controls === controls && previous.split === splitMode &&
            previous.secondary === layer.secondary && previous.symbols === symbols) {
            layer.splitRows = previous.splitRows;
            return previous.rendered;
        }
        const rendered = layoutFor(layout, options, layer);
        layer.layoutCache = { native: layout, controls, split: splitMode, secondary: layer.secondary,
            symbols, splitRows: layer.splitRows, rendered };
        return rendered;
    }

    function refreshKeyboardGraphics(keyboard, layer) {
        if (!layer || !keyboard?.isConnected) return false;
        if (!keyboard.matches(board)) {
            // Steam can keep the grid element when switching to another input method.
            if (layer.graphicsKeyboard === keyboard) {
                layer.graphicsKeyboard = undefined;
                keyboard.removeAttribute(layoutAttribute);
                applySplitGeometry(keyboard, null);
                keyboard.querySelectorAll(`[${hideIcon}], [${splitIcon}]`).forEach(icon => icon.remove());
            }
            return false;
        }
        if (layer.graphicsKeyboard === keyboard && layer.graphicsRows === layer.splitRows &&
            layer.graphicsLayout === layer.layoutCache && layer.graphicsMode === layer.rendered) return true;
        applySplitGeometry(keyboard, layer.splitRows);
        if (layer.rendered) keyboard.setAttribute(layoutAttribute, layer.rendered);
        else keyboard.removeAttribute(layoutAttribute);
        syncKeyIcons(keyboard, !!layer.splitRows);
        layer.graphicsKeyboard = keyboard;
        layer.graphicsRows = layer.splitRows;
        layer.graphicsLayout = layer.layoutCache;
        layer.graphicsMode = layer.rendered;
        return false;
    }

    function sharedWindow() {
        try {
            const shared = window.opener;
            return shared?.SteamClient ? shared : window;
        } catch {
            return window;
        }
    }

    function sendChord(input, code, modifiers) {
        if (typeof input?.ControllerKeyboardSetKeyState !== "function") return false;
        const pressed = [];
        try {
            for (const button of [...modifiers, code]) {
                input.ControllerKeyboardSetKeyState(button, true);
                pressed.push(button);
            }
        } finally {
            for (const button of pressed.reverse()) input.ControllerKeyboardSetKeyState(button, false);
        }
        return true;
    }

    function dispatchEditorShortcut(component, command) {
        const manager = component.props.VirtualKeyboardManager;
        if (command === "v") {
            manager.HandleVirtualKeyDown("VKPaste", false);
            return true;
        }
        if (!Object.hasOwn(editorShortcuts, command)) return false;
        const external = externalPreview;
        if (external?.manager === manager && external.mirroring && command !== "c") {
            external.value = { text: "", anchor: 0, caret: 0 };
            queuePreviewUpdate();
        }
        if (command === "c" || command === "x") {
            const field = activeTextField(manager);
            if (field && field.selectionStart !== field.selectionEnd &&
                field.ownerDocument.execCommand(command === "c" ? "copy" : "cut")) return true;
        }
        const [action, key, shift] = editorShortcuts[command];
        const shared = sharedWindow();
        const modifiers = shift ? [ctrlCode, shiftCode] : [ctrlCode];
        const send = () => {
            const handled = sendChord(shared.SteamClient?.Input, keyCode(key), modifiers);
            if (externalPreview?.manager === manager) requestExternalPreview();
            return handled;
        };
        if (external?.mirroring || typeof shared.DeckyBackend?.callable !== "function") return send();
        const call = shared.DeckyBackend.callable("loader/call_plugin_method");
        void call("__MK_BACKEND_NAME__", "editor_shortcut_gamescope_codex", action).then(
            handled => {
                if (!handled) send();
                else if (externalPreview?.manager === manager) requestExternalPreview();
            },
            () => send(),
        );
        return true;
    }

    function attach() {
        const root = attachCandidate = document.querySelector(previewBoard);
        const fiberKey = root && Object.keys(root).find(key => key.startsWith("__reactFiber$"));
        for (let fiber = root?.[fiberKey]; fiber; fiber = fiber.return) {
            const component = fiber.stateNode;
            const prototype = component && Object.getPrototypeOf(component);
            if (typeof prototype?.RenderStandardKeyboard !== "function" ||
                typeof prototype.TypeKeyInternal !== "function" || !component.state?.standardLayout) continue;
            const render = prototype.RenderStandardKeyboard;
            const type = prototype.TypeKeyInternal;
            const press = prototype.TypeKey;
            const updateTouch = prototype.ToggleStatesUpdate;
            const mount = prototype.componentDidMount;
            const update = prototype.componentDidUpdate;
            const unmount = prototype.componentWillUnmount;
            const renderLayer = function(layout) {
                const layer = state(this);
                layer.splitRows = null;
                let rendered = layout;
                try {
                    if (layout?.name === "qwerty") rendered = renderLayoutFor(this, layout, layer);
                    else layer.layoutCache = undefined;
                } catch {
                    layer.splitRows = null;
                }
                layer.rendered = rendered === layout ? null : layer.secondary ? "fn" : "typing";
                return render.call(this, rendered);
            };
            const pressLayer = function(target, ...args) {
                try {
                    queueKeyEffect(this, target);
                } catch {
                    // A visual effect must never interrupt Steam's input handler.
                }
                return press.call(this, target, ...args);
            };
            const typeLayer = function(options) {
                try {
                    watchManager(this);
                } catch {
                    return type.call(this, options);
                }
                if (!isQwerty(this)) {
                    resetTyping();
                    return type.call(this, options);
                }
                const key = options.strKey;
                const layer = state(this);
                if (key === "VKClose" || key === "VKDone") {
                    resetTyping();
                    stateFor.delete(this);
                    return type.call(this, options);
                }
                if (key === "Shift") {
                    resetTyping();
                    const now = performance.now();
                    const quickTap = typingSettings.shift_double_tap_lock && layer.lastShiftTap !== undefined &&
                        now - layer.lastShiftTap <= shiftDoubleTapMs;
                    layer.lastShiftTap = now;
                    // Keep the touch bit until Steam processes the release.
                    this.setState(({ toggleStates }) => {
                        const current = toggleStates.Shift;
                        const tap = current & shiftTapMask;
                        const next = tap === shiftOnce && quickTap ? shiftLocked : tap ? 0 : shiftOnce;
                        return { toggleStates: { ...toggleStates, Shift: (current & ~shiftTapMask) | next } };
                    });
                    return;
                }
                layer.lastShiftTap = undefined;
                if (key === symbolToggle && splitMode && typingSettings.split_available) {
                    resetTyping();
                    clearModifiers(this, layer);
                    layer.symbols = !layer.symbols;
                    this.forceUpdate();
                    return;
                }
                if (key === layerToggle || key === layerReturn) {
                    resetTyping();
                    layer.secondary = key === layerToggle;
                    if (!layer.secondary && splitMode && layer.symbols) clearModifiers(this, layer);
                    this.forceUpdate();
                    return;
                }
                if (key === ctrl || key === alt) {
                    resetTyping();
                    if (key === ctrl) layer.ctrl = !layer.ctrl;
                    else layer.alt = !layer.alt;
                    this.forceUpdate();
                    return;
                }
                if (Object.hasOwn(editorKeys, key)) {
                    resetTyping();
                    dispatchEditorShortcut(this, editorKeys[key]);
                    return;
                }
                const extra = Object.hasOwn(extendedKeys, key) ? extendedKeys[key] : null;
                if (options.strDeadKeyNext || key === "CapsLock" || key?.startsWith("SwitchKeys_") || key?.startsWith("IME_")) {
                    resetTyping();
                }
                if (!extra && !layer.ctrl && !layer.alt) return type.call(this, options);
                resetTyping();
                const code = extra ? extra[1] : typeof key === "string" && keyCode(key);
                if (!code) return type.call(this, options);

                const shift = options.strShifted === "1" || (extra && this.state.toggleStates.Shift);
                const modifiers = [layer.ctrl && ctrlCode, layer.alt && altCode, shift && shiftCode].filter(Boolean);
                if (layer.ctrl && !layer.alt) {
                    const lower = key.toLowerCase();
                    const command = shift ? (lower === "z" ? "redo" : null) : lower;
                    if (command && dispatchEditorShortcut(this, command)) return;
                }
                if (!sendChord(sharedWindow().SteamClient?.Input, code, modifiers) && !extra) {
                    return type.call(this, options);
                }
            };

            const updateTouchLayer = function(current, touches, wasMultitouch) {
                const next = updateTouch.call(this, current, touches, wasMultitouch);
                if (isQwerty(this) && (current.Shift & shiftTouch) && !touches?.Shift) {
                    // TypeKey already handled the tap. Touch release only clears the momentary press.
                    next.Shift = current.Shift & ~shiftTouch;
                }
                return next;
            };
            const refreshLayer = component => {
                const layer = stateFor.get(component);
                const keyboard = component.m_keyboardDiv;
                const preview = keyboard?.matches(previewBoard);
                const qwerty = preview && keyboard.classList.contains("Layout_qwerty");
                if (preview) trackKeyFocus(keyboard);
                if (qwerty) {
                    keyboardComponent = component;
                    refreshKeyboardGraphics(keyboard, layer);
                } else if (keyboardComponent === component) {
                    keyboardComponent = undefined;
                }
                if (preview) {
                    watchManager(component);
                    showControls(keyboard);
                }
                trackSpaceBands(qwerty ? keyboard : undefined, layer);
                if (keyboard && layer && (layer.ctrl || layer.alt || layer.marked)) {
                    keyboard.querySelector(`[data-key="${ctrl}"][data-key-row]`)?.toggleAttribute(heldAttribute, layer.ctrl);
                    keyboard.querySelector(`[data-key="${alt}"][data-key-row]`)?.toggleAttribute(heldAttribute, layer.alt);
                    layer.marked = layer.ctrl || layer.alt;
                }
            };
            let refreshFrame = 0;
            let refreshComponent;
            const cancelRefresh = () => {
                cancelAnimationFrame(refreshFrame);
                refreshFrame = 0;
                refreshComponent = undefined;
            };
            const controlsReady = (component, keyboard, layer) => {
                if (keyboardComponent !== component || focusKeyboard !== keyboard ||
                    layer.ctrl || layer.alt || layer.marked) return false;
                if (managerPatch?.component !== component ||
                    managerPatch.manager !== component.props.VirtualKeyboardManager) return false;
                if (typingPreview && !previewDismissed && !typingTarget && !externalPreview) return false;
                if (!typingPreview && !typingSettings.split_available) return true;
                return toolbarRoot === keyboard && toolbarRow?.parentElement === keyboard.parentElement;
            };
            const queueLayerRefresh = component => {
                // Commit the grid before Steam's first paint, even when React renders inside a frame.
                // Keep measurements, editor reads and the toolbar out of the commit.
                const keyboard = component.m_keyboardDiv;
                const layer = stateFor.get(component);
                try {
                    const unchanged = refreshKeyboardGraphics(keyboard, layer);
                    if (unchanged && controlsReady(component, keyboard, layer)) return;
                } catch {
                    // Retry in the scheduled refresh if Steam is still building the keyboard.
                }
                refreshComponent = component;
                if (refreshFrame) return;
                refreshFrame = requestAnimationFrame(() => {
                    const current = refreshComponent;
                    refreshFrame = 0;
                    refreshComponent = undefined;
                    if (!current?.m_keyboardDiv?.isConnected) return;
                    try {
                        refreshLayer(current);
                    } catch {
                        // Optional styling and preview controls stay off Steam's render path.
                    }
                });
            };
            const mountLayer = function(...args) {
                const result = mount?.apply(this, args);
                queueLayerRefresh(this);
                return result;
            };
            const updateLayer = function(...args) {
                const result = update?.apply(this, args);
                queueLayerRefresh(this);
                return result;
            };
            const unmountLayer = function(...args) {
                const keyboard = this.m_keyboardDiv;
                const result = unmount?.apply(this, args);
                if (refreshComponent === this) cancelRefresh();
                try {
                    keyboard?.removeAttribute(layoutAttribute);
                    if (bandKeyboard === keyboard) trackSpaceBands(undefined);
                    if (keyboardComponent === this) keyboardComponent = undefined;
                    if (focusKeyboard === keyboard) trackKeyFocus(undefined);
                    clearKeyEffects();
                    removeControls();
                    stateFor.delete(this);
                    if (managerPatch?.component === this) unwatchManager();
                    resetPreview();
                } catch {
                    // Steam has already released the native keyboard.
                }
                return result;
            };
            prototype.RenderStandardKeyboard = renderLayer;
            prototype.TypeKeyInternal = typeLayer;
            if (typeof press === "function") prototype.TypeKey = pressLayer;
            if (typeof updateTouch === "function") prototype.ToggleStatesUpdate = updateTouchLayer;
            prototype.componentDidMount = mountLayer;
            prototype.componentDidUpdate = updateLayer;
            prototype.componentWillUnmount = unmountLayer;
            patch = { prototype, render, type, press, updateTouch, mount, update, unmount,
                renderLayer, typeLayer, pressLayer, updateTouchLayer, mountLayer, updateLayer, unmountLayer, cancelRefresh };
            observer.disconnect();
            attachCandidate = undefined;
            queueLayerRefresh(component);
            component.forceUpdate();
            return;
        }
    }

    // Keep Steam's focus and press styling local to the changed keys.
    const focusAttribute = "data-mk-key-focus";
    const capTouchedAttribute = "data-mk-cap-touched";
    const capPressedAttribute = "data-mk-cap-pressed";
    const capToggledAttribute = "data-mk-cap-toggled";
    const legendAttributes = ["data-mk-key-glyph", "data-mk-legend-art", "data-mk-direct-svg",
        "data-mk-cap-svg", "data-mk-dual-legend", "data-mk-shift-legend"];
    const trackedKeyAttributes = [capTouchedAttribute, capPressedAttribute, capToggledAttribute, ...legendAttributes];
    let focusKeyboard;
    let keyboardTouchListeners;
    const focusObserver = new MutationObserver(records => {
        const keyboard = focusKeyboard;
        if (!keyboard) return;
        let moved = false;
        let replacedCaps = false;
        let changedLegends;
        for (const record of records) {
            const target = record.target;
            if (record.type === "attributes") {
                if (target.matches?.(keyCapSelector)) {
                    updateCapStyle(target.parentElement, target);
                    continue;
                }
                if (target.parentElement?.matches(keyCapSelector)) (changedLegends ??= new Set()).add(target.parentElement);
                else if (record.attributeName === "src") {
                    const cap = target.closest?.(keyCapSelector);
                    if (cap) (changedLegends ??= new Set()).add(cap);
                }
                if (target.matches?.(keyHitSelector)) {
                    const heldFocus = /(?:^|\s)gpfocus(?:\s|$)/.test(record.oldValue ?? "");
                    moved ||= heldFocus !== target.classList.contains("gpfocus");
                }
            } else if (target.matches?.(keyHitSelector)) {
                // The press overlays are siblings of the cap. Only swapping the cap invalidates keyboard graphics.
                const isCap = node => node.matches?.(keyCapSelector);
                if (!Array.prototype.some.call(record.addedNodes, isCap) &&
                    !Array.prototype.some.call(record.removedNodes, isCap)) continue;
                const cap = target.querySelector(effectCapSelector);
                updateCapStyle(target, cap);
                if (cap) {
                    (changedLegends ??= new Set()).add(cap);
                    replacedCaps = true;
                }
            } else {
                const cap = target.closest?.(keyCapSelector);
                if (cap) {
                    (changedLegends ??= new Set()).add(cap);
                } else {
                    for (const node of record.addedNodes) {
                        for (const added of node.querySelectorAll?.(keyCapSelector) ?? []) {
                            updateCapStyle(added.parentElement, added);
                            (changedLegends ??= new Set()).add(added);
                            replacedCaps = true;
                        }
                    }
                }
            }
        }
        if (changedLegends) {
            for (const cap of changedLegends) if (keyboard.contains(cap)) updateLegendStyle(cap);
        }
        if (replacedCaps && keyboardComponent?.m_keyboardDiv === keyboard) {
            const layer = stateFor.get(keyboardComponent);
            if (layer) layer.graphicsKeyboard = undefined;
            refreshKeyboardGraphics(keyboard, layer);
        }
        if (moved) keyboard.toggleAttribute(focusAttribute, !!keyboard.querySelector("[data-key-row].gpfocus"));
        if (moved && !toolbarRow?.isConnected) showControls(keyboard);
    });

    function updateCapStyle(hit, cap) {
        if (!hit?.matches(keyHitSelector)) return;
        const touched = cap?.classList.contains(capTouchClass);
        const toggled = cap?.classList.contains(capToggleClass) || cap?.classList.contains(capOneShotClass);
        hit.toggleAttribute(capTouchedAttribute, !!touched);
        hit.toggleAttribute(capToggledAttribute, !!toggled);
        hit.toggleAttribute(capPressedAttribute, !!(toggled || touched));
    }

    function updateLegendStyle(cap) {
        const [glyph, art, svg, capSvg, dual, shifted] = legendAttributes;
        let hasSvg = false;
        let hasDual = false;
        let hasShifted = false;
        for (const legend of cap.children) {
            const active = legend.classList.contains(shiftActiveClass);
            const isShifted = active || legend.classList.contains(shiftedLegend);
            hasShifted ||= active;
            const images = [];
            let directSvg = false;
            let directImage = false;
            for (const child of legend.children) {
                if (child.localName === "svg") directSvg = true;
                if (child.localName !== "img") continue;
                directImage = true;
                const src = child.getAttribute("src");
                if (src !== null) images.push(src.slice(src.lastIndexOf("/") + 1));
            }
            const names = images.join(" ");
            if (names && legend.getAttribute(glyph) !== names) legend.setAttribute(glyph, names);
            if (!names) legend.removeAttribute(glyph);
            if (legend.localName !== "span") continue;
            legend.toggleAttribute(svg, directSvg);
            legend.toggleAttribute(art, directSvg || directImage || !!legend.querySelector("svg, img"));
            hasSvg ||= directSvg;
            hasDual ||= !legend.classList.contains(altGrLegend) && (isShifted || legend.classList.contains(inactiveLegend));
        }
        cap.toggleAttribute(capSvg, hasSvg);
        cap.toggleAttribute(dual, hasDual);
        cap.toggleAttribute(shifted, hasShifted);
    }

    function trackKeyFocus(keyboard) {
        if (focusKeyboard === keyboard) return;
        focusObserver.disconnect();
        keyboardTouchListeners?.abort();
        keyboardTouchListeners = undefined;
        lastKeyboardTouch = -Infinity;
        focusKeyboard?.removeAttribute(focusAttribute);
        focusKeyboard?.querySelectorAll(trackedKeyAttributes.map(attribute => `[${attribute}]`).join(",")).forEach(node => {
            for (const attribute of trackedKeyAttributes) node.removeAttribute(attribute);
        });
        focusKeyboard = keyboard;
        if (keyboard) {
            useKeyClasses(keyboard);
            keyboard.toggleAttribute(focusAttribute, !!keyboard.querySelector("[data-key-row].gpfocus"));
            for (const cap of keyboard.querySelectorAll(`${hitSelector} > ${keyCapSelector}`)) {
                updateCapStyle(cap.parentElement, cap);
                updateLegendStyle(cap);
            }
            focusObserver.observe(keyboard, { childList: true, attributes: true, attributeOldValue: true,
                attributeFilter: ["class", "src"], subtree: true });
            if (typingPreview) {
                keyboardTouchListeners = new AbortController();
                const options = { capture: true, passive: true, signal: keyboardTouchListeners.signal };
                for (const type of ["pointerdown", "pointerup", "touchstart", "touchend"]) {
                    keyboard.addEventListener(type, noteKeyboardTouch, options);
                }
            }
        }
        trackSpaceGestures();
    }

    let attachFrame = 0;
    let attachCandidate;
    const observer = new MutationObserver(records => {
        if (attachFrame) return;
        const lostCandidate = attachCandidate && !attachCandidate.isConnected;
        const keyboardChanged = records.some(({ target, addedNodes }) =>
            attachCandidate?.contains(target) ||
            Array.prototype.some.call(addedNodes, node => node.matches?.(previewBoard) ||
                node.querySelector?.(previewBoard)));
        if (!lostCandidate && !keyboardChanged) return;
        // Mutation delivery follows Steam's commit. Waiting for the next frame here can
        // expose the original rows before the custom layout gets its first render.
        attach();
        if (!patch && attachCandidate) attachFrame = requestAnimationFrame(() => {
            attachFrame = 0;
            attach();
        });
    });
    globalThis[hook] = {
        mode,
        revision,
        typingSettings,
        setTypingSettings,
        refreshSpaceBands,
        restore() {
            observer.disconnect();
            cancelAnimationFrame(attachFrame);
            patch?.cancelRefresh();
            trackKeyFocus(undefined);
            layoutListeners.abort();
            clearSpaceGesture();
            clearKeyEffects();
            trackSpaceBands(undefined);
            document.querySelectorAll(`[${layoutAttribute}]`).forEach(node => node.removeAttribute(layoutAttribute));
            removePreview();
            removeControls();
            splitStyle.remove();
            document.querySelectorAll(`[${hideIcon}], [${splitIcon}]`).forEach(icon => icon.remove());
            applySplitGeometry(document.querySelector(board), null);
            unwatchManager();
            if (patch) {
                const { prototype, render, type, press, updateTouch, mount, update, unmount,
                    renderLayer, typeLayer, pressLayer, updateTouchLayer, mountLayer, updateLayer, unmountLayer } = patch;
                if (prototype.RenderStandardKeyboard === renderLayer) prototype.RenderStandardKeyboard = render;
                if (prototype.TypeKeyInternal === typeLayer) prototype.TypeKeyInternal = type;
                if (prototype.TypeKey === pressLayer) prototype.TypeKey = press;
                if (prototype.ToggleStatesUpdate === updateTouchLayer) prototype.ToggleStatesUpdate = updateTouch;
                if (prototype.componentDidMount === mountLayer) {
                    if (mount) prototype.componentDidMount = mount;
                    else delete prototype.componentDidMount;
                }
                if (prototype.componentDidUpdate === updateLayer) {
                    if (update) prototype.componentDidUpdate = update;
                    else delete prototype.componentDidUpdate;
                }
                if (prototype.componentWillUnmount === unmountLayer) {
                    if (unmount) prototype.componentWillUnmount = unmount;
                    else delete prototype.componentWillUnmount;
                }
                const root = document.querySelector(board);
                root?.querySelectorAll(`[${heldAttribute}]`).forEach(hit => hit.removeAttribute(heldAttribute));
                const fiberKey = root && Object.keys(root).find(key => key.startsWith("__reactFiber$"));
                for (let fiber = root?.[fiberKey]; fiber; fiber = fiber.return) {
                    if (fiber.stateNode && Object.getPrototypeOf(fiber.stateNode) === prototype) {
                        fiber.stateNode.forceUpdate();
                        break;
                    }
                }
            }
            delete globalThis[hook];
        },
    };
    observer.observe(document.documentElement, { childList: true, subtree: true });
    reduceMotion.addEventListener("change", clearKeyEffects, { signal: layoutListeners.signal });
    window.addEventListener("blur", () => {
        if (externalPreviewApp(managerPatch?.manager)) refreshInputTarget();
        else resetInputTarget();
    }, { signal: layoutListeners.signal });
    window.addEventListener("focus", queuePreviewUpdate, { signal: layoutListeners.signal });
    document.addEventListener("focusout", event => {
        if (!toolbarRoot?.contains(event.target) && !toolbarRow?.contains(event.target)) refreshInputTarget();
    }, { capture: true, signal: layoutListeners.signal });
    document.addEventListener("pointerdown", resetOnOutsidePointer, { capture: true, signal: layoutListeners.signal });
    attach();
})
