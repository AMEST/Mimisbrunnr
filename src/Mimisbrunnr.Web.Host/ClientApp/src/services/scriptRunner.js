import { getPluginApi } from "@/services/pluginApi";

// Classic JavaScript MIME types defined by HTML, including aliases used by older plugins.
const classicScriptTypes = new Set([
    "application/ecmascript",
    "application/javascript",
    "application/x-ecmascript",
    "application/x-javascript",
    "text/ecmascript",
    "text/javascript",
    "text/javascript1.0",
    "text/javascript1.1",
    "text/javascript1.2",
    "text/javascript1.3",
    "text/javascript1.4",
    "text/javascript1.5",
    "text/jscript",
    "text/livescript",
    "text/x-ecmascript",
    "text/x-javascript"
]);

function isInlineClassicScript(element) {
    if (element.tagName !== "SCRIPT" || element.hasAttribute("src")) return false;

    const type = element.getAttribute("type");
    const language = element.getAttribute("language");
    const scriptType = type ?? (language ? `text/${language}` : "");
    return scriptType === "" || classicScriptTypes.has(scriptType.trim().toLowerCase());
}

export function runCode(code, api = null) {
    if (!code) return null;
    try {
        return new Function("MimisbrunnrPluginApi", code)(api || getPluginApi());
    } catch (error) {
        console.error("Error executing macro script:", error);
        return null;
    }
}

export function runScriptElements(container, api = null) {
    if (!container) return [];
    return Array.from(container.children)
        .filter(isInlineClassicScript)
        .map(script => runCode(script.textContent, api));
}
