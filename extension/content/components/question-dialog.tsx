import { playAlertSound } from "@/utils/alert";
import { Button } from "./ui/button";
import { removeDialog, renderDialog } from "@/utils/dialog";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

interface RootProps {
    id?: string;
    sound?: boolean;
    title: string;
    description?: string;
    buttons: QuestionDialogButton[],
    onDismiss?: () => void
};

interface QuestionDialogButton {
    text: string;
    style?: "primary" | "outline";
    dismiss?: boolean;
    /**
     * A promise keeps the dialog open with the button loading until it ends;
     * if it ends with false, the dialog stays open and shows errorText.
     */
    onClick?: () => void | Promise<boolean | void>;
    // Text of the button while its action runs
    loadingText?: string;
    // Shown in the dialog if the action ends with false
    errorText?: string;
};

/**
 * Renders a dialog with title, description and buttons.
 * @param title - dialog title
 * @param description - dialog description
 * @param buttons - dialog buttons
 */
const QuestionDialog = ({ title, description = undefined, buttons, sound = false }: RootProps) => {
    // The button whose action runs
    const [loadingIndex, setLoadingIndex] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        sound && playAlertSound();
    }, [])

    const handleClick = async ({ onClick, dismiss = true, errorText }: QuestionDialogButton, index: number) => {
        const result = onClick?.();
        if (result instanceof Promise) {
            setError(null);
            setLoadingIndex(index);
            const success = await result.catch(() => false);
            setLoadingIndex(null);
            if (success === false) {
                setError(errorText ?? null);
                return;
            }
        }
        if (dismiss) dismissQuestionDialog();
    };

    return (
        <div className="mt:m-4 mt:w-full mt:max-w-md mt:max-h-[calc(100vh-2rem)] mt:rounded-2xl mt:bg-background mt:border mt:border-border mt:overflow-hidden mt:p-6 mt:flex mt:gap-4 mt:flex-col">
            <div className="mt:text-xl mt:text-foreground mt:font-bold">{title}</div>
            {description && <div className="mt:text-sm mt:text-muted font-normal mt:leading-normal">{description}</div>}
            {error && <div className="mt:text-sm mt:text-destructive font-normal mt:leading-normal">{error}</div>}
            <div className="mt:flex mt:justify-end mt:gap-2">{buttons.map((button: QuestionDialogButton, index) => {
                const { style = "primary", text, dismiss = true, onClick = undefined, loadingText } = button;
                const isLoading = loadingIndex === index;
                return <Button
                    key={index}
                    variant={style === "outline" ? "outline" : "default"}
                    disabled={loadingIndex !== null}
                    onClick={onClick || dismiss ? () => handleClick(button, index) : undefined}>
                    {isLoading && <Loader2 className="mt:size-4 mt:animate-spin" />}
                    <span>{isLoading && loadingText ? loadingText : text}</span>
                </Button>;
            })}
            </div>
        </div>
    )
};

/**
 * Renders the QuestionDialog in a dialog container.
 * @param props - dialog props
 */
let container: HTMLDivElement;
let id: string | undefined;
export const renderQuestionDialog = (props: RootProps) => {
    if (props.id !== undefined && id === props.id) return;
    id = props.id;
    renderDialog("question", <QuestionDialog {...props} />, (e) => container = e);
}

/**
 * Dismisses the QuestionDialog.
 */
export const dismissQuestionDialog = () => {
    if (!container) return;
    removeDialog(container);
    id = undefined;
};