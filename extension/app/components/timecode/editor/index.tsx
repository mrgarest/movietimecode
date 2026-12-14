import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckedState } from "@radix-ui/react-checkbox";
import toast from "react-hot-toast";
import { movieApi } from "@/api/movie";
import { timecodeApi } from "@/api/timecode";
import { Form, FormDescription, FormMessage } from "@/app/components/ui/form";
import { Button } from "@/app/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/app/components/ui/alert-dialog";
import { Checkbox } from "@/app/components/ui/checkbox";
import { Label } from "@/app/components/ui/label";
import { MovieSearchItem } from "@/types/movie";
import { MovieType } from "@/enums/movie";
import { ErrorCode } from "@/enums/error-code";
import { account } from "@/utils/account";
import i18n from "@/lib/i18n";
import { buildPayload, emptyFormValues, emptySegment, formSchema, FormValues, toFormValues } from "./form";
import { requiredClassifications, syncSelected } from "./classification";
import { TIMECODE_CHANGED_KEYS, timecodeEditorQuery } from "../queries";
import MovieHeader, { HeaderMovie, headerFromTimecode } from "../movie-header";
import SegmentList from "./segment-list";
import ClassificationList from "./classification-list";
import TimeField from "./time-field";
import TagsFaq from "./tags-faq";

/**
 * What the editor opens: an existing timecode, or a new one for a movie (for a TV series, for the chosen episode).
 */
export type EditorTarget =
    | { type: "existing"; timecodeId: number }
    | {
        type: "new";
        movie: HeaderMovie;
        movieType: MovieType;
        /** null if the movie from the TMDB search is not in the database yet */
        movieId: number | null;
        /** The movie from the search, imported on saving if it is not in the database yet. */
        searchItem: MovieSearchItem | null;
        episode: { season: number; episode: number } | null;
    };

/** The TV series and episode of the editor, to choose another episode. */
export interface EditorEpisode {
    movieId: number;
    movie: HeaderMovie;
    season: number | null;
    episode: number | null;
}

interface RootProps {
    target: EditorTarget;
    /** For a TV series: the button to choose another episode. */
    onChangeEpisode?: (current: EditorEpisode) => void;
    /** The form has unsaved changes. */
    onDirtyChange?: (isDirty: boolean) => void;
    onMessage: (b: string) => void;
    onLoading: (b: boolean) => void;
};

