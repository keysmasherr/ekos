"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/auth/roles";

interface AuthUser {
  id: string;
  phone: string;
  staffId: string | null;
  name: string;
  role: UserRole;
  orgId: string | null;
  cityId: string | null;
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function loadUser() {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session?.user) {
        setLoading(false);
        return;
      }

      const phone = session.user.phone ?? "";

      // Look up in staff table
      const { data: staff } = await supabase
        .from("staff")
        .select("id, name, role, org_id, city_id")
        .eq("phone", phone)
        .maybeSingle();

      if (staff) {
        setUser({
          id: session.user.id,
          phone,
          staffId: staff.id,
          name: staff.name,
          role: staff.role as UserRole,
          orgId: staff.org_id,
          cityId: staff.city_id,
        });
      } else {
        // Check homeowner
        const { data: owner } = await supabase
          .from("homeowners")
          .select("id, name, org_id")
          .eq("phone", phone)
          .maybeSingle();

        if (owner) {
          setUser({
            id: session.user.id,
            phone,
            staffId: null,
            name: owner.name,
            role: "homeowner",
            orgId: owner.org_id,
            cityId: null,
          });
        }
      }

      setLoading(false);
    }

    loadUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      loadUser();
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  return { user, loading, signOut };
}
