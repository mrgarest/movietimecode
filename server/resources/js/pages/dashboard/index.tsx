import { DEFAULT_PERIOD, EventsChart } from "@/components/dashboard/events/EventsChart";
import { MetaTag } from "@/components/MetaTag";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useEventStatistics } from "@/hooks/useEventStatistics";
import { cn } from "@/lib/utils";
import { MovieType } from "@/types/movie";
import { ServerResponse } from "@/types/response";
import { fetchApi } from "@/utils/fetch";
import { formatRelative } from "@/utils/format";
import { moviePath } from "@/utils/movie";
import { Link } from "@inertiajs/react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ClockFading, Film, LucideIcon, UsersRound, VideoOff } from "lucide-react";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

interface DashboardStats extends ServerResponse {
    movie_count: number;
    movie_week_count: number;
    timecode_count: number;
    timecode_week_count: number;
    user_count: number;
    user_week_count: number;
    pending_sanction_count: number;
    oldest_pending_sanction_at: number | null;
}

interface PopularMoviesResponse extends ServerResponse {
    movies: {
        id: number;
        title: string | null;
        year: number | null;
        path: string | null;
        checks: number;
        has_timecodes: boolean;
    }[];
}

interface TimecodesResponse extends ServerResponse {
    timecodes: {
        id: number;
        is_deleted?: boolean;
        user: { username: string } | null;
        movie: { slug: string; type: MovieType; release_year: number | null; title: string };
        created_at: number;
    }[];
}

const RECENT_TIMECODES = 5;

export default function DashboardPage() {
    const { t } = useTranslation();
    const [period, setPeriod] = useState<number>(DEFAULT_PERIOD);

    const { data: stats, isError: isStatsError } = useQuery({
        queryKey: ["dashboard.statistics"],
        queryFn: () => fetchApi<DashboardStats>("/api/dashboard/statistics"),
    });
    const { data: events, isError: isEventsError, isPlaceholderData } = useEventStatistics(period);
    const { data: popular, isError: isPopularError } = useQuery({
        queryKey: ["dashboard.movies.popular"],
        queryFn: () => fetchApi<PopularMoviesResponse>("/api/dashboard/movies/popular"),
    });
    const { data: recent, isError: isRecentError } = useQuery({
        queryKey: ["dashboard.timecodes.recent"],
        queryFn: () => fetchApi<TimecodesResponse>("/api/dashboard/timecodes?page=1&sort=latest"),
    });

    return (
        <>
            <MetaTag noIndex title={t("home")} />

            <div className="space-y-3 pb-8">
                {!!stats?.pending_sanction_count && (
                    <div className="flex flex-wrap items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                        <span className="size-8 shrink-0 flex items-center justify-center rounded-lg bg-white/5">
                            <VideoOff size={16} className="text-amber-400" />
                        </span>
                        <div className="flex-1 min-w-48">
                            <div className="text-sm font-medium">{t("sanctionsPending", { count: stats.pending_sanction_count })}</div>
                            {stats.oldest_pending_sanction_at && <div className="text-xs text-muted-foreground">
                                {t("oldestReport", { time: formatRelative(stats.oldest_pending_sanction_at) })}
                            </div>}
                        </div>
                        <Button asChild size="sm" className="max-sm:w-full">
                            <Link href="/dashboard/movies/sanctions?filter=unapproved">{t("review")}</Link>
                        </Button>
                    </div>
                )}

                {isStatsError ? <Card><Message text={t("dataLoadFailed")} /></Card> : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <StatTile ico={Film} label={t("movies")} value={stats?.movie_count} increase={stats?.movie_week_count} className="max-sm:col-span-2" />
                        <StatTile ico={ClockFading} label={t("timecodes")} value={stats?.timecode_count} increase={stats?.timecode_week_count} href="/dashboard/timecodes" />
                        <StatTile ico={UsersRound} label={t("users")} value={stats?.user_count} increase={stats?.user_week_count} href="/dashboard/users" />
                    </div>
                )}

                {isEventsError
                    ? <Card><Message text={t("eventsLoadFailed")} /></Card>
                    : <EventsChart days={events?.days} period={period} onPeriodChange={setPeriod} isUpdating={isPlaceholderData} type={null} />}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <ListCard title={t("popularForWeek")} isLoading={!popular} isError={isPopularError}>
                        {popular?.movies.map((movie) => (
                            <ListRow
                                key={movie.id}
                                href={movie.path}
                                title={movie.title ?? t("movieNotFound")}
                                year={movie.year}
                                description={t("checksNumber", { value: movie.checks })}>
                                <span className={cn(
                                    "shrink-0 text-[11px]",
                                    movie.has_timecodes ? "text-muted-foreground" : "border border-white/20 rounded-md px-1.5 py-0.5"
                                )}>
                                    {t(movie.has_timecodes ? "hasTimecodes" : "withoutTimecodes")}
                                </span>
                            </ListRow>
                        ))}
                    </ListCard>
                    <ListCard title={t("recentTimecodes")} href="/dashboard/timecodes" isLoading={!recent} isError={isRecentError}>
                        {recent?.timecodes.filter((item) => !item.is_deleted).slice(0, RECENT_TIMECODES).map((item) => (
                            <ListRow
                                key={item.id}
                                href={moviePath(item.movie)}
                                title={item.movie.title}
                                year={item.movie.release_year}
                                description={[item.user?.username, formatRelative(item.created_at)].filter(Boolean).join(" · ")} />
                        ))}
                    </ListCard>
                </div>
            </div>
        </>
    );
};

