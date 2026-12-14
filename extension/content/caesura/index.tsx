import "../content.css";
import { createRoot } from "react-dom/client";
import { ControlBar } from "../components/control-bar";
import { setHeaderFonts, waitForDOMContentLoaded } from "@/utils/page";
import { account } from "@/utils/account";
import { getSiteDriver } from "../sites/driver";
import { settings } from "@/utils/settings";
import { createObsConnection } from "./obs";
import { createCensorship } from "./censorship";
import { createChatbot } from "./chatbot";
import { debug } from "../debug/store";
import { secondsToTime } from "@/utils/format";
import { initDebugConsole, openDebugConsole } from "../debug/console";

// Settings that turn OBS or the chat bot on and off
const WATCHED_SETTINGS = [
    "nudity",
    "sexualContentWithoutNudity",
    "eroticSounds",
    "violence",
    "sensitiveExpressions",
    "useDrugsAlcoholTobacco",
    "prohibitedSymbols",
    "chatbotEnabled",
    "obsSourceRules",
] as const;

(async () => {
    await waitForDOMContentLoaded();
    await settings.waitReady();

    const hostname = window.location.hostname;
    const site = getSiteDriver(hostname);
    if (!site) {
        debug.warn("page", "siteNotSupported", { host: hostname });
        return;
    }
    debug.setState({ site: hostname });
    initDebugConsole();
    debug.info("page", "pageOpened", { host: hostname });

    const player = await site.getPlayer();
    debug.setState({ playerFound: !!player });
    if (!player) {
        debug.error("player", "playerNotFound");
        openDebugConsole();
        return;
    }
    debug.success("player", "playerFound");
    let consoleSeekAt = 0;
    debug.setSeek((seconds, logged = false) => {
        if (logged) consoleSeekAt = Date.now();
        player.seek(seconds);
    });

    const movie = site.getMovie();
    debug.setState({ movie });
    debug.info("page", "movieDetected", { title: movie.originalTitle || movie.title || "N/A", year: movie.year ?? "N/A" });
    if (!movie.originalTitle) {
        debug.error("page", "movieTitleMissing");
        openDebugConsole();
        return;
    }

    // Control bar under the player
    const rootControlBar = document.createElement("div");
    if (!site.mountControlBar(rootControlBar)) {
        debug.error("page", "controlBarMountFailed");
        openDebugConsole();
        return;
    }

    // Modules
    let currentTime = 0;
    const obs = createObsConnection();
    const censorship = createCensorship({ player, obs });
    const chatbot = createChatbot({
        user: await account.get(),
        movie,
        player,
        getTime: () => currentTime,
    });

    setHeaderFonts();
    createRoot(rootControlBar).render(<ControlBar
        movie={{
            title: movie.originalTitle,
            year: movie.year,
        }}
        onCensorship={censorship.start}
        onTurnOffCensorship={censorship.stop}
    />);

    // Events of the player
    player.onTime((seconds) => {
        if (currentTime > 0 && Math.abs(seconds - currentTime) > 5 && Date.now() - consoleSeekAt > 2000) {
            debug.info("player", "timeJumped", { from: secondsToTime(currentTime), to: secondsToTime(seconds) });
        }
        currentTime = seconds;
        debug.setPlayerTime(seconds);
        censorship.handleTime(seconds);
    });
    player.onPlay(() => {
        debug.info("player", "play");
        chatbot.start();
    });
    player.onPause(() => debug.info("player", "pause"));

    // Hotkeys, passed on by the background script
    chrome.runtime.onMessage.addListener((message) => {
        if (message.type === "command" && message.command === "censoring-player-content") {
            debug.info("hotkey", "hotkeyPressed");
            censorship.toggleManual();
        }
    });

    settings.onChange([...WATCHED_SETTINGS], (key) => {
        debug.info("page", "settingChanged", { key });
        // The OBS sources are resolved on connect, so reconnect to pick up the new ones
        if (key === "obsSourceRules") obs.disconnect();
        censorship.syncObs();

        if (!settings.get("chatbotEnabled")) chatbot.disconnect();
    });
})();
