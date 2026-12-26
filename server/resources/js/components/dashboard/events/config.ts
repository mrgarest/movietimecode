import { EventPlatform, EventType } from "@/enums/event";
import { ClockFading, Download, LucideIcon, Search } from "lucide-react";

interface EventTypeConfig {
    type: EventType;
    label: string;
    itemLabel: string;
    color: string;
    ico: LucideIcon;
}

/**
 * Event types in the order of display. The colors are distinguishable with color blindness on the dark background.
 */
export const EVENT_TYPES: EventTypeConfig[] = [
    { type: EventType.CHECK_MOVIE, label: "checks", itemLabel: "checkMovie", color: "#338ced", ico: Search },
    { type: EventType.TIMECODE_USED, label: "timecodes", itemLabel: "timecodes", color: "#e76624", ico: ClockFading },
    { type: EventType.INSTALLED, label: "installs", itemLabel: "extensionInstalled", color: "#00a888", ico: Download },
];

export const PLATFORM_LABELS: Record<EventPlatform, string> = {
    [EventPlatform.EXTENSION]: "extension",
    [EventPlatform.WEB]: "website",
};
