import { CslpData } from "../../cslp/types/cslp.types";
import { CslpData as CslpDataUtil } from "../../utils/cslpdata";
import getChildrenDirection from "../utils/getChildrenDirection";
import {
    ALLOWED_MODAL_EDITABLE_FIELD,
    ALLOWED_REPLACE_FIELDS,
} from "../utils/constants";
import { getFieldType } from "../utils/getFieldType";
import { getFieldData } from "../utils/getFieldData";
import {
    handleDeleteInstance,
    handleMoveInstance,
} from "../utils/instanceHandlers";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";
import { FieldDataType, ISchemaFieldMap } from "../utils/types/index.types";
import { VisualBuilderPostMessageEvents } from "../utils/types/postMessage.types";
import {
    CaretIcon,
    DeleteIcon,
    MoveLeftIcon,
    MoveRightIcon,
    ReplaceAssetIcon,
} from "./icons";
import { fieldIcons } from "./icons/fields";
import classNames from "classnames";
import { visualBuilderStyles } from "../visualBuilder.style";
import CommentIcon from "./CommentIcon";
import React, { useEffect, useState, useRef } from "preact/compat";
import { FieldSchemaMap } from "../utils/fieldSchemaMap";
import { isFieldDisabled } from "../utils/isFieldDisabled";
import { IReferenceContentTypeSchema } from "../../cms/types/contentTypeSchema.types";
import { VisualBuilderCslpEventDetails } from "../types/visualBuilder.types";
import { FormIcon } from "./icons";
import { getDOMEditStack } from "../utils/getCsDataOfElement";
import { VariantIcon } from "./icons/variant";
import {
    BASE_VARIANT_STATUS,
    getFieldVariantStatus,
    IVariantStatus,
    VariantRevertDropdown,
} from "./FieldRevert/FieldRevertComponent";
import { LoadingIcon } from "./icons/loading";
import { EntryPermissions } from "../utils/getEntryPermissions";
import { FieldLocationAppList } from "./FieldLocationAppList";
import { FieldLocationIcon } from "./FieldLocationIcon";
import { WorkflowStageDetails } from "../utils/getWorkflowStageDetails";
import {
    getEntryEditRestrictionForField,
    getPeerLockForContainer,
    peerLockMessage,
} from "../utils/fieldLockIndicator";
import { subscribeEntryFieldLockInfo } from "../utils/fieldLockStore";
import { ResolvedVariantPermissions } from "../utils/getResolvedVariantPermissions";
import { isCustomFieldMultipleInstance as checkIsCustomFieldMultipleInstance } from "../utils/isCustomFieldMultipleInstance";
import {
    isFieldLockRefused,
    isFieldStillSelected,
} from "../utils/fieldLockRefused";

export type FieldDetails = Pick<
    VisualBuilderCslpEventDetails,
    "editableElement" | "fieldMetadata"
>;

const TOOLTIP_TOP_EDGE_BUFFER = 96;

interface MultipleFieldToolbarProps {
    eventDetails: VisualBuilderCslpEventDetails;
    hideOverlay: () => void;
    isVariant?: boolean;
    entryPermissions?: EntryPermissions | undefined;
    entryWorkflowStageDetails?: WorkflowStageDetails | undefined;
    resolvedVariantPermissions?: ResolvedVariantPermissions | undefined;
}

/**
 * Sends a replace request and deselects the field if the parent refuses it for
 * a collaborator's lock, so the toolbar does not linger on a field we cannot
 * edit.
 */
async function sendReplaceRequest(
    fieldMetadata: CslpData,
    request: Promise<unknown> | undefined,
    hideOverlay: () => void
): Promise<void> {
    try {
        const response = await request;
        if (
            isFieldLockRefused(response) &&
            isFieldStillSelected(fieldMetadata.cslpValue)
        ) {
            hideOverlay();
        }
    } catch (error) {
        console.error(
            "Visual Builder: Failed to open the replace modal",
            error
        );
    }
}

