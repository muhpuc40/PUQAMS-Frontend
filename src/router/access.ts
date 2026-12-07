import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { StoredUser } from '@/Utils/tokenStorage';
import { navRoutes, type AppRoute, type RouteAccess } from './routes';

/**
 * Role checks for menus and page guards. They decide what is shown;
 * the API still enforces its own rules on every request.
 */

export const isAdministrator = (user: StoredUser | null | undefined): boolean =>
  user?.system_role === 'Administrator';

/** Member or chairman of an exam committee in a running session. */
export const isCommitteeMember = (user: StoredUser | null | undefined): boolean =>
  user?.is_committee_member === 1;

export const canAccess = (
  access: RouteAccess | undefined,
  user: StoredUser | null | undefined,
): boolean => {
  if (!user) return false;
  if (isAdministrator(user)) return true;

  switch (access ?? 'admin') {
    case 'all':
    case 'teacher':
      return true;
    case 'committee':
      return isCommitteeMember(user);
    default:
      return false;
  }
};

/** Who a page is meant for, for the "no access" message. */
export const accessLabel = (access: RouteAccess | undefined): string => {
  switch (access ?? 'admin') {
    case 'committee':
      return 'exam committee members';
    case 'teacher':
    case 'all':
      return 'teachers';
    default:
      return 'administrators';
  }
};

/** Role names to show for a user, e.g. ["Teacher", "Committee Chairman"]. */
export const roleLabels = (user: StoredUser | null | undefined): string[] => {
  if (!user) return [];
  const labels: string[] = [user.system_role || 'Teacher'];
  if (user.committee_role) labels.push(`Committee ${user.committee_role}`);
  return labels;
};

/** Sidebar / search / dashboard routes the signed-in user may open. */
export const useNavRoutes = (): AppRoute[] => {
  const { user } = useAuth();
  return useMemo(() => navRoutes.filter((route) => canAccess(route.access, user)), [user]);
};
