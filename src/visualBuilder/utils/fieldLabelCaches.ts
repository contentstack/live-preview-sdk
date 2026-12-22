import { CslpData } from "../../cslp/types/cslp.types";
import { createCachedFetch } from "./createCachedFetch";
import { hasPostMessageError } from "./errorHandling";
import { VisualBuilderPostMessageEvents } from "./types/postMessage.types";
import visualBuilderPostMessage from "./visualBuilderPostMessage";

export interface ReferenceParentMap {
    [entryUid: string]: {
        contentTypeUid: string;
        contentTypeTitle: string;
        referenceFieldName: string;
    }[];
}

const FIELD_LABEL_CACHE_TTL_MS = 10000;
const CONTENT_TYPE_NAME_CACHE_TTL_MS = 30000;

export const getFieldDisplayNames = createCachedFetch(
    async (fieldMetadata: CslpData[]) => {
        const result = await visualBuilderPostMessage?.send<{
            [k: string]: string;
        }>(
            VisualBuilderPostMessageEvents.GET_FIELD_DISPLAY_NAMES,
            fieldMetadata
        );
        return result;
    },
    (fieldMetadata) => fieldMetadata.map((item) => item.cslpValue).join("|"),
    {
        ttlMs: FIELD_LABEL_CACHE_TTL_MS,
        shouldCache: (result) =>
            Boolean(result && !hasPostMessageError(result)),
    }
);

export const getContentTypeName = createCachedFetch(
    async (contentTypeUid: string) => {
        try {
            const result = await visualBuilderPostMessage?.send<{
                contentTypeName: string;
            }>(VisualBuilderPostMessageEvents.GET_CONTENT_TYPE_NAME, {
                content_type_uid: contentTypeUid,
            });
            return result?.contentTypeName;
        } catch (e) {
            console.warn(
                "[getFieldLabelWrapper] Error getting content type name",
                e
            );
            return "";
        }
    },
    (contentTypeUid) => contentTypeUid,
    {
        ttlMs: CONTENT_TYPE_NAME_CACHE_TTL_MS,
        shouldCache: (result) => Boolean(result),
    }
);

export const getReferenceParentMap = createCachedFetch(
    async (fieldMetadata: CslpData) => {
        try {
            const result =
                (await visualBuilderPostMessage?.send<ReferenceParentMap>(
                    VisualBuilderPostMessageEvents.REFERENCE_MAP,
                    {
                        entry_uid: fieldMetadata.entry_uid,
                        content_type_uid: fieldMetadata.content_type_uid,
                        locale: fieldMetadata.locale,
                    }
                )) ?? {};
            return result;
        } catch (e) {
            console.warn(
                "[getFieldLabelWrapper] Error getting reference parent map",
                e
            );
            return {};
        }
    },
    (fieldMetadata) =>
        `${fieldMetadata.entry_uid}.${fieldMetadata.content_type_uid}.${fieldMetadata.locale}`,
    {
        ttlMs: FIELD_LABEL_CACHE_TTL_MS,
        shouldCache: (result) =>
            Boolean(result && Object.keys(result).length > 0),
    }
);

export function clearFieldLabelCaches(): void {
    getFieldDisplayNames.clearCache();
    getContentTypeName.clearCache();
    getReferenceParentMap.clearCache();
}
