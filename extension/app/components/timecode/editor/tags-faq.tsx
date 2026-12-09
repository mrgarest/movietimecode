import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/app/components/ui/accordion";
import i18n from "@/lib/i18n";

// Content tags with the description key "<tag>Description"
const TAGS = [
    "nudity",
    "sexualContentWithoutNudity",
    "eroticSounds",
    "violence",
    "sensitiveExpressions",
    "useDrugsAlcoholTobacco",
    "prohibitedSymbols",
];

/**
 * FAQ about the content tags under the editor.
 */
export default function TagsFaq() {
    return (
        <div className="space-y-2 border-t mt-12 pt-6">
            <h4 className="text-2xl font-bold">FAQ</h4>
            <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-1">
                    <AccordionTrigger>{i18n.t("contentTags")}</AccordionTrigger>
                    <AccordionContent className="space-y-3 text-balance">
                        {TAGS.map((tag) => (
                            <div key={tag}>
                                <p><b>{i18n.t(tag)}</b></p>
                                <p className="text-muted-foreground font-medium">{i18n.t(tag + "Description")}</p>
                            </div>
                        ))}
                    </AccordionContent>
                </AccordionItem>
            </Accordion>
        </div>
    );
}
