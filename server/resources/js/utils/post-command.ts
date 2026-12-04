import { PostMessageSource } from "@/enums/post-command";

/**
 * Sending commands from the server.
 *
 * @param command
 * @param payload
 */
export const postCommand = ({
    command,
    payload = undefined,
}: {
    command: string;
    payload?: Record<string, number | string>;
}) => {
    window.postMessage(
        {
            source: PostMessageSource.SERVER,
            command: command,
            payload: payload,
        },
        "*",
    );
};
