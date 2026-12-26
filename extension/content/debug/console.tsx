import { Fragment, ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot, Root } from "react-dom/client";
import { Download, Upload, X } from "lucide-react";
import i18n from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { TimecodeAction } from "@/enums/timecode";
import { secondsToTime } from "@/utils/format";
import { settings } from "@/utils/settings";
import { TimecodeSegment } from "@/types/timecode";
import { getActionForTag } from "../caesura/censorship";
import { actionLabel, debug, DebugLevel, DebugScope, DebugState, sortedSegments, tagLabel } from "./store";
import { tagStyle } from "@/utils/tag";
import { DebugSnapshot, exportSnapshot, readSnapshot } from "./snapshot";

const t = (key: string, params?: Record<string, unknown>) => i18n.t(`debugConsole.${key}`, params);

// Colors of the actions on the timeline
const ACTION_COLOR: Record<TimecodeAction, string> = {
    [TimecodeAction.noAction]: "var(--mt-color-neutral-600)",
    [TimecodeAction.blur]: "var(--mt-color-violet-500)",
    [TimecodeAction.hide]: "var(--mt-color-amber-500)",
    [TimecodeAction.skip]: "var(--mt-color-teal-500)",
    [TimecodeAction.mute]: "var(--mt-color-blue-500)",
    [TimecodeAction.pause]: "var(--mt-color-orange-500)",
    [TimecodeAction.obsSourceToggle]: "var(--mt-color-pink-500)",
};

const actionColor = (action: TimecodeAction | null) => ACTION_COLOR[action ?? TimecodeAction.noAction];
const isCensored = (action: TimecodeAction | null) => action !== null && action !== TimecodeAction.noAction;

// Colors of the journal scopes
const SCOPE_TEXT: Record<DebugScope, string> = {
    page: "mt:text-sky-500",
    player: "mt:text-green-500",
    censorship: "mt:text-yellow-500",
    obs: "mt:text-pink-500",
    chatbot: "mt:text-violet-500",
    twitch: "mt:text-purple-500",
    hotkey: "mt:text-indigo-500",
};

const LEVEL_TEXT: Record<DebugLevel, string> = {
    info: "mt:text-foreground",
    success: "mt:text-foreground",
    warn: "mt:text-yellow-500",
    error: "mt:text-red-500",
};

/* ---------------------------------- Imported log ---------------------------------- */

// Imported log
let imported: { snapshot: DebugSnapshot; fileName: string } | null = null;
const importListeners = new Set<() => void>();

const setImported = (value: typeof imported) => {
    imported = value;
    importListeners.forEach((listener) => listener());
};

const useImported = () => useSyncExternalStore(
    (listener) => {
        importListeners.add(listener);
        return () => importListeners.delete(listener);
    },
    () => imported,
);

/**
 * Returns the live or imported data shown in the console.
 */
const useView = () => {
    const liveState = useSyncExternalStore(debug.subscribe, debug.getState);
    const liveEntries = useSyncExternalStore(debug.subscribe, debug.getEntries);
    const current = useImported();
    if (current) {
        const { snapshot } = current;
        return {
            state: snapshot.state,
            entries: snapshot.entries,
            buffer: snapshot.settings?.timeBuffer ?? 0,
            chatbotEnabled: !!snapshot.settings?.chatbot?.enabled,
            actionOf: (tagId: number) => snapshot.tagActions[tagId] ?? null,
            seek: null,
        };
    }
    return {
        state: liveState,
        entries: liveEntries,
        buffer: settings.get("timeBuffer"),
        chatbotEnabled: settings.get("chatbotEnabled"),
        actionOf: getActionForTag,
        seek: debug.getSeek(),
    };
};

const clock = (at: number) => new Date(at).toLocaleTimeString("uk-UA", { hour12: false });


/**
 * Icon button of the header.
 */
const IconButton = ({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) => (
    <span role="button" tabIndex={0} title={title} onClick={onClick}
        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(); } }}
        className="mt:inline-flex mt:items-center mt:justify-center mt:size-9 mt:text-primary mt:cursor-pointer mt:duration-300 mt:hover:opacity-60">
        {children}
    </span>
);

const Muted = ({ children }: { children: ReactNode }) => <span className="mt:text-muted">{children}</span>;
/* ---------------------------------- HUD ---------------------------------- */

