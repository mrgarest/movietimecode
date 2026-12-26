import { cn } from "@/lib/utils";

interface SegmentsProps<T extends string> {
    value: T;
    options: { value: T; label: string }[];
    onChange: (value: T) => void;
}

/**
 * Switch between several views.
 */
export function Segments<T extends string>({ value, options, onChange }: SegmentsProps<T>) {
    return (
        <div className="flex border border-border rounded-lg p-0.5">
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                    className={cn(
                        "px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer duration-300",
                        option.value === value ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}>
                    {option.label}
                </button>
            ))}
        </div>
    );
}
