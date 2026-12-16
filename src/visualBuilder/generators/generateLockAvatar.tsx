import { visualBuilderStyles } from "../visualBuilder.style";
import { lockAvatarInfo } from "../utils/fieldLockIndicator";
import type { EntryFieldLock } from "../utils/fieldLockStore";

const AVATAR_SIZE = 24;

/**
 * Shows the locking author's avatar at the hovered field's top-left corner,
 * sitting just outside the field border. Reuses the single overlay avatar node
 * (rendered by VisualBuilder), so it follows the hover the same way the hover
 * outline does. Only used on hover of a peer-locked field.
 */
let cachedAvatar: HTMLDivElement | null = null;
let isAvatarVisible = false;

function getLockAvatarElement(): HTMLDivElement | null {
    if (cachedAvatar && cachedAvatar.isConnected) {
        return cachedAvatar;
    }
    cachedAvatar = document.querySelector<HTMLDivElement>(
        ".visual-builder__lock-avatar"
    );
    return cachedAvatar;
}

export function showLockAvatar(
    targetElement: Element,
    lock: EntryFieldLock
): void {
    const avatar = getLockAvatarElement();
    if (!avatar) {
        return;
    }
    const rect = targetElement.getBoundingClientRect();
    const { initials, color, name } = lockAvatarInfo(lock);

    avatar.textContent = initials;
    avatar.style.backgroundColor = color;
    avatar.setAttribute(
        "title",
        name ? `Locked by ${name}` : "Locked by another user"
    );
    avatar.style.top = `${rect.top + window.scrollY - AVATAR_SIZE / 2}px`;
    avatar.style.left = `${rect.left + window.scrollX - AVATAR_SIZE / 2}px`;
    avatar.classList.remove(
        visualBuilderStyles()["visual-builder__lock-avatar--hidden"]
    );
    isAvatarVisible = true;
}

export function hideLockAvatar(): void {
    const avatar = getLockAvatarElement();
    if (!avatar) {
        isAvatarVisible = false;
        return;
    }
    const hiddenClass =
        visualBuilderStyles()["visual-builder__lock-avatar--hidden"];
    if (!isAvatarVisible && avatar.classList.contains(hiddenClass)) {
        return;
    }
    avatar.classList.add(hiddenClass);
    isAvatarVisible = false;
}
