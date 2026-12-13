expectedURL => {
    if (window.top !== window || location.href !== expectedURL ||
        document.visibilityState !== "visible" || !document.hasFocus()) return null;

    const privateAutocomplete = /(?:^|\s)(?:current-password|new-password|one-time-code|cc-[\w-]+|transaction-(?:amount|currency)|webauthn)(?=\s|$)/i;
    const privateHint = /pass[\s_-]*(?:w(?:or)?d|code|phrase)|one[\s_-]*time|(?:verification|security|auth)[\s_-]*code|credit[\s_-]*card|card[\s_-]*(?:number|holder|expiry|expiration|code)|access[\s_-]*token|api[\s_-]*key|(?:^|[^a-z])(?:otp|pin|cvv|cvc|csc|iban)(?:[^a-z]|$)|mật khẩu|mã xác (?:minh|thực)|contraseña|mot de passe|kennwort/i;
    const sensitive = value => !!value && privateHint.test(value.slice(0, 256)
        .replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2"));
    const blocked = element => {
        if (!element.isConnected || element.readOnly || ["none", "numeric", "decimal"].includes(element.inputMode) ||
            element.closest(':disabled, [hidden], [inert], [aria-hidden="true" i], [aria-readonly="true" i], [aria-disabled="true" i]') ||
            privateAutocomplete.test(element.getAttribute("autocomplete") || "")) return true;
        for (const name of ["name", "id", "aria-label", "placeholder", "title"]) {
            if (sensitive(element.getAttribute(name))) return true;
        }
        const labels = element.labels;
        for (let i = 0; i < 8 && labels?.[i]; i++) {
            if (sensitive(labels[i].textContent)) return true;
        }
        const labelledBy = element.getAttribute("aria-labelledby");
        if (labelledBy) {
            const root = element.getRootNode();
            for (const id of labelledBy.slice(0, 256).split(/\s+/, 8)) {
                const label = root.getElementById(id);
                if (label && label !== element && sensitive(label.textContent)) return true;
            }
        }
        const form = element.form || element.closest("form");
        return !!form?.querySelector('input[type="password" i], input[autocomplete~="one-time-code" i], input[autocomplete*="cc-" i]');
    };

    // Follow only the focused chain in an open web component. Check each host too.
    let field = document.activeElement;
    for (let depth = 0; field?.shadowRoot?.activeElement; depth++) {
        if (depth >= 8 || sensitive(field.localName) || blocked(field)) return null;
        field = field.shadowRoot.activeElement;
    }
    const native = field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement &&
        ["text", "search", "email", "url", "tel"].includes(field.type));
    if (!native && !(field?.isContentEditable && field.hasAttribute("contenteditable"))) return null;
    if (blocked(field) ||
        field.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) === false) return null;
    const box = field.getBoundingClientRect();
    const style = getComputedStyle(field);
    if (!box.width || !box.height || box.right <= 0 || box.bottom <= 0 ||
        box.left >= innerWidth || box.top >= innerHeight || style.visibility !== "visible" ||
        (style.webkitTextSecurity && style.webkitTextSecurity !== "none")) return null;

    let text, anchor, caret;
    if (native) {
        text = field.value;
        const low = field.selectionStart ?? text.length;
        const high = field.selectionEnd ?? low;
        const backward = field.selectionDirection === "backward";
        anchor = backward ? high : low;
        caret = backward ? low : high;
    } else {
        // Never traverse a rich editor's hidden nodes or preview a selection outside it.
        const child = field.firstChild;
        if (child?.nodeType !== Node.TEXT_NODE || field.lastChild !== child) return null;
        const selection = document.getSelection();
        if (selection?.anchorNode !== child || selection.focusNode !== child) return null;
        text = child.data;
        anchor = selection.anchorOffset;
        caret = selection.focusOffset;
    }
    let start = Math.max(0, Math.min(caret - 200, text.length - 400));
    let end = Math.min(text.length, start + 400);
    const lowSurrogate = index => {
        const point = text.charCodeAt(index);
        return point >= 0xdc00 && point <= 0xdfff;
    };
    if (lowSurrogate(start)) start++;
    if (lowSurrogate(end)) end--;
    const rebase = position => Math.max(0, Math.min(end, position) - start);
    return { text: text.slice(start, end), anchor: rebase(anchor), caret: rebase(caret) };
}
