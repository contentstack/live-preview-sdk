import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import handleMouseHover from "../mouseHover";
import { VisualBuilder } from "../../index";
import * as fetchEntryPermissionsModule from "../../utils/fetchEntryPermissionsAndStageDetails";
import { FieldSchemaMap } from "../../utils/fieldSchemaMap";
import {
    setEntryFieldLockInfo,
    clearAllEntryFieldLockInfo,
} from "../../utils/fieldLockStore";

vi.mock("lodash-es", async () => ({
    ...(await import("lodash-es")),
    throttle: vi.fn((fn) => fn),
    debounce: vi.fn((fn) =>
        Object.assign((...args: unknown[]) => fn(...args), { cancel: vi.fn() }),
    ),
}));

vi.mock("../../utils/fetchEntryPermissionsAndStageDetails", () => ({
    fetchEntryPermissionsAndStageDetails: vi.fn().mockResolvedValue({
        acl: { update: { create: true, read: true, update: true, delete: true, publish: true } },
        workflowStage: { stage: undefined, permissions: { entry: { update: true } } },
        resolvedVariantPermissions: { update: true },
    }),
}));

vi.mock("../../utils/fieldSchemaMap", () => ({
    FieldSchemaMap: {
        getFieldSchema: vi.fn().mockResolvedValue({ data_type: "text", field_metadata: {} }),
        hasFieldSchema: vi.fn().mockReturnValue(true),
        setFieldSchema: vi.fn(),
    },
}));

vi.mock("../../generators/generateCustomCursor", () => ({
    generateCustomCursor: vi.fn(),
}));

vi.mock("../../generators/generateHoverOutline.tsx", () => ({
    addHoverOutline: vi.fn(),
}));

vi.mock("../../utils/getCsDataOfElement", () => ({
    getCsDataOfElement: vi.fn(),
}));

vi.mock("../../utils/multipleElementAddButton", () => ({
    removeAddInstanceButtons: vi.fn(),
}));

vi.mock("../../generators/generateToolbar", () => ({
    appendFieldPathDropdown: vi.fn(),
    removeFieldToolbar: vi.fn(),
}));

vi.mock("../../index", () => ({
    VisualBuilder: {
        VisualBuilderGlobalState: {
            value: {
                previousSelectedEditableDOM: null,
                previousHoveredTargetDOM: null,
                isFocussed: false,
            },
        },
    },
}));

vi.mock("../../configManager/configManager", () => ({
    default: {
        get: vi.fn().mockReturnValue({
            collab: { enable: false, isFeedbackMode: false, pauseFeedback: false },
        }),
    },
}));

vi.mock("../../visualBuilder.style", () => ({
    visualBuilderStyles: vi.fn().mockReturnValue({}),
}));

vi.mock("../../generators/generateThread", () => ({
    isCollabThread: vi.fn().mockReturnValue(false),
}));

vi.mock("../../utils/isFieldDisabled", () => ({
    isFieldDisabled: vi.fn().mockReturnValue({ isDisabled: false }),
}));

vi.mock("../../utils/getFieldType", () => ({
    getFieldType: vi.fn().mockReturnValue("singleline"),
}));

vi.mock("../../utils/isCustomFieldMultipleInstance", () => ({
    isCustomFieldMultipleInstance: vi.fn().mockReturnValue(false),
}));

const { getCsDataOfElement } = await import("../../utils/getCsDataOfElement");
const mockedGetCsDataOfElement = vi.mocked(getCsDataOfElement);
const mockedFetchEntryPermissions = vi.mocked(
    fetchEntryPermissionsModule.fetchEntryPermissionsAndStageDetails
);
const { addHoverOutline } = await import("../../generators/generateHoverOutline");
const { generateCustomCursor } = await import("../../generators/generateCustomCursor");
const { removeFieldToolbar } = await import("../../generators/generateToolbar");
const { isCustomFieldMultipleInstance } = await import("../../utils/isCustomFieldMultipleInstance");

function makeElement(): HTMLElement {
    const el = document.createElement("div");
    el.setAttribute("data-cslp", "all_fields.entry1.en-us.title");
    document.body.appendChild(el);
    return el;
}

function makeEventDetails(editableElement: HTMLElement, cslpValue = "all_fields.entry1.en-us.title") {
    return {
        editableElement,
        fieldMetadata: {
            entry_uid: "entry1",
            content_type_uid: "all_fields",
            locale: "en-us",
            fieldPath: "title",
            fieldPathWithIndex: "title",
            cslpValue,
            variant: undefined,
        },
    };
}