function handleReplaceAsset(fieldMetadata: CslpData, hideOverlay: () => void) {
    // TODO avoid sending whole fieldMetadata
    return sendReplaceRequest(
        fieldMetadata,
        visualBuilderPostMessage?.send(
            VisualBuilderPostMessageEvents.OPEN_ASSET_MODAL,
            {
                fieldMetadata,
            }
        ),
        hideOverlay
    );
}

function handleReplaceReference(
    fieldMetadata: CslpData,
    hideOverlay: () => void
) {
    const isMultipleInstance =
        fieldMetadata.multipleFieldMetadata.index > -1 &&
        fieldMetadata.fieldPathWithIndex ===
            fieldMetadata.multipleFieldMetadata.parentDetails?.parentPath;
    const entryPath = isMultipleInstance
        ? fieldMetadata.instance.fieldPathWithIndex
        : fieldMetadata.fieldPathWithIndex;

    return sendReplaceRequest(
        fieldMetadata,
        visualBuilderPostMessage?.send(
            VisualBuilderPostMessageEvents.OPEN_REFERENCE_MODAL,
            {
                entry_uid: fieldMetadata.entry_uid,
                content_type_uid: fieldMetadata.content_type_uid,
                locale: fieldMetadata.locale,
                // The parent derives the field lock path from the variant entry.
                variant: fieldMetadata.variant,
                fieldPath: fieldMetadata.fieldPath,
                fieldPathWithIndex: fieldMetadata.fieldPathWithIndex,
                entryPath,
            }
        ),
        hideOverlay
    );
}

/**
 * A site may tag each file of a multiple file field by one of its asset's keys
 * (`images.1.url`) instead of the instance (`images.1`). The cslp then carries no
 * trailing index, so it reads as the whole field: no move or delete, and the
 * instance path the handlers send is wrong (`images.1.url.1`). Read it as the
 * instance it belongs to. The segment before the index must be the file field and
 * the last one must not be: a whole file field inside a multiple group
 * (`group.1.url`, or `file.1.file` when both share a uid) stays whole.
 */
function toFileInstanceMetadata(
    fieldMetadata: CslpData,
    fieldUid: string
): CslpData {
    const segments = fieldMetadata.instance.fieldPathWithIndex.split(".");
    const index = segments.at(-2);
    if (
        segments.at(-3) !== fieldUid ||
        segments.at(-1) === fieldUid ||
        index === undefined ||
        !/^\d+$/.test(index)
    ) {
        return fieldMetadata;
    }
    return {
        ...fieldMetadata,
        fieldPath: fieldMetadata.fieldPath.split(".").slice(0, -1).join("."),
        fieldPathWithIndex: segments.slice(0, -2).join("."),
        instance: { fieldPathWithIndex: segments.slice(0, -1).join(".") },
    };
}

function handleEdit(fieldMetadata: CslpData) {
    visualBuilderPostMessage?.send(
        VisualBuilderPostMessageEvents.OPEN_FIELD_EDIT_MODAL,
        { fieldMetadata }
    );
}

function handleFormFieldFocus(eventDetails: VisualBuilderCslpEventDetails) {
    const { editableElement } = eventDetails;
    return visualBuilderPostMessage?.send(
        VisualBuilderPostMessageEvents.FOCUS_FIELD,
        {
            DOMEditStack: getDOMEditStack(editableElement),
            toggleVisibility: true,
        }
    );
}

