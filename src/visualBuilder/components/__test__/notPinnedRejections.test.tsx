import React from "preact/compat";
import { act, fireEvent, render } from "@testing-library/preact";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
    expectNoUnhandledRejection,
    rejectSendWithNotPinned,
} from "../../../__test__/notPinnedRejection";
import { CslpData } from "../../../cslp/types/cslp.types";
import { ISchemaFieldMap } from "../../utils/types/index.types";
import { handleMissingThreads } from "../../generators/generateThread";
import {
    handleDeleteInstance,
    handleMoveInstance,
} from "../../utils/instanceHandlers";
import visualBuilderPostMessage from "../../utils/visualBuilderPostMessage";
import CommentIcon from "../CommentIcon";
import { EmptyBlock } from "../emptyBlock";
import { FieldLocationAppList } from "../FieldLocationAppList";
import { FieldLocationIcon } from "../FieldLocationIcon";
import { FieldRevertComponent } from "../FieldRevert/FieldRevertComponent";
import HighlightedCommentIcon from "../HighlightedCommentIcon";

vi.mock("../../utils/visualBuilderPostMessage", () => ({
    default: {
        send: vi.fn(),
        on: vi.fn(() => ({ unregister: vi.fn() })),
    },
}));

vi.mock("../../utils/getDiscussionIdByFieldMetaData", () => ({
    getDiscussionIdByFieldMetaData: vi.fn().mockResolvedValue({ uid: "new" }),
}));

vi.mock("../../utils/multipleElementAddButton", () => ({
    observeParentAndFocusNewInstance: vi.fn(),
}));

vi.mock("../../generators/generateThread", async (importOriginal) => ({
    ...(await importOriginal<
        typeof import("../../generators/generateThread")
    >()),
    toggleCollabPopup: vi.fn(),
}));

const fieldMetadata = {
    entry_uid: "entry1",
    content_type_uid: "contentType1",
    fieldPathWithIndex: "field",
    cslpValue: "entry1.contentType1.en-us.field",
    locale: "en-us",
    fieldPath: "field",
    instance: { fieldPathWithIndex: "field" },
    multipleFieldMetadata: { index: 0, parentDetails: null },
} as unknown as CslpData;

const fieldSchema = {
    uid: "field",
    display_name: "Field",
    data_type: "text",
} as unknown as ISchemaFieldMap;

const app = {
    uid: "app1",
    title: "First App",
    app_installation_uid: "install1",
} as any;

let restoreSend: (() => void) | undefined;

function sendRejectsNotPinned() {
    restoreSend = rejectSendWithNotPinned(
        visualBuilderPostMessage as any
    ).restore;
}

describe("sends rejected with NOT_PINNED", () => {
    afterEach(() => {
        restoreSend?.();
        restoreSend = undefined;
        vi.clearAllMocks();
    });

    test("opening the highlighted comment modal", async () => {
        sendRejectsNotPinned();
        const { container } = render(
            <HighlightedCommentIcon
                data={{ fieldMetadata, fieldSchema, absolutePath: "a" } as any}
            />
        );

        await expectNoUnhandledRejection(() => {
            fireEvent.click(container.querySelector(".collab-icon")!);
        });
    });

    test("opening the comment modal from the toolbar", async () => {
        sendRejectsNotPinned();
        const { findByTestId } = render(
            <CommentIcon
                fieldMetadata={fieldMetadata}
                fieldSchema={fieldSchema}
            />
        );
        const button = await findByTestId(
            "visual-builder__focused-toolbar__multiple-field-toolbar__comment-button"
        );

        await expectNoUnhandledRejection(() => {
            fireEvent.click(button);
        });
    });

    test("selecting a field location app from the icon", async () => {
        sendRejectsNotPinned();
        const { getByTestId } = render(
            <FieldLocationIcon
                fieldLocationData={{ apps: [app] }}
                multipleFieldToolbarButtonClasses="x"
                handleMoreIconClick={() => {}}
                moreButtonRef={null}
                toolbarRef={{ current: document.createElement("div") }}
            />
        );

        await expectNoUnhandledRejection(() => {
            fireEvent.click(getByTestId("field-location-icon"));
        });
    });

    test("selecting a field location app from the list", async () => {
        sendRejectsNotPinned();
        const { getByText } = render(
            <FieldLocationAppList
                apps={[app, { ...app, uid: "app2", title: "Second App" }]}
                position="right"
                toolbarRef={{ current: document.createElement("div") }}
                domEditStack={[]}
                setDisplayAllApps={vi.fn()}
                displayAllApps={true}
            />
        );

        await expectNoUnhandledRejection(() => {
            fireEvent.click(getByText("Second App"));
        });
    });

    test("triggering a variant revert action", async () => {
        sendRejectsNotPinned();
        const { findByTestId } = render(
            <FieldRevertComponent
                closeDropdown={vi.fn()}
                fieldDataName="fieldDataName"
                fieldMetadata={fieldMetadata}
                isOpen={true}
                variantStatus={{
                    isAddedInstances: true,
                    isBaseModified: false,
                    isDeletedInstances: false,
                    isOrderChanged: false,
                    fieldLevelCustomizations: false,
                }}
            />
        );
        const item = await findByTestId(
            "iframe-cs-variant-field-fieldDataName-revert-added-instances"
        );

        await expectNoUnhandledRejection(() => {
            fireEvent.click(item);
        });
    });

    test("adding the first instance to an empty block", async () => {
        sendRejectsNotPinned();
        const { getByTestId } = render(
            <EmptyBlock details={{ fieldMetadata, fieldSchema }} />
        );

        await expectNoUnhandledRejection(async () => {
            fireEvent.click(
                getByTestId("visual-builder__empty-block-add-button")
            );
            await act(async () => {
                await new Promise((resolve) => setTimeout(resolve, 0));
            });
        });
    });

    test("deleting and moving an instance", async () => {
        sendRejectsNotPinned();

        await expectNoUnhandledRejection(() => {
            handleDeleteInstance(fieldMetadata);
            handleMoveInstance(fieldMetadata, "next");
        });
    });

    test("reporting missing threads", async () => {
        sendRejectsNotPinned();

        await expectNoUnhandledRejection(() => {
            handleMissingThreads({
                payload: { isElementPresent: false },
                threadUids: ["t1"],
            } as any);
        });
    });
});
