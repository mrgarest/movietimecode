import i18n from "@/lib/i18n";
import ChatClient, { ChatMessage } from "@/lib/chat-client";
import { ChatbotAccess, ChatbotAction } from "@/enums/chatbot";
import { ChatbotCommand } from "@/types/chatbot";
import { User } from "@/types/user";
import { secondsToTime } from "@/utils/format";
import { settings } from "@/utils/settings";
import { isStreamLive, isTwitchTokenExpires, refreshTwitchToken } from "@/utils/twitch";
import { PlayerController } from "@/utils/player-controller";

export interface ChatbotMovie {
    title?: string;
    originalTitle?: string;
    year?: number;
}

// After a failed token refresh, the next attempt is allowed in an hour
const TOKEN_REFRESH_RETRY_MS = 60 * 60 * 1000;

export type Chatbot = ReturnType<typeof createChatbot>;

/**
 * Twitch chat bot: viewers control the player with chat commands.
 */
export const createChatbot = ({ user, movie, player, getTime }: {
    user: User | undefined;
    movie: ChatbotMovie;
    player: PlayerController;
    /** Current player time in seconds. */
    getTime: () => number;
}) => {
    let client: ChatClient | undefined;
    let isConnected = false;
    let isStreamLiveNow: boolean | undefined;
    let isRefreshingToken = false;
    // Stopped by the chat command until the page is reloaded
    let isStopped = false;

    /**
     * Whether the chat user may run the command.
     */
    const hasAccess = (command: ChatbotCommand, msg: ChatMessage): boolean => {
        const isOwner = !!user && msg.user.username.toLocaleLowerCase() === user.username.toLocaleLowerCase();
        switch (command.access) {
            case ChatbotAccess.onlyMe:
                return isOwner;
            case ChatbotAccess.moderators:
                return isOwner || !!msg.user.mod;
            case ChatbotAccess.vip:
                return isOwner || !!msg.user.vip;
            default:
                return true;
        }
    };

    const handleMessage = (msg: ChatMessage) => {
        if (!client || !msg.message) return;
        const message = msg.message.trim().toLocaleLowerCase();

        const command = settings.get("chatbotCommands").find((cmd) => {
            if (!cmd.enabled) return false;
            return cmd.command.startsWith("!") ? message.startsWith(cmd.command) : message.includes(cmd.command);
        });
        if (!command || !hasAccess(command, msg)) return;

        switch (command.action) {
            case ChatbotAction.stop:
                disconnect();
                isStopped = true;
                return;
            case ChatbotAction.play:
                player.play();
                return;
            case ChatbotAction.pause:
                player.pause();
                return;
            case ChatbotAction.mute:
                player.mute();
                return;
            case ChatbotAction.unmute:
                player.unmute();
                return;
            case ChatbotAction.blur:
                player.setBlur(true, settings.get("blurPower"));
                return;
            case ChatbotAction.unblur:
                player.setBlur(false, settings.get("blurPower"));
                return;
            case ChatbotAction.hidePlayer:
                player.setVisible(false);
                return;
            case ChatbotAction.showPlayer:
                player.setVisible(true);
                return;
            case ChatbotAction.fastForwardRewind: {
                const match = message.match(new RegExp(`${command.command}\\s+(-?\\d+)`));
                if (!match) return;
                player.seek(getTime() + (Number(match[1]) || 0));
                return;
            }
            case ChatbotAction.currentMovieTime: {
                const time = getTime();
                if (time == 0) return;
                client.sendTagging(msg.user.username, i18n.t("movieIsPlayingValue", { value: secondsToTime(time) }));
                return;
            }
            case ChatbotAction.movieTitle: {
                const title = movie.title || movie.originalTitle;
                if (!title) return;
                client.sendTagging(msg.user.username, title + (movie.year ? ` (${movie.year})` : ""));
                return;
            }
        }
    };

    /**
     * Connects to the chat when the movie starts playing, if the chat bot is on and the stream is live.
     */
    const start = async () => {
        const checkStreamLive: boolean = settings.get("checkStreamLive");
        if (!settings.get("chatbotEnabled")
            || isStopped
            || (checkStreamLive && isStreamLiveNow == false)
            || isConnected
            || !user?.twitch?.accessToken
            || !user?.twitch?.refreshToken
        ) return;

        if (isTwitchTokenExpires(user)) {
            if (isRefreshingToken) return;
            isRefreshingToken = true;
            const token = await refreshTwitchToken(user);
            if (!token) {
                if (import.meta.env.DEV) console.error("Failed to refresh token");
                return;
            }
            user.twitch = token;
            setTimeout(() => {
                isRefreshingToken = false;
            }, TOKEN_REFRESH_RETRY_MS);
        }

        if (checkStreamLive) {
            isStreamLiveNow = await isStreamLive(user);
            if (!isStreamLiveNow) {
                if (import.meta.env.DEV) console.log("Stream not started");
                return;
            }
        }

        client = new ChatClient({
            username: user.username,
            accessToken: user.twitch.accessToken!,
        });
        if (!await client.connect()) return;
        isConnected = true;

        client.onMessage(handleMessage);
        client.onClose(() => {
            isConnected = false;
        });
        client.onError(() => {
            isConnected = false;
        });
    };

    /**
     * Disconnects from the chat.
     */
    const disconnect = () => {
        if (isConnected) client?.disconnect();
    };

    return { start, disconnect };
};
