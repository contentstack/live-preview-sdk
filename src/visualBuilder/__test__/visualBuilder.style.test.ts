import { describe, expect, it } from "vitest";
import { visualBuilderStyles } from "../visualBuilder.style";

const styleTags = () => Array.from(document.querySelectorAll("#_goober"));

describe("visualBuilderStyles", () => {
    it("reuses the generated classes between calls", () => {
        expect(visualBuilderStyles()).toBe(visualBuilderStyles());
    });

    it("restores the stylesheet when the host page removes the style tag", () => {
        visualBuilderStyles();
        styleTags().forEach((tag) => tag.remove());

        const styles = visualBuilderStyles();

        expect(
            styleTags()
                .map((tag) => tag.textContent)
                .join("")
        ).toContain(styles["visual-builder__hover-outline"]);
    });

    it("keeps the hidden cursor out of the page layout", () => {
        const cursor = document.createElement("div");
        cursor.className = visualBuilderStyles()["visual-builder__cursor"];
        document.body.appendChild(cursor);

        const { position, visibility } = getComputedStyle(cursor);

        expect(visibility).toBe("hidden");
        expect(position).toBe("fixed");
        cursor.remove();
    });
});
