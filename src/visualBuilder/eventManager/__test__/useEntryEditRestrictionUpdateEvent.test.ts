import { vi, describe, it, expect, beforeEach } from "vitest";
import { useEntryEditRestrictionUpdateEvent } from "../useEntryEditRestrictionUpdateEvent";
import visualBuilderPostMessage from "../../utils/visualBuilderPostMessage";
import { hideOverlay } from "../../generators/generateOverlay";
import {
    clearAllEntryFieldLockInfo,
    getEntryEditRestriction,
    setEntryEditRestriction,
} from "../../utils/fieldLockStore";
import { VisualBuilder } from "../..";

vi.mock("../../utils/visualBuilderPostMessage", () => ({
    default: { on: vi.fn(), send: vi.fn() },
}));

vi.mock("../../generators/generateOverlay", () => ({
    hideOverlay: vi.fn(),
}));

vi.mock("../..", () => ({
    VisualBuilder: {
        VisualBuilderGlobalState: {
            value: {
                previousSelectedEditableDOM: null,
                focusFieldValue: null as string | null,
            },
        },
    },
}));

const focusOverlay = {
    visualBuilderContainer: document.createElement("div"),
    overlayWrapper: document.createElement("div"),
    focusedToolbar: document.createElement("div"),
    resizeObserver: { unobserve: vi.fn() },
} as never;

const scope = { entryUid: "entry1", locale: "en-us" };

function focusField(cslp: string) {
    const field = document.createElement("p");
    field.setAttribute("data-cslp", cslp);
    VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
        field;
}

function receive(data: Record<string, unknown>) {
    useEntryEditRestrictionUpdateEvent(focusOverlay);
    const handler = vi.mocked(visualBuilderPostMessage!.on).mock
        .calls[0][1] as (event: { data: unknown }) => void;
    handler({ data });
}

beforeEach(() => {
    vi.clearAllMocks();
    clearAllEntryFieldLockInfo();
    VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
        null;
    VisualBuilder.VisualBuilderGlobalState.value.focusFieldValue = null;
});

describe("useEntryEditRestrictionUpdateEvent", () => {
    it("ends the edit open on a field of the entry whose edits were disabled", () => {
        focusField("page.entry1.en-us.title");

        receive({ ...scope, restriction: "editDisabled" });

        expect(hideOverlay).toHaveBeenCalledWith(
            expect.objectContaining({ noTrigger: true })
        );
    });

    it("keeps the text typed before the restriction when it ends the edit", () => {
        focusField("page.entry1.en-us.title");
        VisualBuilder.VisualBuilderGlobalState.value.focusFieldValue =
            "Single base";
        let focusFieldValueOnHide: string | null | undefined;
        vi.mocked(hideOverlay).mockImplementation(() => {
            focusFieldValueOnHide =
                VisualBuilder.VisualBuilderGlobalState.value.focusFieldValue;
        });

        receive({ ...scope, restriction: "editDisabled" });

        expect(hideOverlay).toHaveBeenCalledTimes(1);
        expect(focusFieldValueOnHide).toBeNull();
    });

    it("ends an edit on a variant field when its base entry's edits were disabled", () => {
        focusField("v2:page.entry1_variant1.en-us.title");

        receive({ ...scope, restriction: "editDisabled" });

        expect(hideOverlay).toHaveBeenCalledTimes(1);
    });

    it("leaves an edit on another entry open", () => {
        focusField("page.entry2.en-us.title");

        receive({ ...scope, restriction: "editDisabled" });

        expect(hideOverlay).not.toHaveBeenCalled();
    });

    it("leaves the edit open when the restriction is lifted", () => {
        focusField("page.entry1.en-us.title");

        receive({ ...scope, restriction: null });

        expect(hideOverlay).not.toHaveBeenCalled();
    });

    it("leaves a field that was already restricted when focused, so its reason stays shown", () => {
        setEntryEditRestriction(scope, "olderVersion");
        focusField("page.entry1.en-us.title");

        receive({ ...scope, restriction: "editDisabled" });
        receive({ entryUid: "entry2", locale: "en-us", restriction: null });

        expect(hideOverlay).not.toHaveBeenCalled();
    });

    it("treats entryLocked from an editor deployed before the rename as editDisabled", () => {
        focusField("page.entry1.en-us.title");

        receive({ ...scope, restriction: "entryLocked" });

        expect(getEntryEditRestriction(scope)).toBe("editDisabled");
        expect(hideOverlay).toHaveBeenCalledTimes(1);
    });

    it("does nothing when no field is being edited", () => {
        receive({ ...scope, restriction: "editDisabled" });

        expect(hideOverlay).not.toHaveBeenCalled();
    });
});
