import { FieldArrayWithId, useFormContext } from "react-hook-form";
import { CirclePlus, Trash2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/app/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import { Textarea } from "@/app/components/ui/textarea";
import { TimecodeTag } from "@/enums/timecode";
import { cn } from "@/lib/utils";
import i18n from "@/lib/i18n";
import { FormValues } from "./form";
import TimeField from "./time-field";

// Content tags in the order of the list
const TAGS: { id: TimecodeTag; label: string }[] = [
    { id: TimecodeTag.NUDITY, label: "nudity" },
    { id: TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY, label: "sexualContentWithoutNudity" },
    { id: TimecodeTag.EROTIC_SOUNDS, label: "eroticSounds" },
    { id: TimecodeTag.VIOLENCE, label: "violence" },
    { id: TimecodeTag.SENSITIVE_EXPRESSIONS, label: "sensitiveExpressions" },
    { id: TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO, label: "useDrugsAlcoholTobacco" },
    { id: TimecodeTag.PROHIBITED_SYMBOLS, label: "prohibitedSymbols" },
];

interface RootProps {
    fields: FieldArrayWithId<FormValues, "segments", "id">[];
    onAppend: () => void;
    onRemove: (index: number) => void;
    onTagChange: (index: number, tagId: string) => void;
}

/**
 * Timecode segments of the form: time, content tag and description.
 */
export default function SegmentList({ fields, onAppend, onRemove, onTagChange }: RootProps) {
    const { control, formState: { errors } } = useFormContext<FormValues>();

    return (
        <>
            {fields.map((item, index) => (
                <div key={item.id} className="space-y-6">
                    <div className="space-y-3">
                        <FormLabel htmlFor={`segments.${index}`}>{i18n.t("timecodeIndex", { index: index + 1 })}</FormLabel>
                        <div className="space-y-2">
                            <div className={cn('grid grid-rows-2 sm:grid-rows-1 items-start gap-2', fields.length > 1 ? 'grid-cols-[1fr_auto] sm:grid-cols-[auto_1fr_auto]' : ' grid-cols-1 sm:grid-cols-[auto_1fr]')}>
                                <div className="flex items-center gap-2 mr-2 order-1">
                                    <TimeField name={`segments.${index}.start_time`} />
                                    <span className="select-none">—</span>
                                    <TimeField name={`segments.${index}.end_time`} />
                                </div>

                                <FormField
                                    control={control}
                                    name={`segments.${index}.tag_id`}
                                    render={({ field }) => (
                                        <Select
                                            onValueChange={(value) => {
                                                field.onChange(value);
                                                onTagChange(index, value);
                                            }}
                                            defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="w-full order-3 sm:order-2 max-sm:col-span-2">
                                                    <SelectValue placeholder={i18n.t("selectContentTag")} />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {TAGS.map((tag) => (
                                                    <SelectItem key={tag.id} value={String(tag.id)}>{i18n.t(tag.label)}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                />

                                {fields.length > 1 && <div className="order-2 sm:order-3"><Trash2
                                    size={36}
                                    strokeWidth={1.5}
                                    onClick={() => onRemove(index)}
                                    className="p-2 hover:bg-red-500/15 rounded-lg duration-300 cursor-pointer text-red-500" /></div>}
                            </div>
                            {errors.segments?.[index]?.start_time && <FormMessage>{errors.segments[index].start_time.message}</FormMessage>}
                            {errors.segments?.[index]?.tag_id && <FormMessage>{errors.segments[index].tag_id.message}</FormMessage>}
                        </div>

                        <FormField
                            control={control}
                            name={`segments.${index}.description`}
                            render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                        <Textarea
                                            placeholder={i18n.t("descriptionOptional")}
                                            className="resize-none"
                                            maxLength={255}
                                            {...field}
                                            onChange={(e) => field.onChange(e.target.value.replace(/[\n\rЫыЪъЁёЭэ]/g, ''))}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                    {fields.length - 1 > index && <hr />}
                </div>
            ))}
            <div className="text-center">
                <Button size="sm" type="button" variant="outline" onClick={onAppend}>
                    <CirclePlus strokeWidth={2} />{i18n.t("addTimecode")}
                </Button>
            </div>
        </>
    );
}
