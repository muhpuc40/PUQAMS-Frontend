import { Component, CalendarDays, CalendarClock, UsersRound, FileStack, Scale, UserCircle, Layers, NotebookPen, ClipboardList, FilePenLine, ListChecks, ServerCog, ClipboardCheck, Target, Crown, Link2, GitCompare, ListOrdered, LogIn, BookOpen, LayoutDashboard, type LucideIcon } from 'lucide-react';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Accent } from './accents';

/**
 * ─────────────────────────────────────────────────────────────
 *  ROUTES  –  the ONLY file you edit to add a new page.
 *
 *  1. Create the page   →  src/pages/MyPage.tsx   (default export)
 *  2. Add one object to the `routes` array below.
 *
 *  The router, the sidebar menu, the Ctrl/⌘+K search, the breadcrumbs,
 *  the document title and the dashboard quick-links are all generated
 *  from this list automatically.
 *
 *  3. Set `access` to say who may open the page (see RouteAccess).
 *     A page without `access` is for administrators only.
 * ─────────────────────────────────────────────────────────────
 */

/**
 * Who may open a page (administrators can open every page):
 *  - 'all'       every signed-in user
 *  - 'teacher'   teacher work: own sections, CLO entry, questions
 *  - 'committee' members/chairmen of an exam committee in a running session
 *  - 'admin'     administrators only (the default)
 */
export type RouteAccess = 'all' | 'teacher' | 'committee' | 'admin';

export interface AppRoute {
  /** URL path, e.g. '/' or '/reports' */
  path: string;
  /** Sidebar + search label */
  label: string;
  /** Page title (browser tab + mobile navbar) */
  title: string;
  /** Short description (search palette, dashboard quick-links, meta description) */
  description: string;
  /** Any lucide-react icon */
  icon: LucideIcon;
  /** Lazy-loaded page component */
  component: LazyExoticComponent<ComponentType>;
  /** Accent colour used for the icon in search / quick-links (default: indigo) */
  accent?: Accent;
  /** Small pill shown next to the sidebar label */
  badge?: string;
  badgeColor?: string;
  /** Breadcrumb trail. Default: ['App', label] */
  breadcrumbs?: string[];
  /** Set true to keep the page routable but hide it from sidebar / search */
  hidden?: boolean;
  /** Who may open the page. Default: 'admin' */
  access?: RouteAccess;
}

