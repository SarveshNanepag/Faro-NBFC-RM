import { NavLink } from "react-router-dom"
import { cn } from "@/lib/utils"
import {
  Compass,
  LayoutDashboard,
  Users,
  Settings,
  PanelLeftClose,
} from "lucide-react"

interface AppSidebarProps {
  onItemClick?: () => void
  onClose?: () => void
  onToggleCollapse?: () => void
  className?: string
}

const navLinks = [
  { to: "/dashboard", label: "RM Dashboard", icon: LayoutDashboard },
  { to: "/loans", label: "Loans", icon: Users },
  { to: "/settings", label: "Profile & Settings", icon: Settings },
]

export function AppSidebar({
  onItemClick,
  onClose,
  onToggleCollapse,
  className,
}: AppSidebarProps) {
  const handleCollapse = onToggleCollapse || onClose

  return (
    <aside
      className={cn(
        "flex w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground h-full border-r border-sidebar-border select-none",
        className,
      )}
    >
      {/* Brand Header */}
      <div className="flex shrink-0 items-center justify-between px-5 py-5 border-b border-sidebar-border/40">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-bold shadow-xs">
            <Compass className="size-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-sidebar-foreground">Faro</p>
            <p className="text-[11px] text-sidebar-foreground/60 font-medium">RM Copilot</p>
          </div>
        </div>

        {/* Collapse Button (present only on sidebar header when opened, for both mobile & desktop) */}
        {handleCollapse && (
          <button
            onClick={handleCollapse}
            className="p-1.5 rounded-lg text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition cursor-pointer"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="size-5" />
          </button>
        )}
      </div>

      {/* Nav List */}
      <nav className="flex flex-1 flex-col gap-1 px-3 py-4 overflow-y-auto" aria-label="Primary">
        {navLinks.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onItemClick}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-xs font-semibold"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )
              }
            >
              <Icon className="size-4.5 shrink-0" />
              <span className="flex-1 text-left">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}

