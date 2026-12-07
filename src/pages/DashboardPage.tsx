import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ACCENTS } from "@/router/accents";
import { roleLabels, useNavRoutes } from "@/router/access";

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();

  // Only the pages this user's role may open (generated from routes.ts).
  const quickLinks = useNavRoutes().filter((route) => route.path !== "/");

  const name = user?.fullname || user?.username || "there";
  const roles = roleLabels(user);

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-200">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Welcome, {name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Question Authoring Management System
            {user?.department ? ` · ${user.department}` : ""}
          </p>
        </div>

        {roles.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {roles.map((role) => (
              <span
                key={role}
                className="text-[11px] font-semibold px-2 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                {role}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Quick Launch Cards (generated from src/router/routes.ts) */}
      {quickLinks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {quickLinks.map((route) => {
            const Icon = route.icon;
            const accent = ACCENTS[route.accent ?? "indigo"];
            return (
              <Link
                key={route.path}
                to={route.path}
                className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-sm transition-all cursor-pointer group flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Icon className={`w-4 h-4 ${accent.card}`} />
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {route.label}
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {route.description}
                  </p>
                </div>
                <ArrowRight
                  className={`w-4 h-4 text-slate-400 ${accent.cardArrow} group-hover:translate-x-0.5 transition-all mt-0.5`}
                />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
