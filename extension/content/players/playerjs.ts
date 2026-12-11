import type { PlayerDriver } from "@/types/player";
import { createPlayerStyles } from "./styles";

interface PlayerMessage {
  api: string;
  set?: string | number;
}

export const createPlayerjsPlayer = (player: HTMLIFrameElement): PlayerDriver => {
  const post = (message: PlayerMessage) => player.contentWindow?.postMessage(message, "*");

  const onEvent = (event: string, callback: (data: Record<string, unknown>) => void) => {
    const listener = (e: MessageEvent) => {
      if (typeof e.data === "object" && e.data !== null && e.data.event === event) callback(e.data);
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  };

  return {
    play: () => post({ api: "play" }),
    pause: () => post({ api: "pause" }),
    mute: () => post({ api: "mute" }),
    unmute: () => post({ api: "unmute" }),
    seek: (seconds) => post({ api: "seek", set: seconds }),
    setFullscreen: (enabled) => post({ api: enabled ? "fullscreen" : "exitfullscreen" }),
    ...createPlayerStyles(player),
    onTime: (callback) => onEvent("time", (data) => callback(parseInt(String(data.time ?? "0")))),
    onPlay: (callback) => onEvent("play", () => callback()),
    onPause: (callback) => onEvent("pause", () => callback()),
  };
};
