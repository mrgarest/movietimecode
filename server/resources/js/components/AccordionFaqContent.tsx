import { cn } from "@/lib/utils"
import { AccordionContent } from "./ui/accordion"
import { FaqItem } from "@/types/faq"
import ModalImage from "react-modal-image"

/**
 * Renders the text, the parts in `backticks` are highlighted and selected with one click.
 * @param text
 */
const renderText = (text: string) => text.split("`").map((part, i) => i % 2 === 1
    ? <code key={i} className="px-1.5 py-0.5 rounded bg-accent text-accent-foreground font-mono text-[0.9em] break-all select-all">{part}</code>
    : part);

export default function AccordionFaqContent({ item }: { item: FaqItem }) {
    return (
        <AccordionContent className={cn("sm:text-base", item.content.length > 0 && "space-y-4")}>{item.content.map((content, i) => {
            if (content.type === "text") {
                return <p key={`${item.value}-${i}`}>{renderText(content.value)}</p>
            }

            if (content.type === "image") {
                return (
                    <div
                        key={`${item.value}-${i}`}
                        className={cn(content.alt && "relative")}>
                        <ModalImage
                            small={content.src}
                            large={content.src}
                            alt={content.alt}
                            hideDownload={true}
                            hideZoom={true}
                            className="rounded-lg border select-none"
                        />
                        {content.alt && <div className="absolute top-0 left-0 z-10 px-2 py-1 backdrop-blur-xl bg-black/50 rounded-tl-lg rounded-br-lg text-xs font-medium select-none pointer-events-none">{content.alt}</div>}
                    </div>
                )
            }

            return null
        })}</AccordionContent>
    )
}