export default function TimecodeEditor({ target, onChangeEpisode, onDirtyChange, onMessage, onLoading }: RootProps) {
    const queryClient = useQueryClient();
    const [movie, setMovie] = useState<HeaderMovie | null>(null);
    // The movie the timecode belongs to (for a new one from the search, it may be not imported yet)
    const [movieId, setMovieId] = useState<number | null>(null);
    const [isTv, setIsTv] = useState<boolean>(false);
    // The timecode being edited; null for a new one
    const [timecodeId, setTimecodeId] = useState<number | null>(null);
    const [noTimecodes, setNoTimecodes] = useState<boolean>(false);
    // Twitch classifications required by the content tags of the segments
    const [requiredCctIds, setRequiredCctIds] = useState<number[]>([]);
    // Nothing is shown until the editor has loaded everything for its first screen
    const [isReady, setReady] = useState<boolean>(false);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: emptyFormValues(),
    });
    const { fields: segmentFields, append: appendSegment, remove: removeSegment } = useFieldArray({
        control: form.control,
        name: "segments",
    });

    const { isDirty } = form.formState;
    useEffect(() => onDirtyChange?.(isDirty), [isDirty]);

    // Episode of a TV series
    const seasonValue = form.watch("season");
    const episodeValue = form.watch("episode");
    const season = seasonValue !== '' && Number.isInteger(Number(seasonValue)) ? Number(seasonValue) : null;
    const episode = episodeValue !== '' && Number.isInteger(Number(episodeValue)) ? Number(episodeValue) : null;

    /**
     * Handles the errors of access and of a deactivated user.
     * @returns true if the error was handled.
     */
    const handleAccessError = async (code: string | number | undefined): Promise<boolean> => {
        switch (code) {
            case ErrorCode.ACCESS_TOKEN_INVALID:
            case ErrorCode.PERMISSION_DENIED:
                await account.logout();
                onMessage(i18n.t("accessErrorPleaseTryAgain"));
                return true;
            case ErrorCode.USER_DEACTIVATED:
                onMessage(i18n.t("userDeactivated"));
                return true;
            default:
                return false;
        }
    };

    /**
     * Updates the Twitch classifications after the segments changed.
     */
    const syncClassifications = (segments: FormValues["segments"] = form.getValues("segments")) => {
        const required = requiredClassifications(segments);
        form.setValue("content_classifications", syncSelected(form.getValues("content_classifications") || [], requiredCctIds, required));
        setRequiredCctIds(required);
    };

    /**
     * Loads the timecode into the form for editing.
     */
    const loadTimecode = async (id: number) => {
        const response = await queryClient.query(timecodeEditorQuery(id));
        if (!response.success) {
            if (!await handleAccessError(response.error?.code)) onMessage(i18n.t("unknownError"));
            return;
        }

        setTimecodeId(response.id);
        setMovieId(response.movie_id);
        setIsTv(response.type === MovieType.TV);
        setMovie(headerFromTimecode(response));
        setNoTimecodes(response.segments?.length == 0);
        setRequiredCctIds(requiredClassifications(response.segments ?? []));
        form.reset(toFormValues(response));
    };

    useEffect(() => {
        if (target.type === "new") {
            setMovie(target.movie);
            setMovieId(target.movieId);
            setIsTv(target.movieType === MovieType.TV);
            form.reset(emptyFormValues(target.episode?.season ?? null, target.episode?.episode ?? null));
            setReady(true);
            return;
        }

        (async () => {
            onLoading(true);
            try {
                await loadTimecode(target.timecodeId);
            } catch (e) {
                if (import.meta.env.DEV) console.error(e);
            } finally {
                onLoading(false);
                setReady(true);
            }
        })();
    }, [target]);

    /**
     * The checkbox that there is nothing to censor in the movie.
     */
    const handleNoTimecodes = (checked: CheckedState) => {
        const isChecked = checked === true;
        setNoTimecodes(isChecked);
        if (isChecked) {
            removeSegment();
            syncClassifications([]);
        } else appendSegment(emptySegment());
    };

    /**
     * Removes a segment and updates the classifications.
     */
    const handleRemoveSegment = (index: number) => {
        removeSegment(index);
        syncClassifications();
    };

    /**
     * The tag of a segment changed: the classifications are recalculated with the new value at once.
     */
    const handleTagChange = (index: number, tagId: string) => {
        const segments = [...form.getValues("segments")];
        segments[index] = { ...segments[index], tag_id: tagId };
        syncClassifications(segments);
    };

    /**
     * Data of other queries depend on the timecode, so they are reloaded next time.
     */
    const invalidateTimecodeQueries = () =>
        TIMECODE_CHANGED_KEYS.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));

    /**
     * Checks the form and sends it to the server.
     */
    const onSubmit = async (values: FormValues) => {
        const { errors, payload } = buildPayload(values, isTv);
        if (!payload) {
            errors.forEach(({ name, message }) => form.setError(name, { type: "manual", message }));
            return;
        }

        onLoading(true);
        let success = false;
        try {
            let response;
            if (timecodeId) {
                response = await timecodeApi.update(timecodeId, payload);
            } else {
                const id = movieId ?? (target.type === "new" && target.searchItem ? await movieApi.resolveId(target.searchItem) : null);
                if (!id) throw new Error("Movie not found");
                response = await timecodeApi.create(id, payload);
            }

            if (response.success) {
                success = true;
                invalidateTimecodeQueries();
            } else if (!await handleAccessError(response.error?.code)
                && response.error?.code === ErrorCode.TIMECODES_ALREADY_EXIST && isTv) {
                onLoading(false);
                form.setError('season', { type: "manual", message: i18n.t("timecodesAlreadyExistForEpisode") });
                return;
            }
        } catch (e) {
            if (import.meta.env.DEV) console.error(e);
        }
        onLoading(false);

        if (!success) {
            toast.error(i18n.t("unableAddTimecode"));
            return;
        }
        onMessage(i18n.t(timecodeId ? "timecodeHasEdited" : "timecodeAdded"));
    };

    /**
     * Deletes the timecode.
     */
    const handleDelete = async () => {
        let success = false;
        if (timecodeId) {
            onLoading(true);
            const response = await timecodeApi.remove(timecodeId);
            if (response.success) {
                success = true;
                invalidateTimecodeQueries();
            } else await handleAccessError(response.error?.code);
            onLoading(false);
        }
        if (!success) {
            toast.error(i18n.t("unableToDeleteTimecode"));
            return;
        }
        onMessage(i18n.t("timecodeHasBeenDeleted"));
    };

    if (!isReady) return null;

    return (
        <>
            <Form {...form}>
                {movie && <MovieHeader
                    movie={movie}
                    episode={isTv && season != null && episode != null ? { season, episode } : null}
                    onChangeEpisode={isTv && onChangeEpisode && movieId != null
                        ? () => onChangeEpisode({ movieId, movie, season, episode })
                        : undefined}
                    episodeError={isTv ? form.formState.errors.season?.message : undefined} />}
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <div className="space-y-2">
                        <div className="flex items-start gap-4 rounded-md">
                            <TimeField name="duration" />
                            <div className="space-y-1 leading-none">
                                <Label>{i18n.t(isTv ? "episodeDuration" : "movieDuration")}</Label>
                                <FormDescription>{i18n.t(isTv ? "episodeDurationDescription" : "movieDurationDescription")}</FormDescription>
                            </div>
                        </div>
                        {form.formState.errors.duration && <FormMessage>{form.formState.errors.duration.message}</FormMessage>}
                    </div>

                    <hr />
                    <div className="flex flex-row items-start gap-3 space-y-0">
                        <Checkbox id="noTimecodes" checked={noTimecodes} onCheckedChange={handleNoTimecodes} />
                        <div className="space-y-1 leading-none">
                            <Label htmlFor="noTimecodes" className="cursor-pointer">{i18n.t("noTimecodesFound")}</Label>
                            <div className="text-muted-foreground text-sm">{i18n.t(isTv ? "noTimecodesFoundDescriptionTv" : "noTimecodesFoundDescription")}</div>
                        </div>
                    </div>
                    {!noTimecodes && <>
                        <hr />
                        <SegmentList
                            fields={segmentFields}
                            onAppend={() => appendSegment(emptySegment())}
                            onRemove={handleRemoveSegment}
                            onTagChange={handleTagChange} />
                    </>}

                    <hr />
                    <ClassificationList requiredIds={requiredCctIds} />

                    <div className="flex items-center gap-4">
                        <AlertDialog>
                            <AlertDialogTrigger asChild><Button asChild><span>{i18n.t(timecodeId ? 'save' : 'send')}</span></Button></AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>{i18n.t("confirmAction")}</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {i18n.t(timecodeId ? 'alertSaveChangeTimecodes' : 'alertSendTimecodes')}
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>{i18n.t("no")}</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => {
                                        form.handleSubmit(onSubmit, (errors) => {
                                            if (import.meta.env.DEV) console.error(errors);
                                        })();
                                    }}>{i18n.t("yes")}</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>

                        {timecodeId && <AlertDialog>
                            <AlertDialogTrigger asChild><Button variant='destructive' asChild><span>{i18n.t("delete")}</span></Button></AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>{i18n.t("areYouSure")}</AlertDialogTitle>
                                    <AlertDialogDescription>{i18n.t(isTv ? "alertDeleteTimecodesTv" : "alertDeleteTimecodes")}</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>{i18n.t("no")}</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleDelete}>{i18n.t("yes")}</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>}
                    </div>
                </form>
            </Form>
            <TagsFaq />
        </>
    );
}
