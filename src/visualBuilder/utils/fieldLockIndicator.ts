import { VisualBuilder } from "..";
import {
    getEntryEditRestriction,
    getEntryFieldLockInfo,
    isEntryLockInfoPending,
    setEntryLockInfoPending,
} from "./fieldLockStore";
import { getEntryLockInfo } from "./getEntryLockInfo";
import type {
    EntryEditRestriction,
    EntryFieldLock,
    EntryLockScope,
} from "./fieldLockStore";
import type { CslpData } from "../../cslp/types/cslp.types";

type FieldMetadataForLock = Pick<
    CslpData,
    "entry_uid" | "locale" | "variant" | "fieldPath" | "fieldPathWithIndex"
> &
    Partial<Pick<CslpData, "instance">>;

/** A lock counts as a peer lock when it is locked and not the current user's. */
function asPeerLock(lock: EntryFieldLock | undefined): EntryFieldLock | null {
    return lock?.isLocked && lock.isOwn !== true ? lock : null;
}

type FieldMetadataForContainerLock = Pick<
    CslpData,
    "entry_uid" | "locale" | "variant" | "fieldPathWithIndex"
>;

function getScopeLocks(fieldMetadata: FieldMetadataForContainerLock) {
    return getEntryFieldLockInfo({
        entryUid: fieldMetadata.entry_uid,
        locale: fieldMetadata.locale,
        ...(fieldMetadata.variant ? { variantUid: fieldMetadata.variant } : {}),
    });
}

/** First peer lock on `path`, inside it, or on a container above it. */
function findPeerLockAround(
    scopeLocks: Record<string, EntryFieldLock>,
    path: string
): EntryFieldLock | null {
    for (const lockedPath of Object.keys(scopeLocks)) {
        if (
            lockedPath === path ||
            path.startsWith(lockedPath + ".") ||
            lockedPath.startsWith(path + ".")
        ) {
            const peer = asPeerLock(scopeLocks[lockedPath]);
            if (peer) return peer;
        }
    }
    return null;
}

/**
 * Returns the peer lock (a lock held by another user) for a field, or null when
 * the field is unlocked or locked by the current user. Reads the SDK mirror the
 * parent keeps in sync; the parent stamps `isOwn`. The lock display is now
 * hover-driven (see mouseHover), so this is the single source consumers call on
 * hover/click rather than a persistent page-wide paint.
 *
 * Container fields propagate the lock, mirroring the entry editor's
 * useContainerFieldLock: a peer lock on an ancestor disables its descendants
 * and a peer lock on a descendant disables the ancestor. Mirror keys are cslp
 * index-form. An instance element (`buckets.1`) is matched on its own path, so
 * a peer inside a sibling instance leaves it free; structural actions use
 * `getPeerLockForContainer` instead.
 */
export function getPeerLockForField(
    fieldMetadata: FieldMetadataForLock
): EntryFieldLock | null {
    const target =
        fieldMetadata.instance?.fieldPathWithIndex ||
        fieldMetadata.fieldPathWithIndex ||
        fieldMetadata.fieldPath;
    if (!target) return null;

    // Own path first so its holder wins over a peer in a nested or parent field.
    const scopeLocks = getScopeLocks(fieldMetadata);
    return (
        asPeerLock(scopeLocks[target]) ?? findPeerLockAround(scopeLocks, target)
    );
}

/**
 * The peer lock that blocks add / move / delete on this field's multiple
 * container: one on the container, inside any of its instances, or above it.
 * Same rule the parent enforces before it applies the change.
 */
export function getPeerLockForContainer(
    fieldMetadata: FieldMetadataForContainerLock
): EntryFieldLock | null {
    if (!fieldMetadata.fieldPathWithIndex) return null;
    return findPeerLockAround(
        getScopeLocks(fieldMetadata),
        fieldMetadata.fieldPathWithIndex
    );
}

/** Tooltip / label text for a field a collaborator holds. */
export function peerLockMessage(lock: EntryFieldLock): string {
    return `This field is locked by ${lockAvatarInfo(lock).name || "another user"}`;
}

