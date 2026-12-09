import "../content.css";
import { createRoot } from "react-dom/client";
import { ControlBar } from "../components/control-bar";
import { setHeaderFonts, waitForDOMContentLoaded } from "@/utils/page";
import { getUser } from "@/utils/user";
import { getSiteDriver } from "../sites/driver";
import { settings } from "@/utils/settings";
import { createObsConnection } from "./obs";
import { createCensorship } from "./censorship";
import { createChatbot } from "./chatbot";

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
        if (import.meta.env.DEV) console.warn(`The website ${hostname} is not supported.`);
        return;
    }

    const player = await site.getPlayer();
    if (!player) {
        if (import.meta.env.DEV) console.error("Could not find player");
        return;
    }

    const movie = site.getMovie();
    if (import.meta.env.DEV) console.log("Movie on the page:", movie);
    if (!movie.originalTitle) return;

    // Control bar under the player
    const rootControlBar = document.createElement("div");
    if (!site.mountControlBar(rootControlBar)) return;

    // Modules
    let currentTime = 0;
    const obs = createObsConnection();
    const censorship = createCensorship({ player, obs });
    const chatbot = createChatbot({
        user: await getUser(),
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
        currentTime = seconds;
        censorship.handleTime(seconds);
    });
    player.onPlay(() => chatbot.start());

    // Hotkeys, passed on by the background script
    chrome.runtime.onMessage.addListener((message) => {
        if (message.type === "command" && message.command === "censoring-player-content") {
            censorship.toggleManual();
        }
    });

    settings.onChange([...WATCHED_SETTINGS], (key) => {
        // The OBS sources are resolved on connect, so reconnect to pick up the new ones
        if (key === "obsSourceRules") obs.disconnect();
        censorship.syncObs();

        if (!settings.get("chatbotEnabled")) chatbot.disconnect();
    });
})();
