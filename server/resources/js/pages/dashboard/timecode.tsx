import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { moviePath } from "@/utils/movie";
import { MovieType } from "@/types/movie";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner, SpinnerFullScreen } from "@/components/ui/spinner";
import { ErrorCode } from "@/enums/error-code";
import { PostCommand } from "@/enums/post-command";
import { ServerResponse } from "@/types/response";
import { useUserStore } from "@/store/useUserStore";
import { ApiError, fetchApi } from "@/utils/fetch";
import { formatDate } from "@/utils/format";
import { postCommand } from "@/utils/post-command";
import { useExtensionInstalled } from "@/hooks/useExtensionInstalled";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Ellipsis, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useInView } from "react-intersection-observer";
import { MetaTag } from "@/components/MetaTag";

interface TimecodeResponse extends ServerResponse {
    timecodes: {
        id: number;
        is_deleted?: boolean;
        user: {
            id: number;
            username: string;
        };
        movie: {
            id: number;
            slug: string;
            type: MovieType;
            release_year: number;
            title: string;
            poster_url: string | null;
        };
        season: number | null;
        episode: number | null;
        // A TV series is grouped: the timecodes of all its episodes
        episodes?: {
            id: number;
            season: number | null;
            episode: number | null;
            is_deleted: boolean;
            segments_count: number;
            used_count: number;
            created_at: number;
        }[];
        segments_count: number;
        used_count: number;
        created_at: number;
        updated_at: number | null;
    }[]
}