// Seconds before the segment start to seek to
const SEEK_LEAD_SECONDS = 5;

/**
 * Seekable timeline of the segments.
 */
const Timeline = ({ state, buffer }: { state: DebugState; buffer: number }) => {
    const barRef = useRef<HTMLDivElement>(null);
    const [hover, setHover] = useState<number | null>(null);
    const [isDragging, setDragging] = useState(false);
    const downX = useRef<number | null>(null);
    const { seek, actionOf } = useView();

    const total = Math.max(state.playerTime, ...state.segments.map((s) => s.end_time + buffer)) * 1.02 || 1;
    const percent = (seconds: number) => `${Math.min(100, Math.max(0, (seconds / total) * 100))}%`;

    /** Time under the pointer, in seconds. */
    const timeAt = (clientX: number): number => {
        const rect = barRef.current!.getBoundingClientRect();
        return Math.round(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * total);
    };

    /** Segment under the pointer. */
    const segmentAt = (seconds: number): TimecodeSegment | undefined => {
        const width = barRef.current?.getBoundingClientRect().width || 1;
        const tolerance = (3 / width) * total;
        return state.segments.find((s) => seconds >= s.start_time - tolerance && seconds <= s.end_time + tolerance);
    };

    /** Seek target for the given time. */
    const targetOf = (seconds: number): number => {
        const segment = !isDragging ? segmentAt(seconds) : undefined;
        return segment ? Math.max(0, segment.start_time - buffer - SEEK_LEAD_SECONDS) : seconds;
    };

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!seek) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        downX.current = e.clientX;
        setHover(timeAt(e.clientX));
    };

    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        setHover(timeAt(e.clientX));
        if (downX.current !== null && Math.abs(e.clientX - downX.current) > 4) setDragging(true);
    };

    const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!seek || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        e.currentTarget.releasePointerCapture(e.pointerId);
        const target = targetOf(timeAt(e.clientX));
        downX.current = null;
        setDragging(false);
        seek(target);
    };

    const hoveredSegment = hover !== null && !isDragging ? segmentAt(hover) : undefined;

    return (
        <div
            className={cn("mt:group mt:relative mt:h-3 mt:touch-none mt:select-none", seek && "mt:cursor-pointer")}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => !isDragging && setHover(null)}>
            <div ref={barRef} className="mt:absolute mt:inset-x-0 mt:top-0 mt:h-1.5 mt:bg-white/[0.06] mt:transition-[height] mt:duration-150 mt:group-hover:h-3">
                <div className="mt:absolute mt:inset-y-0 mt:left-0 mt:bg-white/10" style={{ width: percent(state.playerTime) }} />
                {state.segments.map((segment) => {
                    const action = actionOf(segment.tag_id);
                    return (
                        <div key={segment.id}
                            className={cn("mt:absolute mt:inset-y-0", hoveredSegment === segment && "mt:brightness-150")}
                            style={{
                                left: percent(segment.start_time),
                                width: `max(3px, ${((segment.end_time - segment.start_time) / total) * 100}%)`,
                                background: actionColor(action),
                            }} />
                    );
                })}
                <div className="mt:absolute mt:inset-y-0 mt:w-0.5 mt:bg-foreground" style={{ left: percent(state.playerTime) }} />
                {hover !== null && seek && (
                    <div className="mt:absolute mt:inset-y-0 mt:w-px mt:bg-foreground/60 mt:pointer-events-none" style={{ left: percent(hover) }} />
                )}
            </div>
            {hover !== null && seek && (
                <div className="mt:absolute mt:bottom-full mt:mb-1 mt:z-10 mt:pointer-events-none mt:whitespace-nowrap mt:rounded-md mt:border mt:border-solid mt:border-border mt:bg-secondary mt:px-1.5 mt:py-0.5 mt:shadow-lg"
                    style={hover / total < 0.5 ? { left: percent(hover) } : { right: `calc(100% - ${percent(hover)})` }}>
                    {secondsToTime(targetOf(hover))}
                </div>
            )}
        </div>
    );
};

/* ---------------------------------- Terminal ---------------------------------- */

const HEADER_CELL = "mt:sticky mt:top-0 mt:z-[1] mt:bg-[hsl(0,0%,6.3%)] mt:text-muted mt:whitespace-nowrap";