export const ENTRY_RESTRICTION_MESSAGES: Record<EntryEditRestriction, string> = {
    olderVersion:
        "You're viewing an older version of this entry. Switch to the latest version to edit.",
    entryLocked:
        "This entry was updated by someone else. Reload the entry to keep editing.",
    contentTypeUpdated:
        "This entry's content type was changed. Reload the entry to keep editing.",
    contentTypeDeleted:
        "This entry's content type was deleted. It can no longer be edited here.",
    autoDraftDisabled:
        "Auto-draft is disabled for this stack.",
    unlocalized:
        "This entry isn't localized in this language yet. Save it from the form to localize it, then edit here.",
    unsavedVariant:
        "This variant hasn't been saved yet. Save it from the form to edit this field here.",
};

const HARD_ENTRY_EDIT_RESTRICTIONS: ReadonlySet<EntryEditRestriction> = new Set(
    [
        "entryLocked",
        "contentTypeUpdated",
        "contentTypeDeleted",
        "autoDraftDisabled",
    ]
);

const getFieldEntryRestrictions = (
    fieldMetadata: FieldMetadataForLock
) => {
    const scope = {
        entryUid: fieldMetadata.entry_uid,
        locale: fieldMetadata.locale,
    };
    const activeVariant = VisualBuilder.VisualBuilderGlobalState.value.variant;
    return [
        fieldMetadata.variant
            ? getEntryEditRestriction({
                  ...scope,
                  variantUid: fieldMetadata.variant,
              })
            : null,
        getEntryEditRestriction(scope),
        activeVariant
            ? getEntryEditRestriction({ ...scope, variantUid: activeVariant })
            : null,
    ];
};

/** Hard restrictions also cover fields inherited by the active canvas variant. */
export const getHardEntryEditRestrictionForField = (
    fieldMetadata: FieldMetadataForLock
): string | null => {
    const restriction = getFieldEntryRestrictions(fieldMetadata).find(
        (reason) => reason && HARD_ENTRY_EDIT_RESTRICTIONS.has(reason)
    );
    return restriction ? ENTRY_RESTRICTION_MESSAGES[restriction] : null;
};

/** Hard restrictions win; softer restrictions keep their field/base lookup. */
export function getEntryEditRestrictionForField(
    fieldMetadata: FieldMetadataForLock
): string | null {
    const hardRestriction = getHardEntryEditRestrictionForField(fieldMetadata);
    if (hardRestriction) return hardRestriction;
    const [fieldRestriction, baseRestriction] =
        getFieldEntryRestrictions(fieldMetadata);
    const restriction = fieldRestriction ?? baseRestriction;
    return restriction ? ENTRY_RESTRICTION_MESSAGES[restriction] : null;
}

/** The initial lock read blocks writes until it settles or the bounded wait expires. */
export const isFieldLockInfoPending = (
    fieldMetadata: FieldMetadataForLock
): boolean => {
    const scope = {
        entryUid: fieldMetadata.entry_uid,
        locale: fieldMetadata.locale,
    };
    const activeVariant = VisualBuilder.VisualBuilderGlobalState.value.variant;
    return [undefined, fieldMetadata.variant, activeVariant || undefined].some(
        (variantUid) =>
            isEntryLockInfoPending({
                ...scope,
                ...(variantUid ? { variantUid } : {}),
            })
    );
};

/** Activation guards for hard restrictions leave existing softer behavior intact. */
export const isFieldWriteBlocked = (fieldMetadata: FieldMetadataForLock): boolean =>
    isFieldLockInfoPending(fieldMetadata) ||
    Boolean(getHardEntryEditRestrictionForField(fieldMetadata)) ||
    Boolean(getPeerLockForField(fieldMetadata));

/** True when auto-draft blocks editing this field: a peer lock or an entry restriction. */
export function isFieldBlockedByAutoDraft(
    fieldMetadata: FieldMetadataForLock
): boolean {
    return (
        isFieldLockInfoPending(fieldMetadata) ||
        Boolean(getEntryEditRestrictionForField(fieldMetadata)) ||
        Boolean(getPeerLockForField(fieldMetadata))
    );
}

