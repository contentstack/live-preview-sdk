import React from "preact/compat";
import { act, cleanup, fireEvent, render } from "@testing-library/preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { extractDetailsFromCslp } from "../../../cslp";
import { resetEntryLockInfoRequests } from "../../utils/fieldLockIndicator";
import { VisualBuilder } from "../..";
import FieldToolbar from "../FieldToolbar";
import { FieldRevertComponent } from "../FieldRevert/FieldRevertComponent";
import { FieldLocationIcon } from "../FieldLocationIcon";
import { FieldLocationAppList } from "../FieldLocationAppList";
import {
    clearAllEntryFieldLockInfo,
    setEntryEditRestriction,
} from "../../utils/fieldLockStore";
import { FieldSchemaMap } from "../../utils/fieldSchemaMap";
import {
    handleDeleteInstance,
    handleMoveInstance,
} from "../../utils/instanceHandlers";
import visualBuilderPostMessage from "../../utils/visualBuilderPostMessage";
import { VisualBuilderPostMessageEvents as Events } from "../../utils/types/postMessage.types";

vi.mock("../../visualBuilder.style", () => ({
    visualBuilderStyles: () => new Proxy({}, { get: (_, key) => key }),
}));

vi.mock("../../utils/visualBuilderPostMessage", () => ({
    default: { send: vi.fn().mockResolvedValue({}), on: vi.fn() },
}));

afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
});

const scope = { entryUid: "locked-entry", locale: "en-us" };
const metadata = extractDetailsFromCslp("page.locked-entry.en-us.field.1");
const lock = () => setEntryEditRestriction(scope, "entryLocked");
const apps = ["First app", "Second app"].map((title) => ({
    title,
    uid: title,
    app_installation_uid: title,
}));

beforeEach(() => {
    vi.clearAllMocks();
    clearAllEntryFieldLockInfo();
    resetEntryLockInfoRequests();
    VisualBuilder.VisualBuilderGlobalState.value.variant = null;
    FieldSchemaMap.clear();
    vi.mocked(visualBuilderPostMessage!.send).mockImplementation(
        async (event) => {
            if (event === Events.FIELD_LOCATION_DATA) return { apps };
            if (event === "get-field-variant-status")
                return { isBaseModified: true };
            return {};
        }
    );
});

it.each(["delete", "previous", "next"] as const)(
    "refuses the %s instance action at activation",
    (action) => {
        lock();
        if (action === "delete") handleDeleteInstance(metadata);
        else handleMoveInstance(metadata, action);
        expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
    }
);

it("refuses a stale revert menu callback when the entry locks", () => {
    const view = render(
        <FieldRevertComponent
            fieldDataName="field"
            fieldMetadata={metadata}
            isOpen
            closeDropdown={vi.fn()}
            variantStatus={{ isBaseModified: true } as never}
        />
    );
    const item = view.getByText("Revert to base entry value");
    lock();
    fireEvent.click(item);
    expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
});

it.each(["icon", "list"])(
    "refuses a stale app %s callback when the entry locks",
    (type) => {
        const toolbarRef = { current: document.createElement("div") };
        const common = {
            domEditStack: [],
            fieldMetadata: metadata,
            toolbarRef,
        };
        const view = render(
            type === "icon" ? (
                <FieldLocationIcon
                    {...common}
                    fieldLocationData={{ apps }}
                    moreButtonRef={{ current: null }}
                    multipleFieldToolbarButtonClasses=""
                    handleMoreIconClick={vi.fn()}
                />
            ) : (
                <FieldLocationAppList
                    {...common}
                    apps={apps as never}
                    position="right"
                    setDisplayAllApps={vi.fn()}
                    displayAllApps
                />
            )
        );
        const item =
            type === "icon"
                ? view.getByTestId("field-location-icon")
                : view.getByText("Second app");
        lock();
        fireEvent.click(item);
        expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
    }
);

it.each(["link", "file", "reference"])(
    "refuses a stale %s edit or replace callback and keeps Form enabled",
    async (dataType) => {
        FieldSchemaMap.setFieldSchema("page", {
            field: {
                uid: "field",
                display_name: "Field",
                data_type: dataType,
                reference_to: ["page"],
                field_metadata: {},
            } as never,
        });
        const editableElement = document.createElement("div");
        editableElement.setAttribute("data-cslp", metadata.cslpValue);
        const view = render(
            <FieldToolbar
                eventDetails={{
                    editableElement,
                    fieldMetadata: metadata,
                    cslpData: metadata.cslpValue,
                }}
                hideOverlay={vi.fn()}
            />
        );
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        const button = view.getByTestId(
            dataType === "link"
                ? "visual-builder__focused-toolbar__multiple-field-toolbar__edit-button"
                : `visual-builder-replace-${dataType}`
        );
        vi.mocked(visualBuilderPostMessage!.send).mockClear();
        lock();
        fireEvent.click(button);
        expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
        await act(async () => {});
        expect(button).toBeDisabled();
        expect(view.getByTestId("visual-builder-form")).not.toBeDisabled();
        fireEvent.click(view.getByTestId("visual-builder-form"));
        expect(visualBuilderPostMessage!.send).toHaveBeenCalledWith(
            Events.FOCUS_FIELD,
            expect.objectContaining({ toggleVisibility: true })
        );
    }
);

