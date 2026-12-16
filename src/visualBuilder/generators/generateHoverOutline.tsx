import { visualBuilderStyles } from "../visualBuilder.style";

/**
 * Adds a hover outline to the target element.
 * @param targetElement - The element to add the hover outline to.
 * @param isAnchorElement - Boolean to check for anchor elements.
 * @returns void
 */
let cachedHoverOutline: HTMLDivElement | null = null;

function getHoverOutlineElement(): HTMLDivElement | null {
    if (cachedHoverOutline && cachedHoverOutline.isConnected) {
        return cachedHoverOutline;
    }
    cachedHoverOutline = document.querySelector<HTMLDivElement>(
        ".visual-builder__hover-outline"
    );
    return cachedHoverOutline;
}

export function addHoverOutline(
    targetElement: Element,
    disabled?: boolean,
    isVariant?: boolean
): void {
    const hoverOutline = getHoverOutlineElement();
    if (!hoverOutline) {
        return;
    }

    const targetElementDimension = targetElement.getBoundingClientRect();
    const styles = visualBuilderStyles();

    hoverOutline.classList.remove(styles["visual-builder__hover-outline--hidden"]);

    if (disabled) {
        hoverOutline.classList.add(
            styles["visual-builder__hover-outline--disabled"]
        );
    } else {
        hoverOutline.classList.remove(
            styles["visual-builder__hover-outline--disabled"]
        );
        if (isVariant) {
            hoverOutline.classList.add(
                styles["visual-builder__hover-outline--variant"]
            );
        } else {
            hoverOutline.classList.remove(
                styles["visual-builder__hover-outline--variant"]
            );
        }
    }

    hoverOutline.style.top = `${
        targetElementDimension.top + window.scrollY
    }px`;
    hoverOutline.style.left = `${targetElementDimension.left}px`;
    hoverOutline.style.width = `${targetElementDimension.width}px`;
    hoverOutline.style.height = `${targetElementDimension.height}px`;
}
