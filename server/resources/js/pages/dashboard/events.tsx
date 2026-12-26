import { EVENT_TYPES } from "@/components/dashboard/events/config";
import { DEFAULT_EVENT_FILTERS, EventActiveFilters, EventFilters, EventFilterSheet } from "@/components/dashboard/events/EventFilters";
import { EventList } from "@/components/dashboard/events/EventList";
import { DEFAULT_PERIOD, EventsChart } from "@/components/dashboard/events/EventsChart";
import { MetaTag } from "@/components/MetaTag";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { EventDay, EventItem } from "@/types/event";
import { ServerResponse } from "@/types/response";
import { fetchApi } from "@/utils/fetch";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useInView } from "react-intersection-observer";
import { useDebounce } from "use-debounce";

interface EventLogResponse extends ServerResponse {
    current_page: number;
    last_page: number;
    events: EventItem[];
}

interface EventStatisticsResponse extends ServerResponse {
    days: EventDay[];
}

export default function EventsPage() {
    const { ref, inView } = useInView();
    const { t } = useTranslation();
    const [filters, setFilters] = useState<EventFilters>(DEFAULT_EVENT_FILTERS);
    const { type, platform } = filters;
    const [period, setPeriod] = useState<number>(DEFAULT_PERIOD);
    const [search, setSearch] = useState<string>("");
    const [debouncedSearch] = useDebounce(search.trim(), 500);
    const q = debouncedSearch.length >= 2 ? debouncedSearch : null;

    const { data: statistics, isError: isStatisticsError, isPlaceholderData: isStatisticsUpdating } = useQuery({
        queryKey: ["events.statistics", period, platform, q],
        queryFn: () => fetchApi<EventStatisticsResponse>("/api/dashboard/events/statistics", {
            method: "GET",
            body: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, days: period, platform, q },
        }),
        placeholderData: keepPreviousData,
    });

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
        isPlaceholderData,
    } = useInfiniteQuery<EventLogResponse>({
        queryKey: ["events", type, platform, q],
        queryFn: ({ pageParam }) => fetchApi<EventLogResponse>("/api/dashboard/events", {
            method: "GET",
            body: { page: pageParam, type, platform, q },
        }),
        getNextPageParam: (pagination) => {
            return pagination.current_page < pagination.last_page
                ? pagination.current_page + 1
                : undefined;
        },
        initialPageParam: 1,
        placeholderData: keepPreviousData,
    });

    useEffect(() => {
        if (inView && hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
        }
    }, [inView, fetchNextPage, hasNextPage, isFetchingNextPage]);

    const events = useMemo(() => data?.pages.flatMap((page) => page.events) ?? [], [data]);
    const days = statistics?.days;
    const [yesterday, today] = days?.slice(-2) ?? [];
    const totals = Object.fromEntries((days ?? []).map((day) => [
        day.date,
        type ? day.events[type] : Object.values(day.events).reduce((sum, count) => sum + count, 0),
    ]));

    return (
        <>
            <MetaTag noIndex title={t("events")} />
            <h1 className="mb-4 text-2xl font-bold">{t("events")}</h1>

            <div className="space-y-3 mb-4">
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input
                            placeholder={t("searchEvents")}
                            aria-label={t("searchEvents")}
                            value={search}
                            maxLength={100}
                            onChange={(e) => setSearch(e.target.value)}
                            className="px-10 bg-background"
                        />
                        {search && <button
                            type="button"
                            aria-label={t("clear")}
                            onClick={() => setSearch("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground duration-300 cursor-pointer">
                            <X size={16} />
                        </button>}
                    </div>
                    <EventFilterSheet filters={filters} onChange={setFilters} />
                </div>
                <EventActiveFilters filters={filters} onChange={setFilters} />
            </div>

            {isStatisticsError ? <Message text={t("eventsLoadFailed")} /> : (
                <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {EVENT_TYPES.map((item) => (
                            <StatTile
                                key={item.type}
                                label={t(item.label)}
                                color={item.color}
                                today={today?.events[item.type]}
                                yesterday={yesterday?.events[item.type]} />
                        ))}
                        <StatTile label={t("activeDevices")} today={today?.devices} yesterday={yesterday?.devices} />
                    </div>
                    <EventsChart days={days} period={period} onPeriodChange={setPeriod} isUpdating={isStatisticsUpdating} type={type} />
                </div>
            )}

            <div className={cn("duration-300", isPlaceholderData && "opacity-50")}>
                <EventList events={events} totals={totals} onDeviceClick={setSearch} />
            </div>
            {isError && <Message text={t("eventsLoadFailed")} />}
            {data && events.length === 0 && <Message text={t("noEvents")} />}
            <div ref={ref} className="py-8 flex justify-center">
                {isFetchingNextPage || isLoading ? (
                    <Spinner className="mx-auto" />
                ) : hasNextPage && (
                    <div className="h-4" /> // Empty indent for trigger
                )}
            </div>
        </>
    );
};

function StatTile({ label, color, today, yesterday }: { label: string; color?: string; today?: number; yesterday?: number }) {
    const { t } = useTranslation();

    return (
        <div className="bg-card border border-border rounded-xl px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap">
                {color && <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />}
                {label}
            </div>
            {today === undefined
                ? <Skeleton className="h-12 mt-1" />
                : <>
                    <div className="mt-1 text-2xl font-semibold">{today}</div>
                    <div className="text-xs text-muted-foreground">{t("yesterdayCount", { value: yesterday ?? 0 })}</div>
                </>}
        </div>
    );
}

function Message({ text }: { text: string }) {
    return <div className="py-8 text-center text-sm text-muted-foreground">{text}</div>;
}
