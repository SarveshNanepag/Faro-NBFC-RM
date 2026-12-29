import { useState, useEffect } from "react"
import { Outlet, useLocation } from "react-router-dom"
import { AppSidebar } from "@/components/navigation/AppSidebar"
import { AppHeader } from "@/components/navigation/AppHeader"
import { cn } from "@/lib/utils"

export function AppLayout() {
  const [mobileNav, setMobileNav] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("faro_sidebar_collapsed") === "true"
    } catch {
      return false
    }
  })
  const location = useLocation()

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem("faro_sidebar_collapsed", String(next))
      } catch {}
      return next
    })
  }

  // Close mobile drawer when route changes
  useEffect(() => {
    setMobileNav(false)
  }, [location.pathname])

  // Close mobile drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileNav(false)
      }
    }
    if (mobileNav) {
      window.addEventListener("keydown", handleKeyDown)
    }
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [mobileNav])

  // Prevent background scroll when mobile drawer is open
  useEffect(() => {
    if (mobileNav) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => {
      document.body.style.overflow = ""
    }
  }, [mobileNav])

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      {/* Desktop Sidebar (Fixed and persistent on md+ screens, smoothly collapsible) */}
      <div
        className={cn(
          "hidden md:flex shrink-0 h-full transition-[width] duration-300 ease-in-out overflow-hidden",
          sidebarCollapsed ? "w-0 border-none" : "w-64"
        )}
      >
        <AppSidebar onToggleCollapse={toggleSidebar} />
      </div>

      {/* Mobile Drawer (Smooth slide-in/out transition overlay) */}
      <div
        className={cn(
          "fixed inset-0 z-50 md:hidden transition-all duration-200 ease-in-out",
          mobileNav
            ? "visible pointer-events-auto"
            : "invisible pointer-events-none delay-200"
        )}
        aria-hidden={!mobileNav}
      >
        {/* Backdrop overlay */}
        <div
          className={cn(
            "fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-200 ease-in-out",
            mobileNav ? "opacity-100" : "opacity-0"
          )}
          onClick={() => setMobileNav(false)}
        />

        {/* Sliding Sidebar Panel */}
        <div
          className={cn(
            "relative z-10 h-full w-64 max-w-[85vw] shadow-2xl transition-transform duration-200 ease-in-out transform",
            mobileNav ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <AppSidebar
            onItemClick={() => setMobileNav(false)}
            onClose={() => setMobileNav(false)}
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden">
        {/* Fixed Header */}
        <AppHeader
          onOpenMobileNav={() => setMobileNav(true)}
          onToggleDesktopSidebar={toggleSidebar}
          isDesktopSidebarCollapsed={sidebarCollapsed}
        />

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div
            className={cn(
              "w-full mx-auto transition-all duration-300",
              sidebarCollapsed ? "max-w-none" : "max-w-7xl"
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

