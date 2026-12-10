expectedURL => {
    if (window.top !== window || location.href !== expectedURL ||
        document.visibilityState !== "visible" || !document.hasFocus()) return null;

    const field = document.activeElement;
    const allowedType = ["text", "search", "email", "url", "tel"];
    if (!(field instanceof HTMLTextAreaElement) &&
        !(field instanceof HTMLInputElement && allowedType.includes(field.type))) return null;
    if (["none", "numeric", "decimal"].includes(field.inputMode)) return null;
    if (!field.isConnected || field.readOnly || field.matches(":disabled, [aria-readonly=true], [aria-disabled=true]") ||
        field.closest('[hidden], [inert], [aria-hidden="true"]') ||
        field.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) === false) return null;
    const box = field.getBoundingClientRect();
    const style = getComputedStyle(field);
    if (!box.width || !box.height || box.right <= 0 || box.bottom <= 0 ||
        box.left >= innerWidth || box.top >= innerHeight || style.visibility !== "visible" ||
        (style.webkitTextSecurity && style.webkitTextSecurity !== "none")) return null;

    const privateAutocomplete = /(?:^|\s)(?:current-password|new-password|one-time-code|cc-[\w-]+|transaction-(?:amount|currency)|webauthn)(?=\s|$)/i;
    const privateHint = /passw(?:or)?d|passwd|pass[\s_-]*code|one[\s_-]*time|verification[\s_-]*code|security[\s_-]*code|credit[\s_-]*card|card[\s_-]*number|access[\s_-]*token|api[\s_-]*key|(?:^|[^a-z])(?:otp|pin|cvv|cvc|csc)(?:[^a-z]|$)/i;
    const attributes = ["name", "id", "aria-label", "placeholder", "title"];
    for (const name of attributes) {
        if (privateHint.test((field.getAttribute(name) || "").slice(0, 256))) return null;
    }
    if (privateAutocomplete.test(field.autocomplete || "")) return null;
    for (const label of Array.from(field.labels || []).slice(0, 8)) {
        if (privateHint.test(label.textContent.slice(0, 256))) return null;
    }
    for (const id of (field.getAttribute("aria-labelledby") || "").slice(0, 256).split(/\s+/).slice(0, 8)) {
        const label = document.getElementById(id);
        if (label && privateHint.test(label.textContent.slice(0, 256))) return null;
    }
    if (field.form?.querySelector('input[type="password"], input[autocomplete~="one-time-code"], input[autocomplete*="cc-"]')) return null;

    const text = field.value;
    const low = field.selectionStart ?? text.length;
    const high = field.selectionEnd ?? low;
    const backward = field.selectionDirection === "backward";
    const anchor = backward ? high : low;
    const caret = backward ? low : high;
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
