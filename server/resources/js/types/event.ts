import { EventPlatform, EventType } from "@/enums/event";

export interface EventItem {
    id: number;
    type: EventType;
    platform: EventPlatform | null;
    device_token: string;
    value: number | string | null;
    description: string | null;
    year: number | null;
    path: string | null;
    created_at: number;
}

export interface EventDay {
    date: string;
    events: Record<EventType, number>;
    devices: number;
}
