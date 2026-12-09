import i18n from '@/lib/i18n';

export const Footer = () => {
    const navItems: {
        name: string;
        href: string;
    }[] = [
            { name: i18n.t("site"), href: import.meta.env.VITE_APP_SITE },
            { name: i18n.t("privacyPolicyShort"), href: `${import.meta.env.VITE_APP_SITE}/privacy` },
            { name: "Telegram", href: import.meta.env.VITE_TELEGRAM },
            { name: "GitHub", href: import.meta.env.VITE_GITHUB }
        ];

    return (
        <div className="text-center font-semibold mt-8 pb-4 space-y-1.5">
            <div className="flex items-center justify-center gap-3">
                {navItems.map((item, index) => <a key={index} href={item.href} target="_blank" rel="noopener noreferrer"
                    className="text-xs text-muted-foreground duration-300 hover:text-foreground select-none">{item.name}</a>)}
            </div>
            <div className="text-[10px] text-muted-foreground/80 font-medium space-y-0.5">
                <div>{i18n.t("appName")} v{chrome.runtime.getManifest().version}</div>
                <div>Made by Garest</div>
            </div>
        </div>
    );
}