type TSort = 'latest' | 'segments' | 'usage';
export default function TimecodePage() {
    const { i18n, t } = useTranslation();
    const { ref, inView } = useInView();
    const { logout } = useUserStore();
    const isExtensionInstalled = useExtensionInstalled();
    const [isSpinnerFullScreen, setSpinnerFullScreen] = useState<boolean>(false);
    const [isDeletedOpen, setDeletedOpen] = useState<boolean>(false);
    const [isExtensionNotReadyDialogOpen, setExtensionNotReadyDialogOpen] = useState<boolean>(false);
    const [deleteData, setDeleteData] = useState<{ id: number, force: boolean } | undefined>(undefined);
    const [sort, setSort] = useState<TSort>('latest');

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError
    } = useInfiniteQuery({
        queryKey: ['dashboard.timecodes.infinite', sort],
        queryFn: ({ pageParam = 1 }) =>
            fetchApi<TimecodeResponse>(`/api/dashboard/timecodes?page=${pageParam}&sort=${sort}`),
        initialPageParam: 1,
        getNextPageParam: (lastPage, allPages) => {
            return lastPage.timecodes.length > 0
                ? allPages.length + 1
                : undefined;
        }
    });

    useEffect(() => {
        if (inView && hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
        }
    }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

    /**
     * If the extension is available, it allows you to go to the timecode editor.
     * @param id timecode id
     * @param selectEpisode for a TV series: the editor opens with the choice among the author's episodes
     */
    const handleOpenInEditor = (id: number, selectEpisode: boolean = false) => {
        if (!isExtensionInstalled) {
            setExtensionNotReadyDialogOpen(true);
            return;
        }

        postCommand({ command: PostCommand.EDIT_TIMECODE, payload: selectEpisode ? { id, select_episode: 'author' } : { id } });
    };

    /**
     * Trigger to call a confirmation message about deletion.
     * @param id timecode id
     * @param force force delete
     */
    const triggerDelete = async (id: number, force: boolean = false) => {
        setDeleteData({ id, force });
        setDeletedOpen(true);
    };

    /**
     * Handling the deletion of the timecode.
     */
    const handleDeleted = async () => {
        if (!deleteData) return;
        setSpinnerFullScreen(true);

        try {
            const response = await fetchApi<ServerResponse>(`/api/v3/timecodes/${deleteData.id}?force=${deleteData.force}`, { method: "DELETE" });

            if (response.success) return;

        } catch (e) {
            if (e instanceof ApiError) {
                switch (e.error?.code) {
                    case ErrorCode.ACCESS_TOKEN_INVALID:
                    case ErrorCode.PERMISSION_DENIED:
                    case ErrorCode.USER_DEACTIVATED:
                        logout();
                        break;
                }
            }
            console.error(e);
        } finally {
            setDeleteData(undefined);
            setSpinnerFullScreen(false);
        }
    };

    return (
        <>
            <MetaTag noIndex title={t('timecodes')} />
            {isSpinnerFullScreen && <SpinnerFullScreen />}
            <div className="flex items-center">
                <Select
                    onValueChange={(v) => setSort(v as TSort)}
                    defaultValue={sort}>
                    <SelectTrigger className="w-34">
                        <SelectValue placeholder="Select a fruit" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value='latest'>{t("latest")}</SelectItem>
                        <SelectItem value='segments'>{t("segments")}</SelectItem>
                        <SelectItem value='usage'>{t("usage")}</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div className="flex flex-col gap-0">
                {data?.pages.map((page) => page.timecodes.map((item) => (
                    <div
                        key={item.id}
                        className="grid grid-cols-[auto_1fr_auto] items-center gap-4 py-4 border-b border-border">
                        <div className="relative rounded-md overflow-hidden">
                            <img
                                className="w-20 select-none"
                                src={item.movie.poster_url || '/images/not_found_poster.webp'} />
                            {item.is_deleted && <div className="absolute top-0 left-0 right-0 bottom-0 z-[1px] flex items-center justify-center bg-black/80" >
                                <Trash2 size={48} className="text-red-500" />
                            </div>}
                        </div>

                        <div className="space-y-2">
                            <div>
                                <span className="text-base text-foreground font-semibold">{item.movie.title}</span> <span className="text-xs text-muted-foreground">({item.movie.release_year})</span>
                                {item.season != null && item.episode != null && <span className="text-xs text-muted-foreground ml-1.5">{t('seasonEpisodeShort', { season: item.season, episode: item.episode })}</span>}
                                {item.episodes && <span className="text-xs text-muted-foreground ml-1.5">{t('episodesCount', { count: activeEpisodesCount(item.episodes) })}</span>}
                            </div>
                            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-muted-foreground font-medium">
                                <div>{t('author')}</div>
                                <div>{item.user.username}</div>
                                <div>{t('timecodes')}</div>
                                <div>{item.segments_count}</div>
                                <div>{t('used')}</div>
                                <div>{item.used_count}</div>
                                <div>{t('created')}</div>
                                <div>{formatDate(item.created_at)}</div>
                                <div>{t('updated')}</div>
                                <div>{formatDate(item.updated_at)}</div>
                            </div>
                        </div>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Ellipsis className="cursor-pointer text-muted-foreground hover:text-foreground duration-300" /></DropdownMenuTrigger>
                            <DropdownMenuContent>
                                <DropdownMenuItem asChild><a href={moviePath(item.movie)} target="_blank" rel="noopener">{t('openOnSite')}</a></DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenInEditor(item.id, !!item.episodes)}>{t('openInEditor')}</DropdownMenuItem>
                                {!item.episodes && item.is_deleted && <DropdownMenuItem
                                    className="text-red-500"
                                    onSelect={() => triggerDelete(item.id, true)}>{t('forceDelete')}
                                </DropdownMenuItem>}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                )))}
                <div ref={ref} className="py-8 flex justify-center">
                    {isFetchingNextPage || isLoading ? (
                        <Spinner className="mx-auto" />
                    ) : hasNextPage && (
                        <div className="h-4" /> // Empty indent for trigger
                    )}
                </div>
            </div>

            <AlertDialog open={isDeletedOpen} onOpenChange={setDeletedOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('areYouSure')}</AlertDialogTitle>
                        <AlertDialogDescription>{t('alertDelete')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('no')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleted}>{t('yes')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isExtensionNotReadyDialogOpen} onOpenChange={setExtensionNotReadyDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('extensionNotAvailable')}</AlertDialogTitle>
                        <AlertDialogDescription>{t('extensionNotAvailableDescription')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('close')}</AlertDialogCancel>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
};

/**
 * Number of not deleted episodes of a grouped TV series (all of them if the whole group is deleted).
 */
function activeEpisodesCount(episodes: { is_deleted: boolean }[]): number {
    return episodes.filter(e => !e.is_deleted).length || episodes.length;
}
