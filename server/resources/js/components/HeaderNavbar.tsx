import { cn } from "@/lib/utils";
import { Link, usePage } from "@inertiajs/react"; // 👈
import { useTranslation } from 'react-i18next';
import { HTMLAttributeAnchorTarget, useEffect, useRef, useState } from "react";
import Linker from "./Linker";
import { useMobileMenu } from "@/hooks/useMobileMenu";
import Hamburger from "hamburger-react";
import { ClientOnly } from "./ClientOnly";
import { CircleQuestionMark, CircleUserRound, ClockFading, Download, House, LayoutDashboard, LogOut, LucideIcon, Send } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";

interface AuthUser {
    username: string;
    picture: string | null;
    is_admin: boolean;
}

const MOBILE_ITEM = "flex items-center gap-3 h-11 px-3.5 text-base font-medium rounded-2xl cursor-pointer select-none text-white/75 active:bg-neutral-900/70 duration-300";

export default function HeaderNavbar() {
    const { url, props: { auth } } = usePage<{ auth?: { user: AuthUser | null } }>();
    const user = auth?.user;
    const pathname = new URL(url, 'http://localhost').pathname;
    const { t } = useTranslation();
    const { isOpen, isVisible, toggleMenu } = useMobileMenu();
    const [isScrolled, setIsScrolled] = useState<boolean>(false);

    const navItems: {
        name: string;
        href: string;
        icon: LucideIcon;
        target?: HTMLAttributeAnchorTarget | undefined;
    }[] = [
            { name: t("home"), href: "/", icon: House },
            {
                name: t("download"),
                href: "https://chromewebstore.google.com/detail/oicfghfgplgplodmidellkbfoachacjb?utm_source=movietimecode",
                icon: Download,
                target: "_blank"
            },
            { name: t("timecodes"), href: "/timecodes", icon: ClockFading },
            { name: t("faq"), href: "/faq", icon: CircleQuestionMark },
            {
                name: "Telegram",
                href: "https://t.me/+B-6MNbF-t6cyZDVi",
                icon: Send,
                target: "_blank"
            },
        ];

    useEffect(() => {
        const handleScroll = () => setIsScrolled(window.scrollY > (pathname == '/' ? 30 : 15));
        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, [pathname]);

    return (
        <>
            <header className={cn(
                "sm:my-6 flex items-center justify-between sm:justify-center sticky top-0 sm:top-4 left-0 right-0 z-20 px-4 max-sm:h-14 duration-300",
                isScrolled && "max-sm:backdrop-blur-xl max-sm:bg-black/40 max-sm:border-b max-sm:border-foreground/10"
            )}>
                <Link href='/' className={cn(
                    "flex items-center gap-2.5 duration-300",
                    !isVisible && !isScrolled && pathname == '/' && " opacity-0"
                )}>
                    <div className="sm:hidden size-6 relative select-none">
                        <img src="/images/icon.gif" className="size-full rounded-full absolute z-1" />
                        <div className="size-5 bg-[#598e3f] blur-md rounded-full absolute z-0 -left-0.5 -bottom-0.5 opacity-45" />
                    </div>
                    <div className="sm:hidden text-xl font-nunito font-extrabold text-shadow-md/40 text-shadow-white/30">Movie Timecode</div>
                </Link>
                <div className="sm:hidden"><ClientOnly asChild><Hamburger
                    rounded
                    hideOutline
                    size={24}
                    toggled={isOpen}
                    onToggle={() => toggleMenu()}
                /></ClientOnly></div>

                <nav className="bg-[#2e2f33] rounded-full h-11 px-1 hidden sm:flex items-center justify-center border-border border gap-1 shadow-md shadow-black/30">{navItems.map((item, index) => <Linker
                    key={index}
                    target={item.target}
                    className={cn(
                        "flex items-center justify-center px-3 h-9 text-sm rounded-full font-normal cursor-pointer select-none",
                        pathname === item.href ? "bg-neutral-900 text-white" : "hover:bg-neutral-900/70 text-white/70 hover:text-white/95 duration-300"
                    )}
                    href={item.href}>{item.name}</Linker>)}
                </nav>
                {user && <div className="hidden sm:block absolute right-4 lg:right-6"><UserMenu user={user} /></div>}
            </header>
            {isOpen && <>
                <div
                    onClick={() => toggleMenu(false)}
                    className={cn("sm:hidden fixed inset-0 -bottom-20 bg-background/75 z-10 duration-300", !isVisible && "opacity-0")} />
                <div className={cn(
                    "sm:hidden fixed top-15 left-2.5 right-2.5 z-30 max-h-[calc(100dvh-4.5rem)] overflow-y-auto p-1.5 rounded-3xl bg-[#2e2f33] border border-border shadow-xl shadow-black/50 duration-300",
                    !isVisible && "opacity-0 -translate-y-2"
                )}>
                    {navItems.map((item) => <Linker
                        key={item.href}
                        target={item.target}
                        onClick={() => toggleMenu(false)}
                        className={cn(MOBILE_ITEM, pathname === item.href && "bg-neutral-900 text-white")}
                        href={item.href}><item.icon size={18} />{item.name}</Linker>)}
                    {user && <>
                        <div className="h-px -mx-1.5 my-1.5 bg-white/10" />
                        <UserInfo user={user} className="px-3 py-1.5 font-medium" />
                        {user.is_admin && <Link href="/dashboard" onClick={() => toggleMenu(false)} className={MOBILE_ITEM}>
                            <LayoutDashboard size={18} />{t("dashboard")}
                        </Link>}
                        <a href="/logout" className={MOBILE_ITEM}><LogOut size={18} />{t("logout")}</a>
                    </>}
                </div>
            </>}
        </>
    );
}

/**
 * Avatar that opens the menu of the user.
 */
function UserMenu({ user }: { user: AuthUser }) {
    const { t } = useTranslation();

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger
                aria-label={user.username}
                className="flex items-center justify-center size-11 rounded-full bg-[#2e2f33] border border-border hover:border-white/50 data-[state=open]:border-white/50 shadow-md shadow-black/30 select-none cursor-pointer outline-none focus-visible:border-white/50 text-white/70 hover:text-white/95 duration-300">
                <Avatar picture={user.picture} className="size-8.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="min-w-44 max-w-64 rounded-xl bg-[#2e2f33] shadow-black/30">
                <DropdownMenuLabel className="py-1"><UserInfo user={user} /></DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-white/10" />
                {user.is_admin && <DropdownMenuItem asChild className="rounded-lg focus:bg-neutral-900/70">
                    <Link href="/dashboard"><LayoutDashboard />{t("dashboard")}</Link>
                </DropdownMenuItem>}
                <DropdownMenuItem asChild className="rounded-lg focus:bg-neutral-900/70">
                    <a href="/logout"><LogOut />{t("logout")}</a>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/**
 * Avatar, name and role (only of admins) of the user.
 */
function UserInfo({ user, className }: { user: AuthUser, className?: string }) {
    const { t } = useTranslation();

    return (
        <div className={cn("flex items-center gap-2.5", className)}>
            <Avatar picture={user.picture} className="size-8 shrink-0" />
            <div className="min-w-0 leading-tight">
                <div className="truncate">{user.username}</div>
                {user.is_admin && <div className="text-xs font-normal text-white/60">{t("administrator")}</div>}
            </div>
        </div>
    );
}

/**
 * Picture of the user, or the profile icon if there is no picture or it does not load.
 */
function Avatar({ picture, className }: { picture?: string | null, className?: string }) {
    const ref = useRef<HTMLImageElement>(null);
    const [isFailed, setFailed] = useState(false);

    // With SSR the picture may fail before hydration, then onError is not called
    useEffect(() => {
        if (ref.current?.complete && ref.current.naturalWidth === 0) setFailed(true);
    }, []);

    if (!picture || isFailed) return <CircleUserRound className={className} strokeWidth={1.5} />;

    return <img ref={ref} src={picture} alt="" onError={() => setFailed(true)} className={cn("rounded-full object-cover", className)} />;
}

function HamburgerButton({ toggled, onToggle }: { toggled: boolean, onToggle: () => void }) {
    return (
        <button
            onClick={onToggle}
            className="sm:hidden p-2"
            aria-label="Menu"
        >
            <div className="w-6 h-5 flex flex-col justify-between">
                <span className={cn("block h-0.5 bg-white transition-all duration-300", toggled && "rotate-45 translate-y-2")} />
                <span className={cn("block h-0.5 bg-white transition-all duration-300", toggled && "opacity-0")} />
                <span className={cn("block h-0.5 bg-white transition-all duration-300", toggled && "-rotate-45 -translate-y-2")} />
            </div>
        </button>
    )
}