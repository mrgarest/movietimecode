import { PostCommand, PostMessageSource } from "@/enums/post-command";
import { goToTab } from "@/utils/navigation";

// Commands that the website can send to the extension
type ServerCommand =
  | { command: PostCommand.EDIT_TIMECODE; payload?: { id?: number; select_episode?: string } }
  | {
      command: PostCommand.ADD_TIMECODE;
      payload?: { movie_id?: number; title?: string; year?: number };
    };

type ServerMessage = ServerCommand & { source: PostMessageSource.SERVER };

// Marks the page with the extension version so the website can synchronously detect the installed extension.
if (document.documentElement instanceof HTMLElement) {
  document.documentElement.dataset.movietimecodeExtension =
    chrome.runtime.getManifest().version;
}

/**
 * Opens the editor of an existing timecode.
 * @param id timecode id
 * @param selectEpisode "author": a TV series opens with the choice among the episodes of the timecode author
 */
const openTimecodeEditor = (id: unknown, selectEpisode?: unknown) => {
  const timecodeId = Number(id);
  if (!timecodeId) return;

  const params = new URLSearchParams({ id: String(timecodeId) });
  if (selectEpisode === "author") params.set("select_episode", "author");

  goToTab({ to: `/timecode?${params.toString()}` });
};

/**
 * Opens the editor for adding a new timecode to the movie.
 * @param payload movie data
 */
const openNewTimecodeEditor = (
  payload: Extract<ServerCommand, { command: PostCommand.ADD_TIMECODE }>["payload"],
) => {
  const movieId = Number(payload?.movie_id);
  const title = typeof payload?.title === "string" ? payload.title.trim() : "";
  if (!movieId || !title) return;

  const params = new URLSearchParams();
  params.set("q", title);
  params.set("movie_id", String(movieId));

  const year = Number(payload?.year);
  if (year) {
    params.set("y", String(year));
  }

  goToTab({ to: `/timecode?${params.toString()}` });
};

window.addEventListener("message", (event: MessageEvent) => {
  // Only messages from the page itself (not from iframes)
  if (event.source !== window) return;

  const data = event.data as ServerMessage | undefined;
  if (data?.source !== PostMessageSource.SERVER) return;

  // Command routing
  switch (data.command) {
    case PostCommand.EDIT_TIMECODE:
      openTimecodeEditor(data.payload?.id, data.payload?.select_episode);
      break;
    case PostCommand.ADD_TIMECODE:
      openNewTimecodeEditor(data.payload);
      break;
  }
});
