export type StaffRole =
  | "founder"
  | "city_head"
  | "regional_manager"
  | "team_lead"
  | "caretaker"
  | "housekeeping"
  | "maintenance_tech";

export type UserRole = StaffRole | "homeowner";

export interface MenuItem {
  label: string;
  href: string;
  icon: string;
}

export const MENU_ITEMS: Record<string, MenuItem[]> = {
  founder: [
    { label: "Command Center", href: "/dashboard", icon: "LayoutDashboard" },
    { label: "Maintenance", href: "/dashboard/maintenance", icon: "Wrench" },
    { label: "Staff", href: "/dashboard/staff", icon: "Users" },
    { label: "Villas", href: "/dashboard/villas", icon: "Home" },
    { label: "Operations Day", href: "/dashboard/operations-day", icon: "ClipboardCheck" },
    { label: "Inventory", href: "/dashboard/inventory", icon: "Package" },
    { label: "Vendors", href: "/dashboard/vendors", icon: "Truck" },
    { label: "Admin", href: "/dashboard/admin/penalty-rules", icon: "Settings" },
  ],
  city_head: [
    { label: "Command Center", href: "/dashboard", icon: "LayoutDashboard" },
    { label: "Maintenance", href: "/dashboard/maintenance", icon: "Wrench" },
    { label: "Staff", href: "/dashboard/staff", icon: "Users" },
    { label: "Villas", href: "/dashboard/villas", icon: "Home" },
    { label: "Operations Day", href: "/dashboard/operations-day", icon: "ClipboardCheck" },
    { label: "Inventory", href: "/dashboard/inventory", icon: "Package" },
    { label: "Vendors", href: "/dashboard/vendors", icon: "Truck" },
    { label: "Admin", href: "/dashboard/admin/penalty-rules", icon: "Settings" },
  ],
  regional_manager: [
    { label: "Command Center", href: "/dashboard", icon: "LayoutDashboard" },
    { label: "Maintenance", href: "/dashboard/maintenance", icon: "Wrench" },
    { label: "Staff", href: "/dashboard/staff", icon: "Users" },
    { label: "Villas", href: "/dashboard/villas", icon: "Home" },
    { label: "Inventory", href: "/dashboard/inventory", icon: "Package" },
  ],
  team_lead: [
    { label: "Maintenance", href: "/dashboard/maintenance", icon: "Wrench" },
    { label: "Staff", href: "/dashboard/staff", icon: "Users" },
  ],
  homeowner: [
    { label: "My Villa", href: "/owner", icon: "Home" },
  ],
};

export function canAccessAdmin(role: UserRole): boolean {
  return role === "founder";
}

export function canEditConfig(role: UserRole): boolean {
  return role === "founder";
}

export function getMenuForRole(role: UserRole): MenuItem[] {
  return MENU_ITEMS[role] ?? [];
}

export function getRedirectForRole(role: UserRole): string {
  if (role === "homeowner") return "/owner";
  if (role === "caretaker" || role === "housekeeping" || role === "maintenance_tech") {
    return "/access-denied";
  }
  return "/dashboard";
}