const TableHeader = ({ columns }: { columns: string[] }) => (
    <>{columns.map((label, index) => <span key={index} className={HEADER_CELL}>{label}</span>)}</>
);

const KeyValue = ({ name, children }: { name: string; children: ReactNode }) => (
    <>
        <span className="mt:text-muted mt:whitespace-nowrap">{name}</span>
        <span className="mt:min-w-0 mt:break-words mt:text-foreground">{children}</span>
    </>
);

const Heading = ({ children }: { children: ReactNode }) => (
    <div className="mt:flex mt:items-center mt:gap-2 mt:pt-3 mt:pb-1 mt:text-muted">
        <span>── {children}</span>
        <span className="mt:flex-1 mt:border-0 mt:border-t mt:border-dashed mt:border-white/15" />
    </div>
);

const Terminal = ({ state, buffer }: { state: DebugState; buffer: number }) => {
    const { entries, seek, actionOf, chatbotEnabled } = useView();

    /** Seeks to a few seconds before the segment. */
    const seekToSegment = (segment: TimecodeSegment, number: number) => {
        if (!seek) return;
        const target = Math.max(0, segment.start_time - buffer - SEEK_LEAD_SECONDS);
        seek(target, true);
        debug.info("player", "segmentSeek", { number, time: secondsToTime(target) });
    };
    const scrollRef = useRef<HTMLDivElement>(null);
    const isFirstRender = useRef(true);
    const hotkey = Object.entries(state.hotkey ?? {}).filter(([, on]) => on).map(([name]) => actionLabel(TimecodeAction[name as keyof typeof TimecodeAction]));

    // Auto-scroll to the newest entry
    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        if (isFirstRender.current || el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight;
        isFirstRender.current = false;
    }, [entries]);

    return (
        <div className="mt:px-3 mt:pb-3 mt:bg-black/30">
            <Heading>{t("state")}</Heading>
            <div className="mt:grid mt:grid-cols-[auto_minmax(0,1fr)] mt:gap-x-3">
            <KeyValue name={i18n.t("site")}>{state.site ?? <Muted>N/A</Muted>}</KeyValue>
            <KeyValue name={i18n.t("player")}>
                {state.playerFound === null ? <Muted>{t("searching")}</Muted> : state.playerFound ? t("found") : t("notFound")}
            </KeyValue>
            <KeyValue name={i18n.t("movie")}>
                {state.movie ? <>{state.movie.originalTitle || t("noOriginalTitle")}{state.movie.year ? ` (${state.movie.year})` : ""}</> : <Muted>N/A</Muted>}
            </KeyValue>
            <KeyValue name={i18n.t("time")}>
                {state.lastTimeEventAt === null ? <Muted>N/A</Muted> : secondsToTime(state.playerTime)}
            </KeyValue>
            <KeyValue name={i18n.t("censorship")}>{state.censorshipEnabled ? i18n.t("enabled") : <Muted>{i18n.t("disabled")}</Muted>}</KeyValue>
            <KeyValue name={i18n.t("timecodeAuthor")}>
                {state.timecode ? <>
                    {state.timecode.author}
                    {state.timecode.season != null && <> · {i18n.t("seasonEpisode", { season: state.timecode.season, episode: state.timecode.episode })}</>}
                </> : <Muted>N/A</Muted>}
            </KeyValue>
            {hotkey.length > 0 && <KeyValue name={t("manual")}>{hotkey.join(", ")}</KeyValue>}
            <KeyValue name="OBS">
                {state.obs.status === "connected" ? t("obsStatus.connected")
                    : state.obs.status === "error" ? <span className="mt:text-red-500">{t("obsStatus.error")}</span>
                        : <Muted>{t("obsStatus.off")}</Muted>}
            </KeyValue>
            <KeyValue name={i18n.t("chatbot")}>{chatbotEnabled ? i18n.t("enabled") : <Muted>{i18n.t("disabled")}</Muted>}</KeyValue>
            </div>

            {state.segments.length > 0 && <>
                <Heading>{i18n.t("timecodes")}</Heading>
                <div className="mt:max-h-[11em] mt:overflow-y-auto mt:-mr-3 mt:pr-3">
                    <div className="mt:grid mt:grid-cols-[auto_auto_auto_minmax(0,1fr)_auto_auto] mt:gap-x-3 mt:items-center mt:leading-[1.5em]">
                        <TableHeader columns={["#", i18n.t("start"), i18n.t("end"), i18n.t("contentTag"), i18n.t("action"), ""]} />
                        {sortedSegments(state.segments).map((segment, index) => {
                            const action = actionOf(segment.tag_id);
                            const uncensored = !isCensored(action);
                            const isPast = state.playerTime >= segment.end_time + buffer;
                            const isActive = !isPast && state.playerTime >= segment.start_time - buffer;
                            const cell = cn("mt:h-[1.5em] mt:whitespace-nowrap", isPast && "mt:opacity-40", isActive && "mt:font-bold");
                            return (
                                <Fragment key={segment.id}>
                                    <span className={cn(cell, "mt:text-muted")}>{index + 1}</span>
                                    <span className={cell}>{secondsToTime(segment.start_time)}</span>
                                    <span className={cell}>{secondsToTime(segment.end_time)}</span>
                                    <span className={cn(cell, "mt:truncate", tagStyle(segment.tag_id)?.text)}>{tagLabel(segment.tag_id)}</span>
                                    <span className={cell} style={{ color: uncensored ? undefined : actionColor(action) }}>
                                        {uncensored ? <Muted>{t("notCensored")}</Muted> : actionLabel(action)}
                                    </span>
                                    {seek ? (
                                        <span role="button" tabIndex={0} title={t("seek")}
                                            onClick={() => seekToSegment(segment, index + 1)}
                                            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); seekToSegment(segment, index + 1); } }}
                                            className={cn(cell, "mt:inline-flex mt:items-center mt:justify-center mt:w-[1.5em] mt:text-muted mt:cursor-pointer mt:hover:text-green-500")}>
                                            <svg viewBox="0 0 10 10" width="8" height="8" fill="currentColor" aria-hidden="true" style={{ display: "block" }}><path d="M1.5 0.8 9 5 1.5 9.2Z" /></svg>
                                        </span>
                                    ) : <span />}
                                </Fragment>
                            );
                        })}
                    </div>
                </div>
            </>}

            <Heading>{t("journal")}</Heading>
            <div ref={scrollRef} className="mt:h-[min(30vh,260px)] mt:overflow-y-auto mt:-mr-3 mt:pr-3">
            {entries.length === 0 ? <Muted>{t("empty")}</Muted> : (
                <div className="mt:grid mt:grid-cols-[auto_auto_auto_minmax(0,1fr)] mt:gap-x-3 mt:gap-y-px">
                    <TableHeader columns={[i18n.t("time"), i18n.t("player"), t("colScope"), i18n.t("event")]} />
                    {entries.map((entry) => (
                        <Fragment key={entry.id}>
                            <span className="mt:text-muted mt:whitespace-nowrap">{clock(entry.at)}</span>
                            <span className="mt:text-muted mt:whitespace-nowrap">{secondsToTime(entry.playerTime)}</span>
                            <span className={cn("mt:whitespace-nowrap", SCOPE_TEXT[entry.scope])}>{t(`scope.${entry.scope}`)}</span>
                            <span className={cn("mt:min-w-0 mt:break-words", LEVEL_TEXT[entry.level])}>{entry.message}</span>
                        </Fragment>
                    ))}
                </div>
            )}
            </div>
        </div>
    );
};

