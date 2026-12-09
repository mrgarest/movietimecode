import { BlurPower } from "@/enums/timecode";
import type { PlayerDriver } from "@/types/player";

// Tailwind utility classes of content.css
const HIDDEN_CLASS = "mt:opacity-0";

// content.css
const BLUR_CLASSES: Record<BlurPower, string> = {
  [BlurPower.light]: "mt-player-blur-light",
  [BlurPower.strong]: "mt-player-blur-strong",
  [BlurPower.max]: "mt-player-blur-max",
  [BlurPower.base]: "mt-player-blur-base",
};

/**
 * Hiding and blurring of the element of a player with the classes of content.css.
 */
export const createPlayerStyles = (
  element: HTMLElement,
): Pick<PlayerDriver, "setVisible" | "isVisible" | "setBlur" | "isBlurred"> => ({
  setVisible: (visible) => element.classList.toggle(HIDDEN_CLASS, !visible),
  isVisible: () => !element.classList.contains(HIDDEN_CLASS),
  setBlur: (enabled, blurPower) =>
    element.classList.toggle(BLUR_CLASSES[blurPower] ?? BLUR_CLASSES[BlurPower.base], enabled),
  isBlurred: () => Object.values(BLUR_CLASSES).some((cn) => element.classList.contains(cn)),
});
