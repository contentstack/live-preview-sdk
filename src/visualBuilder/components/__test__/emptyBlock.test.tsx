import React from "preact/compat";
import { render, fireEvent, waitFor } from "@testing-library/preact";
import { EmptyBlock } from "../emptyBlock";
import visualBuilderPostMessage from "../../utils/visualBuilderPostMessage";
import { observeParentAndFocusNewInstance } from "../../utils/multipleElementAddButton";
import { CslpData } from "../../../cslp/types/cslp.types";
import { ISchemaFieldMap } from "../../utils/types/index.types";
import { VisualBuilderPostMessageEvents } from "../../utils/types/postMessage.types";
import { getDOMEditStack } from "../../utils/getCsDataOfElement";
import {
    isFieldBlockedByAutoDraft,
    requestEntryLockInfoOnce,
} from "../../utils/fieldLockIndicator";

vi.mock("../../utils/visualBuilderPostMessage", () => ({
    default: {
        send: vi.fn(),
    },
}));

vi.mock("../../utils/multipleElementAddButton", () => ({
    observeParentAndFocusNewInstance: vi.fn(),
}));

vi.mock("../../utils/fieldLockIndicator", () => ({
    isFieldWriteBlocked: vi.fn(() => false),
    isFieldBlockedByAutoDraft: vi.fn(() => false),
    requestEntryLockInfoOnce: vi.fn(() => Promise.resolve()),
}));

describe("EmptyBlock", () => {
    const mockDetails = {
        fieldMetadata: {
            cslpValue: "ct.entry.en-us.blocks_field",
        } as CslpData,
        fieldSchema: {
            display_name: "Test Block",
        } as ISchemaFieldMap,
    };

    let host: HTMLElement | null = null;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(isFieldBlockedByAutoDraft).mockReturnValue(false);
    });

    it("asks for its entry's lock state on mount, so a fresh canvas knows a lock (DRFT-1014)", () => {
        render(
            <EmptyBlock
                details={{
                    ...mockDetails,
                    fieldMetadata: {
                        cslpValue: "ct.entry.en-us.blocks_field",
                        entry_uid: "entry",
                        content_type_uid: "ct",
                        locale: "en-us",
                        variant: "v1",
                    } as CslpData,
                }}
            />
        );
        expect(requestEntryLockInfoOnce).toHaveBeenCalledWith({
            entryUid: "entry",
            contentTypeUid: "ct",
            locale: "en-us",
            variantUid: "v1",
        });
    });

    afterEach(() => {
        // A test's resolved value would otherwise answer `send` in the next one.
        (visualBuilderPostMessage as any).send.mockReset();
        // RTL only removes containers it created, so this one would outlive the test
        host?.remove();
        host = null;
    });

    test("should render correctly", () => {
        const { getByText, getByTestId } = render(
            <EmptyBlock details={mockDetails} />
        );

        expect(
            getByText(
                (_, element) =>
                    element?.textContent ===
                    "This page doesn’t have any Test Block added. Click the button below to add one."
            )
        ).toBeTruthy();
        expect(
            getByTestId("visual-builder__empty-block-add-button")
        ).toBeTruthy();
        expect(getByText("Add Test Block")).toBeTruthy();
    });

    test("should call sendAddInstanceEvent on button click", async () => {
        const { getByTestId } = render(<EmptyBlock details={mockDetails} />);
        const addButton = getByTestId("visual-builder__empty-block-add-button");

        fireEvent.click(addButton);

        await waitFor(() => {
            expect((visualBuilderPostMessage as any).send).toHaveBeenCalledWith(
                VisualBuilderPostMessageEvents.ADD_INSTANCE,
                {
                    fieldMetadata: mockDetails.fieldMetadata,
                    index: 0,
                }
            );
        });

        expect(observeParentAndFocusNewInstance).toHaveBeenCalledWith({
            parentCslp: mockDetails.fieldMetadata.cslpValue,
            index: 0,
        });
    });

    test("does not wait for a new instance when the lock is refused", async () => {
        (visualBuilderPostMessage as any).send.mockResolvedValue({
            fieldLockRefused: true,
        });
        const { getByTestId } = render(<EmptyBlock details={mockDetails} />);

        fireEvent.click(getByTestId("visual-builder__empty-block-add-button"));

        await waitFor(() => {
            expect((visualBuilderPostMessage as any).send).toHaveBeenCalledWith(
                VisualBuilderPostMessageEvents.ADD_INSTANCE,
                expect.anything()
            );
        });
        await Promise.resolve();
        expect(observeParentAndFocusNewInstance).not.toHaveBeenCalled();
    });

    test("claims the field lock before adding, so a peer sees it", async () => {
        host = document.createElement("div");
        host.setAttribute("data-cslp", mockDetails.fieldMetadata.cslpValue);
        document.body.appendChild(host);

        const { getByTestId } = render(<EmptyBlock details={mockDetails} />, {
            container: host as HTMLElement,
        });
        fireEvent.click(getByTestId("visual-builder__empty-block-add-button"));

        await waitFor(() => {
            expect((visualBuilderPostMessage as any).send).toHaveBeenCalledWith(
                VisualBuilderPostMessageEvents.FOCUS_FIELD,
                { DOMEditStack: getDOMEditStack(host as HTMLElement) }
            );
        });

        // the lock must be claimed first, or the parent applies the add with no lock
        const events = (visualBuilderPostMessage as any).send.mock.calls.map(
            (call: unknown[]) => call[0]
        );
        expect(events).toEqual([
            VisualBuilderPostMessageEvents.FOCUS_FIELD,
            VisualBuilderPostMessageEvents.ADD_INSTANCE,
        ]);
    });

    test("does not send an empty edit stack, which the parent reads as a deselect", async () => {
        // no ancestor carries data-cslp, so the stack comes back empty
        const { getByTestId } = render(<EmptyBlock details={mockDetails} />);
        fireEvent.click(getByTestId("visual-builder__empty-block-add-button"));

        await waitFor(() => {
            expect((visualBuilderPostMessage as any).send).toHaveBeenCalledWith(
                VisualBuilderPostMessageEvents.ADD_INSTANCE,
                { fieldMetadata: mockDetails.fieldMetadata, index: 0 }
            );
        });
        expect((visualBuilderPostMessage as any).send).not.toHaveBeenCalledWith(
            VisualBuilderPostMessageEvents.FOCUS_FIELD,
            expect.anything()
        );
    });

    test("adds nothing when a peer holds the field or the entry is restricted", async () => {
        vi.mocked(isFieldBlockedByAutoDraft).mockReturnValue(true);

        const { getByTestId } = render(<EmptyBlock details={mockDetails} />);
        fireEvent.click(getByTestId("visual-builder__empty-block-add-button"));

        await waitFor(() => expect(isFieldBlockedByAutoDraft).toHaveBeenCalled());
        expect((visualBuilderPostMessage as any).send).not.toHaveBeenCalled();
        expect(observeParentAndFocusNewInstance).not.toHaveBeenCalled();
    });
});
