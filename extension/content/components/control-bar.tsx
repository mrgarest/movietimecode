import { useState } from "react";
import { LucideProps, Search, Settings, BadgePlus, ShieldBan, CopyCheck, Flag, Bug } from "lucide-react";
import { ESearchButtonAction, StatusIndicator } from "@/enums/control-bar";
import { renderMovieDialog, TimecodeSelect } from "./movie-dialog";
import { renderQuestionDialog } from "./question-dialog";
import { runAfterRateDialog } from "./rate-dialog";
import { movieApi } from "@/api/movie";
import { User } from "@/types/user";
import { goToTab } from "@/utils/navigation";
import { account } from "@/utils/account";
import { renderMovieCheckDialog } from "./movie-check/dialog";
import { renderSanctionReportDialog } from "./sanction-report/dialog";
import i18n from "@/lib/i18n";
import { ErrorCode } from '@/enums/error-code';
import { TimecodeSegment } from '@/types/timecode';
import { twitch } from '@/utils/twitch';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { toggleDebugConsole, useDebugMode } from '../debug/console';

interface RootProps {
    movie: MovieProps;
    onTurnOffCensorship: () => void
    onCensorship: (segments: TimecodeSegment[]) => void
};

interface MovieProps {
    title: string;
    year?: number | null;
};

