import { useFormContext } from "react-hook-form";
import { FormControl, FormField, FormItem } from "@/app/components/ui/form";
import { FormValues, TimeFieldName } from "./form";

const PARTS = ["hours", "minutes", "seconds"] as const;

/**
 * Formats a time value with a leading zero.
 */
const formatValue = (value: string) => {
    if (!value || value == "0") return "00";
    return value.length === 1 && !value.startsWith("0") ? "0" + value : value;
};

/**
 * Time input of the form: hours, minutes and seconds.
 */
export default function TimeField({ name }: { name: TimeFieldName }) {
    const { control } = useFormContext<FormValues>();

    return (
        <div className="flex rounded-md px-1 border border-input bg-background text-base ring-offset-background md:text-sm">
            {PARTS.map((part, index) => (
                <div key={part} className="flex items-center">
                    <FormField
                        control={control}
                        name={`${name}.${part}`}
                        render={({ field }) => (
                            <FormItem className="space-y-0">
                                <FormControl>
                                    <input
                                        type="text"
                                        {...field}
                                        maxLength={2}
                                        className="h-10 w-6 py-2 text-center bg-transparent outline-none"
                                        onBlur={() => field.onChange(formatValue(field.value))}
                                        onChange={(e) => {
                                            const value = e.target.value.replace(/\D/g, "");
                                            const limit = part === "hours" ? 23 : 59;
                                            field.onChange(value && parseInt(value) > limit ? String(limit) : value);
                                        }}
                                        value={field.value} />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    {index < PARTS.length - 1 && <span className="select-none">:</span>}
                </div>
            ))}
        </div>
    );
}