function Card({ children, className }: { children: ReactNode; className?: string }) {
    return <div className={cn("min-w-0 bg-card border border-border rounded-xl px-4 py-3", className)}>{children}</div>;
}

function Message({ text }: { text: string }) {
    return <div className="py-6 text-center text-sm text-muted-foreground">{text}</div>;
}

interface StatTileProps {
    ico: LucideIcon;
    label: string;
    value?: number;
    /** How many were added over the week */
    increase?: number;
    href?: string;
    className?: string;
}

function StatTile({ ico: Icon, label, value, increase = 0, href, className }: StatTileProps) {
    const { t, i18n } = useTranslation();
    const format = (number: number) => number.toLocaleString(i18n.language);

    const content = <>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Icon size={15} />
            {label}
            {href && <ChevronRight size={14} className="ml-auto duration-300 group-hover:translate-x-0.5 group-hover:text-foreground" />}
        </div>
        {value === undefined
            ? <Skeleton className="h-12 mt-1" />
            : <>
                <div className="mt-1 text-2xl font-semibold">{format(value)}</div>
                <div className="text-xs text-muted-foreground"><span className="font-medium text-foreground">+{format(increase)}</span> {t("perWeek")}</div>
            </>}
    </>;
    const classes = cn("block min-w-0 bg-card border border-border rounded-xl px-4 py-3", className);

    return href
        ? <Link href={href} className={cn("group duration-300 hover:border-white/20", classes)}>{content}</Link>
        : <div className={classes}>{content}</div>;
}

interface ListCardProps {
    title: string;
    href?: string;
    isLoading: boolean;
    isError: boolean;
    children?: ReactNode[];
}

function ListCard({ title, href, isLoading, isError, children }: ListCardProps) {
    const { t } = useTranslation();

    return (
        <Card>
            <h2 className="mb-1 text-sm font-semibold">
                {href
                    ? <Link href={href} className="group flex items-center justify-between">
                        {title}
                        <ChevronRight size={16} className="text-muted-foreground duration-300 group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </Link>
                    : title}
            </h2>
            {isError
                ? <Message text={t("dataLoadFailed")} />
                : isLoading
                    ? <div className="space-y-3 py-2">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-9" />)}</div>
                    : children?.length ? children : <Message text={t("nothingYet")} />}
        </Card>
    );
}

interface ListRowProps {
    href: string | null;
    title: string;
    year: number | null;
    description: string;
    children?: ReactNode;
}

function ListRow({ href, title, year, description, children }: ListRowProps) {
    const text = year ? `${title} (${year})` : title;

    return (
        <div className="flex items-center gap-2 py-2.5 border-b border-border/60 last:border-0">
            <div className="flex-1 min-w-0">
                {href
                    ? <a href={href} target="_blank" title={text} className="block truncate text-[13px] font-medium hover:underline underline-offset-2">{text}</a>
                    : <div title={text} className="truncate text-[13px] font-medium">{text}</div>}
                <div className="truncate text-xs text-muted-foreground">{description}</div>
            </div>
            {children}
        </div>
    );
}
