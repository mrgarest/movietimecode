<?php

namespace App\Http\Controllers\Api;

use App\DTO\Timecode\Editor\TimecodeEditData;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\TimecodeEditRequest;
use App\Http\Resources\SuccessResource;
use App\Http\Resources\Timecode\TimecodeAuthorResource;
use App\Http\Resources\Timecode\TimecodeEditorResource;
use App\Http\Resources\Timecode\TimecodeResource;
use App\Http\Resources\Timecode\UserTimecodeResource;
use App\Helpers\Language;
use App\Models\MovieTimecode;
use App\Services\MovieService;
use App\Services\TimecodeService;
use Illuminate\Http\Request;

class TimecodeController extends Controller
{
    public function __construct(
        protected TimecodeService $timecodeService
    ) {}

    /**
     * Get a collection of timecode authors with timecode information.
     */
    public function authors(Request $request, int $movieId)
    {
        // Episode of a TV series: without it, the authors of all episodes are returned
        $validated = $request->validate([
            'season' => 'nullable|integer|min:1',
            'episode' => 'nullable|integer|min:1',
        ]);

        return new SuccessResource([
            'authors' => TimecodeAuthorResource::collection($this->timecodeService->getAuthors(
                movieId: $movieId,
                season: isset($validated['season']) ? (int) $validated['season'] : null,
                episode: isset($validated['episode']) ? (int) $validated['episode'] : null,
            ))
        ]);
    }

    /**
     * Episodes of a TV series for which there are timecodes.
     */
    public function episodes(int $movieId)
    {
        return new SuccessResource([
            'episodes' => $this->timecodeService->getEpisodes($movieId)
        ]);
    }

    /**
     * Timecodes of the current user for the movie: for a TV series, one per episode.
     * The editor uses them to load the timecodes of the selected episode.
     */
    public function userMovieTimecodes(Request $request, int $movieId)
    {
        return new SuccessResource([
            'timecodes' => MovieTimecode::movieId($movieId)
                ->userId($request->user()->id)
                ->orderBy('season')
                ->orderBy('episode')
                ->get(['id', 'season', 'episode'])
                ->map(fn(MovieTimecode $t) => ['id' => $t->id, 'season' => $t->season, 'episode' => $t->episode])
                ->all(),
        ]);
    }

    /**
     * Get the timecodes added by the current user, newest first.
     */
    public function userTimecodes(Request $request)
    {
        $validated = $request->validate([
            'page' => 'nullable|integer|min:1',
        ]);

        return new SuccessResource([
            'timecodes' => UserTimecodeResource::collection($this->timecodeService->getLatestPaginated(
                page: $validated['page'] ?? 1,
                langCode: Language::default(),
                user: $request->user(),
            )),
        ]);
    }

    /**
     * Get timecodes for a movie from a specific author.
     */
    public function timecodes(int $timecodeId)
    {
        $data = $this->timecodeService->getTimecodes($timecodeId);
        if (!$data) throw ApiException::notFound();

        return new TimecodeResource($data);
    }

    /**
     * Adds new timecodes to the database.
     *
     * @param TimecodeEditRequest $request
     * @param int $movieId
     * @param MovieService $movieService
     */
    public function new(TimecodeEditRequest $request, int $movieId, MovieService $movieService)
    {
        $movie = $movieService->getById($movieId);
        if (!$movie) throw ApiException::notFound();

        $this->timecodeService->new(
            data: TimecodeEditData::fromRequest($request->validated()),
            movie: $movie,
            user: $request->user(),
        );

        return new SuccessResource(null);
    }

    /**
     * Adds new timecodes to the database (the movie is specified by TMDB ID).
     * @deprecated used by old versions of the extension (API v2)
     *
     * @param TimecodeEditRequest $request
     * @param int $tmdbId
     * @param MovieService $movieService
     */
    public function newByTmdb(TimecodeEditRequest $request, int $tmdbId, MovieService $movieService)
    {
        $movie = $movieService->getOrImport($tmdbId);
        if (!$movie) throw ApiException::notFound();

        $this->timecodeService->new(
            data: TimecodeEditData::fromRequest($request->validated()),
            movie: $movie,
            user: $request->user(),
        );

        return new SuccessResource(null);
    }

    /**
     * Editing existing timecodes for a movie.
     *
     * @param TimecodeEditRequest $request
     * @param int $timecodeId
     */
    public function edit(TimecodeEditRequest $request, int $timecodeId)
    {
        $this->timecodeService->edit(
            data: TimecodeEditData::fromRequest($request->validated()),
            timecodeId: $timecodeId,
            user: $request->user()
        );

        return new SuccessResource(null);
    }

    /**
     * Get information for the timecode editor.
     */
    public function editor(Request $request, int $timecodeId)
    {
        $data = $this->timecodeService->editor(
            user: $request->user(),
            timecodeId: $timecodeId
        );
        if (!$data) throw ApiException::notFound();

        return new TimecodeEditorResource($data);
    }

    /**
     * Timecodes of the author of the timecode for the same TV series (episodes in the editor).
     */
    public function editorEpisodes(Request $request, int $timecodeId)
    {
        $episodes = $this->timecodeService->authorEpisodes($request->user(), $timecodeId);
        if ($episodes === null) throw ApiException::notFound();

        return new SuccessResource([
            'timecodes' => $episodes->all(),
        ]);
    }

    /**
     * Deleting timecodes.
     */
    public function delete(Request $request, int $timecodeId)
    {
        $validated = $request->validate([
            'force' => 'nullable|boolean'
        ]);

        $this->timecodeService->delete(
            user: $request->user(),
            timecodeId: $timecodeId,
            force: $validated['force'] ?? false
        );

        return new SuccessResource(null);
    }
}
