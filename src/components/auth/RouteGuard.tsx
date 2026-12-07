import React from "react";
import { useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { CardBox, CustomButton } from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { accessLabel, canAccess } from "@/router/access";
import type { RouteAccess } from "@/router/routes";

/**
 * Shows the page only to users its `access` allows; everyone else gets
 * a short "no access" message (for example a teacher opening an admin
 * page by URL).
 */
export const RouteGuard: React.FC<{
  access?: RouteAccess;
  children: React.ReactNode;
}> = ({ access, children }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (canAccess(access, user)) {
    return <>{children}</>;
  }

  return (
    <CardBox variant="flat">
      <div className="flex flex-col items-center text-center gap-3 py-12">
        <div className="p-3 rounded-full bg-amber-50 dark:bg-amber-950/50">
          <ShieldAlert className="w-6 h-6 text-amber-500" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            You don't have access to this page
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            This page is only for {accessLabel(access)}.
          </p>
        </div>
        <CustomButton size="sm" onClick={() => navigate("/", { replace: true })}>
          Go to Dashboard
        </CustomButton>
      </div>
    </CardBox>
  );
};

export default RouteGuard;