it.each(["instance", "empty"])(
    "disables an already-rendered %s add button on a hard restriction",
    async (kind) => {
        const { default: AddInstanceButton } = await import(
            "../addInstanceButton"
        );
        const { EmptyBlock } = await import("../emptyBlock");
        const { signal } = await import("@preact/signals");
        const details = {
            fieldMetadata: metadata,
            fieldSchema: {
                display_name: "Sections",
                data_type: "blocks",
            } as never,
        };
        const view = render(
            kind === "instance" ? (
                <AddInstanceButton
                    fieldMetadata={metadata}
                    fieldSchema={details.fieldSchema}
                    value={[]}
                    index={0}
                    onClick={vi.fn()}
                    onFieldLockRefused={vi.fn()}
                    loading={signal(false)}
                />
            ) : (
                <EmptyBlock details={details} />
            )
        );
        const button = view.container.querySelector("button")!;
        // The empty block asks for its entry's lock state on mount; let that answer first.
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        expect(button).not.toBeDisabled();
        vi.mocked(visualBuilderPostMessage!.send).mockClear();
        lock();
        // A stale button callback must refuse even before the subscription repaints it.
        fireEvent.click(button);
        expect(visualBuilderPostMessage!.send).not.toHaveBeenCalled();
        await act(async () => {});
        expect(button).toBeDisabled();
    }
);

it("closes the variant revert menu when actions become disabled", async () => {
    const { VariantRevertDropdown } = await import(
        "../FieldRevert/FieldRevertComponent"
    );
    const closeDropdown = vi.fn();
    const props = {
        fieldDataName: "field",
        fieldMetadata: metadata,
        isOpen: true,
        closeDropdown,
        toggleVariantDropdown: vi.fn(),
        variantStatus: { isBaseModified: true },
    };
    const view = render(<VariantRevertDropdown {...props} disabled={false} />);
    expect(view.getByText("Revert to base entry value")).toBeInTheDocument();
    view.rerender(<VariantRevertDropdown {...props} disabled />);
    expect(view.queryByText("Revert to base entry value")).toBeNull();
    expect(closeDropdown).toHaveBeenCalled();
});

it("closes the toolbar app list when its entry locks", async () => {
    FieldSchemaMap.setFieldSchema("page", {
        field: {
            uid: "field",
            display_name: "Field",
            data_type: "link",
            field_metadata: {},
        } as never,
    });
    const editableElement = document.createElement("div");
    const view = render(
        <FieldToolbar
            eventDetails={{
                editableElement,
                fieldMetadata: metadata,
                cslpData: metadata.cslpValue,
            }}
            hideOverlay={vi.fn()}
        />
    );
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.click(view.getByTestId("field-location-more-button"));
    expect(view.getByPlaceholderText("Search for Apps")).toBeInTheDocument();
    act(lock);
    expect(view.queryByPlaceholderText("Search for Apps")).toBeNull();
});

it("keeps toolbar writes disabled while the first lock snapshot is pending", async () => {
    const { requestEntryLockInfoOnce } = await import(
        "../../utils/fieldLockIndicator"
    );
    let resolveSnapshot!: (snapshot: unknown) => void;
    vi.mocked(visualBuilderPostMessage!.send).mockReturnValueOnce(
        new Promise((resolve) => {
            resolveSnapshot = resolve;
        })
    );
    const request = requestEntryLockInfoOnce({
        ...scope,
        contentTypeUid: "page",
    });
    FieldSchemaMap.setFieldSchema("page", {
        field: {
            uid: "field",
            display_name: "Field",
            data_type: "link",
        } as never,
    });
    const editableElement = document.createElement("div");
    const view = render(
        <FieldToolbar
            eventDetails={{
                editableElement,
                fieldMetadata: metadata,
                cslpData: metadata.cslpValue,
            }}
            hideOverlay={vi.fn()}
        />
    );
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const edit = view.getByTestId(
        "visual-builder__focused-toolbar__multiple-field-toolbar__edit-button"
    );
    expect(edit).toBeDisabled();
    expect(view.getByTestId("visual-builder-form")).not.toBeDisabled();
    // Comments are allowed while locked, so a pending lock read does not hide them.
    expect(
        view.queryByTestId(
            "visual-builder__focused-toolbar__multiple-field-toolbar__comment-button"
        ) ??
            view.queryByTestId(
                "visual-builder__focused-toolbar__multiple-field-toolbar__comment-button-loading"
            )
    ).not.toBeNull();
    await act(async () => {
        resolveSnapshot({ fieldLockInfo: {}, editRestrictions: {} });
        await request;
    });
    expect(edit).not.toBeDisabled();
});