/* ---------------------------------- Panel ---------------------------------- */

/**
 * Makes the panel draggable by its header.
 */
const useDrag = (panelRef: React.RefObject<HTMLDivElement | null>) => {
    const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

    const onPointerDown = (e: React.PointerEvent) => {
        if ((e.target as HTMLElement).closest("[role=button], button") || !panelRef.current) return;
        const rect = panelRef.current.getBoundingClientRect();
        const dx = e.clientX - rect.left;
        const dy = e.clientY - rect.top;

        const move = (ev: PointerEvent) => setPos({
            x: Math.min(Math.max(0, ev.clientX - dx), window.innerWidth - rect.width),
            y: Math.min(Math.max(0, ev.clientY - dy), window.innerHeight - 44),
        });
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        e.preventDefault();
    };

    return { pos, onPointerDown };
};

const DebugConsole = () => {
    const { state, buffer } = useView();
    const current = useImported();
    const fileRef = useRef<HTMLInputElement>(null);
    const [importError, setImportError] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const { pos, onPointerDown } = useDrag(panelRef);
    const isHidden = useHidden();

    const importFile = async (file: File | undefined) => {
        if (!file) return;
        try {
            setImported({ snapshot: await readSnapshot(file), fileName: file.name });
            setImportError(false);
        } catch (error) {
            console.error("[MT] Could not import the debug log", error);
            setImportError(true);
        }
    };

    if (isHidden) return null;

    return (
        <div ref={panelRef}
            style={pos ? { left: pos.x, top: pos.y } : { left: 16, bottom: 16 }}
            className="mt:fixed mt:z-[2147483000] mt:w-[640px] mt:max-w-[calc(100vw-2rem)] mt:rounded-xl mt:border mt:border-solid mt:border-border mt:bg-background mt:text-foreground mt:font-inter mt:tabular-nums mt:text-[12px] mt:leading-relaxed mt:shadow-[0_16px_48px_rgba(0,0,0,0.6)] mt:**:box-border mt-scrollbar mt:overflow-hidden">
            <div onPointerDown={onPointerDown} className="mt:flex mt:items-center mt:gap-2.5 mt:pl-3 mt:pr-1 mt:h-10 mt:cursor-grab mt:active:cursor-grabbing mt:select-none">
                <span className="mt:min-w-0 mt:flex-1 mt:truncate mt:text-[13px]"><span className="mt:font-bold">{i18n.t("debug")}</span>{current && <Muted> {current.fileName}</Muted>}</span>
                <div className="mt:flex mt:items-center mt:font-inter">
                    {!current && (
                        <IconButton title={i18n.t("export")} onClick={exportSnapshot}>
                            <Download size={18} />
                        </IconButton>
                    )}
                    <IconButton title={i18n.t("import")} onClick={() => fileRef.current?.click()}>
                        <Upload size={18} />
                    </IconButton>
                    <input ref={fileRef} type="file" accept=".json,application/json" className="mt:hidden"
                        onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
                    <IconButton title={i18n.t("close")} onClick={hideDebugConsole}>
                        <X size={20} />
                    </IconButton>
                </div>
            </div>
            {importError && (
                <div className="mt:flex mt:items-center mt:gap-2 mt:px-3 mt:py-1.5 mt:bg-red-500/15 mt:text-red-500">
                    <span className="mt:flex-1">{t("importFailed")}</span>
                    <span role="button" tabIndex={0} className="mt:cursor-pointer mt:hover:opacity-60" onClick={() => setImportError(false)}><X size={14} /></span>
                </div>
            )}
            {!current && state.segments.length > 0 && <Timeline state={state} buffer={buffer} />}
            <Terminal state={state} buffer={buffer} />
        </div>
    );
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let hidden = false;
const openListeners = new Set<() => void>();

const notifyOpen = () => openListeners.forEach((listener) => listener());

const subscribeOpen = (listener: () => void) => {
    openListeners.add(listener);
    return () => openListeners.delete(listener);
};

const setHidden = (value: boolean) => {
    hidden = value;
    notifyOpen();
};

const useHidden = () => useSyncExternalStore(subscribeOpen, () => hidden);

const mount = () => {
    hidden = false;
    if (root) return notifyOpen();
    container = document.createElement("div");
    container.setAttribute("data-mt-debug-console", "");
    document.body.appendChild(container);
    root = createRoot(container);
    root.render(<DebugConsole />);
    notifyOpen();
};

const unmount = () => {
    if (!root) return;
    root.unmount();
    container?.remove();
    root = null;
    container = null;
    notifyOpen();
};

/**
 * Opens the debug window.
 */
export const openDebugConsole = () => {
    if (settings.get("debugMode")) mount();
};

/**
 * Closes the debug window and resets the imported log.
 */
export const hideDebugConsole = () => {
    setImported(null);
    setHidden(true);
};

/**
 * Toggles the debug window.
 */
export const toggleDebugConsole = () => (root && !hidden ? hideDebugConsole() : openDebugConsole());

/**
 * Returns whether the debug mode is enabled.
 */
export const useDebugMode = () => useSyncExternalStore(
    (listener) => settings.onChange("debugMode", listener),
    () => settings.get("debugMode"),
);

/**
 * Closes the debug window when the debug mode is disabled.
 */
export const initDebugConsole = () => {
    settings.onChange("debugMode", (_, enabled) => {
        if (!enabled) unmount();
    });
};
