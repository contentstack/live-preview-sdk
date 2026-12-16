import { VisualBuilder } from "..";
import livePreviewPostMessage from "../../livePreview/eventManager/livePreviewEventManager";
import { LIVE_PREVIEW_POST_MESSAGE_EVENTS } from "../../livePreview/eventManager/livePreviewEventManager.constant";
import { DATA_CSLP_ATTR_SELECTOR } from "../utils/constants";
import { visualBuilderStyles } from "../visualBuilder.style";
import { isValidCslp } from "../../cslp/cslpdata";
import { setHighlightVariantFields } from "./useVariantsPostMessageEvent";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";
import { ignoreMissingListener } from "../utils/postMessageErrors";
import { VisualBuilderPostMessageEvents } from "../utils/types/postMessage.types";
import { debounce } from "lodash-es";

const VARIANT_UPDATE_DELAY_MS: Readonly<number> = 8000;

// Coalesce a burst of data-cslp mutations into a single request to the
// visual editor.
const requestDiscussionHighlights = debounce(() => {
    // The visual builder listens only while the Discussions panel is open, so
    // an absent receiver is expected here rather than a failure.
    visualBuilderPostMessage
        ?.send(VisualBuilderPostMessageEvents.REQUEST_DISCUSSION_HIGHLIGHTS)
        .catch(
            ignoreMissingListener(
                VisualBuilderPostMessageEvents.REQUEST_DISCUSSION_HIGHLIGHTS
            )
        );
}, 200);

type OnAudienceModeVariantPatchUpdate = {
    highlightVariantFields: boolean;
    expectedCSLPValues: Record<"variant" | "base", string>;
};

/**
 * Registers a post message event listener for updating the variant / base classes in the live preview for audience mode.
 */
export function useRecalculateVariantDataCSLPValues(): void {
    livePreviewPostMessage?.on<OnAudienceModeVariantPatchUpdate>(
        LIVE_PREVIEW_POST_MESSAGE_EVENTS.VARIANT_PATCH,
        (event) => {
            if (VisualBuilder.VisualBuilderGlobalState.value.audienceMode) {
                setHighlightVariantFields(event.data.highlightVariantFields);
                updateVariantClasses();
            }
        }
    );
}
let activeVariantObserver: MutationObserver | null = null;
let activeVariantObserverTimeout: ReturnType<typeof setTimeout> | null = null;

function disconnectActiveVariantObserver(): void {
    if (activeVariantObserver) {
        activeVariantObserver.disconnect();
        activeVariantObserver = null;
    }
    if (activeVariantObserverTimeout !== null) {
        clearTimeout(activeVariantObserverTimeout);
        activeVariantObserverTimeout = null;
    }
}

export function updateVariantClasses(): void {
    disconnectActiveVariantObserver();

    const highlightVariantFields =
        VisualBuilder.VisualBuilderGlobalState.value.highlightVariantFields;
    const variant = VisualBuilder.VisualBuilderGlobalState.value.variant;
    const outlineClass =
        visualBuilderStyles()["visual-builder__variant-field-outline"];

    const updateElementClasses = (element: HTMLElement, dataCslp: string) => {
        if (!isValidCslp(dataCslp)) return;

        if (
            dataCslp.startsWith("v2:") &&
            !element.classList.contains("visual-builder__variant-field")
        ) {
            if (element.classList.contains("visual-builder__base-field")) {
                element.classList.remove("visual-builder__base-field");
            }
            const variantFieldClasses = ["visual-builder__variant-field"];
            if (highlightVariantFields) {
                variantFieldClasses.push(outlineClass);
            }
            element.classList.add(...variantFieldClasses);
        } else if (
            !dataCslp.startsWith("v2:") &&
            element.classList.contains("visual-builder__variant-field")
        ) {
            element.classList.remove(
                outlineClass,
                "visual-builder__variant-field"
            );
            element.classList.add("visual-builder__base-field");
        } else if (
            dataCslp.startsWith("v2:") &&
            variant &&
            !dataCslp.includes(variant) &&
            element.classList.contains("visual-builder__variant-field")
        ) {
            element.classList.remove(
                outlineClass,
                "visual-builder__variant-field"
            );
            element.classList.add("visual-builder__disabled-variant-field");
        }
    };

    const addElementClasses = (element: HTMLElement) => {
        const dataCslp = element.getAttribute(DATA_CSLP_ATTR_SELECTOR);

        if (!isValidCslp(dataCslp)) {
            element.childNodes.forEach((child) => {
                if (child instanceof HTMLElement) {
                    addElementClasses(child);
                }
            });
            return;
        }
        if (
            dataCslp.startsWith("v2:") &&
            element.classList.contains("visual-builder__variant-field")
        ) {
            return;
        }
        if (
            dataCslp.startsWith("v2:") &&
            !element.classList.contains("visual-builder__variant-field")
        ) {
            if (element.classList.contains("visual-builder__base-field")) {
                element.classList.remove("visual-builder__base-field");
            }
            const variantFieldClasses = ["visual-builder__variant-field"];
            if (highlightVariantFields) {
                variantFieldClasses.push(outlineClass);
            }
            element.classList.add(...variantFieldClasses);
        } else if (!dataCslp.startsWith("v2:")) {
            if (element.classList.contains("visual-builder__variant-field")) {
                element.classList.remove(
                    outlineClass,
                    "visual-builder__variant-field"
                );
            }
            element.classList.add("visual-builder__base-field");
        }

        element.childNodes.forEach((child) => {
            if (child instanceof HTMLElement) {
                addElementClasses(child);
            }
        });
    };

    const observer = new MutationObserver((mutations) => {
        const container = document.querySelector(".visual-builder__container");
        let handled = false;
        mutations.forEach((mutation) => {
            if (container && container.contains(mutation.target)) {
                return;
            }
            if (
                mutation.type === "attributes" &&
                mutation.attributeName === DATA_CSLP_ATTR_SELECTOR &&
                mutation.target instanceof HTMLElement
            ) {
                const dataCslp = mutation.target.getAttribute(
                    DATA_CSLP_ATTR_SELECTOR
                );
                updateElementClasses(mutation.target, dataCslp || "");
                handled = true;
            } else if (mutation.type === "childList") {
                if (mutation.addedNodes.length > 0) {
                    mutation.addedNodes.forEach((node) => {
                        if (node instanceof HTMLElement) {
                            addElementClasses(node);
                            handled = true;
                        }
                    });
                }
                if (
                    mutation.target instanceof HTMLElement &&
                    mutation.target.hasAttribute(DATA_CSLP_ATTR_SELECTOR)
                ) {
                    const dataCslp = mutation.target.getAttribute(
                        DATA_CSLP_ATTR_SELECTOR
                    );
                    updateElementClasses(mutation.target, dataCslp || "");
                    handled = true;
                }
            }
        });
        if (handled) {
            requestDiscussionHighlights();
        }
    });

    activeVariantObserver = observer;
    observer.observe(document.body, {
        attributes: true,
        attributeFilter: [DATA_CSLP_ATTR_SELECTOR],
        childList: true,
        subtree: true,
    });

    activeVariantObserverTimeout = setTimeout(() => {
        disconnectActiveVariantObserver();
    }, VARIANT_UPDATE_DELAY_MS);
}
