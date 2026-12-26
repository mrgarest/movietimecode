import { useEffect, useState } from "react";
import SettingsCard from "@/app/components/settings-card";
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/app/components/ui/alert-dialog";
import { Button } from "@/app/components/ui/button";
import { Spinner } from "@/app/components/ui/spinner";
import { Switch } from "@/app/components/ui/switch";
import { userApi } from "@/api/user";
import { TwitchPermission } from "@/enums/twitch";
import i18n from "@/lib/i18n";
import { account } from "@/utils/account";
import { settings } from "@/utils/settings";
import { twitch } from "@/utils/twitch";

interface PermissionCardProps {
    permission: TwitchPermission;
    title: string;
    description: string;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
}

/** What the dialog asks for, with its texts. */
const DIALOGS = {
    login: {
        title: "authorizationRequired",
        description: "featureAuthorizationRequiredDescription",
        button: "logInTwitch",
        error: "loginFailed",
    },
    permission: {
        title: "twitchPermissionRequired",
        description: "twitchPermissionRequiredDescription",
        button: "grantTwitchPermission",
        error: "twitchPermissionFailed",
    },
} as const;

/**
 * A card that shows a Twitch permission and allows the user to grant it.
 */
export default function PermissionCard({ permission, title, description, checked, onCheckedChange }: PermissionCardProps) {
    const [isGranted, setGranted] = useState<boolean | null>(null);
    const [dialog, setDialog] = useState<keyof typeof DIALOGS>("permission");
    const [isDialogOpen, setDialogOpen] = useState<boolean>(false);
    const [isGranting, setGranting] = useState<boolean>(false);
    const [isFailed, setFailed] = useState<boolean>(false);

    useEffect(() => {
        const update = async () => setGranted(!!await account.get() && twitch.isGranted(permission));

        /**
         * The permissions could have changed at a login on another device.
         */
        const sync = async () => {
            await update();
            if (!await account.get()) return;
            const me = await userApi.me();
            if (me.success && me.twitch_permissions) await settings.set({ grantedTwitchPermissions: me.twitch_permissions });
        };
        sync();

        return settings.onChange(["user", "grantedTwitchPermissions"], update);
    }, [permission]);

    const handleCheckedChange = async (value: boolean) => {
        if (value && !isGranted) {
            setDialog(await account.get() ? "permission" : "login");
            setFailed(false);
            setDialogOpen(true);
            return;
        }
        onCheckedChange(value);
    };

    /**
     * Logs in with the permission and turns on the feature once it is given.
     */
    const handleGrant = async () => {
        setGranting(true);
        setFailed(false);
        const isLoggedIn = await account.login(permission);
        // From the storage: the login is saved by the background script
        const { grantedTwitchPermissions } = await settings.getAll();
        setGranting(false);
        if (!isLoggedIn) {
            setFailed(true);
            return;
        }
        if (!(grantedTwitchPermissions?.includes(permission) ?? true)) {
            // After the first login without the permission the dialog goes on to ask for it
            setFailed(dialog === "permission");
            setDialog("permission");
            return;
        }
        setDialogOpen(false);
        onCheckedChange(true);
    };

    return (
        <>
            <SettingsCard title={title} description={description}>
                <Switch
                    checked={checked && isGranted !== false}
                    disabled={isGranted === null}
                    onCheckedChange={handleCheckedChange}
                />
            </SettingsCard>
            <AlertDialog open={isDialogOpen} onOpenChange={(isOpen) => !isGranting && setDialogOpen(isOpen)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{i18n.t(DIALOGS[dialog].title)}</AlertDialogTitle>
                        <AlertDialogDescription>{i18n.t(DIALOGS[dialog].description)}</AlertDialogDescription>
                    </AlertDialogHeader>
                    {isFailed && <p className="text-sm text-destructive">{i18n.t(DIALOGS[dialog].error)}</p>}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isGranting}>{i18n.t("cancel")}</AlertDialogCancel>
                        <Button disabled={isGranting} onClick={handleGrant}>
                            {isGranting && <Spinner />}{i18n.t(DIALOGS[dialog].button)}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
