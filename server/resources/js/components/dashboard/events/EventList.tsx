import { EventType } from "@/enums/event";
import { cn } from "@/lib/utils";
import { EventItem } from "@/types/event";
import { formatDay } from "@/utils/format";
import { DateTime } from "luxon";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { EVENT_TYPES, PLATFORM_LABELS } from "./config";

interface RootProps {
    events: EventItem[];
    /** Number of events by date, including those not loaded yet */
    totals: Record<string, number>;
    onDeviceClick: (deviceToken: string) => void;
}

interface EventGroup {
    event: EventItem;
    count: number;
}

const isSame = (a: EventItem, b: EventItem) =>
    a.type === b.type && a.value === b.value && a.platform === b.platform && a.device_token === b.device_token;

/**
 * Splits events by days and joins identical events in a row.
 */
const groupByDay = (events: EventItem[]): [string, EventGroup[]][] => {
    const days = new Map<string, EventGroup[]>();
    const ids = new Set<number>();

    for (const event of events) {
        if (ids.has(event.id)) continue;
        ids.add(event.id);

        const date = DateTime.fromSeconds(event.created_at).toISODate()!;
        const groups = days.get(date) ?? [];
        const last = groups[groups.length - 1];

        if (last && isSame(last.event, event)) last.count++;
        else groups.push({ event, count: 1 });

        days.set(date, groups);
    }

    return [...days];
};

export function EventList({ events, totals, onDeviceClick }: RootProps) {
    const { t } = useTranslation();
    const days = useMemo(() => groupByDay(events), [events]);

    return days.map(([date, groups]) => (
        <section key={date}>
            <h2 className="flex items-baseline gap-2 pt-5 pb-2 border-b border-border text-sm font-semibold">
                {formatDay(date)}
                {totals[date] > 0 && <span className="text-xs font-normal text-muted-foreground">{t("eventsCount", { count: totals[date] })}</span>}
            </h2>
            {groups.map(({ event, count }) => <EventRow key={event.id} event={event} count={count} onDeviceClick={onDeviceClick} />)}
        </section>
    ));
}

function EventRow({ event, count, onDeviceClick }: EventGroup & Pick<RootProps, "onDeviceClick">) {
    const { t } = useTranslation();
    const config = EVENT_TYPES.find((item) => item.type === event.type);
    const Icon = config?.ico;
    const isInstalled = event.type === EventType.INSTALLED;
    const title = isInstalled
        ? t("extensionInstalled")
        : event.description
            ? `${event.description}${event.year ? ` (${event.year})` : ""}`
            : t("movieNotFound");
    const platform = event.platform && t(PLATFORM_LABELS[event.platform] ?? event.platform);

    return (
        <div className="flex items-center gap-3 py-2.5 border-b border-border/60 last:border-0">
            <span className="w-8 shrink-0 text-xs text-muted-foreground tabular-nums">
                {DateTime.fromSeconds(event.created_at).toFormat("HH:mm")}
            </span>
            <span className="size-8 shrink-0 flex items-center justify-center rounded-lg bg-white/5">
                {Icon && <Icon size={16} color={config.color} />}
            </span>
            <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 text-sm font-medium">
                    {event.path
                        ? <a href={event.path} target="_blank" className="truncate hover:underline underline-offset-2">{title}</a>
                        : <span className={cn("truncate", !isInstalled && !event.description && "text-muted-foreground")}>{title}</span>}
                    {count > 1 && <span className="shrink-0 text-xs text-muted-foreground">×{count}</span>}
                </div>
                <div className="flex gap-x-1.5 text-xs text-muted-foreground">
                    {!isInstalled && <span>{config ? t(config.itemLabel) : event.type}</span>}
                    {!isInstalled && platform && <span className="sm:hidden">·</span>}
                    {platform && <span className="sm:hidden">{platform}</span>}
                </div>
                <button
                    type="button"
                    onClick={() => onDeviceClick(event.device_token)}
                    className="block mt-1.5 text-left font-mono text-[11px] max-sm:tracking-tighter break-all text-muted-foreground hover:text-foreground duration-300 cursor-pointer">
                    {event.device_token}
                </button>
            </div>
            {platform && <span className="max-sm:hidden shrink-0 border border-border rounded-md px-2 py-0.5 text-xs text-muted-foreground">{platform}</span>}
        </div>
    );
}
