/**
 * @vitest-environment jsdom
 */

import { vi } from "vitest";

describe("handleWebCompare", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    test("should register each timeline handler once when called twice", async () => {
        const { default: timelinePostMessage } = await import(
            "../../timelinePostMessage/timelinePostMessage"
        );
        const onSpy = vi.spyOn(timelinePostMessage!, "on");
        const { handleWebCompare } = await import("../compare");

        handleWebCompare();
        handleWebCompare();

        const events = onSpy.mock.calls.map(([event]) => event);
        expect(events.length).toBeGreaterThan(0);
        expect(new Set(events).size).toBe(events.length);
    });
});
