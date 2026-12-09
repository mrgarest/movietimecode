import { BlurPower } from "@/enums/timecode";

// Tailwind utility (content.css), the full class name must stay in the source so Tailwind can find it.
const HIDDEN_CLASS = "mt:opacity-0";

interface PlayerMessage {
  api: string;
  set?: string | number;
}

/**
 * Creates a player controller for the given iframe element.
 *
 * @param initial - Optional initial iframe element.
 */
const BLUR_CLASSES: Record<BlurPower, string> = {
  [BlurPower.light]: "mt-player-blur-light",
  [BlurPower.strong]: "mt-player-blur-strong",
  [BlurPower.max]: "mt-player-blur-max",
  [BlurPower.base]: "mt-player-blur-base",
};

export type PlayerController = ReturnType<typeof createPlayerController>;

export const createPlayerController = (initial?: HTMLIFrameElement) => {
  let player = initial;

  const post = (message: PlayerMessage) =>
    player?.contentWindow?.postMessage(message, "*");

  return {
    /**
     * Sets a new iframe element as the player.
     */
    set: (el: HTMLIFrameElement) => {
      player = el;
    },

    /**
     * Starts playback.
     */
    play: () => post({ api: "play" }),

    /**
     * Pauses playback.
     */
    pause: () => post({ api: "pause" }),

    /**
     * Mutes the player audio.
     */
    mute: () => post({ api: "mute" }),

    /**
     * Unmutes the player audio.
     */
    unmute: () => post({ api: "unmute" }),

    /**
     * Seeks to a specific timestamp.
     *
     * @param seconds - The position to seek to.
     */
    seek: (seconds: number) => post({ api: "seek", set: seconds }),

    /**
     * Enters or exits fullscreen mode.
     *
     * @param enabled - Whether fullscreen should be enabled.
     */
    setFullscreen: (enabled: boolean) =>
      post({ api: enabled ? "fullscreen" : "exitfullscreen" }),

    /**
     * Sets the player visibility.
     *
     * @param visible - Whether the player should be visible.
     */
    setVisible: (visible: boolean) =>
      player?.classList.toggle(HIDDEN_CLASS, !visible),

    /**
     * Returns whether the player is currently visible.
     */
    isVisible: () =>
      player ? !player.classList.contains(HIDDEN_CLASS) : true,

    /**
     * Enables or disables blur on the player based on the current blur power setting.
     *
     * @param enabled - Whether blur should be applied.
     * @param blurPower - The intensity of the blur effect to apply.
     */
    setBlur: (enabled: boolean, blurPower: BlurPower) => {
      if (!player) return;

      const cn =
        blurPower != null
          ? BLUR_CLASSES[blurPower]
          : BLUR_CLASSES[BlurPower.base];
      player.classList.toggle(cn, enabled);
    },

    /**
     * Returns whether any blur is applied to the player.
     */
    isBlurred: () =>
      !!player && Object.values(BLUR_CLASSES).some((cn) => player!.classList.contains(cn)),
  };
};
