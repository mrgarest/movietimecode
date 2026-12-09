import "../content.css";
import { createRoot } from "react-dom/client";
import { ControlBar } from "../components/control-bar";
import { setHeaderFonts, waitForDOMContentLoaded } from "@/utils/page";
import { getUser } from "@/utils/user";
import { getSiteDriver } from "../sites/driver";
import { settings } from "@/utils/settings";
import { createPlayerController } from "@/utils/player-controller";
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

    const playerElement = await site.getPlayer();
    if (!playerElement && import.meta.env.DEV) console.error("Could not find player");
    const containerForControlBar = site.getContainerForControlBar();

    const movie = site.getMovie();

    if (!playerElement || !movie.originalTitle || !containerForControlBar) return;

    // Modules
    let currentTime = 0;
    const player = createPlayerController(playerElement);
    const obs = createObsConnection();
    const censorship = createCensorship({ player, obs });
    const chatbot = createChatbot({
        user: await getUser(),
        movie,
        player,
        getTime: () => currentTime,
    });

    // Control bar under the player
    setHeaderFonts();
    const rootControlBar = document.createElement("div");
    containerForControlBar.after(rootControlBar);
    createRoot(rootControlBar).render(<ControlBar
        player={playerElement}
        movie={{
            title: movie.originalTitle,
            year: movie.year,
        }}
        onCensorship={censorship.start}
        onTurnOffCensorship={censorship.stop}
    />);

    // Events from the player iframe
    window.addEventListener("message", (e: MessageEvent) => {
        if (typeof e.data !== "object" || e.data === null || e.data.event === undefined) return;
        switch (e.data.event) {
            case "time":
                currentTime = parseInt(e.data.time || "0");
                censorship.handleTime(currentTime);
                break;
            case "play":
                chatbot.start();
                break;
        }
    });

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
