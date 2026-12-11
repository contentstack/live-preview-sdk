import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
    expectNoUnhandledRejection,
    rejectSendWithNotPinned,
} from "../../__test__/notPinnedRejection";
import Config from "../../configManager/configManager";
import { VisualBuilder } from "..";
import { FieldSchemaMap } from "../utils/fieldSchemaMap";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";

const resizeCallbacks: ResizeObserverCallback[] = [];

class CapturingResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();

    constructor(callback: ResizeObserverCallback) {
        resizeCallbacks.push(callback);
    }
}

vi.mock("../utils/visualBuilderPostMessage", () => ({
    __esModule: true,
    default: {
        send: vi.fn().mockResolvedValue({}),
        on: vi.fn(() => ({ unregister: vi.fn() })),
    },
}));

describe("VisualBuilder resize observer", () => {
    beforeEach(() => {
        vi.stubGlobal("ResizeObserver", CapturingResizeObserver);
        resizeCallbacks.length = 0;
        FieldSchemaMap.clear();
        Config.set("mode", 2);
        document.body.innerHTML = "";
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        FieldSchemaMap.clear();
    });

    test("handles a NOT_PINNED rejection of the field schema request", async () => {
        const editable = document.createElement("div");
        editable.setAttribute("data-cslp", "all_fields.blt1.en-us.title");
        document.body.appendChild(editable);
        const builder = new VisualBuilder();
        (builder as any).overlayWrapper = document.createElement("div");
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
            editable;
        const { restore, rejected } = rejectSendWithNotPinned(
            visualBuilderPostMessage as any,
            "get-field-schema"
        );

        try {
            await expectNoUnhandledRejection(async () => {
                resizeCallbacks[0](
                    [{ target: editable } as unknown as ResizeObserverEntry],
                    {} as ResizeObserver
                );
                await new Promise((resolve) => setTimeout(resolve, 20));
            });
        } finally {
            restore();
            VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
                null;
        }

        expect(rejected).toEqual(["get-field-schema"]);
        builder.destroy();
    });
});
