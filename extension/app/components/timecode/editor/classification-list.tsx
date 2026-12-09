import { useFormContext } from "react-hook-form";
import { Checkbox } from "@/app/components/ui/checkbox";
import { FormControl, FormDescription, FormField, FormItem, FormLabel } from "@/app/components/ui/form";
import i18n from "@/lib/i18n";
import { TWITCH_CLASSIFICATIONS } from "./classification";
import { FormValues } from "./form";

/**
 * Twitch content classification labels of the timecode.
 * @param requiredIds Labels required by the content tags: always checked and cannot be turned off.
 */
export default function ClassificationList({ requiredIds }: { requiredIds: number[] }) {
    const { control } = useFormContext<FormValues>();

    return (
        <div className="space-y-5">
            <div className="space-y-1">
                <FormLabel htmlFor="content_classifications">{i18n.t('twitchContentClassification')}</FormLabel>
                <FormDescription>{i18n.t('twitchContentClassificationDescription')}</FormDescription>
            </div>
            <div className="space-y-3">
                {TWITCH_CLASSIFICATIONS.map((item) => (
                    <FormField
                        key={item.id}
                        control={control}
                        name="content_classifications"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-start gap-3 space-y-0">
                                <FormControl>
                                    <Checkbox
                                        disabled={requiredIds.includes(item.id)}
                                        checked={field.value?.includes(item.id)}
                                        onCheckedChange={(checked) => field.onChange(checked
                                            ? [...field.value, item.id]
                                            : field.value?.filter((value) => value !== item.id))}
                                    />
                                </FormControl>
                                <FormLabel className="font-normal cursor-pointer">{i18n.t('twitchContentClassificationOptions.' + item.label)}</FormLabel>
                            </FormItem>
                        )}
                    />
                ))}
            </div>
        </div>
    );
}
