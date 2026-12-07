import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Crown, Eye, FileStack, Lock, PenLine, RefreshCw } from "lucide-react";
import { CardBox, CustomButton, DataTable, SpinLoader, type Column } from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import {
  getCommitteeCourses,
  type ExamType,
  type ModerationCommittee,
  type ModerationCourse,
  type ModerationCourseExam,
} from "@/services/moderationService";

const fmt = (n: number) => String(Number(Number(n).toFixed(2)));

const Chip: React.FC<{ tone?: "slate" | "indigo" | "emerald" | "amber" | "sky"; children: React.ReactNode }> = ({
  tone = "slate",
  children,
}) => {
  const tones = {
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  };
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${tones[tone]}`}>
      {children}
    </span>
  );
};

/* ─── One exam (Mid Term / Final) of a course ─────────────────── */

const ExamCell: React.FC<{
  exam?: ModerationCourseExam;
  canEdit: boolean;
  onOpen: () => void;
}> = ({ exam, canEdit, onOpen }) => {
  if (!exam) return <span className="text-[11px] text-slate-300 dark:text-slate-600">—</span>;

  const status =
    exam.paper_status === "Finalized" ? (
      <Chip tone="emerald">
        <Lock className="w-3 h-3" /> Finalized
      </Chip>
    ) : exam.paper_status === "Draft" ? (
      <Chip tone="amber">Draft · {fmt(exam.paper_marks)}/{fmt(exam.total_mark)}</Chip>
    ) : (
      <Chip>Not started</Chip>
    );

  const hasPool = exam.sections_submitted > 0;
  const editable = canEdit && exam.paper_status !== "Finalized";

  return (
    <div className="flex flex-col gap-1.5 items-start">
      <div className="flex flex-wrap items-center gap-1.5">
        {status}
        <Chip tone={exam.sections_submitted === exam.sections_total ? "emerald" : hasPool ? "sky" : "slate"}>
          {exam.sections_submitted}/{exam.sections_total} sections submitted
        </Chip>
      </div>
      {exam.exam_date && <span className="text-[10px] text-slate-400">Exam {exam.exam_date}</span>}
      <CustomButton
        size="xs"
        variant={editable && hasPool ? "primary" : "outline"}
        leftIcon={editable ? <PenLine className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
        onClick={onOpen}>
        {editable ? (exam.paper_status ? "Continue" : "Moderate") : "View"}
      </CustomButton>
    </div>
  );
};

/* ─── Page ────────────────────────────────────────────────────── */

export const ModerationPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const committeeId = Number(params.get("committee_id")) || 0;
  const teacherId = user?.id ?? 0;

  const [committee, setCommittee] = useState<ModerationCommittee | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(
    async (showToast = false) => {
      if (!committeeId || !teacherId) return;
      setIsLoading(true);
      setLoadError("");
      try {
        setCommittee(await getCommitteeCourses(committeeId, teacherId));
        if (showToast) toast.success("Courses refreshed");
      } catch (err) {
        setLoadError((err as Error).message || "Failed to load the committee");
      } finally {
        setIsLoading(false);
      }
    },
    [committeeId, teacherId, toast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const canEdit = committee?.can_edit === 1;

  const open = useCallback(
    (course: ModerationCourse, examType: ExamType) =>
      navigate(
        `/moderation-paper?committee_id=${committeeId}&course_id=${course.tbl_course_id}&exam_type=${examType}`,
      ),
    [navigate, committeeId],
  );

  const columns: Column<ModerationCourse>[] = useMemo(
    () => [
      {
        key: "coursecode",
        header: "Course",
        sortable: true,
        render: (r) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{r.coursecode}</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{r.coursename}</span>
          </div>
        ),
      },
      {
        key: "section_count",
        header: "Sections",
        align: "center",
        width: "90px",
        render: (r) => <span className="font-mono text-xs font-semibold">{r.section_count}</span>,
      },
      ...(["Mid_Term", "Final"] as ExamType[]).map(
        (examType): Column<ModerationCourse> => ({
          key: examType,
          header: examType === "Mid_Term" ? "Mid Term" : "Final",
          width: "260px",
          render: (r) => (
            <ExamCell
              exam={r.exams.find((e) => e.exam_type === examType)}
              canEdit={canEdit}
              onOpen={() => open(r, examType)}
            />
          ),
        }),
      ),
    ],
    [canEdit, open],
  );

  const backButton = (
    <CustomButton
      variant="outline"
      size="sm"
      leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
      onClick={() => navigate("/my-committees")}>
      My Committees
    </CustomButton>
  );

  if (!committeeId) {
    return (
      <CardBox variant="flat">
        <div className="flex flex-col items-center py-10 gap-3 text-center">
          <p className="text-xs text-slate-500">No committee selected.</p>
          {backButton}
        </div>
      </CardBox>
    );
  }

  if (isLoading && !committee) {
    return (
      <div className="flex justify-center py-20">
        <SpinLoader size="lg" />
      </div>
    );
  }

  if (loadError || !committee) {
    return (
      <CardBox variant="flat">
        <div className="flex flex-col items-center py-10 gap-3 text-center">
          <AlertTriangle className="w-6 h-6 text-amber-500" />
          <p className="text-xs text-slate-600 dark:text-slate-300">{loadError || "Committee not found."}</p>
          {backButton}
        </div>
      </CardBox>
    );
  }

  const exams = committee.courses.flatMap((c) => c.exams);
  const finalized = exams.filter((e) => e.paper_status === "Finalized").length;

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Moderation · Semester {committee.semester}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <Chip tone="indigo">{committee.examname || committee.sessionname}</Chip>
            <Chip>{committee.sessionname}</Chip>
            <Chip>{committee.program}</Chip>
            {committee.my_role === "Chairman" ? (
              <Chip tone="amber">
                <Crown className="w-3 h-3" /> You are chairman
              </Chip>
            ) : (
              <Chip>{committee.my_role === "Administrator" ? "Administrator · view only" : "Member · view only"}</Chip>
            )}
            {!committee.is_running && (
              <Chip>
                <Lock className="w-3 h-3" /> Session not running
              </Chip>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {backButton}
          <CustomButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void load(true)}
            disabled={isLoading}
            isLoading={isLoading}>
            Refresh
          </CustomButton>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-2">
        {canEdit
          ? "Build one final paper per course from the questions its sections submitted. You can start as soon as any section has submitted; finalizing locks the paper."
          : "Only the committee chairman builds and finalizes the papers. You can view the submitted questions and the papers."}
      </p>

      <DataTable<ModerationCourse>
        title="Courses"
        columns={columns}
        data={committee.courses}
        isLoading={isLoading}
        keyField="tbl_course_id"
        selectable={false}
        searchable
        searchPlaceholder="Search by course..."
        enableExport={false}
        defaultPageSize={10}
        pageSizeOptions={[10, 25]}
        emptyMessage="No courses with a Mid Term or Final in this semester."
        actions={
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-mono tabular-nums">
              <FileStack className="w-3 h-3" /> {exams.length} papers
            </span>
            <span className="inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 font-mono tabular-nums">
              <CheckCircle2 className="w-3 h-3" /> {finalized} finalized
            </span>
          </div>
        }
      />
    </div>
  );
};

export default ModerationPage;
