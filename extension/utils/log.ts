import { TimecodeAction } from "@/enums/timecode";
import { secondsToTime } from "./format";
import { TimecodeSegment } from "@/types/timecode";

/**
 * Logs information about the censorship action for debugging.
 */
const censorshipAction = ({
  error = false,
  isCensored,
  time,
  segment,
  action,
}: {
  error?: boolean;
  isCensored: boolean;
  time: number;
  segment: TimecodeSegment;
  action: TimecodeAction | null;
}) => {
  if (!import.meta.env.DEV) return;

  const msg: string = [
    "✏️ Censorship Action",
    `• Status:        ${isCensored ? "on" : "off"}`,
    `• Action:        ${action}`,
    `• Time:          ${secondsToTime(time)}`,
    `• Segment ID:    ${segment.id}`,
    `• Segment start: ${secondsToTime(segment.start_time)}`,
    `• Segment end:   ${secondsToTime(segment.end_time)}`,
  ].join("\n");

  if (error) console.error(msg);
  else console.log(msg);
};

/**
 * Debug logs, only in a development build.
 */
export const log = { censorshipAction };
