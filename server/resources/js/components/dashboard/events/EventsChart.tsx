import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { EventType } from "@/enums/event";
import { cn } from "@/lib/utils";
import { EventDay } from "@/types/event";
import { formatDay } from "@/utils/format";
import { ChevronDown } from "lucide-react";
import { DateTime } from "luxon";
import { useTranslation } from "react-i18next";
import { EVENT_TYPES } from "./config";

export const DEFAULT_PERIOD = 14;

/** Number of days */
const PERIODS = [7, 14, 30, 90];

interface RootProps {
    days?: EventDay[];
    period: number;
    onPeriodChange: (period: number) => void;
    /** The days of the previous period are shown until the new ones are loaded */
    isUpdating: boolean;
    type: EventType | null;
}

/**
 * Whether the day has a label on the axis: all days of a short period, otherwise 6 labels counted from today.
 */
const hasLabel = (daysAgo: number, total: number) => total <= 14 || daysAgo % Math.round(total / 6) === 0;

/**
 * Half of the axis: the smallest round number with which the highest bar fits.
 */
const getAxisStep = (max: number): number => {
    for (let power = 1; ; power *= 10) {
        const step = [1, 2, 3, 4, 5, 6, 8].find((n) => n * power * 2 >= max);
        if (step) return step * power;
    }
};

export function EventsChart({ days, period, onPeriodChange, isUpdating, type }: RootProps) {
    const { t } = useTranslation();
    const series = EVENT_TYPES.filter((item) => !type || item.type === type);
    const getTotal = (day: EventDay) => series.reduce((sum, item) => sum + day.events[item.type], 0);
    const step = getAxisStep(Math.max(0, ...(days ?? []).map(getTotal)));
    const max = step * 2;

    return (
        <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 mb-4">
                <h2 className="flex items-center gap-1 text-sm font-semibold">
                    {t("eventsFor")}
                    <DropdownMenu modal={false}>
                        <DropdownMenuTrigger className="flex items-center gap-0.5 rounded-sm outline-none cursor-pointer duration-300 hover:opacity-60 focus-visible:ring-2 ring-ring">
                            {t("daysCount", { count: period })}
                            <ChevronDown size={16} className="text-muted-foreground" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                            <DropdownMenuRadioGroup value={String(period)} onValueChange={(value) => onPeriodChange(Number(value))}>
                                {PERIODS.map((item) => (
                                    <DropdownMenuRadioItem key={item} value={String(item)} className="cursor-pointer">
                                        {t("daysCount", { count: item })}
                                    </DropdownMenuRadioItem>
                                ))}
                            </DropdownMenuRadioGroup>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </h2>
                <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                    {series.map((item) => (
                        <span key={item.type} className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-[3px]" style={{ background: item.color }} />
                            {t(item.label)}
                        </span>
                    ))}
                </div>
            </div>

            {!days ? <Skeleton className="h-38 w-full" /> : (
                <div className={cn("grid grid-cols-[auto_1fr] gap-x-2 text-[11px] text-muted-foreground tabular-nums duration-300", isUpdating && "opacity-50")}>
                    <div className="relative h-32 text-right">
                        {/* Keeps the width of the column, since the labels are positioned absolutely */}
                        <span className="invisible">{max}</span>
                        {[max, step, 0].map((value) => (
                            <span
                                key={value}
                                className="absolute right-0 translate-y-1/2 leading-none"
                                style={{ bottom: `${(value / max) * 100}%` }}>
                                {value}
                            </span>
                        ))}
                    </div>

                    <div className="relative h-32">
                        {[max, step, 0].map((value) => (
                            <div
                                key={value}
                                className="absolute inset-x-0 border-t border-border"
                                style={{ bottom: `${(value / max) * 100}%` }} />
                        ))}
                        <div className="relative flex h-full">
                            {days.map((day, index) => {
                                const segments = series.filter((item) => day.events[item.type] > 0);

                                return (
                                    <div
                                        key={day.date}
                                        tabIndex={0}
                                        role="img"
                                        aria-label={`${formatDay(day.date)}: ${series.map((item) => `${t(item.label)} ${day.events[item.type]}`).join(", ")}`}
                                        className="group relative flex-1 min-w-0 flex flex-col justify-end items-center rounded-sm outline-none hover:bg-white/5 focus-visible:bg-white/5">
                                        {/* The first type is at the bottom */}
                                        {[...segments].reverse().map((item, i) => (
                                            <div
                                                key={item.type}
                                                className={cn("w-3/5 max-w-6 min-h-1", i < segments.length - 1 && "pb-0.5")}
                                                style={{ height: `${(day.events[item.type] / max) * 100}%` }}>
                                                <div
                                                    className={cn("h-full", i === 0 && "rounded-t-sm")}
                                                    style={{ background: item.color }} />
                                            </div>
                                        ))}

                                        <div className={cn(
                                            "hidden group-hover:block group-focus-visible:block absolute bottom-full mb-1 z-10 w-max pointer-events-none",
                                            "bg-popover border border-border rounded-lg shadow-lg px-3 py-2 text-xs text-muted-foreground",
                                            index < days.length * 0.3 ? "left-0" : index >= days.length * 0.7 ? "right-0" : "left-1/2 -translate-x-1/2"
                                        )}>
                                            <div className="mb-1 font-medium text-foreground">{formatDay(day.date)}</div>
                                            {series.map((item) => (
                                                <div key={item.type} className="flex items-center gap-1.5">
                                                    <span className="size-2 rounded-[2px]" style={{ background: item.color }} />
                                                    {t(item.label)}
                                                    <span className="ml-auto pl-4 font-semibold text-foreground">{day.events[item.type]}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="col-start-2 flex pt-2">
                        {days.map((day, index) => {
                            const daysAgo = days.length - 1 - index;
                            const isLong = days.length > 14;
                            // The neighbor of the label "today" does not fit on narrow screens
                            const isHiddenOnMobile = isLong
                                ? daysAgo === Math.round(days.length / 6)
                                : days.length > 7 && daysAgo % 2 === 1;

                            return (
                                <div
                                    key={day.date}
                                    className={cn(
                                        "flex-1 min-w-0 flex whitespace-nowrap",
                                        // The columns of a long period are too narrow to center the last label
                                        isLong && daysAgo === 0 ? "justify-end" : "justify-center",
                                        daysAgo === 0 && "text-foreground"
                                    )}>
                                    {hasLabel(daysAgo, days.length) && <span className={cn(isHiddenOnMobile && "max-sm:hidden")}>
                                        {daysAgo === 0
                                            ? t("today").toLowerCase()
                                            : isLong ? DateTime.fromISO(day.date).toFormat("d.MM") : DateTime.fromISO(day.date).day}
                                    </span>}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
