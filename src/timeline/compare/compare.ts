import DOMPurify from "dompurify";
import timelinePostMessage from "../timelinePostMessage/timelinePostMessage";
import { timelinePostMessageEvents } from "../timelinePostMessage/timelinePostMessage.constant";
import { compareGlobalStyles } from "./compare.style";
import { isValidCslp } from "../../cslp/cslpdata";

const voidElements = new Set([
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "keygen",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
    "video"
]);

const LEAF_CSLP_SELECTOR = "[data-cslp]:not(:has([data-cslp]))";
const DIFF_WRAPPER = "cs-compare";

const SANITIZE_CONFIG = {
    ADD_TAGS: [DIFF_WRAPPER],
    FORBID_TAGS: ["template"],
    CUSTOM_ELEMENT_HANDLING: {
        tagNameCheck: /^[a-z][a-z0-9]*-[a-z0-9-]*$/,
        attributeNameCheck: (name: string) =>
            /^[a-z][a-z0-9-]*$/.test(name) && !name.startsWith("on"),
        allowCustomizedBuiltInElements: false,
    },
};

const originalHtml = new WeakMap<Element, string>();

let isWebCompareRegistered = false;

function registerCompareElement() {
    class Compare extends HTMLSpanElement {
        constructor() {
            super();
        }
    }

    if (!customElements.get(DIFF_WRAPPER)) {
        customElements.define(DIFF_WRAPPER, Compare, {
            extends: "span",
        });
    }
}



export function handleWebCompare() {
    // Check if window and document are available
    if (typeof window === "undefined" || typeof document === "undefined") {
        // Server-side, don't execute client-specific logic
        return;
    }
    if (isWebCompareRegistered) {
        return;
    }
    isWebCompareRegistered = true;
    compareGlobalStyles();
    registerCompareElement();

    timelinePostMessage?.on(
        timelinePostMessageEvents.SEND_CURRENT_BASE_ROUTE,
        async () => {
            return { url: window.location.href.split("?")[0] };
        }
    );

    timelinePostMessage?.on(
        timelinePostMessageEvents.SEND_CSLP_DATA,
        async () => {
            const elements = Array.from(
                document.querySelectorAll(LEAF_CSLP_SELECTOR)
            );
            const map: Record<string, string> = {};
            for (const element of elements) {
                const cslp = element.getAttribute("data-cslp");
                if (!isValidCslp(cslp)) continue;
                if (
                    element.hasAttributes() &&
                    voidElements.has(element.tagName.toLowerCase())
                ) {
                    let attributes = "";
                    for (const attr of element.attributes) {
                        attributes += `${attr.name} -> ${attr.value}\n`;
                    }
                    map[cslp] = attributes;
                } else {
                    map[cslp] = element.innerHTML;
                }
            }
            return map;
        }
    );
    const mergeColors = (className = ".cs-compare--added") => {
        const elements = Array.from(document.querySelectorAll(className));
        for (let i = 1; i < elements.length; i++) {
            const prev = elements[i - 1];
            const next = elements[i];
            if (prev.nextElementSibling === next)
                prev.appendChild(prev.nextSibling!);
        }
    };

    timelinePostMessage?.on<{
        diff: Record<string, string>;
        type: "base" | "compare";
    }>(timelinePostMessageEvents.DIFF_VALUE, async (event) => {
        const { diff, type } = event.data;
        const operation = type === "base" ? "removed" : "added";
        const elements = Array.from(
            document.querySelectorAll(LEAF_CSLP_SELECTOR)
        );
        for (const element of elements) {
            const path = element.getAttribute("data-cslp");
            if (!isValidCslp(path) || !diff[path]) continue;

            if (voidElements.has(element.tagName.toLowerCase())) {
                element.classList.add(`cs-compare__void--${operation}`);
            } else {
                if (!originalHtml.has(element)) {
                    originalHtml.set(element, element.innerHTML);
                }
                element.innerHTML = DOMPurify.sanitize(
                    diff[path],
                    SANITIZE_CONFIG
                );
            }
        };

        mergeColors(`.cs-compare--${operation}`);
    });


    timelinePostMessage?.on(timelinePostMessageEvents.REMOVE_DIFF, async () => {
        for (const element of document.querySelectorAll("[data-cslp]")) {
            const html = originalHtml.get(element);
            if (html === undefined) continue;
            element.innerHTML = html;
            originalHtml.delete(element);
        }
        const elements = Array.from(document.querySelectorAll("cs-compare"));
        for (const element of elements) {
            const parent = element.parentElement!;
            while (element.firstChild) {
                parent.insertBefore(element.firstChild, element);
            }
            parent.removeChild(element);
        }
        // remove classes cs-compare__void--added and cs-compare__void--removed
        const voidElements = Array.from(
            document.querySelectorAll(
                ".cs-compare__void--added, .cs-compare__void--removed"
            )
        );
        for (const element of voidElements) {
            element.classList.remove("cs-compare__void--added");
            element.classList.remove("cs-compare__void--removed");
        }
    });
}