export const routes: AppRoute[] = [
  {
    path: '/login',
    access: 'all',
    label: 'Login',
    title: 'Sign In',
    description: 'Authenticate to access the system',
    icon: LogIn,
    hidden: true,
    component: lazy(() => import('@/pages/LoginPage')),
  },
  {
    path: '/',
    access: 'all',
    label: 'Dashboard',
    title: 'Dashboard Overview',
    description: 'Main metrics, overview & recent activity',
    icon: LayoutDashboard,
    accent: 'indigo',
    breadcrumbs: ['App', 'Dashboard'],
    component: lazy(() => import('@/pages/DashboardPage')),
  },
  {
    path: '/profile',
    access: 'all',
    label: 'Profile Overview',
    title: 'Profile Overview',
    description: 'Your account details',
    icon: UserCircle,
    hidden: true,
    breadcrumbs: ['App', 'Profile Overview'],
    component: lazy(() => import('@/pages/ProfilePage')),
  },
  {
    path: '/my-courses',
    access: 'teacher',
    label: 'My Running Courses',
    title: 'My Running Courses',
    description: 'Your assigned sections — enter CLOs, exams and questions',
    icon: NotebookPen,
    accent: 'emerald',
    breadcrumbs: ['App', 'My Running Courses'],
    component: lazy(() => import('@/pages/MyRunningCoursesPage')),
  },
  {
    path: '/clo-enter',
    access: 'teacher',
    label: 'CLO Entry',
    title: 'CLO Entry',
    description: 'Declare exams and question CLO marks for a section',
    icon: ClipboardList,
    hidden: true,
    breadcrumbs: ['App', 'My Running Courses', 'CLO Entry'],
    component: lazy(() => import('@/pages/CloEnterPage')),
  },
  {
    path: '/make-question',
    access: 'teacher',
    label: 'Make Question',
    title: 'Make Question',
    description: 'Write Mid Term / Final questions and submit them to the committee',
    icon: FilePenLine,
    hidden: true,
    breadcrumbs: ['App', 'My Running Courses', 'Make Question'],
    component: lazy(() => import('@/pages/MakeQuestionPage')),
  },
  {
    path: '/exam-setup',
    access: 'admin',
    label: 'Exam Setup',
    title: 'Exam Setup',
    description: 'Exam name, Mid Term / Final schedule and exam committees (Administrator)',
    icon: CalendarClock,
    accent: 'indigo',
    breadcrumbs: ['App', 'Exam Setup'],
    component: lazy(() => import('@/pages/ExamSetupPage')),
  },
  {
    path: '/my-committees',
    access: 'committee',
    label: 'My Committees',
    title: 'My Committees',
    description: 'Exam committees you sit on',
    icon: UsersRound,
    accent: 'amber',
    breadcrumbs: ['App', 'My Committees'],
    component: lazy(() => import('@/pages/MyCommitteesPage')),
  },
  {
    path: '/moderation',
    access: 'committee',
    label: 'Moderation',
    title: 'Moderation',
    description: "A committee's courses and their final paper status",
    icon: Scale,
    hidden: true,
    breadcrumbs: ['App', 'My Committees', 'Moderation'],
    component: lazy(() => import('@/pages/ModerationPage')),
  },
  {
    path: '/moderation-paper',
    access: 'committee',
    label: 'Final Paper',
    title: 'Final Paper',
    description: 'Build and finalize a course paper from submitted questions',
    icon: FileStack,
    hidden: true,
    breadcrumbs: ['App', 'My Committees', 'Moderation', 'Final Paper'],
    component: lazy(() => import('@/pages/ModerationPaperPage')),
  },
  {
    path: '/plos',
    access: 'admin',
    label: 'PLO',
    title: 'PLO',
    description: 'View PLOs defined for each program version',
    icon: Target,
    accent: 'emerald',
    breadcrumbs: ['App', 'PLOs'],
    component: lazy(() => import('@/pages/ProgramLearningOutcomePage')),
  },
  {
    path: '/course-versions',
    access: 'admin',
    label: 'Course Versions',
    title: 'Course Versions',
    description: 'Browse course versions by program',
    icon: BookOpen,
    accent: 'sky',
    breadcrumbs: ['App', 'Course Versions'],
    component: lazy(() => import('@/pages/CourseVersionPage')),
  },
  {
    path: '/course-list',
    access: 'admin',
    label: 'Course List',
    title: 'Course List',
    description: 'Browse courses by program and version',
    icon: ListOrdered,
    accent: 'amber',
    breadcrumbs: ['App', 'Course List'],
    component: lazy(() => import('@/pages/CourseListPage')),
  },
  {
    path: '/clos',
    access: 'admin',
    label: 'CLO',
    title: 'CLO',
    description: 'View CLOs and PLO mappings per course',
    icon: ClipboardCheck,
    accent: 'sky',
    breadcrumbs: ['App', 'CLOs'],
    component: lazy(() => import('@/pages/CourseLearningOutcomePage')),
  },
  {
    path: '/equivalent-courses',
    access: 'admin',
    label: 'Equivalent Courses',
    title: 'Equivalent Courses',
    description: 'Compare courses with their historical equivalents',
    icon: GitCompare,
    accent: 'amber',
    breadcrumbs: ['App', 'Equivalent Courses'],
    component: lazy(() => import('@/pages/EquivalentCoursePage')),
  },
  {
    path: '/prerequisite-courses',
    access: 'admin',
    label: 'Prerequisite Courses',
    title: 'Prerequisite Courses',
    description: 'View prerequisite chains for each course',
    icon: Link2,
    accent: 'emerald',
    breadcrumbs: ['App', 'Prerequisite Courses'],
    component: lazy(() => import('@/pages/PrerequisiteCoursePage')),
  },
  {
    path: '/dominant-courses',
    access: 'admin',
    label: 'Dominant Courses',
    title: 'Dominant Courses',
    description: 'View dominant course relationships',
    icon: Crown,
    accent: 'indigo',
    breadcrumbs: ['App', 'Dominant Courses'],
    component: lazy(() => import('@/pages/DominantCoursePage')),
  },
  {
    path: '/sessions',
    access: 'admin',
    label: 'Sessions',
    title: 'Sessions',
    description: 'Browse academic sessions by program and status',
    icon: CalendarDays,
    accent: 'sky',
    breadcrumbs: ['App', 'Sessions'],
    component: lazy(() => import('@/pages/SessionPage')),
  },
  {
    path: '/session-courses',
    access: 'admin',
    label: 'Session Courses',
    title: 'Session Courses',
    description: 'Sections, teachers and MD rules per program-wise session',
    icon: Layers,
    accent: 'indigo',
    breadcrumbs: ['App', 'Session Courses'],
    component: lazy(() => import('@/pages/SessionCoursePage')),
  },
  {
    path: '/md-rules',
    access: 'admin',
    label: 'MD Rules',
    title: 'Mark Distribution Rules',
    description: 'View assessment breakdown for marking rules',
    icon: ListChecks,
    accent: 'amber',
    breadcrumbs: ['App', 'MD Rules'],
    component: lazy(() => import('@/pages/MDRulesPage')),
  },
  {
    path: '/server-health',
    access: 'admin',
    label: 'Server Health',
    title: 'Server Health',
    description: 'Live status of the API, database, and host machine',
    icon: ServerCog,
    accent: 'emerald',
    breadcrumbs: ['App', 'Server Health'],
    component: lazy(() => import('@/pages/ServerHealthPage')),
  },
  {
    path: '/components',
    access: 'admin',
    label: 'All Components',
    title: 'All Components Showcase',
    description: 'Interactive gallery of 18 UI elements',
    icon: Component,
    accent: 'emerald',
    badge: '20 Items',
    badgeColor: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300',
    breadcrumbs: ['App', 'Showcase', 'All Components'],
    component: lazy(() => import('@/pages/AllComponentsPage')),
  },

];

/** Routes that appear in the sidebar / search / dashboard quick-links. */
export const navRoutes = routes.filter((route) => !route.hidden);

/** Find the route that matches the current URL path. */
export const findRoute = (pathname: string): AppRoute | undefined => {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return routes.find((route) => route.path === clean);
};
