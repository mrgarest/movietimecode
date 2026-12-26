<?php

namespace App\Http\Controllers\Api;

use App\Helpers\Language;
use App\Enums\SanctionReason;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Movie\MovieCardResource;
use App\Http\Resources\Movie\MovieSanctionResource;
use App\Http\Resources\SuccessResource;
use App\Models\MovieSanction;
use App\Services\MovieSanctionService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Enum;

class MovieSanctionController extends Controller
{
    public function __construct(
        protected MovieSanctionService $sanctionService
    ) {}

    public function report(Request $request)
    {
        $validated = $request->validate([
            'movie_id' => 'required_without:tmdb_id|nullable|integer|exists:movies,id',
            // For old versions of the extension, new clients import the movie and send movie_id
            'tmdb_id' => 'required_without:movie_id|nullable|integer',

            'device_token' => 'required|string|max:64',
            'username' => 'required|string|min:2|max:60',

            'reason' => ['nullable', new Enum(SanctionReason::class)],

            'comment' => 'nullable|string|min:2|max:256',
            'image' => 'nullable|file|max:5120',
            'occurred_at' => 'nullable|date',
        ]);

        // The route is public, but if a valid token is sent, the report is linked to the user
        $user = auth('api')->user();
        if ($user?->deactivated_at !== null) $user = null;

        $this->sanctionService->report(
            movieId: !empty($validated['movie_id']) ? (int) $validated['movie_id'] : null,
            tmdbId: !empty($validated['tmdb_id']) ? (int) $validated['tmdb_id'] : null,
            deviceToken: $validated['device_token'],
            user: $user,
            username: $validated['username'],
            reason: !empty($validated['reason']) ? SanctionReason::tryFrom((int) $validated['reason']) : null,
            comment: $validated['comment'] ?? null,
            file: $request->file('image'),
            occurredAt: !empty($validated['occurred_at']) ? Carbon::createFromFormat('Y-m-d', $validated['occurred_at'])->startOfDay() : null
        );

        return new SuccessResource(null);
    }

    public function approve(Request $request, $id)
    {
        $sanction = MovieSanction::find($id);
        if (!$sanction) throw ApiException::notFound();

        $this->sanctionService->approve(
            user: $request->user(),
            sanction: $sanction
        );

        return new SuccessResource(null);
    }

    public function delete($id)
    {
        MovieSanction::find($id)->delete();

        return new SuccessResource(null);
    }

    public function list(Request $request)
    {
        $validated = $request->validate([
            'page' => 'nullable|numeric',
            'filter' => 'nullable|string',
        ]);

        return new SuccessResource([
            'sanctions' => MovieSanctionResource::collection($this->sanctionService->getLatestPaginated(
                page: $validated['page'] ?? 1,
                langCode: Language::default(),
                filter: $validated['filter'] ?? 'unapproved'
            )),
        ]);
    }

    public function studios(Request $request)
    {
        $validated = $request->validate(['page' => 'nullable|numeric']);

        $studios = $this->sanctionService->getStudiosPaginated($validated['page'] ?? 1);

        return new SuccessResource([
            'current_page' => $studios->currentPage(),
            'last_page' => $studios->lastPage(),
            'studios' => $studios->items(),
        ]);
    }

    public function studioMovies(Request $request, int $id)
    {
        return new SuccessResource([
            'movies' => $this->sanctionService->getStudioMovies($id)->map(fn($item) => [
                ...(new MovieCardResource($item['movie']))->toArray($request),
                'sanctions_count' => $item['sanctions_count'],
            ]),
        ]);
    }
}
