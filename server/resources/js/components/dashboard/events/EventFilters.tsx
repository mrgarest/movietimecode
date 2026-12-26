import { FilterChip, FilterSection } from "@/components/movies/MovieListFilters";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { EventPlatform, EventType } from "@/enums/event";
import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EVENT_TYPES, PLATFORM_LABELS } from "./config";

export interface EventFilters {
    type: EventType | null;
    platform: EventPlatform | null;
}

export const DEFAULT_EVENT_FILTERS: EventFilters = { type: null, platform: null };

const PLATFORMS = [EventPlatform.EXTENSION, EventPlatform.WEB];

interface RootProps {
    filters: EventFilters;
    onChange: (filters: EventFilters) => void;
}

/**
 * Side panel with filters, applied by the confirm button.
 */
export function EventFilterSheet({ filters, onChange }: RootProps) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState<EventFilters>(filters);

    const handleOpenChange = (value: boolean) => {
        if (value) setDraft(filters);
        setOpen(value);
    };

    const update = (patch: Partial<EventFilters>) => setDraft((prev) => ({ ...prev, ...patch }));

    const apply = () => {
        setOpen(false);
        onChange(draft);
    };

    return (
        <Sheet open={open} onOpenChange={handleOpenChange}>
            <SheetTrigger asChild>
                <Button variant="outline">
                    <SlidersHorizontal />
                    {t("filters")}
                </Button>
            </SheetTrigger>
            <SheetContent side="right" className="gap-0">
                <SheetHeader>
                    <SheetTitle>{t("filters")}</SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-6">
                    <FilterSection title={t("eventType")}>
                        {EVENT_TYPES.map(({ type, label }) => (
                            <FilterChip
                                key={type}
                                active={draft.type === type}
                                onClick={() => update({ type: draft.type === type ? null : type })}>
                                {t(label)}
                            </FilterChip>
                        ))}
                    </FilterSection>
                    <FilterSection title={t("eventSource")}>
                        {PLATFORMS.map((platform) => (
                            <FilterChip
                                key={platform}
                                active={draft.platform === platform}
                                onClick={() => update({ platform: draft.platform === platform ? null : platform })}>
                                {t(PLATFORM_LABELS[platform])}
                            </FilterChip>
                        ))}
                    </FilterSection>
                </div>
                <SheetFooter className="flex-row border-t border-border gap-4">
                    <Button
                        variant="outline"
                        className="flex-1"
                        disabled={!draft.type && !draft.platform}
                        onClick={() => setDraft(DEFAULT_EVENT_FILTERS)}>
                        {t("reset")}
                    </Button>
                    <Button className="flex-1" onClick={apply}>{t("confirm")}</Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}

/**
 * Row of the applied filters, each one is removed by its X.
 */
export function EventActiveFilters({ filters, onChange }: RootProps) {
    const { t } = useTranslation();
    const type = EVENT_TYPES.find((item) => item.type === filters.type);
    const chips = [
        type && { label: type.label, remove: { type: null } },
        filters.platform && { label: PLATFORM_LABELS[filters.platform], remove: { platform: null } },
    ].filter((chip) => !!chip);

    if (!chips.length) return null;

    return (
        <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
                <span
                    key={chip.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary py-1 pl-2.5 pr-1.5 text-xs font-medium text-secondary-foreground select-none">
                    {t(chip.label)}
                    <button
                        type="button"
                        onClick={() => onChange({ ...filters, ...chip.remove })}
                        aria-label={t("resetFilter")}
                        title={t("resetFilter")}
                        className="-ml-0.5 rounded-full p-0.5 cursor-pointer duration-300 hover:opacity-60">
                        <X className="size-3" strokeWidth={3} />
                    </button>
                </span>
            ))}
        </div>
    );
}
