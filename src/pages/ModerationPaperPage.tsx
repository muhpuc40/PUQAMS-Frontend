import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useBlocker, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Crown,
  Eye,
  FileStack,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Split,
  Trash2,
  Merge,
} from "lucide-react";
import {
  CardBox,
  ConfirmModal,
  CustomButton,
  Modal,
  SelectInput,
  SpinLoader,
  Textarea,
  TextInput,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import {
  finalizePaper,
  getModerationImage,
  getPaper,
  proposePaper,
  savePaper,
  type ExamType,
  type ModerationPaperPage as PaperPage,
  type ModerationQuestionClo,
  type PoolQuestion,
} from "@/services/moderationService";

/* ═══════════════════════════════════════════════════════════════
   Draft model + helpers
   ═══════════════════════════════════════════════════════════════ */

/** One question on the draft paper (text/marks come from the pool). */
interface DraftItem {
  qid: number;
  number: number;
  part: string;
}

interface Draft {
  totalMark: string;
  instructions: string;
  items: DraftItem[];
}

const PART_RE = /^[a-z]{1,4}$/;
const LETTERS = "abcdefghijklmnopqrstuvwxyz";

const fmt = (n: number) => String(Number(Number(n).toFixed(2)));
const normPart = (p: string) => p.trim().replace(/^\(+|[).\s]+$/g, "").toLowerCase();

const formatDateTime = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** Paper order: by question number, then as listed (stable). */
const sortItems = (items: DraftItem[]) =>
  items.map((it, i) => ({ it, i })).sort((a, b) => a.it.number - b.it.number || a.i - b.i).map((x) => x.it);

/** Give every item of a question number a, b, c… (or "" when it is alone). */
const relabel = (items: DraftItem[], number: number): DraftItem[] => {
  const group = sortItems(items).filter((x) => x.number === number);
  if (group.length === 1) return items.map((x) => (x.number === number ? { ...x, part: "" } : x));
  return items.map((x) => {
    const idx = group.findIndex((g) => g.qid === x.qid);
    return idx >= 0 ? { ...x, part: LETTERS[idx] ?? x.part } : x;
  });
};

/** Renumber question numbers 1, 2, 3… keeping groups and order. */
const compact = (items: DraftItem[]): DraftItem[] => {
  const map = new Map<number, number>();
  for (const it of sortItems(items)) if (!map.has(it.number)) map.set(it.number, map.size + 1);
  return items.map((x) => ({ ...x, number: map.get(x.number) ?? x.number }));
};

const draftFromPage = (page: PaperPage): Draft => ({
  totalMark: String(page.paper.total_mark || page.paper.default_total_mark || ""),
  instructions: page.paper.instructions,
  items: page.paper.questions.map((q) => ({ qid: q.assessment_question_id, number: q.question_number, part: q.part_label })),
});

/** Problems the server would refuse, shown inline before saving. */
const validate = (items: DraftItem[]): Record<number, string> => {
  const errors: Record<number, string> = {};
  const byNumber = new Map<number, DraftItem[]>();
  for (const it of items) {
    if (!Number.isInteger(it.number) || it.number < 1 || it.number > 99) errors[it.qid] = "Number must be 1–99";
    else if (it.part && !PART_RE.test(it.part)) errors[it.qid] = "Part must be letters (a, b, i…)";
    byNumber.set(it.number, [...(byNumber.get(it.number) ?? []), it]);
  }
  for (const [number, group] of byNumber) {
    if (group.length < 2) continue;
    if (group.some((g) => !g.part)) group.forEach((g) => (errors[g.qid] ??= `Q${number} has parts: give each a letter`));
    const seen = new Set<string>();
    for (const g of group) {
      if (g.part && seen.has(g.part)) errors[g.qid] ??= `${number}${g.part} is used twice`;
      seen.add(g.part);
    }
  }
  return errors;
};

/* ═══════════════════════════════════════════════════════════════
   Small UI pieces
   ═══════════════════════════════════════════════════════════════ */

type Tone = "slate" | "indigo" | "emerald" | "amber" | "rose" | "sky";

const Chip: React.FC<{ tone?: Tone; children: React.ReactNode; title?: string }> = ({ tone = "slate", children, title }) => {
  const tones: Record<Tone, string> = {
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  };
  return (
    <span title={title} className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${tones[tone]}`}>
      {children}
    </span>
  );
};

const CloChips: React.FC<{ clos: ModerationQuestionClo[] }> = ({ clos }) => (
  <>
    {clos.map((c) => (
      <Chip key={c.clo_id} tone="sky">
        {c.course_outcome}
        <span className="font-mono text-sky-900 dark:text-sky-100">· {fmt(c.marks)}</span>
      </Chip>
    ))}
  </>
);

/** Loads a pool question's diagram through the API (images are not public). */
const QuestionImage: React.FC<{ questionId: number; committeeId: number; teacherId: number; version: string; small?: boolean }> = ({
  questionId,
  committeeId,
  teacherId,
  version,
  small,
}) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setFailed(false);
    getModerationImage(questionId, committeeId, teacherId, version)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [questionId, committeeId, teacherId, version]);

  if (failed) return <p className="text-[11px] text-rose-500">Could not load the image.</p>;
  if (!url) return <SpinLoader size="sm" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" title="Open full size">
      <img
        src={url}
        alt="Question diagram"
        className={`${small ? "max-h-40" : "max-h-64"} max-w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white`}
      />
    </a>
  );
};

/** Question text (server-sanitized HTML) + diagram. */
const QuestionBody: React.FC<{ q: PoolQuestion; committeeId: number; teacherId: number; small?: boolean }> = ({
  q,
  committeeId,
  teacherId,
  small,
}) => (
  <div className="space-y-2">
    {q.content_html && (
      <div
        className={`question-content ${small ? "text-xs" : "text-sm"} text-slate-800 dark:text-slate-200 leading-relaxed`}
        // Sanitized by the server (allowlisted tags only).
        dangerouslySetInnerHTML={{ __html: q.content_html }}
      />
    )}
    {q.has_image === 1 && (
      <QuestionImage questionId={q.id} committeeId={committeeId} teacherId={teacherId} version={q.updated_at} small={small} />
    )}
  </div>
);

const smallInput =
  "h-7 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-center font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-60";

/* ═══════════════════════════════════════════════════════════════
   Page
   ═══════════════════════════════════════════════════════════════ */

export const ModerationPaperPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const committeeId = Number(params.get("committee_id")) || 0;
  const courseId = Number(params.get("course_id")) || 0;
  const examType = (params.get("exam_type") || "") as ExamType;
  const teacherId = user?.id ?? 0;

  const [page, setPage] = useState<PaperPage | null>(null);
  const [draft, setDraft] = useState<Draft>({ totalMark: "", instructions: "", items: [] });
  const [isDirty, setIsDirty] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [busy, setBusy] = useState<"" | "save" | "propose" | "finalize">("");
  const [showPreview, setShowPreview] = useState(false);
  const [confirm, setConfirm] = useState<"" | "propose" | "finalize">("");

  const canEdit = page?.can_edit === 1;
  const backTo = `/moderation?committee_id=${committeeId}`;

  /* ─── Loading ──────────────────────────────────────────────── */

  const applyPage = (data: PaperPage) => {
    setPage(data);
    setDraft(draftFromPage(data));
    setIsDirty(false);
  };

  const load = useCallback(
    async (showToast = false) => {
      if (!committeeId || !courseId || !examType || !teacherId) return;
      setIsLoading(true);
      setLoadError("");
      try {
        applyPage(await getPaper(committeeId, courseId, examType, teacherId));
        if (showToast) toast.success("Paper refreshed");
      } catch (err) {
        setLoadError((err as Error).message || "Failed to load the paper");
      } finally {
        setIsLoading(false);
      }
    },
    [committeeId, courseId, examType, teacherId, toast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  /* ─── Unsaved-change guards ────────────────────────────────── */

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => isDirty && currentLocation.pathname !== nextLocation.pathname,
  );

  /* ─── Derived ──────────────────────────────────────────────── */

  const poolById = useMemo(() => new Map((page?.pool ?? []).map((q) => [q.id, q])), [page]);
  const sorted = useMemo(() => sortItems(draft.items).filter((it) => poolById.has(it.qid)), [draft.items, poolById]);
  const onPaper = useMemo(() => new Set(draft.items.map((x) => x.qid)), [draft.items]);
  const errors = useMemo(() => validate(draft.items), [draft.items]);
  const hasErrors = Object.keys(errors).length > 0;

  const total = Number(draft.totalMark);
  const marks = sorted.reduce((s, it) => s + (poolById.get(it.qid)?.marks ?? 0), 0);
  const totalValid = Number.isFinite(total) && total > 0 && total <= 1000;
  const totalOk = totalValid && sorted.length > 0 && Math.abs(marks - total) < 0.001;

  const coverage = useMemo(
    () =>
      (page?.clos ?? []).map((clo) => ({
        ...clo,
        draftMarks: sorted.reduce(
          (s, it) => s + (poolById.get(it.qid)?.clos.filter((c) => c.clo_id === clo.clo_id).reduce((a, c) => a + c.marks, 0) ?? 0),
          0,
        ),
      })),
    [page, sorted, poolById],
  );
  const uncovered = coverage.filter((c) => c.draftMarks === 0);

  const submittedSections = (page?.sections ?? []).filter((s) => s.status === "Submitted");
  const visiblePool = (page?.pool ?? []).filter((q) => sectionFilter === "all" || String(q.sessioncourse_id) === sectionFilter);

  /* ─── Draft editing ────────────────────────────────────────── */

  const change = (fn: (items: DraftItem[]) => DraftItem[]) => {
    setDraft((d) => ({ ...d, items: fn(d.items) }));
    setIsDirty(true);
  };

  const addQuestion = (q: PoolQuestion) =>
    change((items) => [...items, { qid: q.id, number: Math.max(0, ...items.map((x) => x.number)) + 1, part: "" }]);

  const removeQuestion = (qid: number) =>
    change((items) => {
      const removed = items.find((x) => x.qid === qid);
      const rest = items.filter((x) => x.qid !== qid);
      return compact(removed ? relabel(rest, removed.number) : rest);
    });

  const setNumber = (qid: number, value: string) =>
    change((items) => items.map((x) => (x.qid === qid ? { ...x, number: Number(value) || 0 } : x)));

  const setPart = (qid: number, value: string) =>
    change((items) => items.map((x) => (x.qid === qid ? { ...x, part: normPart(value) } : x)));

  /** Make this question a part of the question above it (1 → 1a, 1b). */
  const joinPrevious = (index: number) => {
    const prev = sorted[index - 1];
    const cur = sorted[index];
    if (!prev || !cur) return;
    change((items) =>
      compact(relabel(items.map((x) => (x.qid === cur.qid ? { ...x, number: prev.number } : x)), prev.number)),
    );
  };

  /** Take a part out into its own question number (at the end). */
  const splitOut = (qid: number) =>
    change((items) => {
      const item = items.find((x) => x.qid === qid);
      if (!item) return items;
      const next = Math.max(0, ...items.map((x) => x.number)) + 1;
      return compact(relabel(items.map((x) => (x.qid === qid ? { ...x, number: next, part: "" } : x)), item.number));
    });

  const renumber = () => change(compact);

  /* ─── Server actions ───────────────────────────────────────── */

  const doSave = async () => {
    if (!page) return;
    if (!totalValid) return toast.warning("Enter a total mark between 0 and 1000.");
    if (hasErrors) return toast.warning("Fix the highlighted question numbers first.");
    setBusy("save");
    try {
      const result = await savePaper({
        teacher_id: teacherId,
        committee_id: committeeId,
        course_id: courseId,
        exam_type: examType,
        total_mark: total,
        instructions: draft.instructions,
        questions: sorted.map((it) => ({ assessment_question_id: it.qid, question_number: it.number, part_label: it.part })),
      });
      applyPage(result.data);
      toast.success(result.message);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  const doPropose = async () => {
    setConfirm("");
    if (!totalValid) return toast.warning("Enter a total mark between 0 and 1000.");
    setBusy("propose");
    try {
      const result = await proposePaper(teacherId, committeeId, courseId, examType, total);
      setDraft((d) => ({
        ...d,
        items: result.data.questions.map((q) => ({ qid: q.assessment_question_id, number: q.question_number, part: q.part_label })),
      }));
      setIsDirty(true);
      if (result.data.uncovered_clos.length || result.data.question_marks !== total) toast.warning(result.message);
      else toast.success(`${result.message} Review it, then save.`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  const askFinalize = () => {
    if (isDirty) return toast.warning("Save the draft before finalizing.");
    if (!page?.paper.id) return toast.warning("Save the paper before finalizing.");
    if (!totalOk) return toast.warning(`Question marks (${fmt(marks)}) must equal the total (${fmt(total)}).`);
    setConfirm("finalize");
  };

  const doFinalize = async () => {
    if (!page) return;
    setBusy("finalize");
    try {
      const result = await finalizePaper(teacherId, page.paper.id);
      applyPage(result.data);
      setConfirm("");
      toast.success(result.message);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  /* ─── Render ───────────────────────────────────────────────── */

  const backButton = (
    <CustomButton variant="outline" size="sm" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} onClick={() => navigate(backTo)}>
      Courses
    </CustomButton>
  );

  if (!committeeId || !courseId || !examType) {
    return (
      <CardBox variant="flat">
        <div className="flex flex-col items-center py-10 gap-3 text-center">
          <p className="text-xs text-slate-500">No paper selected.</p>
          <CustomButton variant="outline" size="sm" onClick={() => navigate("/my-committees")}>
            My Committees
          </CustomButton>
        </div>
      </CardBox>
    );
  }

  if (isLoading && !page) {
    return (
      <div className="flex justify-center py-20">
        <SpinLoader size="lg" />
      </div>
    );
  }

  if (loadError || !page) {
    return (
      <CardBox variant="flat">
        <div className="flex flex-col items-center py-10 gap-3 text-center">
          <AlertTriangle className="w-6 h-6 text-amber-500" />
          <p className="text-xs text-slate-600 dark:text-slate-300">{loadError || "Paper not found."}</p>
          {backButton}
        </div>
      </CardBox>
    );
  }

  const finalized = page.paper.status === "Finalized";

  return (
    <div className="space-y-5 animate-in fade-in-50 duration-200">
      {/* ── Header ── */}
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {page.display_name} · {page.coursecode}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <Chip tone="indigo">{page.coursename}</Chip>
            <Chip>{page.examname || page.sessionname}</Chip>
            {page.exam_date && (
              <Chip>
                {page.exam_date}
                {page.exam_time ? ` · ${page.exam_time}` : ""}
              </Chip>
            )}
            {page.my_role === "Chairman" ? (
              <Chip tone="amber">
                <Crown className="w-3 h-3" /> Chairman
              </Chip>
            ) : (
              <Chip>{page.my_role} · view only</Chip>
            )}
            {finalized ? (
              <Chip tone="emerald">
                <Lock className="w-3 h-3" /> Finalized {formatDateTime(page.paper.finalized_at)}
                {page.paper.finalized_by ? ` by ${page.paper.finalized_by}` : ""}
              </Chip>
            ) : (
              <Chip tone={page.paper.id ? "amber" : "slate"}>{page.paper.id ? "Draft saved" : "Not saved yet"}</Chip>
            )}
            {isDirty && <Chip tone="amber">Unsaved changes</Chip>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {backButton}
          <CustomButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void load(true)}
            disabled={isLoading || isDirty}
            title={isDirty ? "Save your changes first" : undefined}>
            Refresh
          </CustomButton>
          <CustomButton
            variant="outline"
            size="sm"
            leftIcon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => setShowPreview(true)}
            disabled={sorted.length === 0}>
            Preview
          </CustomButton>
          {canEdit && (
            <>
              <CustomButton
                variant="outline"
                size="sm"
                leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                isLoading={busy === "propose"}
                disabled={!!busy || page.pool.length === 0}
                onClick={() => (sorted.length ? setConfirm("propose") : void doPropose())}>
                Propose
              </CustomButton>
              <CustomButton
                size="sm"
                leftIcon={<Save className="w-3.5 h-3.5" />}
                isLoading={busy === "save"}
                disabled={!!busy || !isDirty}
                onClick={() => void doSave()}>
                Save draft
              </CustomButton>
              <CustomButton
                variant="success"
                size="sm"
                leftIcon={<Lock className="w-3.5 h-3.5" />}
                disabled={!!busy}
                onClick={askFinalize}>
                Finalize
              </CustomButton>
            </>
          )}
        </div>
      </div>

      {/* ── Section status ── */}
      <div className="flex flex-wrap items-center gap-2 -mt-1">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Sections:</span>
        {page.sections.map((s) => (
          <Chip
            key={s.sessioncourse_id}
            tone={s.status === "Submitted" ? "emerald" : s.status === "Draft" ? "amber" : "slate"}
            title={s.submitted_at ? `Submitted ${formatDateTime(s.submitted_at)}` : undefined}>
            {s.section} · {s.teacher} · {s.status}
            {s.status === "Submitted" ? ` (${s.question_count} Q)` : ""}
          </Chip>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ═══ Question pool ═══ */}
        <CardBox
          className="lg:col-span-5"
          title="Submitted questions"
          subtitle={`${page.pool.length} question${page.pool.length === 1 ? "" : "s"} from ${submittedSections.length} section${
            submittedSections.length === 1 ? "" : "s"
          }`}
          icon={<FileStack className="w-4 h-4 text-indigo-500" />}
          headerAction={
            submittedSections.length > 1 ? (
              <SelectInput
                size="sm"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                options={[
                  { value: "all", label: "All sections" },
                  ...submittedSections.map((s) => ({ value: String(s.sessioncourse_id), label: `Section ${s.section}` })),
                ]}
              />
            ) : undefined
          }>
          {page.pool.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              No section has submitted its questions yet. Moderation can start as soon as one does.
            </p>
          ) : (
            <div className="space-y-3 lg:max-h-[calc(100vh-16rem)] lg:overflow-y-auto pr-1">
              {visiblePool.map((q) => {
                const added = onPaper.has(q.id);
                return (
                  <div
                    key={q.id}
                    className={`rounded-lg border p-3 space-y-2 ${
                      added
                        ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-800"
                    }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip tone="indigo">Sec {q.section}</Chip>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Q {q.question_no}</span>
                        <Chip tone="indigo">
                          <span className="font-mono">{fmt(q.marks)}</span> marks
                        </Chip>
                        <CloChips clos={q.clos} />
                      </div>
                      {added ? (
                        <Chip tone="emerald">
                          <CheckCircle2 className="w-3 h-3" /> On paper
                        </Chip>
                      ) : (
                        canEdit && (
                          <CustomButton size="xs" variant="outline" leftIcon={<Plus className="w-3 h-3" />} onClick={() => addQuestion(q)}>
                            Add
                          </CustomButton>
                        )
                      )}
                    </div>
                    <QuestionBody q={q} committeeId={committeeId} teacherId={teacherId} small />
                    <p className="text-[10px] text-slate-400">{q.teacher}</p>
                  </div>
                );
              })}
            </div>
          )}
        </CardBox>

        {/* ═══ Final paper ═══ */}
        <div className="lg:col-span-7 space-y-5">
          <CardBox
            title="Final paper"
            subtitle="Every question is compulsory. Group parts under one question number (1a, 1b)."
            icon={<FileStack className="w-4 h-4 text-emerald-500" />}
            headerAction={
              canEdit && sorted.length > 1 ? (
                <CustomButton variant="ghost" size="xs" onClick={renumber}>
                  Renumber 1, 2, 3…
                </CustomButton>
              ) : undefined
            }>
            <div className="space-y-4">
              {/* Total + checks */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <TextInput
                  label="Total marks"
                  type="number"
                  size="sm"
                  min={1}
                  max={1000}
                  step="0.5"
                  value={draft.totalMark}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setDraft((d) => ({ ...d, totalMark: e.target.value }));
                    setIsDirty(true);
                  }}
                />
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Checks</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Chip tone={totalOk ? "emerald" : "rose"}>
                      {totalOk ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                      Questions {fmt(marks)} / {totalValid ? fmt(total) : "?"} marks
                    </Chip>
                    {coverage.map((c) => (
                      <Chip key={c.clo_id} tone={c.draftMarks > 0 ? "emerald" : c.pool_marks > 0 ? "rose" : "slate"} title={c.description}>
                        {c.course_outcome} · {c.draftMarks > 0 ? fmt(c.draftMarks) : c.pool_marks > 0 ? "not covered" : "no questions"}
                      </Chip>
                    ))}
                  </div>
                  {uncovered.length > 0 && sorted.length > 0 && (
                    <span className="text-[10px] text-rose-600 dark:text-rose-400">
                      {uncovered.map((c) => c.course_outcome).join(", ")} {uncovered.length === 1 ? "has" : "have"} no question on
                      the paper.
                    </span>
                  )}
                </div>
              </div>

              <Textarea
                label="Instructions"
                rows={2}
                maxLength={1000}
                value={draft.instructions}
                disabled={!canEdit}
                onChange={(e) => {
                  setDraft((d) => ({ ...d, instructions: e.target.value }));
                  setIsDirty(true);
                }}
              />

              {/* Questions */}
              {sorted.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {canEdit
                      ? "No questions yet. Add them from the submitted questions, or use Propose."
                      : "The chairman has not added questions yet."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sorted.map((it, index) => {
                    const q = poolById.get(it.qid)!;
                    const groupSize = sorted.filter((x) => x.number === it.number).length;
                    const error = errors[it.qid];
                    return (
                      <div
                        key={it.qid}
                        className={`rounded-lg border overflow-hidden ${
                          error ? "border-rose-300 dark:border-rose-800" : "border-slate-200 dark:border-slate-800"
                        }`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 dark:bg-slate-800/40">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center justify-center min-w-10 h-7 px-2 rounded-md bg-emerald-600 text-white text-xs font-bold">
                              {it.number}
                              {it.part}
                            </span>
                            {canEdit && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                Q
                                <input
                                  aria-label="Question number"
                                  className={`${smallInput} w-12`}
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={it.number || ""}
                                  onChange={(e) => setNumber(it.qid, e.target.value)}
                                />
                                Part
                                <input
                                  aria-label="Part"
                                  className={`${smallInput} w-12`}
                                  value={it.part}
                                  placeholder="—"
                                  maxLength={6}
                                  onChange={(e) => setPart(it.qid, e.target.value)}
                                />
                              </span>
                            )}
                            <Chip tone="indigo">
                              <span className="font-mono">{fmt(q.marks)}</span> marks
                            </Chip>
                            <CloChips clos={q.clos} />
                            <span className="text-[10px] text-slate-400">
                              from Sec {q.section} · Q {q.question_no}
                            </span>
                          </div>
                          {canEdit && (
                            <div className="flex items-center gap-1">
                              {index > 0 && sorted[index - 1].number !== it.number && (
                                <CustomButton
                                  variant="ghost"
                                  size="xs"
                                  leftIcon={<Merge className="w-3 h-3" />}
                                  title={`Make this a part of question ${sorted[index - 1].number}`}
                                  onClick={() => joinPrevious(index)}>
                                  Part of Q{sorted[index - 1].number}
                                </CustomButton>
                              )}
                              {groupSize > 1 && (
                                <CustomButton
                                  variant="ghost"
                                  size="xs"
                                  leftIcon={<Split className="w-3 h-3" />}
                                  title="Make this its own question"
                                  onClick={() => splitOut(it.qid)}>
                                  Separate
                                </CustomButton>
                              )}
                              <CustomButton
                                variant="ghost"
                                size="xs"
                                className="text-rose-600 dark:text-rose-400"
                                leftIcon={<Trash2 className="w-3 h-3" />}
                                onClick={() => removeQuestion(it.qid)}>
                                Remove
                              </CustomButton>
                            </div>
                          )}
                        </div>
                        {error && <p className="px-3 pt-2 text-[11px] text-rose-600 dark:text-rose-400">{error}</p>}
                        <div className="p-3">
                          <QuestionBody q={q} committeeId={committeeId} teacherId={teacherId} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CardBox>
        </div>
      </div>

      {/* ── Preview ── */}
      <Modal isOpen={showPreview} onClose={() => setShowPreview(false)} size="xl" title="Paper preview" closeOnEsc>
        <div className="bg-white text-slate-900 rounded-lg border border-slate-200 p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1 border-b border-slate-200 pb-4">
            <p className="text-sm font-bold uppercase tracking-wide">{page.examname || page.sessionname}</p>
            <p className="text-sm font-semibold">{page.display_name} Examination</p>
            <p className="text-sm">
              {page.coursecode} — {page.coursename}
            </p>
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-slate-600 pt-1">
              <span>{page.program} · Semester {page.semester}</span>
              {page.exam_date && <span>Date: {page.exam_date}</span>}
              {page.exam_time && <span>Time: {page.exam_time}</span>}
              <span className="font-semibold text-slate-900">Full marks: {totalValid ? fmt(total) : "—"}</span>
            </div>
          </div>
          {draft.instructions && <p className="text-xs italic text-slate-600">{draft.instructions}</p>}
          <div className="space-y-4">
            {Array.from(new Set(sorted.map((x) => x.number))).map((number) => {
              const group = sorted.filter((x) => x.number === number);
              const groupMarks = group.reduce((s, it) => s + (poolById.get(it.qid)?.marks ?? 0), 0);
              const whole = group.length === 1 && !group[0].part;
              return (
                <div key={number} className="space-y-2">
                  <div className="flex gap-3">
                    <span className="text-sm font-bold w-6 shrink-0">{number}.</span>
                    <div className="flex-1 min-w-0">
                      {whole ? (
                        <QuestionBody q={poolById.get(group[0].qid)!} committeeId={committeeId} teacherId={teacherId} />
                      ) : (
                        <div className="space-y-3">
                          {group.map((it) => (
                            <div key={it.qid} className="flex gap-2">
                              <span className="text-sm font-semibold w-7 shrink-0">({it.part})</span>
                              <div className="flex-1 min-w-0">
                                <QuestionBody q={poolById.get(it.qid)!} committeeId={committeeId} teacherId={teacherId} />
                              </div>
                              <span className="text-xs font-semibold w-8 text-right shrink-0">{fmt(poolById.get(it.qid)!.marks)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-semibold w-8 text-right shrink-0">{whole ? fmt(groupMarks) : ""}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-center text-[10px] text-slate-400 pt-2 border-t border-slate-200">
            {sorted.length} question item{sorted.length === 1 ? "" : "s"} · {fmt(marks)} marks
            {isDirty ? " · unsaved changes" : finalized ? " · finalized" : ""}
          </p>
        </div>
      </Modal>

      {/* ── Confirmations ── */}
      <ConfirmModal
        isOpen={confirm === "propose"}
        onClose={() => setConfirm("")}
        onConfirm={() => void doPropose()}
        title="Replace with a proposal?"
        message="The system will suggest a paper that covers every CLO at least once and fills up to the total. It replaces the questions currently on the draft (nothing is saved until you click Save draft)."
        confirmText="Propose"
      />
      <ConfirmModal
        isOpen={confirm === "finalize"}
        onClose={() => busy !== "finalize" && setConfirm("")}
        onConfirm={() => void doFinalize()}
        title="Finalize the paper?"
        message={`Finalize ${page.coursecode} ${page.display_name} with ${sorted.length} question items (${fmt(marks)} marks)?${
          uncovered.length ? ` ${uncovered.map((c) => c.course_outcome).join(", ")} will have no question.` : ""
        } After finalizing, nobody can change the paper.`}
        confirmText="Finalize"
        confirmVariant="success"
        isLoading={busy === "finalize"}
      />
      <ConfirmModal
        isOpen={blocker.state === "blocked"}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
        title="Leave without saving?"
        message="Your changes to this paper are not saved. They will be lost if you leave this page."
        confirmText="Leave"
        cancelText="Stay"
        confirmVariant="danger"
      />
    </div>
  );
};

export default ModerationPaperPage;
