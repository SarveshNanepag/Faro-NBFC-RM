import { useAuth } from "@/context/AuthContext"
import { Bell, LogOut, Compass, PanelLeftOpen } from "lucide-react"
import { cn } from "@/lib/utils"

interface AppHeaderProps {
  onOpenMobileNav: () => void
  onToggleDesktopSidebar?: () => void
  isDesktopSidebarCollapsed?: boolean
}

export function AppHeader({
  onOpenMobileNav,
  onToggleDesktopSidebar,
  isDesktopSidebarCollapsed = false,
}: AppHeaderProps) {
  const { user, logout } = useAuth()
  const initial = (user?.full_name || user?.email || "RM").charAt(0).toUpperCase()

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card/80 px-4 sm:px-6 backdrop-blur">
      <div className="flex items-center gap-3">
        {/* Open button on header: present only when sidebar is closed, on both mobile & desktop */}
        <button
          onClick={() => {
            if (window.innerWidth < 768) {
              onOpenMobileNav()
            } else if (onToggleDesktopSidebar) {
              onToggleDesktopSidebar()
            }
          }}
          className={cn(
            "p-2 -ml-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors",
            !isDesktopSidebarCollapsed && "md:hidden"
          )}
          title="Open sidebar"
          aria-label="Open sidebar"
        >
          <PanelLeftOpen className="size-5" />
        </button>

        {/* Brand logo in header (visible on mobile, and on desktop ONLY when sidebar is closed) */}
        <div className={cn("flex items-center gap-2", !isDesktopSidebarCollapsed && "md:hidden")}>
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold shadow-xs">
            <Compass className="size-4.5" />
          </div>
          <span className="text-sm font-bold tracking-tight text-foreground">Faro</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          title="Notifications"
          className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
        >
          <Bell className="size-4.5" />
          <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />
        </button>

        <div className="h-4 w-px bg-border" />

        {/* User Info */}
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
            {initial}
          </div>
          <div className="hidden sm:block text-left text-xs leading-tight">
            <p className="font-semibold text-foreground truncate max-w-[140px]">
              {user?.full_name || "Relationship Manager"}
            </p>
            <p className="text-[10px] text-muted-foreground truncate max-w-[140px]">
              {user?.email}
            </p>
          </div>
        </div>

        <button
          onClick={logout}
          title="Sign Out"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-danger hover:bg-danger/10 transition cursor-pointer"
        >
          <LogOut className="size-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  )
}
