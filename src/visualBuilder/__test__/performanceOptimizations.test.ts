import { describe, it, expect, vi, beforeEach } from "vitest";
import { visualBuilderStyles } from "../visualBuilder.style";
import {
    appendFieldPathDropdown,
    removeFieldToolbar,
} from "../generators/generateToolbar";
import * as fieldLockStore from "../utils/fieldLockStore";
import { enableInlineEditing, cleanupInlineInputHandler } from "../utils/enableInlineEditing";
import { updateFocussedStateOnMutation } from "../utils/updateFocussedState";
import { VisualBuilder } from "../index";
import { FieldDataType } from "../utils/types/index.types";
import { FieldSchemaMap } from "../utils/fieldSchemaMap";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";
import { singleLineFieldSchema } from "../../__test__/data/fields";
import { createCachedFetch } from "../utils/createCachedFetch";
import { updateVariantClasses } from "../eventManager/useRecalculateVariantDataCSLPValues";

describe("visualBuilder performance optimizations", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        vi.restoreAllMocks();
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
            null;
        VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM =
            null;
        VisualBuilder.VisualBuilderGlobalState.value.isFocussed = false;
    });

    it("memoizes visualBuilderStyles across calls", () => {
        const first = visualBuilderStyles();
        const second = visualBuilderStyles();
        expect(first).toBe(second);
    });

    it("unmounts Preact toolbar components on removeFieldToolbar so subscriptions clean up", async () => {
        const unsubscribeSpies: Array<ReturnType<typeof vi.fn>> = [];
        vi.spyOn(
            fieldLockStore,
            "subscribeEntryFieldLockInfo"
        ).mockImplementation(() => {
            const unsub = vi.fn();
            unsubscribeSpies.push(unsub);
            return unsub;
        });

        const sendSpy = visualBuilderPostMessage
            ? vi.spyOn(visualBuilderPostMessage, "send").mockResolvedValue({})
            : null;
        vi.spyOn(FieldSchemaMap, "getFieldSchema").mockResolvedValue(
            singleLineFieldSchema
        );

        const target = document.createElement("div");
        target.setAttribute("data-cslp", "page.entry1.en-us.title");
        document.body.appendChild(target);

        const toolbar = document.createElement("div");
        document.body.appendChild(toolbar);

        appendFieldPathDropdown(
            {
                editableElement: target,
                cslpData: "page.entry1.en-us.title",
                fieldMetadata: {
                    entry_uid: "entry1",
                    content_type_uid: "page",
                    locale: "en-us",
                    fieldPath: "title",
                    fieldPathWithIndex: "title",
                    cslpValue: "page.entry1.en-us.title",
                    multipleFieldMetadata: {
                        index: 0,
                        parentDetails: {
                            parentPath: "",
                            parentCslpValue: "",
                        },
                    },
                    instance: {
                        fieldPathWithIndex: "title",
                    },
                } as any,
            },
            toolbar
        );

        await vi.waitFor(() => {
            expect(unsubscribeSpies.length).toBeGreaterThan(0);
        });
        removeFieldToolbar(toolbar);
        unsubscribeSpies.forEach((unsub) => {
            expect(unsub).toHaveBeenCalledTimes(1);
        });
        sendSpy?.mockRestore();
    });

    it("removes inline input listener when cleanupInlineInputHandler runs", () => {
        const container = document.createElement("div");
        container.className = "visual-builder__container";
        document.body.appendChild(container);

        const editable = document.createElement("span");
        editable.style.display = "inline";
        editable.textContent = "hello";
        document.body.appendChild(editable);

        const addSpy = vi.spyOn(editable, "addEventListener");
        const removeSpy = vi.spyOn(editable, "removeEventListener");

        enableInlineEditing({
            expectedFieldData: "hello",
            editableElement: editable,
            fieldType: FieldDataType.SINGLELINE,
            elements: {
                visualBuilderContainer: container,
                resizeObserver: new ResizeObserver(() => {}),
                lastEditedField: null,
            },
        });

        const inlineInputCall = addSpy.mock.calls.find(
            ([event, fn]) => event === "input" && typeof fn === "function" && "cancel" in fn
        );
        expect(inlineInputCall).toBeDefined();

        cleanupInlineInputHandler(editable);
        expect(removeSpy).toHaveBeenCalledWith("input", inlineInputCall?.[1]);
    });

    it("skips getComputedStyle in updateFocussedStateOnMutation when no pseudo-editable exists", () => {
        const container = document.createElement("div");
        const overlayWrapper = document.createElement("div");
        const toolbar = document.createElement("div");
        const selected = document.createElement("div");
        selected.setAttribute("data-cslp", "page.entry1.en-us.title");
        document.body.appendChild(selected);
        document.body.appendChild(container);
        document.body.appendChild(overlayWrapper);
        document.body.appendChild(toolbar);

        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
            selected;

        const computedStyleSpy = vi.spyOn(window, "getComputedStyle");

        updateFocussedStateOnMutation(
            overlayWrapper,
            toolbar,
            container,
            new ResizeObserver(() => {})
        );

        expect(computedStyleSpy).not.toHaveBeenCalled();
    });

    it("expires createCachedFetch entries after ttlMs and respects shouldCache", async () => {
        vi.useFakeTimers();
        try {
            let calls = 0;
            const fetcher = vi.fn(async (key: string) => {
                calls += 1;
                return { key, count: calls, error: calls === 1 };
            });

            const cached = createCachedFetch(fetcher, (k) => k, {
                ttlMs: 1000,
                shouldCache: (res) => !res.error,
            });

            const first = await cached("a");
            expect(first.count).toBe(1);

            const second = await cached("a");
            expect(second.count).toBe(2);

            const third = await cached("a");
            expect(third.count).toBe(2);

            vi.advanceTimersByTime(1001);
            const fourth = await cached("a");
            expect(fourth.count).toBe(3);
        } finally {
            vi.useRealTimers();
        }
    });

    it("uses a single MutationObserver in updateVariantClasses regardless of element count", () => {
        for (let i = 0; i < 10; i++) {
            const el = document.createElement("div");
            el.setAttribute("data-cslp", `page.entry1.en-us.field_${i}`);
            document.body.appendChild(el);
        }

        const observeSpy = vi.fn();
        const disconnectSpy = vi.fn();
        const OriginalObserver = global.MutationObserver;
        let instances = 0;
        global.MutationObserver = class {
            constructor() {
                instances += 1;
            }
            observe = observeSpy;
            disconnect = disconnectSpy;
            takeRecords = vi.fn(() => []);
        } as unknown as typeof MutationObserver;

        try {
            updateVariantClasses();
            expect(instances).toBe(1);
            expect(observeSpy).toHaveBeenCalledTimes(1);

            updateVariantClasses();
            expect(disconnectSpy).toHaveBeenCalledTimes(1);
            expect(instances).toBe(2);
        } finally {
            global.MutationObserver = OriginalObserver;
        }
    });
});
