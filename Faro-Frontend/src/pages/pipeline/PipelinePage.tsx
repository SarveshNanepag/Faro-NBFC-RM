import { Users, Filter } from "lucide-react"

export function PipelinePage() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Borrower Pipeline & Applications
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Active loan leads, qualification status, and sanction tracking.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-primary/10 text-primary">
            <Users className="size-6" />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Filter className="size-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Frappe CRM Lead Integration</h2>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          In Phase 2, this table will render real borrower records, loan application IDs, sanction amounts, and status stages directly from Frappe.
        </p>
      </div>
    </div>
  )
}
