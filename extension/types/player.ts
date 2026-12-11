import { BlurPower } from "@/enums/timecode";

/**
 * Driver of a player (iframe, video) that can be controlled by the extension.
 */
export interface PlayerDriver {
  play(): void;
  pause(): void;
  mute(): void;
  unmute(): void;
  seek(seconds: number): void;
  setFullscreen(enabled: boolean): void;
  setVisible(visible: boolean): void;
  isVisible(): boolean;
  setBlur(enabled: boolean, blurPower: BlurPower): void;
  isBlurred(): boolean;
  onTime(callback: (seconds: number) => void): () => void;
  onPlay(callback: () => void): () => void;
  onPause(callback: () => void): () => void;
}
