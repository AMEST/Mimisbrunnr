import { showToast } from "@/services/Utils";
import { getLocale, translate } from "@/services/translations";

let activeApi = null;
const previousActiveApis = new WeakMap();
const renderApis = new WeakMap();
const eventEntries = new WeakMap();
const eventApiStack = [];
let eventRoutingInstalled = false;

const routedEvents = [
    // Mouse
    "click", "dblclick", "auxclick", "contextmenu", "mousedown", "mouseup", "mousemove",
    "mouseover", "mouseout", "mouseenter", "mouseleave", "wheel",
    // Pointer
    "pointerdown", "pointerup", "pointermove", "pointerover", "pointerout",
    "pointerenter", "pointerleave", "pointercancel", "gotpointercapture", "lostpointercapture",
    // Touch
    "touchstart", "touchend", "touchmove", "touchcancel",
    // Keyboard
    "keydown", "keyup", "keypress",
    // Form and input
    "input", "beforeinput", "change", "submit", "reset", "invalid", "select",
    // Focus
    "focus", "blur", "focusin", "focusout",
    // Clipboard
    "copy", "cut", "paste",
    // Drag and drop
    "drag", "dragstart", "dragend", "dragenter", "dragleave", "dragover", "drop",
    // Composition
    "compositionstart", "compositionupdate", "compositionend",
    // Media
    "play", "pause", "ended", "timeupdate", "volumechange", "loadedmetadata",
    "loadeddata", "canplay", "canplaythrough", "seeking", "seeked", "waiting",
    "progress", "loadstart", "durationchange", "ratechange",
    // Animation and transition
    "animationstart", "animationend", "animationiteration", "animationcancel",
    "transitionrun", "transitionstart", "transitionend", "transitioncancel",
    // Resource and lifecycle
    "load", "error", "abort", "unload",
    // View and misc
    "scroll", "scrollend", "resize", "toggle", "beforetoggle", "cancel", "close"
];

function normalizeUrl(url) {
    if (typeof url !== "string") return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (!/^(https?:\/\/|\/)/i.test(trimmed)) return null;
    return trimmed;
}

export function createPluginApi(contextResolver = null) {
    const subscribers = new Set();
    const getContextObject = () => (typeof contextResolver === "function" ? contextResolver() : contextResolver);
    const getParams = () => {
        const context = getContextObject();
        return context && context.getParams ? { ...context.getParams() } : {};
    };
    const getContext = () => {
        const context = getContextObject();
        return context ? {
            pageId: context.pageId,
            macroId: context.macroId,
            macroIdentifier: context.macroIdentifier,
            mode: context.mode || "render"
        } : null;
    };

    return {
        helpers: {},
        getParams,
        getParam: (name) => getParams()[name],
        setParam: (name, value) => {
            const context = getContextObject();
            if (!context || !context.setParam || !name) return false;
            const params = getParams();
            if (Object.prototype.hasOwnProperty.call(params, name) && params[name] === value) return true;
            context.setParam(name, value);
            for (const handler of subscribers) {
                try {
                    handler();
                } catch (error) {
                    console.error("Plugin API params listener failed:", error);
                }
            }
            return true;
        },
        save: () => {
            const context = getContextObject();
            return context && context.save ? context.save() : Promise.resolve(false);
        },
        showToast: (message, title = "", variant = "info") => showToast(message, title, variant),
        openAttachmentPicker: async (callback) => {
            const context = getContextObject();
            const attachment = context && context.openAttachmentPicker
                ? await context.openAttachmentPicker()
                : null;
            if (typeof callback === "function") callback(attachment);
            return attachment;
        },
        openEditor: (options = {}) => {
            const context = getContextObject();
            if (context && context.openEditor) return context.openEditor(options);
            const url = normalizeUrl(typeof options === "string" ? options : options.url);
            if (!url) return Promise.resolve(false);
            const target = typeof options === "string" ? "_blank" : (options.target || "_blank");
            window.open(url, target, "noopener");
            return Promise.resolve(true);
        },
        t: (key, params) => translate(key, params),
        getLocale: () => getLocale(),
        getContext,
        onParamsChanged: (handler) => {
            if (typeof handler !== "function" || !getContextObject()) return () => {};
            subscribers.add(handler);
            return () => subscribers.delete(handler);
        }
    };
}

const inactiveApi = createPluginApi();

function currentEventApi() {
    return eventApiStack.length > 0 ? eventApiStack[eventApiStack.length - 1].api : null;
}

function findRenderApi(target) {
    let node = target;
    const root = typeof document !== "undefined" ? document : null;
    const rootWindow = typeof window !== "undefined" ? window : null;
    while (node && node !== root && node !== rootWindow) {
        if (renderApis.has(node)) return renderApis.get(node);
        node = node.parentElement || node.parentNode || null;
    }
    return null;
}

function releaseEventEntry(entry) {
    if (!entry) return;
    if (entry.timeoutId) {
        clearTimeout(entry.timeoutId);
        entry.timeoutId = null;
    }
    const index = eventApiStack.lastIndexOf(entry);
    if (index >= 0) eventApiStack.splice(index, 1);
    eventEntries.delete(entry.event);
}

function captureRenderEvent(event) {
    const api = findRenderApi(event && event.target);
    if (!api || !event) return;
    const entry = { api, event, timeoutId: null };
    eventApiStack.push(entry);
    eventEntries.set(event, entry);
    entry.timeoutId = setTimeout(() => releaseEventEntry(entry), 0);
}

function bubbleRenderEvent(event) {
    if (!event) return;
    const entry = eventEntries.get(event);
    if (entry) releaseEventEntry(entry);
}

function installRenderEventRouting() {
    if (eventRoutingInstalled) return;
    if (typeof document === "undefined" || !document || typeof document.addEventListener !== "function") return;
    eventRoutingInstalled = true;
    for (const type of routedEvents) {
        document.addEventListener(type, captureRenderEvent, true);
        document.addEventListener(type, bubbleRenderEvent, false);
    }
}

export function registerRenderPluginApi(container, api) {
    if (!container || !api) return api;
    installRenderEventRouting();
    renderApis.set(container, api);
    return api;
}

export function unregisterRenderPluginApi(container) {
    if (container) renderApis.delete(container);
}

export function getPluginApi() {
    return activeApi || currentEventApi() || inactiveApi;
}

export function installPluginApi() {
    installRenderEventRouting();
    if (typeof window === "undefined" || !window) return;
    if (window.MimisbrunnrPluginApi) return;
    Object.defineProperty(window, "MimisbrunnrPluginApi", {
        configurable: true,
        get: getPluginApi
    });
}

export function withPluginApi(api, callback) {
    const previous = activeApi;
    activeApi = api || null;
    try {
        return callback();
    } finally {
        activeApi = previous;
    }
}

export function setPluginApiContext(context) {
    const api = createPluginApi(() => activeApi === api ? context : null);
    previousActiveApis.set(api, activeApi);
    activeApi = api;
    return api;
}

export function clearPluginApiContext(api) {
    if (activeApi !== api) return;
    activeApi = api ? (previousActiveApis.get(api) ?? null) : null;
    if (api) previousActiveApis.delete(api);
}
