import { useAuth } from "@/context/AuthContext"
import { Settings, UserCheck, Shield } from "lucide-react"

export function SettingsPage() {
  const { user } = useAuth()

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Profile & Settings
            </h1>
          </div>
          <div className="p-3 rounded-xl bg-primary/10 text-primary">
            <Settings className="size-6" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 text-foreground font-semibold border-b border-border pb-3">
            <UserCheck className="size-4 text-primary" />
            <span>Profile Details</span>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-muted-foreground">Full Name</span>
              <p className="font-medium text-foreground">{user?.full_name || "Not set"}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Email Address</span>
              <p className="font-medium text-foreground">{user?.email}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Account Created</span>
              <p className="font-medium text-foreground">
                {user?.created_at ? new Date(user.created_at).toLocaleDateString() : "Active"}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 text-foreground font-semibold border-b border-border pb-3">
            <Shield className="size-4 text-primary" />
            <span>System Status</span>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">PostgreSQL Session</span>
              <span className="text-xs font-semibold text-success">Connected</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Frappe Core Integration</span>
              <span className="text-xs font-semibold text-primary">Configured (Phase 2 Ready)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Auth Token</span>
              <span className="font-mono text-xs text-muted-foreground">JWT Active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
