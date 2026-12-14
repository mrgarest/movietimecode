import { Button } from "@/app/components/ui/button";
import { useEffect, useState } from "react";
import { User } from "@/types/user";
import { account } from "@/utils/account";
import i18n from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Spinner } from "@/app/components/ui/spinner";

export default function UserPage() {
    const [user, setUser] = useState<User | null>(null);
    const [isLoggingIn, setLoggingIn] = useState<boolean>(false);
    const [isLoginFailed, setLoginFailed] = useState<boolean>(false);
    /**
     * Logs in via the site: the window closes by itself if the user is already logged in there.
     */
    const handleLogIn = async () => {
        setLoggingIn(true);
        setLoginFailed(false);
        try {
            const user = await account.login() ? await account.get() : undefined;
            if (user) setUser(user);
            else setLoginFailed(true);
        } catch {
            setLoginFailed(true);
        } finally {
            setLoggingIn(false);
        }
    };

    const handleLogOut = async () => {
        await account.logout();
        setUser(null);
    };

    useEffect(() => {
        /**
         * Checks authorization and launches a method to retrieve data from the backend.
         */
        const init = async () => {
            try {
                const user: User | undefined = await account.get();
                if (!user) {
                    return;
                }
                setUser(user);
            } catch (e) {
                if (import.meta.env.DEV) {
                    console.error(e);
                }
            }
        };
        init();
    }, []);

    return (
        <div className={cn(user == null ? "space-y-4" : "space-y-8")}>
            <div className="space-y-4">
                <h1 className="text-h1">{i18n.t('user')}</h1>
                {user == null && <p className="text-sm text-foreground font-normal" dangerouslySetInnerHTML={{
                    __html: i18n.t("authorizationDescription", {
                        url: `${import.meta.env.VITE_APP_SITE}/privacy`,
                        interpolation: {
                            escapeValue: false,
                        },
                    })
                }} />}
            </div>

            {user == null && <div className="space-y-3"><Button disabled={isLoggingIn} onClick={handleLogIn}>{isLoggingIn ? <Spinner /> : <svg xmlns="http://www.w3.org/2000/svg" version="1.1" id="Capa_1" x="0px" y="0px" viewBox="0 0 24 24" width="24" height="24"><g id="Layer_1-2"><path fill="currentColor" d="M6,0L1.714,4.286v15.429h5.143V24l4.286-4.286h3.429L22.286,12V0H6z M20.571,11.143l-3.429,3.429h-3.429l-3,3v-3H6.857     V1.714h13.714V11.143z" /><rect fill="currentColor" x="16.286" y="4.714" width="1.714" height="5.143" /><rect x="11.571" fill="currentColor" y="4.714" width="1.714" height="5.143" /></g></svg>}{i18n.t(isLoggingIn ? "loggingIn" : "logInTwitch")}</Button>
                {isLoginFailed && !isLoggingIn && <p className="text-sm text-destructive">{i18n.t("loginFailed")}</p>}
            </div>}

            {user != null && <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <img className="bg-primary/10 size-12 flex items-center justify-center rounded-full" src={user.picture ?? "/images/avatar.png"} />
                    <div className="text-xl text-foreground font-bold">{user.username}</div>
                </div>
                <Button variant="destructive" onClick={handleLogOut}>{i18n.t("logout")}</Button>
            </div>}
        </div>
    );
}