function makeParams(editableElement: HTMLElement, customCursor: HTMLDivElement) {
    return {
        event: new MouseEvent("mousemove"),
        overlayWrapper: document.createElement("div"),
        visualBuilderContainer: document.createElement("div"),
        focusedToolbar: document.createElement("div"),
        resizeObserver: new ResizeObserver(() => {}),
        customCursor,
    };
}

describe("mouseHover — custom field multiple instance suppression", () => {
    let editableElement: HTMLElement;
    let customCursor: HTMLDivElement;

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = "";
        editableElement = makeElement();
        customCursor = document.createElement("div");
        VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.isFocussed = false;
        vi.mocked(FieldSchemaMap.hasFieldSchema).mockReturnValue(true);
        clearAllEntryFieldLockInfo();
    });

    it("dispatches mousemove on whole-field element for custom field multiple instance", async () => {
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(true);
        editableElement.setAttribute("data-cslp", "all_fields.entry1.en-us.title.0");
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement, "all_fields.entry1.en-us.title.0") as any);

        // nest instance inside whole-field so closest() traversal finds the parent
        const wholeFieldEl = document.createElement("div");
        wholeFieldEl.setAttribute("data-cslp", "all_fields.entry1.en-us.title");
        wholeFieldEl.appendChild(editableElement);
        document.body.appendChild(wholeFieldEl);
        const dispatchSpy = vi.spyOn(wholeFieldEl, "dispatchEvent");

        await handleMouseHover(makeParams(editableElement, customCursor));

        expect(dispatchSpy).toHaveBeenCalledWith(expect.any(MouseEvent));
        expect(addHoverOutline).not.toHaveBeenCalled();
    });

    it("resets cursor when whole-field element not found in DOM", async () => {
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(true);
        editableElement.setAttribute("data-cslp", "all_fields.entry1.en-us.title.0");
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement, "all_fields.entry1.en-us.title.0") as any);
        // no whole-field ancestor in DOM — closest() returns null

        await handleMouseHover(makeParams(editableElement, customCursor));

        expect(addHoverOutline).not.toHaveBeenCalled();
        expect(vi.mocked(generateCustomCursor)).toHaveBeenCalledWith(
            expect.objectContaining({ fieldType: "empty" })
        );
    });

    it("shows outline normally when isCustomFieldMultipleInstance returns false", async () => {
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(false);
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement) as any);

        await handleMouseHover(makeParams(editableElement, customCursor));

        expect(addHoverOutline).toHaveBeenCalled();
    });

    it("grays the hover cursor for a peer-locked field (same disabled affordance as a disabled field)", async () => {
        setEntryFieldLockInfo(
            { entryUid: "entry1", locale: "en-us" },
            {
                title: {
                    user: { uid: "u1", name: "Ada", initials: "AD" },
                    ttl: "2030-01-01",
                    isLocked: true,
                    isOwn: false,
                },
            },
        );
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(false);
        mockedGetCsDataOfElement.mockReturnValue(
            makeEventDetails(editableElement) as any,
        );

        await handleMouseHover(makeParams(editableElement, customCursor));

        expect(vi.mocked(generateCustomCursor)).toHaveBeenCalledWith(
            expect.objectContaining({ fieldDisabled: true }),
        );
    });

    it("does not suppress when schema is not yet cached (hasFieldSchema returns false)", async () => {
        vi.mocked(FieldSchemaMap.hasFieldSchema).mockReturnValue(false);
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(true);
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement) as any);

        await handleMouseHover(makeParams(editableElement, customCursor));

        expect(isCustomFieldMultipleInstance).not.toHaveBeenCalled();
        expect(addHoverOutline).toHaveBeenCalled();
    });
});

describe("mouseHover — generateCursor same-element guard", () => {
    let editableElement: HTMLElement;
    let customCursor: HTMLDivElement;

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = "";

        editableElement = makeElement();
        customCursor = document.createElement("div");

        VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.isFocussed = false;
    });

    // On a new element, both generateCursor and addOutline call fetchEntryPermissionsAndStageDetails
    // — so the delta per first-hover is 2.
    it("calls fetchEntryPermissionsAndStageDetails from both generateCursor and addOutline on new element hover", async () => {
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement) as any);

        const before = mockedFetchEntryPermissions.mock.calls.length;
        await handleMouseHover(makeParams(editableElement, customCursor));
        const delta = mockedFetchEntryPermissions.mock.calls.length - before;

        // generateCursor (1) + addOutline (1) = 2
        expect(delta).toBe(2);
    });

    it("skips generateCursor and addOutline when hovering the same element again", async () => {
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement) as any);

        await handleMouseHover(makeParams(editableElement, customCursor));

        const afterFirst = mockedFetchEntryPermissions.mock.calls.length;

        await handleMouseHover(makeParams(editableElement, customCursor));

        const secondDelta = mockedFetchEntryPermissions.mock.calls.length - afterFirst;
        expect(secondDelta).toBe(0);
    });

    // Moving to a different element resets the guard — both generateCursor and addOutline fire again.
    it("calls both generateCursor and addOutline (delta = 2) when hovering a different element", async () => {
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(editableElement) as any);
        await handleMouseHover(makeParams(editableElement, customCursor));

        const secondElement = makeElement();
        mockedGetCsDataOfElement.mockReturnValue(makeEventDetails(secondElement) as any);

        const before = mockedFetchEntryPermissions.mock.calls.length;
        await handleMouseHover(makeParams(secondElement, customCursor));
        const delta = mockedFetchEntryPermissions.mock.calls.length - before;

        expect(delta).toBe(2);
    });
});

