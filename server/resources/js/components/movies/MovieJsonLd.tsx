import { Head } from "@inertiajs/react";
import { moviePath } from "@/utils/movie";
import { MovieDetailResponse } from "@/types/movie";

/**
 * Renders schema.org Movie structured data (JSON-LD) for the movie page.
 */
export function MovieJsonLd({ movie }: { movie: MovieDetailResponse }) {
    const data: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': movie.type === 'tv' ? 'TVSeries' : 'Movie',
        name: movie.title ?? movie.original_title,
        url: `https://movietimecode.garest.net${moviePath(movie)}`,
    };

    if (movie.title && movie.title !== movie.original_title) data.alternateName = movie.original_title;
    if (movie.overview) data.description = movie.overview;
    if (movie.poster_url) data.image = movie.poster_url;
    if (movie.release?.release_date) data.datePublished = movie.release.release_date.slice(0, 10);
    if (movie.genres?.length) data.genre = movie.genres.map(genre => genre.name);
    if (movie.productions?.length) {
        data.productionCompany = movie.productions.map(company => ({ '@type': 'Organization', name: company.name }));
    }

    // Escape "<" so the JSON can never close the <script> tag
    const json = JSON.stringify(data).replace(/</g, '\\u003c');

    return (
        <Head>
            <script type="application/ld+json" head-key="movie-jsonld" dangerouslySetInnerHTML={{ __html: json }} />
        </Head>
    );
}
