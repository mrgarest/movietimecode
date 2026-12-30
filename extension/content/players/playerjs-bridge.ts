/**
 * PlayerJS builds without the postMessage option do not answer the page and send it no events.
 * This script runs inside the iframe of such a player, in the world of its page, and speaks the same protocol on its behalf, so createPlayerjsPlayer works with it as with any other PlayerJS.
 */
interface Playerjs {
  api(command: string, value?: string | number): unknown;
}

// Commands of createPlayerjsPlayer
const COMMANDS = ["play", "pause", "mute", "unmute", "seek", "fullscreen", "exitfullscreen"];

// Ads play in their own video element
const MEDIA_EVENTS = ["timeupdate", "seeked", "play", "playing", "pause", "ended"];

// The page creates the player after this script has started
const getPlayer = () => (window as Window & { player?: Playerjs }).player;

if (window.parent !== window) {
  let lastTime = 0;
  let wasPlaying = false;

  const send = (event: string, time: number) => window.parent.postMessage({ event, time }, "*");

  const sync = () => {
    const player = getPlayer();
    if (typeof player?.api !== "function") return;

    const time = Number(player.api("time")) || 0;
    const isPlaying = !!player.api("playing");
    if (isPlaying !== wasPlaying) {
      wasPlaying = isPlaying;
      send(isPlaying ? "play" : "pause", time);
    }
    if (time !== lastTime) {
      lastTime = time;
      send("time", time);
    }
  };

  // Media events do not bubble
  MEDIA_EVENTS.forEach((event) => document.addEventListener(event, sync, true));

  window.addEventListener("message", ({ source, data }: MessageEvent) => {
    if (source !== window.parent || !COMMANDS.includes(data?.api)) return;
    getPlayer()?.api(data.api, data.set);
  });
}
