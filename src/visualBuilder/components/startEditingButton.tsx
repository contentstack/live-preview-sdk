import classNames from "classnames";
import getVisualBuilderRedirectionUrl from "../utils/getVisualBuilderRedirectionUrl";
import { EditIcon } from "./icons";
import { visualBuilderStyles } from "../visualBuilder.style";
import React from "preact/compat";
import Config from "../../configManager/configManager";
import { IConfigEditInVisualBuilderButton } from "../../types/types";


const SITE_TAB_NAME = /^cs-vb-site-[\w-]{1,64}$/;

type Position = NonNullable<IConfigEditInVisualBuilderButton['position']>;

const positionStyles: Record<Position, string> = {
    "bottom-right": visualBuilderStyles()['visual-builder__start-editing-btn__bottom-right'],
    "bottom-left": visualBuilderStyles()['visual-builder__start-editing-btn__bottom-left'],
    "top-left": visualBuilderStyles()['visual-builder__start-editing-btn__top-left'],
    "top-right": visualBuilderStyles()['visual-builder__start-editing-btn__top-right'],
}

export function getEditButtonPosition(position: any): Position {
    const validPositions: Position[] = ['bottom-left', 'bottom-right', 'top-left', 'top-right']
    if(validPositions.includes(position)){
        return position
    } else {
        return "bottom-right"
    }
}

/** The class that puts a button where the site placed Start Editing. */
export function startEditingPositionClass(): string {
    return positionStyles[
        getEditButtonPosition(Config.get().editInVisualBuilderButton.position)
    ];
}

function StartEditingButtonComponent(): JSX.Element | null {
    const config = Config.get()
    const enable = config.editInVisualBuilderButton.enable;
    const position = config.editInVisualBuilderButton.position || "bottom-right";
    
    function updateTargetUrl(e: any){
        const targetElement = e.target as HTMLAnchorElement;
        targetElement.setAttribute(
            "href",
            getVisualBuilderRedirectionUrl().toString()
        );
    }

    function openEditor(
        e: Pick<
            MouseEvent,
            "button" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "preventDefault" | "target"
        >
    ) {
        updateTargetUrl(e);
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
            return;
        e.preventDefault();
        if (!window.name) {
            window.name = `cs-vb-site-${Date.now().toString(36)}${Math.random()
                .toString(36)
                .slice(2, 8)}`;
        }
        const url = getVisualBuilderRedirectionUrl();
        const siteTab = SITE_TAB_NAME.test(window.name) ? window.name : "1";
        url.hash += `&cs_relay=${siteTab}`;
        window.open(url.toString(), "_blank");
    }

    return enable ? (
        <a
            href={getVisualBuilderRedirectionUrl().toString()}
            className={classNames(
                "visual-builder__start-editing-btn",
                visualBuilderStyles()["visual-builder__start-editing-btn"],
                positionStyles[getEditButtonPosition(position)]
            )}
            data-testid="vcms-start-editing-btn"
            onMouseEnter={(e) => updateTargetUrl(e)}
            onFocus={(e) => updateTargetUrl(e)}
            onClick={openEditor}
        >
            <EditIcon />
            <span>Start Editing</span>
        </a>
    ) : null;
}

export default StartEditingButtonComponent;
