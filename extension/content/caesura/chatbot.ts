import i18n from "@/lib/i18n";
import ChatClient, { ChatMessage } from "@/lib/chat-client";
import { ChatbotAccess, ChatbotAction } from "@/enums/chatbot";
import { ChatbotCommand } from "@/types/chatbot";
import { User } from "@/types/user";
import { secondsToTime } from "@/utils/format";
import { settings } from "@/utils/settings";
import { twitch } from "@/utils/twitch";
import { twitchApi } from "@/api/twitch";
import { TwitchPermission } from "@/enums/twitch";
import { ErrorCode } from "@/enums/error-code";
import type { PlayerDriver } from "@/types/player";
import { ChatbotReason, debug, DebugState } from "../debug/store";

const setStatus = (status: DebugState["chatbot"]["status"], reason: ChatbotReason | null = null) =>
    debug.setState({ chatbot: { status, reason } });

export interface ChatbotMovie {
    title?: string;
    originalTitle?: string;
    year?: number;
}

// After a failed attempt to get the Twitch token, the next one is allowed in an hour
const TWITCH_TOKEN_RETRY_MS = 60 * 60 * 1000;

export type Chatbot = ReturnType<typeof createChatbot>;

/**
 * Twitch chat bot: viewers control the player with chat commands.
 */
export const createChatbot = ({ user, movie, player, getTime }: {
    user: User | undefined;
    movie: ChatbotMovie;
    player: PlayerDriver;
    /** Current player time in seconds. */
    getTime: () => number;
}) => {
    let client: ChatClient | undefined;
    let isConnected = false;
    let isStreamLiveNow: boolean | undefined;
    let isTwitchTokenBlocked = false;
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
        if (!command) return;
        if (!hasAccess(command, msg)) return;
        debug.info("chatbot", "chatCommand", { user: msg.user.username, command: command.command });

        switch (command.action) {
            case ChatbotAction.stop:
                disconnect();
                isStopped = true;
                setStatus("off", "stopped");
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
        if (!settings.get("chatbotEnabled")) {
            setStatus("off", "disabled");
            return;
        }
        if (isStopped || isConnected) return;
        if (checkStreamLive && isStreamLiveNow == false) return;
        if (!user) {
            setStatus("error", "noTwitch");
            debug.warn("chatbot", "chatNoTwitch");
            return;
        }
        if (!twitch.isGranted(TwitchPermission.CHAT)) {
            setStatus("error", "noPermission");
            debug.warn("chatbot", "chatNoPermission");
            return;
        }
        if (isTwitchTokenBlocked) return;
        setStatus("connecting");

        if (checkStreamLive) {
            isStreamLiveNow = await twitch.isStreamLive();
            if (!isStreamLiveNow) {
                setStatus("off", "streamOffline");
                debug.info("chatbot", "chatStreamOffline");
                return;
            }
        }

        // The token is taken right before the connection and kept only in memory: the server refreshes it itself
        isTwitchTokenBlocked = true;
        const token = await twitchApi.token();
        if (!token.success) {
            if (token.error?.code !== ErrorCode.CLIENT_RESPONSE_NOT_RECEIVED && token.error?.status === 404) {
                // The server has no Twitch tokens of the user: they log in again
                isTwitchTokenBlocked = false;
                setStatus("error", "noTwitch");
                debug.warn("chatbot", "chatNoTwitch");
                return;
            }
            setTimeout(() => {
                isTwitchTokenBlocked = false;
            }, TWITCH_TOKEN_RETRY_MS);
            setStatus("error", "twitchTokenFailed");
            debug.error("chatbot", "twitchTokenFailed");
            return;
        }
        isTwitchTokenBlocked = false;

        client = new ChatClient({
            username: user.username,
            accessToken: token.access_token,
        });
        if (!await client.connect()) {
            setStatus("error", "connectFailed");
            debug.error("chatbot", "chatConnectFailed");
            return;
        }
        isConnected = true;
        setStatus("connected");
        debug.success("chatbot", "chatConnected", { channel: user.username });

        client.onMessage(handleMessage);
        client.onClose(() => {
            isConnected = false;
            if (!isStopped) setStatus("off", "closed");
            debug.info("chatbot", "chatClosed");
        });
        client.onError((error) => {
            isConnected = false;
            setStatus("error", "error");
            debug.error("chatbot", "chatError", undefined, String(error));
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