/** Avatar display (initials + colour + full name) for a lock's holder. */
export function lockAvatarInfo(lock: EntryFieldLock): {
    initials: string;
    color: string;
    name: string;
} {
    const user = lock.user ?? { uid: "" };
    let initials = "?";
    if (typeof user.initials === "string" && user.initials.trim()) {
        initials = user.initials.trim();
    } else if (typeof user.name === "string" && user.name.trim()) {
        initials = user.name.trim().slice(0, 2).toUpperCase();
    }
    const color =
        typeof user.avatarColor === "string" && user.avatarColor
            ? user.avatarColor
            : "#6c5ce7";
    const name = typeof user.name === "string" ? user.name : "";
    return { initials, color, name };
}

/** Entries whose snapshot has already been requested this session. */
const requestedScopes = new Set<string>();
/** Snapshot requests still in flight, so a caller can wait for the first one. */
const inFlightRequests = new Map<string, Promise<void>>();
/** Entries asked at least once: only the first ask holds writes while it waits. */
const attemptedScopes = new Set<string>();
/** After an unanswered ask (auto-draft off, or a failed read), wait this long before asking again. */
const RETRY_AFTER_NO_ANSWER_MS = 5000;

const requestKey = (scope: Omit<EntryLockScope, "contentTypeUid">): string =>
    `${scope.entryUid}.${scope.locale}${
        scope.variantUid ? `.${scope.variantUid}` : ""
    }`;

/** Forgets every snapshot request; for tests, whose canvases share this module. */
export function resetEntryLockInfoRequests(): void {
    requestedScopes.clear();
    inFlightRequests.clear();
    attemptedScopes.clear();
}

/**
 * Requests an entry's lock snapshot at most once (the parent pushes deltas after,
 * so re-asking is unnecessary) to seed the SDK mirror. Safe to call on every
 * hover — it de-dupes per entry scope. A transient failure is not cached: the
 * scope is released so a later hover retries, otherwise one blip would silence
 * lock info for that entry for the whole session.
 */
export async function requestEntryLockInfoOnce(
    scope: EntryLockScope
): Promise<void> {
    const key = requestKey(scope);
    if (requestedScopes.has(key) || inFlightRequests.has(key)) {
        await inFlightRequests.get(key);
        return;
    }
    requestedScopes.add(key);
    // A retry must not hold writes again: keystrokes in an open field would be dropped meanwhile.
    const isFirstAttempt = !attemptedScopes.has(key);
    attemptedScopes.add(key);
    if (isFirstAttempt) setEntryLockInfoPending(scope, true);

    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 1500);
    });
    const snapshot = getEntryLockInfo(scope).then((result) => {
        if (result !== null) return;
        // No answer: the parent has no listener (auto-draft off) or the read failed. Go on at
        // once, as before, and ask again on a later hover at most every few seconds.
        setTimeout(
            () => requestedScopes.delete(key),
            RETRY_AFTER_NO_ANSWER_MS
        );
    });
    // Older parents can omit this event. Keep the existing bounded wait, but never
    // clear a restriction when it expires; later snapshots/deltas remain authoritative.
    const request = Promise.race([snapshot, timeout]).finally(() => {
        clearTimeout(timer);
        inFlightRequests.delete(key);
        if (isFirstAttempt) setEntryLockInfoPending(scope, false);
    });
    inFlightRequests.set(key, request);
    await request;
}

/**
 * Waits (bounded) for this scope's first snapshot if it is still in flight. Inline editing calls
 * this so a fresh canvas does not open a field for editing before an entry restriction arrives.
 */
export async function waitForEntryLockInfo(
    scope: Omit<EntryLockScope, "contentTypeUid">,
    timeoutMs = 1500
): Promise<void> {
    const request = inFlightRequests.get(requestKey(scope));
    if (!request) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
        request,
        new Promise<void>((resolve) => {
            timer = setTimeout(resolve, timeoutMs);
        }),
    ]);
    clearTimeout(timer);
}
