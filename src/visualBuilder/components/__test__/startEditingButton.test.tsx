import { render, fireEvent, screen } from "@testing-library/preact";
import StartEditingButtonComponent, {
    getEditButtonPosition,
} from "../startEditingButton";
import Config from "../../../configManager/configManager";
import { asyncRender } from "../../../__test__/utils";

describe("StartEditingButtonComponent", () => {
    let visualBuilderContainer: HTMLDivElement;

    beforeEach(() => {
        document.getElementsByTagName("html")[0].innerHTML = "";
        Config.reset();
        Config.set("stackDetails.apiKey", "bltapikey");
        Config.set("stackDetails.environment", "bltenvironment");

        visualBuilderContainer = document.createElement("div");
        document.body.appendChild(visualBuilderContainer);
    });

    afterEach(() => {
        vi.clearAllMocks();
        document.body.removeChild(visualBuilderContainer);
    });

    afterAll(() => {
        Config.reset();
    });

    test("renders correctly with EditIcon and Start Editing text", async () => {
        const { getByText, getByTestId } = await asyncRender(
            <StartEditingButtonComponent />
        );

        const editIcon = getByTestId("visual-builder__edit-icon");
        const startEditingText = getByText("Start Editing");

        expect(editIcon).toBeInTheDocument();
        expect(startEditingText).toBeInTheDocument();
    });

    test("should update the href when clicked", async () => {
        const { getByTestId } = await asyncRender(
            <StartEditingButtonComponent />
        );
        const button = getByTestId("vcms-start-editing-btn");

        expect(button?.getAttribute("href")).toBe(
            "https://app.contentstack.com/#!/stack/bltapikey/visual-editor?branch=main&environment=bltenvironment&target-url=http%3A%2F%2Flocalhost%3A3000%2F&locale=en-us"
        );
    });

    describe("opening the editor", () => {
        let open: ReturnType<typeof vi.spyOn>;

        beforeEach(() => {
            open = vi.spyOn(window, "open").mockReturnValue(null);
            window.name = "";
        });

        afterEach(() => {
            window.name = "";
        });

        test("leaves a name the site gave its own tab, and says the tab has none of ours", async () => {
            window.name = "checkout";
            const { getByTestId } = await asyncRender(
                <StartEditingButtonComponent />
            );

            fireEvent.click(getByTestId("vcms-start-editing-btn"));

            expect(window.name).toBe("checkout");
            expect(String(open.mock.calls[0][0])).toContain("cs_relay=1");
        });

        test("opens Visual Editor in a new tab and keeps this page, marked as opened from the site", async () => {
            const { getByTestId } = await asyncRender(
                <StartEditingButtonComponent />
            );
            const button = getByTestId("vcms-start-editing-btn");

            const kept = fireEvent.click(button);

            expect(kept).toBe(false);
            expect(open).toHaveBeenCalledTimes(1);
            const [url, target] = open.mock.calls[0];
            const editorUrl = new URL(String(url));
            expect(editorUrl.origin).toBe("https://app.contentstack.com");
            expect(editorUrl.hash).toContain("/stack/bltapikey/visual-editor?");
            expect(window.name).toMatch(/^cs-vb-site-[\w-]+$/);
            expect(editorUrl.hash).toContain(`cs_relay=${window.name}`);
            expect(target).toBe("_blank");
        });

        test.each([
            ["ctrlKey", { ctrlKey: true }],
            ["metaKey", { metaKey: true }],
            ["shiftKey", { shiftKey: true }],
            ["middle button", { button: 1 }],
        ])("leaves a %s click to the browser", async (_, init) => {
            const { getByTestId } = await asyncRender(
                <StartEditingButtonComponent />
            );

            fireEvent.click(getByTestId("vcms-start-editing-btn"), init);

            expect(open).not.toHaveBeenCalled();
        });
    });

    test("should not render when enable is false", async () => {
        Config.set("editInVisualBuilderButton.enable", false);
        const { container } = await asyncRender(
            <StartEditingButtonComponent />
        );
        expect(container).toBeEmptyDOMElement();
    });

    test("should render when enable is true", async () => {
        Config.set("editInVisualBuilderButton.enable", true);
        const { getByTestId } = await asyncRender(
            <StartEditingButtonComponent />
        );
        const button = getByTestId("vcms-start-editing-btn");
        expect(button).toBeInTheDocument();
    });

    test.each(["bottom-right", "bottom-left", "top-left", "top-right"])(
        "should return valid position %s",
        (position) => {
            expect(getEditButtonPosition(position)).toBe(position);
        }
    );

    test.each([
        "invalid-position",
        "center",
        "",
        undefined,
        null,
        123,
        {},
        [],
        false,
    ])(
        "should return bottom-right for invalid input: %s",
        (invalidPosition) => {
            expect(getEditButtonPosition(invalidPosition)).toBe("bottom-right");
        }
    );

    test("should render with default values when editInVisualBuilderButton config is missing", async () => {
        Config.reset();
        Config.set("stackDetails.apiKey", "bltapikey");
        Config.set("stackDetails.environment", "bltenvironment");

        const { getByTestId } = await asyncRender(
            <StartEditingButtonComponent />
        );
        const button = getByTestId("vcms-start-editing-btn");

        expect(Config.get().editInVisualBuilderButton.position).toBe(
            "bottom-right"
        );
        expect(button).toBeInTheDocument();
    });

    test("should update href with current URL when mouse enters button", async () => {
        Object.defineProperty(window, "location", {
            value: new URL("http://localhost:3000"),
            configurable: true,
            writable: true,
        });

        const { getByTestId } = await asyncRender(
            <StartEditingButtonComponent />
        );
        const button = getByTestId("vcms-start-editing-btn");
        const initialHref = button.getAttribute("href");

        Object.defineProperty(window, "location", {
            value: new URL("http://localhost:3000/about"),
            configurable: true,
            writable: true,
        });

        fireEvent.mouseEnter(button);

        const updatedHref = button.getAttribute("href");
        expect(updatedHref).not.toBe(initialHref);
        expect(updatedHref).toContain(
            encodeURIComponent("http://localhost:3000/about")
        );
    });

    test("should update href with current URL when button is focused", async () => {
        Object.defineProperty(window, "location", {
            value: new URL("http://localhost:3000"),
            configurable: true,
            writable: true,
        });

        const { getByTestId } = await asyncRender(
            <StartEditingButtonComponent />
        );
        const button = getByTestId("vcms-start-editing-btn");
        const initialHref = button.getAttribute("href");

        Object.defineProperty(window, "location", {
            value: new URL("http://localhost:3000/contact"),
            configurable: true,
            writable: true,
        });

        button.focus();

        const updatedHref = button.getAttribute("href");
        expect(updatedHref).not.toBe(initialHref);
        expect(updatedHref).toContain(
            encodeURIComponent("http://localhost:3000/contact")
        );
    });
});
