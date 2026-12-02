import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchEntryPermissionsAndStageDetails } from "../fetchEntryPermissionsAndStageDetails";
import {
    isFieldBlockedByAutoDraft,
    requestEntryLockInfoOnce,
} from "../fieldLockIndicator";
import {
    clearAllEntryFieldLockInfo,
    setEntryEditRestriction,
} from "../fieldLockStore";
import { extractDetailsFromCslp } from "../../../cslp";
import visualBuilderPostMessage from "../visualBuilderPostMessage";

vi.unmock("../fetchEntryPermissionsAndStageDetails");
vi.mock("../getResolvedVariantPermissions", () => ({
    getResolvedVariantPermissions: vi.fn().mockResolvedValue({ update: true }),
}));
vi.mock("../getWorkflowStageDetails", () => ({
    getWorkflowStageDetails: vi.fn().mockResolvedValue({}),
}));
vi.mock("../visualBuilderPostMessage", () => ({
    default: { send: vi.fn(), on: vi.fn() },
}));

beforeEach(() => {
    vi.useFakeTimers();
    clearAllEntryFieldLockInfo();
    vi.clearAllMocks();
});
afterEach(() => {
    vi.useRealTimers();
});

it("keeps permissions and write actions pending until the entry lock snapshot resolves", async () => {
    let resolveSnapshot!: (data: unknown) => void;
    vi.mocked(visualBuilderPostMessage!.send).mockReturnValueOnce(
        new Promise((resolve) => {
            resolveSnapshot = resolve;
        })
    );
    const field = extractDetailsFromCslp("page.pending.en-us.title");
    let ready = false;
    const fetching = fetchEntryPermissionsAndStageDetails({
        entryUid: "pending",
        contentTypeUid: "page",
        locale: "en-us",
        fieldPathWithIndex: "title",
    }).then(() => {
        ready = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(ready).toBe(false);
    expect(isFieldBlockedByAutoDraft(field)).toBe(true);
    expect(
        isFieldBlockedByAutoDraft(
            extractDetailsFromCslp("page.other.en-us.title")
        )
    ).toBe(false);
    resolveSnapshot({
        fieldLockInfo: {},
        editRestrictions: { "pending:en-us": "entryLocked" },
    });
    await fetching;
    expect(ready).toBe(true);
    expect(isFieldBlockedByAutoDraft(field)).toBe(true);
});

it.each([false, true])(
    "keeps the 1500ms timeout and allows a silent parent only without a known restriction (%s)",
    async (locked) => {
        const entryUid = locked ? "timeout-locked" : "timeout-unlocked";
        const scope = { entryUid, contentTypeUid: "page", locale: "en-us" };
        const field = extractDetailsFromCslp(`page.${entryUid}.en-us.title`);
        vi.mocked(visualBuilderPostMessage!.send).mockReturnValueOnce(
            new Promise(() => {})
        );
        void requestEntryLockInfoOnce(scope);
        expect(isFieldBlockedByAutoDraft(field)).toBe(true);
        if (locked) setEntryEditRestriction(scope, "entryLocked");
        await vi.advanceTimersByTimeAsync(1500);
        expect(isFieldBlockedByAutoDraft(field)).toBe(locked);
    }
);

it.each([
    [
        "no listener (auto-draft off)",
        "no-listener",
        () => Promise.reject(new Error("No listener")),
    ],
    ["a failed read", "failed-read", () => Promise.resolve({ error: true })],
])(
    "answers at once on %s and does not re-arm the wait on the next hover",
    async (_, entryUid, reply) => {
        const scope = { entryUid, contentTypeUid: "page", locale: "en-us" };
        const field = extractDetailsFromCslp(`page.${entryUid}.en-us.title`);
        const send = vi.mocked(visualBuilderPostMessage!.send);
        send.mockImplementation(reply as never);
        let done = false;
        void requestEntryLockInfoOnce(scope).then(() => {
            done = true;
        });
        await vi.advanceTimersByTimeAsync(0);
        expect(done).toBe(true);
        expect(isFieldBlockedByAutoDraft(field)).toBe(false);

        // A hover right after does not ask again or hold writes.
        await requestEntryLockInfoOnce(scope);
        expect(send).toHaveBeenCalledTimes(1);

        // A later hover retries without holding writes while it waits.
        await vi.advanceTimersByTimeAsync(5000);
        send.mockReturnValueOnce(new Promise(() => {}));
        void requestEntryLockInfoOnce(scope);
        await vi.advanceTimersByTimeAsync(0);
        expect(send).toHaveBeenCalledTimes(2);
        expect(isFieldBlockedByAutoDraft(field)).toBe(false);
        send.mockReset();
    }
);
