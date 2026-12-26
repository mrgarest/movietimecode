import { EventPlatform } from "@/enums/event";
import { EventDay } from "@/types/event";
import { ServerResponse } from "@/types/response";
import { fetchApi } from "@/utils/fetch";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

interface EventStatisticsResponse extends ServerResponse {
    days: EventDay[];
}

/**
 * Number of events by day for the dashboard.
 * @param period Number of days, including today.
 */
export const useEventStatistics = (period: number, platform: EventPlatform | null = null, q: string | null = null) =>
    useQuery({
        queryKey: ["events.statistics", period, platform, q],
        queryFn: () => fetchApi<EventStatisticsResponse>("/api/dashboard/events/statistics", {
            method: "GET",
            body: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, days: period, platform, q },
        }),
        placeholderData: keepPreviousData,
    });