describe("mouseHover — lock change while hovering", () => {
    let editableElement: HTMLElement;
    let customCursor: HTMLDivElement;

    const peerLockOnTitle = {
        title: {
            user: { uid: "u1", name: "Ada", initials: "AD" },
            ttl: "2030-01-01",
            isLocked: true,
            isOwn: false,
        },
    };

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = "";
        editableElement = makeElement();
        customCursor = document.createElement("div");
        const hoverOutline = document.createElement("div");
        hoverOutline.className = "visual-builder__hover-outline";
        document.body.appendChild(hoverOutline);
        VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.isFocussed = false;
        vi.mocked(FieldSchemaMap.hasFieldSchema).mockReturnValue(true);
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(false);
        mockedGetCsDataOfElement.mockReturnValue(
            makeEventDetails(editableElement) as any,
        );
        // Keep this after the previousHoveredTargetDOM reset: clearing notifies the
        // lock subscription, and the reset makes it return before it repaints.
        clearAllEntryFieldLockInfo();
    });

    it("un-grays the cursor when the peer releases the lock", async () => {
        setEntryFieldLockInfo({ entryUid: "entry1", locale: "en-us" }, peerLockOnTitle);
        await handleMouseHover(makeParams(editableElement, customCursor));
        await vi.waitFor(() =>
            expect(vi.mocked(generateCustomCursor)).toHaveBeenLastCalledWith(
                expect.objectContaining({ fieldDisabled: true }),
            ),
        );

        setEntryFieldLockInfo({ entryUid: "entry1", locale: "en-us" }, {});

        await vi.waitFor(() =>
            expect(vi.mocked(generateCustomCursor)).toHaveBeenLastCalledWith(
                expect.objectContaining({ fieldDisabled: false }),
            ),
        );
    });

    it("grays the cursor when a peer takes the lock", async () => {
        await handleMouseHover(makeParams(editableElement, customCursor));
        await vi.waitFor(() =>
            expect(vi.mocked(generateCustomCursor)).toHaveBeenLastCalledWith(
                expect.objectContaining({ fieldDisabled: false }),
            ),
        );

        setEntryFieldLockInfo({ entryUid: "entry1", locale: "en-us" }, peerLockOnTitle);

        await vi.waitFor(() =>
            expect(vi.mocked(generateCustomCursor)).toHaveBeenLastCalledWith(
                expect.objectContaining({ fieldDisabled: true }),
            ),
        );
    });
});

