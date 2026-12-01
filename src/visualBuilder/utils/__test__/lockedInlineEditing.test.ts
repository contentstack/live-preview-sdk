import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisualBuilder } from "../..";
import { enableInlineEditing } from "../enableInlineEditing";
import {
    clearAllEntryFieldLockInfo,
    setEntryEditRestriction,
} from "../fieldLockStore";
import { FieldDataType } from "../types/index.types";
import { useEntryEditRestrictionUpdateEvent } from "../../eventManager/useEntryEditRestrictionUpdateEvent";
import visualBuilderPostMessage from "../visualBuilderPostMessage";
import { FieldSchemaMap } from "../fieldSchemaMap";
import { hideOverlay } from "../../generators/generateOverlay";

vi.mock("../visualBuilderPostMessage", () => ({
    default: { send: vi.fn().mockResolvedValue({}), on: vi.fn() },
}));

const scope = { entryUid: "referenced-entry", locale: "en-us" };
let field: HTMLDivElement;
let container: HTMLDivElement;
let observer: ResizeObserver;

const startEditing = (expectedFieldData = "Accepted title") => {
    field.setAttribute("data-cslp-field-type", "singleline");
    VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
        field;
    enableInlineEditing({
        editableElement: field,
        expectedFieldData,
        fieldType: FieldDataType.SINGLELINE,
        elements: {
            visualBuilderContainer: container,
            resizeObserver: observer,
            lastEditedField: null,
        },
    });
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    clearAllEntryFieldLockInfo();
    VisualBuilder.VisualBuilderGlobalState.value.variant = null;
    field = document.createElement("div");
    field.setAttribute("data-cslp", "page.referenced-entry.en-us.title");
    field.innerText = "Accepted title";
    field.textContent = "Accepted title";
    container = document.createElement("div");
    container.className = "visual-builder__container";
    document.body.append(field, container);
    observer = new ResizeObserver(() => {});
    FieldSchemaMap.setFieldSchema("page", {
        title: {
            data_type: "text",
            display_name: "Title",
            uid: "title",
        } as never,
    });
});

afterEach(() => {
    hideOverlay({
        visualBuilderContainer: container,
        visualBuilderOverlayWrapper: document.createElement("div"),
        focusedToolbar: null,
        resizeObserver: observer,
        noTrigger: true,
    });
    document.body.innerHTML = "";
    vi.useRealTimers();
    clearAllEntryFieldLockInfo();
});

describe("hard restriction during inline editing", () => {
    it.each([
        "entryLocked",
        "contentTypeUpdated",
        "contentTypeDeleted",
        "autoDraftDisabled",
    ])(
        "tears down without committing on %s and keeps selection",
        async (restriction) => {
            startEditing();
            field.innerText = "Unaccepted edit";
            field.dispatchEvent(new InputEvent("input", { bubbles: true }));
            await vi.advanceTimersByTimeAsync(0);
            field.dispatchEvent(new InputEvent("input", { bubbles: true }));
            vi.mocked(visualBuilderPostMessage!.send).mockClear();
            useEntryEditRestrictionUpdateEvent();
            const handler = vi
                .mocked(visualBuilderPostMessage!.on)
                .mock.calls.at(-1)![1];
            handler({ data: { ...scope, restriction } } as never);

            expect(field.hasAttribute("contenteditable")).toBe(false);
            expect(field.hasAttribute("data-cslp-field-type")).toBe(false);
            expect(field.innerText).toBe("Accepted title");
            expect(
                VisualBuilder.VisualBuilderGlobalState.value
                    .previousSelectedEditableDOM
            ).toBe(field);
            // A trailing sync must not pick up a different selection after teardown.
            const nextField = document.createElement("div");
            nextField.setAttribute("data-cslp", "page.other-entry.en-us.title");
            nextField.setAttribute("contenteditable", "true");
            nextField.innerText = "Other entry";
            document.body.appendChild(nextField);
            VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
                nextField;
            await vi.advanceTimersByTimeAsync(500);
            expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
        }
    );

    it("removes a pseudo editor and restores the accepted value on a snapshot restriction", () => {
        startEditing("Value from the form");
        expect(
            container.querySelector(".visual-builder__pseudo-editable-element")
        ).toBeTruthy();
        setEntryEditRestriction(scope, "entryLocked");
        expect(
            container.querySelector(".visual-builder__pseudo-editable-element")
        ).toBeNull();
        expect(field.style.visibility).toBe("");
        expect(field.hasAttribute("data-cslp-field-type")).toBe(false);
        expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
    });

    it("leaves editing attached for another entry, locale, variant or a softer restriction", () => {
        startEditing();
        setEntryEditRestriction(
            { ...scope, entryUid: "parent-entry" },
            "entryLocked"
        );
        setEntryEditRestriction({ ...scope, locale: "fr-fr" }, "entryLocked");
        setEntryEditRestriction(
            { ...scope, variantUid: "other-variant" },
            "entryLocked"
        );
        setEntryEditRestriction(scope, "olderVersion");
        expect(field.getAttribute("contenteditable")).toBe("true");
    });
});

it("refuses input and keydown handlers on a field already hard-locked", async () => {
    const { handleFieldInput, handleFieldKeyDown } = await import(
        "../handleFieldMouseDown"
    );
    setEntryEditRestriction(scope, "entryLocked");
    VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
        field;
    VisualBuilder.VisualBuilderGlobalState.value.focusFieldReceivedInput =
        false;
    field.setAttribute("data-cslp-field-type", "singleline");
    field.addEventListener("input", handleFieldInput);
    field.addEventListener("keydown", handleFieldKeyDown);
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    const key = new KeyboardEvent("keydown", { key: "a", cancelable: true });
    field.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(true);
    expect(
        VisualBuilder.VisualBuilderGlobalState.value.focusFieldReceivedInput
    ).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
});

it("refuses a queued plain-text paste when its field locks", async () => {
    const { pasteAsPlainText } = await import("../pasteAsPlainText");
    const insert = vi.fn();
    Object.defineProperty(document, "execCommand", {
        value: insert,
        configurable: true,
    });
    field.addEventListener("paste", pasteAsPlainText);
    const paste = () =>
        field.dispatchEvent(new Event("paste", { cancelable: true }));
    paste();
    paste();
    insert.mockClear();
    setEntryEditRestriction(scope, "entryLocked");
    await vi.advanceTimersByTimeAsync(200);
    expect(insert).not.toHaveBeenCalled();
});