export const ControlBar = ({ movie, onTurnOffCensorship, onCensorship }: RootProps) => {
    type TLucideIcon = React.ForwardRefExoticComponent<Omit<LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>;
    const [isSearchButtonDisabled, setSearchButtonDisabled] = useState<boolean>(false);
    const [contentClassifications, setContentClassifications] = useState<number[]>([]);
    const [statusIndicator, setStatusIndicator] = useState<StatusIndicator>(StatusIndicator.inactive);
    const isDebugMode = useDebugMode();

    const [searchButton, setSearchButton] = useState<{
        action: string
        title: string
        icon: TLucideIcon
    }>({
        action: ESearchButtonAction.searchTimecode,
        title: i18n.t('searchTimecode'),
        icon: Search
    });

    /**
     * handles the click event for the search button.
     */
    const handleClickSearch = () => {
        if (isSearchButtonDisabled) return;
        switch (searchButton.action) {
            case ESearchButtonAction.searchTimecode:
                runAfterRateDialog(() => handleSearchTimecode(movie.title));
                break;
            case ESearchButtonAction.turnOffCensorship:
                setStatusIndicator(StatusIndicator.inactive);
                setButtonAction(ESearchButtonAction.searchTimecode);
                onTurnOffCensorship();

                // Handles the removal of content classification
                if (contentClassifications.length > 0) {
                    twitch.updateContentClassification({
                        ids: contentClassifications,
                        enabled: false
                    });
                    setContentClassifications([]);
                }
                break;
            default:
                break;
        }
    };

    /**
     * handles searching for timecodes for a movie.
     * @param title Movie title.
     */
    async function handleSearchTimecode(
        title: string
    ) {
        setSearchButtonDisabled(true);
        setStatusIndicator(StatusIndicator.loader);

        try {
            const data = await movieApi.searchWithTimecodes(title, movie.year ?? null);
            if (data.success) {
                renderMovieDialog({
                    data: data,
                    onSelected: handleSelectedSegment
                });
                return;
            }

            if (data?.error?.code == ErrorCode.NOT_FOUND) renderQuestionDialog({
                title: i18n.t("notFound"),
                description: i18n.t("notFoundTimecodeDescription"),
                buttons: [
                    { text: i18n.t("addTimecodes"), style: "outline", onClick: handleTimecodeEditor },
                    { text: i18n.t("close"), style: "primary" }
                ]
            });
        } catch (e) {
            if (import.meta.env.DEV) {
                console.error(e);
            }
        } finally {
            setStatusIndicator(StatusIndicator.inactive);
            setSearchButtonDisabled(false);
        }
    }


    /**
    * Handles selected timecodes and activates censorship.
    * @param data Selected data
    */
    async function handleSelectedSegment(data: TimecodeSelect | undefined) {
        if (!data) {
            setButtonAction(ESearchButtonAction.searchTimecode);
            setStatusIndicator(StatusIndicator.inactive);
            return;
        }
        setButtonAction(ESearchButtonAction.turnOffCensorship);
        setStatusIndicator(StatusIndicator.active);
        onCensorship(data.segments);

        // Handles the addition of content classification
        if (data.contentClassifications.length == 0) return;
        const result = await twitch.updateContentClassification({
            ids: data.contentClassifications,
            enabled: true
        });

        setContentClassifications(result ? data.contentClassifications : []);
    }

    /**
     * Changes the button action and updates its text and icon.
     * @param action New action for the button.
     */
    function setButtonAction(action: ESearchButtonAction) {
        let textKey: string, icon: TLucideIcon;
        switch (action) {
            case ESearchButtonAction.searchTimecode:
                textKey = "searchTimecode";
                icon = Search;
                break;
            case ESearchButtonAction.turnOffCensorship:
                textKey = "turnOffCensorship";
                icon = ShieldBan;
                break;

            default:
                return;
        }
        setSearchButton({
            action: action,
            title: i18n.t(textKey),
            icon: icon
        })
    }

    /**
     * Opens the timecode editor if the user is authorized.
     * If the user is not authorized, a dialog window appears with a suggestion to log in.After the login the editor opens by itself.
     */
    const handleTimecodeEditor = async () => {
        /**
         * Opens the editor with the search of the current movie.
         */
        const openEditor = () => {
            const params = new URLSearchParams();
            params.set("q", movie.title);
            if (movie.year != null) {
                params.set("y", String(movie.year));
            }
            goToTab({ to: `/timecode?${params.toString()}` });
        };

        const user: User | undefined = await account.get();

        if (user?.accessToken) {
            openEditor();
            return;
        }
        renderQuestionDialog({
            title: i18n.t("authorizationRequired"),
            description: i18n.t("authorizationRequiredDescription"),
            buttons: [
                {
                    text: i18n.t("close"),
                    style: "outline",
                },
                {
                    text: i18n.t("login"),
                    style: "primary",
                    loadingText: i18n.t("loggingIn"),
                    errorText: i18n.t("loginFailed"),
                    onClick: async () => {
                        if (!await account.login()) return false;
                        openEditor();
                    }
                }
            ]
        });
    };

    /**
    * Opens the movie check dialog for the current movie.
    */
    const handleMovieCheck = () => runAfterRateDialog(() => renderMovieCheckDialog({
        title: movie.title,
        year: movie.year
    }));

    /**
    * Opens the sanction report dialog for the current movie.
    */
    const handleSanctionReport = () => renderSanctionReportDialog({
        title: movie.title,
        year: movie.year
    });

    const iconSize: number = 48;
    return (
        <div data-movietimecode="control-bar" className="mt:flex mt:font-inter mt:items-center mt:justify-center mt:mt-3">
            <div className="mt:p-2 mt:rounded-full mt:bg-background mt:border mt:border-border mt:flex mt:items-center mt:gap-2 mt:transition-[width] mt:duration-300">
                <div className={cn('mt-status', `mt-${statusIndicator}`)}></div>
                <Button disabled={isSearchButtonDisabled} onClick={handleClickSearch}>
                    <searchButton.icon strokeWidth={3} size={iconSize} />
                    <span>{searchButton.title}</span>
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    data-mt-tooltip={i18n.t("movieCheck")}
                    onClick={handleMovieCheck}>
                    <CopyCheck size={iconSize} />
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    data-mt-tooltip={i18n.t("addTimecodes")}
                    onClick={handleTimecodeEditor}>
                    <BadgePlus size={iconSize} />
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    data-mt-tooltip={i18n.t("reportSanction")}
                    onClick={handleSanctionReport}>
                    <Flag size={iconSize} />
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    data-mt-tooltip={i18n.t("settings")}
                    onClick={() => goToTab({ to: "/settings" })}>
                    <Settings size={iconSize} />
                </Button>
                {isDebugMode && (
                    <Button
                        variant="ghost"
                        size="icon"
                        data-mt-tooltip={i18n.t("debug")}
                        onClick={toggleDebugConsole}>
                        <Bug size={iconSize} />
                    </Button>
                )}
            </div>
        </div>
    );
}