describe("mouseHover — outline stays in sync with the hovered field", () => {
    let first: HTMLElement;
    let second: HTMLElement;
    let customCursor: HTMLDivElement;
    const PERMISSIONS_DELAY_MS = 50;

    const hoverField = (element: HTMLElement, cslpValue?: string) => {
        mockedGetCsDataOfElement.mockReturnValue(
            makeEventDetails(element, cslpValue) as any,
        );
        return handleMouseHover(makeParams(element, customCursor));
    };
    const hoverTarget = (target: Element) => {
        mockedGetCsDataOfElement.mockReturnValue(undefined);
        const params = makeParams(first, customCursor);
        Object.defineProperty(params.event, "target", { value: target });
        return handleMouseHover(params);
    };
    const delayPermissions = () =>
        mockedFetchEntryPermissions.mockImplementation(
            () =>
                new Promise((resolve) =>
                    setTimeout(() => resolve({} as any), PERMISSIONS_DELAY_MS),
                ),
        );
    const outlinedElements = () =>
        vi.mocked(addHoverOutline).mock.calls.map(([element]) => element);

    beforeEach(async () => {
        vi.useFakeTimers();
        document.body.innerHTML = "";
        first = makeElement();
        second = makeElement();
        customCursor = document.createElement("div");
        VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM = null;
        VisualBuilder.VisualBuilderGlobalState.value.isFocussed = false;
        vi.mocked(FieldSchemaMap.hasFieldSchema).mockReturnValue(true);
        vi.mocked(isCustomFieldMultipleInstance).mockReturnValue(false);
        clearAllEntryFieldLockInfo();
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.runAllTimers();
        vi.useRealTimers();
    });

    it("does not repaint the previous field when its permissions arrive late", async () => {
        delayPermissions();
        await hoverField(first);
        await vi.advanceTimersByTimeAsync(PERMISSIONS_DELAY_MS / 2);
        await hoverField(second);
        await vi.advanceTimersByTimeAsync(PERMISSIONS_DELAY_MS * 2);

        expect(outlinedElements()).toEqual([first, second, second]);
    });

    it("keeps the empty cursor when permissions arrive after the pointer left the field", async () => {
        delayPermissions();
        await hoverField(first);
        await hoverTarget(document.body);
        await vi.advanceTimersByTimeAsync(PERMISSIONS_DELAY_MS * 2);

        expect(generateCustomCursor).toHaveBeenLastCalledWith(
            expect.objectContaining({ fieldType: "empty" }),
        );
    });

    it("keeps the current field's cursor when the previous field's permissions arrive last", async () => {
        const responses: Array<() => void> = [];
        mockedFetchEntryPermissions.mockImplementation(
            () => new Promise((resolve) => responses.push(() => resolve({} as any))),
        );
        await hoverField(first);
        await vi.advanceTimersByTimeAsync(0);
        const firstFieldResponses = responses.splice(0);
        await hoverField(second, "all_fields.entry1.en-us.price");
        await vi.advanceTimersByTimeAsync(0);
        responses.forEach((respond) => respond());
        await vi.advanceTimersByTimeAsync(0);
        vi.mocked(generateCustomCursor).mockClear();
        firstFieldResponses.forEach((respond) => respond());
        await vi.advanceTimersByTimeAsync(0);

        expect(generateCustomCursor).not.toHaveBeenCalled();
    });

    it("does not repaint once the hover was cleared while permissions were loading", async () => {
        delayPermissions();
        await hoverField(first);
        VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM = null;
        await vi.advanceTimersByTimeAsync(PERMISSIONS_DELAY_MS * 2);

        expect(outlinedElements()).toEqual([first]);
    });

    it("moves the outline when the hovered field changes position or size", async () => {
        await hoverField(first);
        await vi.advanceTimersByTimeAsync(0);
        vi.mocked(addHoverOutline).mockClear();

        vi.spyOn(first, "getBoundingClientRect").mockReturnValue(
            new DOMRect(0, 40, 200, 80),
        );
        await hoverField(first);

        expect(outlinedElements()).toContain(first);
    });

    it("treats a rewritten data-cslp on the same element as a new field", async () => {
        await hoverField(first);
        await vi.advanceTimersByTimeAsync(0);
        vi.mocked(addHoverOutline).mockClear();

        await hoverField(first, "all_fields.entry1.en-us.price");

        expect(outlinedElements()).toContain(first);
    });

    it("clears the hover shortly after the pointer rests on empty space", async () => {
        await hoverField(first);
        await hoverTarget(document.body);

        await vi.advanceTimersByTimeAsync(100);
        expect(removeFieldToolbar).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(200);
        expect(removeFieldToolbar).toHaveBeenCalledTimes(1);
        expect(
            VisualBuilder.VisualBuilderGlobalState.value.previousHoveredTargetDOM,
        ).toBeNull();
    });

    it("keeps the label when the pointer crosses the gap and lands inside it", async () => {
        const toolbar = document.createElement("div");
        toolbar.className = "visual-builder__focused-toolbar";
        const labelText = document.createElement("span");
        toolbar.appendChild(labelText);
        document.body.appendChild(toolbar);

        await hoverField(first);
        await hoverTarget(document.body);
        await vi.advanceTimersByTimeAsync(100);
        await hoverTarget(labelText);
        await vi.advanceTimersByTimeAsync(1000);

        expect(removeFieldToolbar).not.toHaveBeenCalled();
    });

    it("restores the field cursor when the pointer returns within the grace period", async () => {
        await hoverField(first);
        await hoverTarget(document.body);
        await vi.advanceTimersByTimeAsync(50);
        await hoverField(first);
        await vi.advanceTimersByTimeAsync(1000);

        expect(generateCustomCursor).toHaveBeenLastCalledWith(
            expect.objectContaining({ fieldType: "singleline" }),
        );
        expect(removeFieldToolbar).not.toHaveBeenCalled();
    });
});