function FieldToolbarComponent(
    props: MultipleFieldToolbarProps
): JSX.Element | null {
    const {
        eventDetails,
        isVariant: isVariantOrParentOfVariant,
        entryPermissions,
        entryWorkflowStageDetails,
        resolvedVariantPermissions,
    } = props;
    const { fieldMetadata, editableElement: targetElement } = eventDetails;
    const [isFormLoading, setIsFormLoading] = useState(false);
    const [fieldLocationData, setFieldLocationData] = useState<any>(null);
    const [displayAllApps, setDisplayAllApps] = useState(false);
    const moreButtonRef = useRef<HTMLButtonElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [appListPosition, setAppListPosition] = useState<"left" | "right">(
        "right"
    );

    const parentPath =
        fieldMetadata?.multipleFieldMetadata?.parentDetails?.parentCslpValue ||
        "";
    const isVariant = !!fieldMetadata?.variant || isVariantOrParentOfVariant;
    const direction = getChildrenDirection(targetElement, parentPath);
    const [fieldSchema, setFieldSchema] = useState<ISchemaFieldMap | null>(
        null
    );
    const [fieldVariantStatus, setFieldVariantStatus] =
        useState<IVariantStatus>(BASE_VARIANT_STATUS);
    const [isOpenVariantRevert, setIsOpenVariantRevert] =
        useState<boolean>(false);

    let isModalEditable = false;
    let isReplaceAllowed = false;
    let isMultiple = false;
    let Icon = null;
    let fieldType = null;
    let isWholeMultipleField = false;
    let isMultipleSelect = false;
    let isTaxonomyField = false;
    let isTagsField = false;
    const APP_LIST_MIN_WIDTH = 230;

    const [restrictionReason, setRestrictionReason] = useState(() =>
        getEntryEditRestrictionForField(fieldMetadata)
    );
    const [containerPeerLock, setContainerPeerLock] = useState(() =>
        getPeerLockForContainer(fieldMetadata)
    );
    useEffect(() => {
        const update = () => {
            setRestrictionReason(getEntryEditRestrictionForField(fieldMetadata));
            setContainerPeerLock(getPeerLockForContainer(fieldMetadata));
        };
        update();
        return subscribeEntryFieldLockInfo(update);
    }, [fieldMetadata]);
    // Add / move / delete change the whole container, so a collaborator anywhere in it blocks them.
    const containerLockReason = containerPeerLock
        ? peerLockMessage(containerPeerLock)
        : null;

    // The instance a url-tagged file belongs to, once the schema says it is a multiple file field.
    const instanceMetadata =
        fieldSchema &&
        getFieldType(fieldSchema) === FieldDataType.FILE &&
        fieldSchema.multiple
            ? toFileInstanceMetadata(fieldMetadata, fieldSchema.uid)
            : fieldMetadata;

    let disableFieldActions = Boolean(restrictionReason);
    let isCustomFieldMultipleInstance = false;
    let isCustomFieldWholeMultiple = false;
    if (fieldSchema) {
        const { isDisabled } = isFieldDisabled(
            fieldSchema,
            {
                editableElement: targetElement,
                fieldMetadata,
            },
            resolvedVariantPermissions,
            entryPermissions,
            entryWorkflowStageDetails,
        );
        disableFieldActions = isDisabled || Boolean(restrictionReason);

        fieldType = getFieldType(fieldSchema);

        Icon = fieldIcons[fieldType];

        isMultiple = fieldSchema.multiple || false;
        if (fieldType === FieldDataType.REFERENCE)
            isMultiple = (fieldSchema as IReferenceContentTypeSchema)
                .field_metadata.ref_multiple;

        // field is multiple but an instance is not selected
        // instead the whole field (all instances) is selected.
        // Currently, when whole featured_blogs is selected in canvas,
        // the fieldPathWithIndex and instance.fieldPathWithIndex are the same
        // cannot rely on -1 index, as the non-negative index then refers to the index of
        // the featured_blogs block in page_components
        // It is not needed except taxanomy.
        isWholeMultipleField =
            isMultiple &&
            (instanceMetadata.fieldPathWithIndex ===
                instanceMetadata.instance.fieldPathWithIndex ||
                instanceMetadata.multipleFieldMetadata?.index === -1);

        isCustomFieldMultipleInstance = checkIsCustomFieldMultipleInstance(fieldSchema, fieldMetadata);
        isCustomFieldWholeMultiple =
            fieldType === FieldDataType.CUSTOM_FIELD && isMultiple && isWholeMultipleField;

        // A multiple Select or Taxonomy edits as one value, so a value click gets the whole-field toolbar.
        isMultipleSelect = fieldType === FieldDataType.SELECT && isMultiple;
        // Taxonomy is always multiple, so unlike Select no isMultiple check is needed.
        isTaxonomyField = fieldType === FieldDataType.TAXONOMY;
        // Entry tags are a synthetic `multiple: false` field edited as one list, so key off the type.
        isTagsField = fieldType === FieldDataType.TAGS;

        if (isCustomFieldWholeMultiple || isMultipleSelect || isTaxonomyField || isTagsField) {
            isModalEditable = true;
        } else {
            isModalEditable = ALLOWED_MODAL_EDITABLE_FIELD.includes(fieldType) && !isWholeMultipleField;
        }

        isReplaceAllowed =
            ALLOWED_REPLACE_FIELDS.includes(fieldType) && !isWholeMultipleField;
        // if (
        //     DEFAULT_MULTIPLE_FIELDS.includes(fieldType) &&
        //     isWholeMultipleField &&
        //      !isVariant
        // ) {
        //     return null;
        // }
    }

    const domEditStack=getDOMEditStack(eventDetails.editableElement) as CslpDataUtil[]


    const invertTooltipPosition =
        targetElement.getBoundingClientRect().top <= TOOLTIP_TOP_EDGE_BUFFER;

    const handleMoreIconClick = () => {
        if (toolbarRef.current) {
            const rect = toolbarRef.current.getBoundingClientRect();
            const spaceRight = window.innerWidth - rect.right;
            const spaceLeft = rect.left;
            let position = "";

            if (spaceRight < APP_LIST_MIN_WIDTH) {
                position = "left";
            } else if (spaceRight > APP_LIST_MIN_WIDTH) {
                position = "right";
            } else {
                position = spaceRight > spaceLeft ? "right" : "left";
            }
            setAppListPosition(position as "left" | "right");
        }

        setDisplayAllApps(!displayAllApps);
    };

    const editButton = Icon ? (
        <button
            data-testid="visual-builder__focused-toolbar__multiple-field-toolbar__edit-button"
            className={classNames(
                "visual-builder__button visual-builder__button--secondary visual-builder__button--edit",
                visualBuilderStyles()["visual-builder__button"],
                visualBuilderStyles()["visual-builder__button--secondary"],
                visualBuilderStyles()["visual-builder__button--edit"],
                visualBuilderStyles()["visual-builder__tooltip"],
                {
                    "visual-builder__tooltip--bottom": invertTooltipPosition,
                    [visualBuilderStyles()["visual-builder__tooltip--bottom"]]:
                        invertTooltipPosition,
                }
            )}
            data-tooltip={"Edit"}
            onClick={(e) => {
                // TODO the listener for field path is attached to the common parent requiring
                // propagation to be stopped, should ideally only attach onClick to fieldpath dropdown
                e.preventDefault();
                e.stopPropagation();
                // Multiple Select, Taxonomy and Tags are edited as one value; a value click must not bind to its index
                handleEdit(
                    isMultipleSelect || isTaxonomyField || isTagsField
                        ? {
                              ...fieldMetadata,
                              instance: {
                                  ...fieldMetadata.instance,
                                  fieldPathWithIndex:
                                      fieldMetadata.fieldPathWithIndex,
                              },
                              multipleFieldMetadata: {
                                  ...fieldMetadata.multipleFieldMetadata,
                                  index: -1,
                              },
                          }
                        : fieldMetadata
                );
            }}
            disabled={disableFieldActions}
        >
            <Icon />
        </button>
    ) : null;

    const replaceButton = fieldType ? (
        <button
            className={classNames(
                "visual-builder__replace-button visual-builder__button visual-builder__button--secondary",
                visualBuilderStyles()["visual-builder__button"],
                visualBuilderStyles()["visual-builder__button--secondary"],
                visualBuilderStyles()["visual-builder__tooltip"],
                {
                    "visual-builder__tooltip--bottom": invertTooltipPosition,
                    [visualBuilderStyles()["visual-builder__tooltip--bottom"]]:
                        invertTooltipPosition,
                }
            )}
            data-tooltip={"Replace"}
            data-testid={`visual-builder-replace-${fieldType}`}
            onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (fieldType === FieldDataType.REFERENCE) {
                    void handleReplaceReference(
                        fieldMetadata,
                        props.hideOverlay
                    );
                    return;
                } else if (fieldType === FieldDataType.FILE) {
                    void handleReplaceAsset(
                        instanceMetadata,
                        props.hideOverlay
                    );
                    return;
                }
            }}
            disabled={disableFieldActions}
        >
            <ReplaceAssetIcon />
        </button>
    ) : null;

    const formButton = (
        <button
            className={classNames(
                "visual-builder__replace-button visual-builder__button visual-builder__button--secondary",
                visualBuilderStyles()["visual-builder__button"],
                visualBuilderStyles()["visual-builder__button--secondary"],
                visualBuilderStyles()["visual-builder__tooltip"],
                {
                    "visual-builder__tooltip--bottom": invertTooltipPosition,
                    [visualBuilderStyles()["visual-builder__tooltip--bottom"]]:
                        invertTooltipPosition,
                },
                {
                    [visualBuilderStyles()[
                        "visual-builder__button--comment-loader"
                    ]]: isFormLoading,
                    "visual-builder__button--comment-loader": isFormLoading,
                }
            )}
            data-tooltip={"Form"}
            data-testid={`visual-builder-form`}
            onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsFormLoading(true);
                try {
                    await handleFormFieldFocus(eventDetails);
                } finally {
                    setIsFormLoading(false);
                }
            }}
            disabled={isFormLoading}
        >
            {isFormLoading ? <LoadingIcon /> : <FormIcon />}
        </button>
    );

    const toggleVariantDropdown = () => {
        setIsOpenVariantRevert(!isOpenVariantRevert);
    };

    const closeVariantDropdown = () => {
        setIsOpenVariantRevert(false);
    };

    const variantButton = (
        <button
            className={classNames(
                "visual-builder__variant-button visual-builder__button visual-builder__button--secondary",
                visualBuilderStyles()["visual-builder__button"],
                visualBuilderStyles()["visual-builder__button--secondary"],
                visualBuilderStyles()["visual-builder__tooltip"],
                visualBuilderStyles()["visual-builder__variant-button"],
                {
                    "visual-builder__tooltip--bottom": invertTooltipPosition,
                    [visualBuilderStyles()["visual-builder__tooltip--bottom"]]:
                        invertTooltipPosition,
                }
            )}
            data-tooltip={"Variant Revert"}
            data-testid={`visual-builder-canvas-variant-revert`}
            onClick={toggleVariantDropdown}
        >
            <VariantIcon />
            <CaretIcon open={isOpenVariantRevert} />
        </button>
    );

    // The page's markup can't say how many instances the field holds (a url-tagged
    // file's cell has its row's cells as siblings), so read the count from the entry.
    const instancesPath = instanceMetadata.fieldPathWithIndex;
    const [instanceCount, setInstanceCount] = useState<number | null>(null);
    useEffect(() => {
        setInstanceCount(null);
        if (!isMultiple || isWholeMultipleField) return;
        let stale = false;
        getFieldData(fieldMetadata, instancesPath)
            .then((value) => {
                if (!stale)
                    setInstanceCount(Array.isArray(value) ? value.length : null);
            })
            // Unknown count: leave move right enabled; VE ignores a move past the end.
            .catch(() => {});
        return () => {
            stale = true;
        };
    }, [fieldMetadata, instancesPath, isMultiple, isWholeMultipleField]);

    const indexOfElement = instanceMetadata.multipleFieldMetadata?.index;

    const disableMoveLeft = indexOfElement === 0; // first element
    const disableMoveRight =
        instanceCount !== null && indexOfElement === instanceCount - 1; // last element

    useEffect(() => {
        async function fetchFieldSchema() {
            const fieldSchema = await FieldSchemaMap.getFieldSchema(
                fieldMetadata.content_type_uid,
                fieldMetadata.fieldPath
            );
            if (fieldSchema) {
                setFieldSchema(fieldSchema);
            }
            const variantStatus = await getFieldVariantStatus(fieldMetadata);
            setFieldVariantStatus(variantStatus ?? BASE_VARIANT_STATUS);
        }
        fetchFieldSchema();
    }, [fieldMetadata]);

    useEffect(() => {
        const event = visualBuilderPostMessage?.on(
            VisualBuilderPostMessageEvents.DELETE_INSTANCE,
            (args: { data: { path: string } }) => {
                if (
                    args.data?.path ===
                    fieldMetadata.instance.fieldPathWithIndex
                ) {
                    props.hideOverlay();
                }
            }
        );

        return () => {
            event?.unregister();
        };
    }, []);

    useEffect(() => {
        const fetchFieldLocationData = async () => {
            try {
                const event = await visualBuilderPostMessage?.send(VisualBuilderPostMessageEvents.FIELD_LOCATION_DATA, {
                    domEditStack: getDOMEditStack(eventDetails.editableElement)
                });
               
                setFieldLocationData(event)
            } catch (error) {
                console.error('Error fetching field location data:', error);
            }
        };

        fetchFieldLocationData();
    }, [eventDetails.editableElement]);

    const multipleFieldToolbarButtonClasses = classNames(
        "visual-builder__button visual-builder__button--secondary",
        visualBuilderStyles()["visual-builder__button"],
        visualBuilderStyles()["visual-builder__button--secondary"],
        visualBuilderStyles()["visual-builder__tooltip"],
        {
            "visual-builder__tooltip--bottom": invertTooltipPosition,
            [visualBuilderStyles()["visual-builder__tooltip--bottom"]]:
                invertTooltipPosition,
        }
    );

    if (isCustomFieldMultipleInstance) {
        return (
            <div
                className={classNames(
                    "visual-builder__field-toolbar-container",
                    visualBuilderStyles()["visual-builder__field-toolbar-container"]
                )}
            >
                <div
                    className={classNames(
                        "visual-builder__custom-field-instance-message",
                        visualBuilderStyles()["visual-builder__custom-field-instance-message"]
                    )}
                    data-testid="visual-builder__custom-field-instance-message"
                >
                    You're on a custom field item. Select the entire custom field to edit or manage it.
                </div>
            </div>
        );
    }

    return (
        <div
            className={classNames(
                "visual-builder__field-toolbar-container",
                visualBuilderStyles()["visual-builder__field-toolbar-container"]
            )}
        >
            <div
                className={classNames(
                    "visual-builder__focused-toolbar__multiple-field-toolbar",
                    visualBuilderStyles()[
                        "visual-builder__focused-toolbar__multiple-field-toolbar"
                    ]
                )}
                data-testid="visual-builder__focused-toolbar__multiple-field-toolbar"
            >
                <div
                    className={classNames(
                        "visual-builder__focused-toolbar__button-group",
                        visualBuilderStyles()[
                            "visual-builder__focused-toolbar__button-group"
                        ]
                    )}
                >
                    <>
                        {isVariant ? (
                            <VariantRevertDropdown
                                fieldDataName={fieldMetadata.fieldPathWithIndex}
                                fieldMetadata={fieldMetadata}
                                variantStatus={fieldVariantStatus}
                                isOpen={isOpenVariantRevert}
                                closeDropdown={closeVariantDropdown}
                                invertTooltipPosition={invertTooltipPosition}
                                toggleVariantDropdown={toggleVariantDropdown}
                                disabled={disableFieldActions}
                            />
                        ) : null}
                        {isMultiple && !isWholeMultipleField && !isMultipleSelect && !isTaxonomyField ? (
                            <>
                                <button
                                    data-testid="visual-builder__focused-toolbar__multiple-field-toolbar__move-left-button"
                                    className={
                                        multipleFieldToolbarButtonClasses
                                    }
                                    data-tooltip={
                                        containerLockReason ??
                                        (direction === "vertical"
                                            ? "Move up"
                                            : "Move left")
                                    }
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleMoveInstance(
                                            instanceMetadata,
                                            "previous"
                                        );
                                    }}
                                    disabled={
                                        disableFieldActions ||
                                        Boolean(containerLockReason) ||
                                        disableMoveLeft
                                    }
                                >
                                    <MoveLeftIcon
                                        className={classNames({
                                            "visual-builder__rotate--90":
                                                direction === "vertical",
                                            [visualBuilderStyles()[
                                                "visual-builder__rotate--90"
                                            ]]: direction === "vertical",
                                        })}
                                        disabled={
                                            disableFieldActions ||
                                            Boolean(containerLockReason) ||
                                            disableMoveLeft
                                        }
                                    />
                                </button>

                                <button
                                    data-testid="visual-builder__focused-toolbar__multiple-field-toolbar__move-right-button"
                                    className={
                                        multipleFieldToolbarButtonClasses
                                    }
                                    data-tooltip={
                                        containerLockReason ??
                                        (direction === "vertical"
                                            ? "Move down"
                                            : "Move right")
                                    }
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleMoveInstance(
                                            instanceMetadata,
                                            "next"
                                        );
                                    }}
                                    disabled={
                                        disableFieldActions ||
                                        Boolean(containerLockReason) ||
                                        disableMoveRight
                                    }
                                >
                                    <MoveRightIcon
                                        className={classNames({
                                            "visual-builder__rotate--90":
                                                direction === "vertical",
                                            [visualBuilderStyles()[
                                                "visual-builder__rotate--90"
                                            ]]: direction === "vertical",
                                        })}
                                        disabled={
                                            disableFieldActions ||
                                            Boolean(containerLockReason) ||
                                            disableMoveRight
                                        }
                                    />
                                </button>

                                {isModalEditable ? editButton : null}
                                {formButton}
                                {isReplaceAllowed ? replaceButton : null}

                                <button
                                    data-testid="visual-builder__focused-toolbar__multiple-field-toolbar__delete-button"
                                    className={
                                        multipleFieldToolbarButtonClasses
                                    }
                                    data-tooltip={
                                        containerLockReason ?? "Delete"
                                    }
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleDeleteInstance(instanceMetadata);
                                    }}
                                    disabled={
                                        disableFieldActions ||
                                        Boolean(containerLockReason)
                                    }
                                >
                                    <DeleteIcon />
                                </button>
                            </>
                        ) : (
                            <>
                                {isModalEditable ? editButton : null}
                                {isReplaceAllowed ? replaceButton : null}
                                {formButton}
                                {fieldSchema && !disableFieldActions ? (
                                    <CommentIcon
                                        fieldMetadata={fieldMetadata}
                                        fieldSchema={fieldSchema}
                                        invertTooltipPosition={
                                            invertTooltipPosition
                                        }
                                    />
                                ) : null}
                            </>
                        )}

                        {!disableFieldActions && (
                            <FieldLocationIcon
                                fieldLocationData={fieldLocationData}
                                multipleFieldToolbarButtonClasses={
                                    multipleFieldToolbarButtonClasses
                                }
                                handleMoreIconClick={handleMoreIconClick}
                                moreButtonRef={moreButtonRef}
                                toolbarRef={toolbarRef}
                                domEditStack={domEditStack}
                            />
                        )}
                    </>
                </div>
            </div>
            {displayAllApps && (
                <FieldLocationAppList
                    toolbarRef={toolbarRef}
                    apps={fieldLocationData?.apps || ([] as any[])}
                    position={appListPosition}
                    domEditStack={domEditStack}
                    setDisplayAllApps={setDisplayAllApps}
                    displayAllApps={displayAllApps}
                />
            )}
        </div>
    );
}

export default FieldToolbarComponent;
