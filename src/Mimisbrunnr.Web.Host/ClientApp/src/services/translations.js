import messages from "@/assets/lang.json";

const supportedLocales = Object.keys(messages);
const defaultLocale = supportedLocales.includes("en") ? "en" : (supportedLocales[0] || "en");

export function normalizeLocale(locale) {
    if (!locale || typeof locale !== "string") return defaultLocale;
    const normalized = locale.toLowerCase();
    if (messages[normalized]) return normalized;
    const base = normalized.split("-")[0];
    return messages[base] ? base : defaultLocale;
}

export function getLocale() {
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            const stored = window.localStorage["lang"]
                || (typeof window.localStorage.getItem === "function" ? window.localStorage.getItem("lang") : null);
            if (stored) return normalizeLocale(stored);
        }
    } catch (error) {
        // Storage may be unavailable in restricted browser contexts.
    }
    return defaultLocale;
}

export function setLocale(locale) {
    const normalized = normalizeLocale(locale);
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage["lang"] = normalized;
        }
    } catch (error) {
        // Ignore storage write errors.
    }
    return normalized;
}

function lookup(source, key) {
    if (!source || !key) return undefined;
    if (Object.prototype.hasOwnProperty.call(source, key)) return source[key];
    return key.split(".").reduce((value, part) => {
        if (value == null || !Object.prototype.hasOwnProperty.call(value, part)) return undefined;
        return value[part];
    }, source);
}

export function translate(key, params = {}, locale = getLocale()) {
    const normalized = normalizeLocale(locale);
    let template = lookup(messages[normalized], key);
    if (template === undefined) template = lookup(messages[defaultLocale], key);
    if (template === undefined || typeof template !== "string") return key;
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name) => (
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
    ));
}
