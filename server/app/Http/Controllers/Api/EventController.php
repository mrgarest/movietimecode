<?php

namespace App\Http\Controllers\Api;

use App\Helpers\Language;
use App\Enums\EventPlatform;
use App\Enums\EventType;
use App\Http\Controllers\Controller;
use App\Http\Resources\EventLogResource;
use App\Http\Resources\SuccessResource;
use App\Services\EventService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Enum;

class EventController extends Controller
{
    public function __construct(
        protected EventService $eventService
    ) {}

    public function store(Request $request)
    {
        $validated = $request->validate([
            'device_token' => 'required|string',
            'type' => ['required', new Enum(EventType::class)],
            'platform' => ['nullable', new Enum(EventPlatform::class)],
            // INSTALLED and other events without a subject have no value; TIMECODE_USED needs the timecode ID
            'value' => ['nullable', 'string', 'numeric', 'required_if:type,' . EventType::TIMECODE_USED->value],
        ]);

        $this->eventService->store(
            deviceToken: $validated['device_token'],
            type: EventType::from($validated['type']),
            platform: isset($validated['platform']) ? EventPlatform::from($validated['platform']) : EventPlatform::EXTENSION,
            value: $validated['value'] ?? null,
        );

        return new SuccessResource(null);
    }


    public function eventLog(Request $request)
    {
        $validated = $request->validate(['page' => 'nullable|numeric']);

        $events = $this->eventService->getLatestPaginated(
            page: $validated['page'] ?? 1,
            langCode: Language::default()
        );

        return new SuccessResource([
            'current_page' => $events->currentPage(),
            'last_page' => $events->lastPage(),
            'events' => EventLogResource::collection($events),
        ]);
    }
}
