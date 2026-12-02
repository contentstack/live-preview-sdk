import classNames from "classnames";
import { CslpData } from "../../cslp/types/cslp.types";
import { visualBuilderStyles } from "../visualBuilder.style";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";
import { observeParentAndFocusNewInstance } from "../utils/multipleElementAddButton";
import { ISchemaFieldMap } from "../utils/types/index.types";
import { VisualBuilderPostMessageEvents } from "../utils/types/postMessage.types";
import React, { useEffect, useState } from "preact/compat";
import { startCase, toLower } from "lodash-es";
import { getDOMEditStack } from "../utils/getCsDataOfElement";
import { subscribeEntryFieldLockInfo } from "../utils/fieldLockStore";
import {
    isFieldWriteBlocked,
    isFieldBlockedByAutoDraft,
    requestEntryLockInfoOnce,
} from "../utils/fieldLockIndicator";
import { DATA_CSLP_ATTR_SELECTOR } from "../utils/constants";
import { isFieldLockRefused } from "../utils/fieldLockRefused";

interface EmptyBlockProps {
    details: {
        fieldMetadata: CslpData;
        fieldSchema: ISchemaFieldMap;
    };
}

export function EmptyBlock(props: EmptyBlockProps): JSX.Element {
    const { details } = props;
    const [blocked, setBlocked] = useState(() =>
        isFieldWriteBlocked(details.fieldMetadata)
    );
    useEffect(() => {
        const update = () =>
            setBlocked(isFieldWriteBlocked(details.fieldMetadata));
        update();
        const unsubscribe = subscribeEntryFieldLockInfo(update);
        // Nothing else asks before a hover: a fresh canvas would show Add enabled on a locked entry.
        const { entry_uid, content_type_uid, locale, variant } =
            details.fieldMetadata;
        if (entry_uid && content_type_uid && locale) {
            void requestEntryLockInfoOnce({
                entryUid: entry_uid,
                contentTypeUid: content_type_uid,
                locale,
                ...(variant ? { variantUid: variant } : {}),
            });
        }
        return unsubscribe;
    }, [details.fieldMetadata]);

    const blockParentName = details.fieldSchema.display_name;

    async function sendAddInstanceEvent({
        currentTarget,
    }: {
        currentTarget: HTMLButtonElement;
    }) {
        // A peer holds this field or its entry is restricted: the same no-op a click on a
        // blocked field gets in the click listener.
        if (isFieldBlockedByAutoDraft(details.fieldMetadata)) return;

        // Resolve the field by its cslp, not the button's DOM position: a portal
        // render would yield an empty stack and silently skip the lock claim.
        const fieldElement =
            document.querySelector(
                `[${DATA_CSLP_ATTR_SELECTOR}="${details.fieldMetadata.cslpValue}"]`
            ) ?? currentTarget;

        // The empty-state add never selects the field, so nothing else claims the
        // lock. Fire and forget: the parent does not await the claim either.
        const DOMEditStack = getDOMEditStack(fieldElement);
        // An empty stack reads as a deselect on the parent and would RELEASE the lock.
        if (DOMEditStack.length) {
            visualBuilderPostMessage?.send(
                VisualBuilderPostMessageEvents.FOCUS_FIELD,
                { DOMEditStack }
            );
        }

        try {
            const response = await visualBuilderPostMessage?.send(
                VisualBuilderPostMessageEvents.ADD_INSTANCE,
                {
                    fieldMetadata: details.fieldMetadata,
                    index: 0,
                }
            );
            // A collaborator holds the field: no instance is coming to focus. Nothing
            // to release either: the refusal is the answer to the FOCUS_FIELD claim
            // above, so the parent already holds nothing for this field.
            if (isFieldLockRefused(response)) return;
        } catch (error) {
            console.error("Visual Builder: Failed to add instance", error);
            return;
        }

        if (isFieldBlockedByAutoDraft(details.fieldMetadata)) return;
        observeParentAndFocusNewInstance({
            parentCslp: details.fieldMetadata.cslpValue,
            index: 0,
        });
    }

    return (
        <div
            className={classNames(
                "visual-builder__empty-block",
                visualBuilderStyles()["visual-builder__empty-block"]
            )}
        >
            <div
                className={classNames(
                    "visual-builder__empty-block-title",
                    visualBuilderStyles()["visual-builder__empty-block-title"]
                )}
            >
                This page doesn’t have any{" "}
                <span
                    className={classNames(
                        "visual-builder__empty-block-field-name",
                        visualBuilderStyles()[
                            "visual-builder__empty-block-field-name"
                        ]
                    )}
                >
                    {startCase(toLower(blockParentName))}
                </span>{" "}
                added. Click the button below to add one.
            </div>
            <button
                className={classNames(
                    "visual-builder__empty-block-add-button",
                    visualBuilderStyles()[
                        "visual-builder__empty-block-add-button"
                    ]
                )}
                disabled={blocked}
                onClick={sendAddInstanceEvent}
                type="button"
                data-testid="visual-builder__empty-block-add-button"
            >
                <span
                    className={classNames(
                        "visual-builder__empty-block-plus-icon",
                        visualBuilderStyles()[
                            "visual-builder__empty-block-plus-icon"
                        ]
                    )}
                >
                    +
                </span>
                &nbsp; Add {blockParentName}
            </button>
        </div>
    );
}
