import BackgroundGradient from "@/components/BackgroundGradient";
import { MetaTag } from "@/components/MetaTag";

/**
 * Message for the visitors from the blocked countries.
 */
export default function BlockedPage() {
    return (
        <>
            <MetaTag
                title="Terrorists and their accomplices are not welcome here"
                description="Movie Timecode is not available in your country"
                noIndex
            />
            <main lang="en" className="mx-auto flex min-h-svh w-full max-w-6xl flex-col justify-between gap-14 px-5 py-8 sm:px-10 sm:py-12">
                <p className="flex items-center gap-3 font-semibold">
                    <span className="flex h-4 w-6 flex-col overflow-hidden rounded-xs" aria-hidden="true">
                        <span className="flex-1 bg-[#0057b7]" />
                        <span className="flex-1 bg-[#ffd700]" />
                    </span>
                    <span lang="uk">Слава Україні!</span>
                </p>

                <div className="flex flex-col gap-8 sm:gap-10">
                    <h1 className="text-3xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
                        Terrorists and their accomplices are not welcome here
                    </h1>
                    <div className="grid gap-6 text-lg leading-relaxed md:grid-cols-2 md:gap-12">
                        <p className="text-foreground/80">
                            This is a Ukrainian project. russia kills Ukrainians every day, destroys our cities and steals
                            our children, and your country is either guilty or complicit. There is no access for you here,
                            and there never will be.
                        </p>
                        <p className="font-semibold">
                            Movies can wait. First, stop this war and answer for your crimes.
                        </p>
                    </div>
                </div>

                
                <div className="grid grid-cols-[62fr_38fr] gap-x-1 gap-y-3 text-sm">
                    <div className="h-2 rounded-l-full bg-destructive/40" aria-hidden="true" />
                    <div className="relative h-2 bg-destructive" aria-hidden="true">
                        <span className="absolute top-1/2 right-0 size-5 -translate-y-1/2 rounded-full bg-foreground" />
                    </div>
                    <p className="flex flex-col">
                        <time dateTime="2014-02-20" className="font-semibold tabular-nums">20.02.2014</time>
                        <span className="text-muted-foreground">The war begins</span>
                    </p>
                    <p className="flex flex-col">
                        <time dateTime="2022-02-24" className="font-semibold tabular-nums">24.02.2022</time>
                        <span className="text-muted-foreground">Full-scale invasion, still ongoing</span>
                    </p>
                </div>
            </main>
            <BackgroundGradient />
        </>
    );
}
