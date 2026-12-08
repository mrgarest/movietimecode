import { request } from "./client";
import { ServerResponse } from "@/types/response";
import { EventType } from "@/enums/event";

export interface EventPayload {
  device_token: string;
  type: EventType;
  platform: "extension";
  value?: string;
}

/**
 * Usage statistics event.
 */
const send = (event: EventPayload) => request<ServerResponse>("/events", { method: "POST", body: event });

export const eventApi = {
  send,
};
