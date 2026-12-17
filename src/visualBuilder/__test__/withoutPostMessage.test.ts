import { describe, expect, test, vi } from "vitest";
import { sendInitWithRetry } from "../../common/sendInitWithRetry";
import Config from "../../configManager/configManager";
import { VisualBuilder } from "..";

vi.mock("../utils/visualBuilderPostMessage", () => ({
    __esModule: true,
    default: undefined,
}));

vi.mock("../../common/sendInitWithRetry", () => ({
    sendInitWithRetry: vi.fn(),
}));

describe("VisualBuilder without a post message manager", () => {
    test("constructs without sending init", () => {
        Config.set("mode", 2);

        const builder = new VisualBuilder();

        expect(builder).toBeInstanceOf(VisualBuilder);
        expect(sendInitWithRetry).not.toHaveBeenCalled();
        builder.destroy();
    });
});
