import { apiUrl, request } from "./client";
import { fetchServer } from "./server";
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

/**
 * The same event sent directly, for the background script: Chrome does not deliver its messages to itself, so request() does not work there.
 */
const sendFromBackground = (event: EventPayload) =>
  fetchServer(apiUrl("/events"), { method: "POST", body: JSON.stringify(event) });

export const eventApi = {
  send,
  sendFromBackground,
};
