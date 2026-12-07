import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileQuestion,
  ImagePlus,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import {
  CardBox,
  ConfirmModal,
  CustomButton,
  SpinLoader,
} from "@/components/ui";
// Heavy (jQuery + editor): imported directly, as the UI kit recommends.
import { Summernote, type SummernoteToolbar } from "@/components/ui/Summernote";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import {
  deleteQuestionImage,
  getQuestionExams,
  getQuestionImage,
  saveQuestion,
  submitQuestionExam,
  uploadQuestionImage,
  type QuestionCategory,
  type QuestionContent,
  type QuestionExam,
  type QuestionSection,
} from "@/services/questionService";

/* ═══════════════════════════════════════════════════════════════
   Constants + helpers
   ═══════════════════════════════════════════════════════════════ */

// Only what the server keeps: no fonts, colours, links or inline pictures
// (the diagram is uploaded separately, one per question).
const QUESTION_TOOLBAR: SummernoteToolbar = [
  ["style", ["style"]],
  ["font", ["bold", "italic", "underline", "strikethrough", "superscript", "subscript", "clear"]],
  ["para", ["ul", "ol"]],
  ["insert", ["table", "hr"]],
  ["view", ["fullscreen"]],
];
const QUESTION_STYLE_TAGS = ["p", "h3", "h4", "blockquote", "pre"];

// Empty editors start with a paragraph so typed text is wrapped in <p>.
const EMPTY_EDITOR_HTML = "<p><br></p>";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const fmt = (n: number) => String(Number(Number(n).toFixed(2)));

const formatDateTime = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

// Put a refreshed question back into the section and recount its exam.
const replaceQuestion = (
  section: QuestionSection,
  question: QuestionContent,
): QuestionSection => ({
  ...section,
  categories: section.categories.map((c) => {
    if (!c.exam || c.exam.id !== question.tbl_assessment_id) return c;
    const questions = c.exam.questions.map((q) => (q.id === question.id ? question : q));
    return {
      ...c,
      exam: {
        ...c.exam,
        questions,
        written_count: questions.filter((q) => q.is_written === 1).length,
      },
    };
  }),
});

/* ═══════════════════════════════════════════════════════════════
   Small UI pieces
   ═══════════════════════════════════════════════════════════════ */

const Chip: React.FC<{
  tone?: "slate" | "indigo" | "emerald" | "amber" | "rose" | "sky";
  children: React.ReactNode;
  className?: string;
}> = ({ tone = "slate", children, className = "" }) => {
  const tones = {
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
};

/** Loads a question's diagram through the API (images are not public). */
const QuestionImage: React.FC<{
  questionId: number;
  teacherId: number;
  version: string;
}> = ({ questionId, teacherId, version }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setFailed(false);
    getQuestionImage(questionId, teacherId, version)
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
  }, [questionId, teacherId, version]);

  if (failed) {
    return <p className="text-[11px] text-rose-500">Could not load the image.</p>;
  }
  if (!url) {
    return (
      <div className="flex items-center justify-center w-40 h-24 rounded-lg bg-slate-100 dark:bg-slate-800">
        <SpinLoader size="sm" />
      </div>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" title="Open full size">
      <img
        src={url}
        alt="Question diagram"
        className="max-h-64 max-w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
      />
    </a>
  );
};

/* ═══════════════════════════════════════════════════════════════
   One question
   ═══════════════════════════════════════════════════════════════ */

interface QuestionCardProps {
  question: QuestionContent;
  teacherId: number;
  canEdit: boolean;
  isDirty: boolean;
  isSaving: boolean;
  isImageBusy: boolean;
  editorKey: string;
  onChange: (questionId: number, html: string) => void;
  onSave: (question: QuestionContent) => void;
  onDiscard: (question: QuestionContent) => void;
  onUploadImage: (question: QuestionContent, file: File) => void;
  onRemoveImage: (question: QuestionContent) => void;
}

const QuestionCard: React.FC<QuestionCardProps> = ({
  question: q,
  teacherId,
  canEdit,
  isDirty,
  isSaving,
  isImageBusy,
  editorKey,
  onChange,
  onSave,
  onDiscard,
  onUploadImage,
  onRemoveImage,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  // Summernote reports its initial content as a change while it sets up
  // (and its set-up runs before this card's effects). Only edits made to
  // this editor instance after it settled count as unsaved changes.
  const readyKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      readyKeyRef.current = editorKey;
    }, 300);
    return () => window.clearTimeout(timer);
  }, [editorKey]);

  const handleEditorChange = useCallback(
    (html: string) => {
      if (readyKeyRef.current === editorKey) onChange(q.id, html);
    },
    [onChange, q.id, editorKey],
  );

  const status = q.is_locked
    ? <Chip tone="rose"><Lock className="w-3 h-3" /> Submitted</Chip>
    : isDirty
      ? <Chip tone="amber">Unsaved changes</Chip>
      : q.is_written
        ? <Chip tone="emerald"><CheckCircle2 className="w-3 h-3" /> Written</Chip>
        : <Chip>Not written</Chip>;

  return (
    <div
      className={`rounded-lg border overflow-hidden ${
        isDirty
          ? "border-amber-300 dark:border-amber-700"
          : "border-slate-200 dark:border-slate-800"
      }`}>
      {/* Question header: number, CLOs, marks, status */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center min-w-9 h-7 px-2 rounded-md bg-indigo-600 text-white text-xs font-bold">
            Q {q.original_question_no}
          </span>
          {q.clos.map((c) => (
            <Chip key={c.id} tone="sky">
              {c.clo}
              <span className="font-mono text-sky-900 dark:text-sky-100">· {fmt(c.max_marks)}</span>
            </Chip>
          ))}
          <Chip tone="indigo">
            <span className="font-mono">{fmt(q.max_marks)}</span> marks
          </Chip>
        </div>
        {status}
      </div>

      <div className="p-4 space-y-3">
        {/* Text */}
        {canEdit ? (
          <div className="question-editor">
            <Summernote
              key={editorKey}
              value={q.content_html || EMPTY_EDITOR_HTML}
              defaultValue={EMPTY_EDITOR_HTML}
              onChange={handleEditorChange}
              placeholder={`Write question ${q.original_question_no} here...`}
              height={150}
              toolbar={QUESTION_TOOLBAR}
              styleTags={QUESTION_STYLE_TAGS}
            />
          </div>
        ) : q.content_html ? (
          <div
            className="question-content text-sm text-slate-800 dark:text-slate-200 leading-relaxed"
            // Sanitized by the server (allowlisted tags only).
            dangerouslySetInnerHTML={{ __html: q.content_html }}
          />
        ) : (
          !q.has_image && <p className="text-xs text-slate-400 italic">Not written.</p>
        )}

        {/* Diagram */}
        <div className="flex flex-wrap items-end gap-3">
          {q.has_image === 1 && (
            <QuestionImage questionId={q.id} teacherId={teacherId} version={q.updated_at} />
          )}
          {canEdit && (
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={IMAGE_TYPES.join(",")}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onUploadImage(q, file);
                }}
              />
              <CustomButton
                variant="outline"
                size="xs"
                leftIcon={<ImagePlus className="w-3.5 h-3.5" />}
                isLoading={isImageBusy}
                disabled={isImageBusy}
                onClick={() => fileRef.current?.click()}>
                {q.has_image ? "Replace diagram" : "Add diagram"}
              </CustomButton>
              {q.has_image === 1 && (
                <CustomButton
                  variant="ghost"
                  size="xs"
                  className="text-rose-600 dark:text-rose-400"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  disabled={isImageBusy}
                  onClick={() => onRemoveImage(q)}>
                  Remove
                </CustomButton>
              )}
              {!q.has_image && (
                <span className="text-[10px] text-slate-400">PNG, JPEG, GIF or WebP · max 2 MB</span>
              )}
            </div>
          )}
        </div>

        {/* Draft actions */}
        {canEdit && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-slate-400">
              {q.updated_at && q.is_written ? `Last saved ${formatDateTime(q.updated_at)}` : ""}
            </span>
            <div className="flex items-center gap-2">
              {isDirty && (
                <CustomButton
                  variant="ghost"
                  size="xs"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  disabled={isSaving}
                  onClick={() => onDiscard(q)}>
                  Discard
                </CustomButton>
              )}
              <CustomButton
                size="xs"
                leftIcon={<Save className="w-3.5 h-3.5" />}
                isLoading={isSaving}
                disabled={!isDirty || isSaving}
                onClick={() => onSave(q)}>
                Save draft
              </CustomButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   Page
   ═══════════════════════════════════════════════════════════════ */

export const MakeQuestionPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const sessionCourseId = Number(params.get("sessioncourse_id")) || 0;
  const teacherId = user?.id ?? 0;

  const [section, setSection] = useState<QuestionSection | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Unsaved editor HTML per question id (present = has unsaved changes).
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  // Bumped to remount an editor (discard / reload).
  const [editorNonce, setEditorNonce] = useState<Record<number, number>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [imageBusyId, setImageBusyId] = useState<number | null>(null);
  const [submitTarget, setSubmitTarget] = useState<QuestionExam | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const editable = section?.is_editable === 1;
  const dirtyCount = Object.keys(drafts).length;

  /* ─── Loading ──────────────────────────────────────────────── */

  const load = useCallback(
    async (showToast = false) => {
      if (!sessionCourseId || !teacherId) return;
      setIsLoading(true);
      setLoadError("");
      try {
        setSection(await getQuestionExams(sessionCourseId, teacherId));
        setDrafts({});
        setEditorNonce((n) => {
          const next: Record<number, number> = {};
          for (const key of Object.keys(n)) next[Number(key)] = n[Number(key)] + 1;
          return next;
        });
        if (showToast) toast.success("Questions refreshed");
      } catch (err) {
        setLoadError((err as Error).message || "Failed to load questions");
      } finally {
        setIsLoading(false);
      }
    },
    [sessionCourseId, teacherId, toast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  /* ─── Unsaved-change guards ────────────────────────────────── */

  useEffect(() => {
    if (dirtyCount === 0) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyCount]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyCount > 0 && currentLocation.pathname !== nextLocation.pathname,
  );

  /* ─── Question actions ─────────────────────────────────────── */

  const handleChange = useCallback((questionId: number, html: string) => {
    setDrafts((d) => ({ ...d, [questionId]: html }));
  }, []);

  const clearDraft = (questionId: number) =>
    setDrafts((d) => {
      const next = { ...d };
      delete next[questionId];
      return next;
    });

  const applyQuestion = (question: QuestionContent) =>
    setSection((s) => (s ? replaceQuestion(s, question) : s));

  const handleSave = async (q: QuestionContent) => {
    const html = drafts[q.id];
    if (html === undefined) return;
    setSavingId(q.id);
    try {
      const result = await saveQuestion(teacherId, q.id, html);
      applyQuestion(result.data);
      clearDraft(q.id);
      // Show exactly what was stored (the server cleans the HTML).
      setEditorNonce((n) => ({ ...n, [q.id]: (n[q.id] ?? 0) + 1 }));
      toast.success(`Q ${q.original_question_no}: ${result.message}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingId(null);
    }
  };

  const handleDiscard = (q: QuestionContent) => {
    clearDraft(q.id);
    setEditorNonce((n) => ({ ...n, [q.id]: (n[q.id] ?? 0) + 1 }));
  };

  const handleUploadImage = async (q: QuestionContent, file: File) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error("Only PNG, JPEG, GIF or WebP images are allowed.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("The image must be 2 MB or smaller.");
      return;
    }
    setImageBusyId(q.id);
    try {
      const result = await uploadQuestionImage(teacherId, q.id, file);
      applyQuestion(result.data);
      toast.success(`Q ${q.original_question_no}: ${result.message}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setImageBusyId(null);
    }
  };

  const handleRemoveImage = async (q: QuestionContent) => {
    setImageBusyId(q.id);
    try {
      const result = await deleteQuestionImage(teacherId, q.id);
      applyQuestion(result.data);
      toast.success(`Q ${q.original_question_no}: ${result.message}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setImageBusyId(null);
    }
  };

  /* ─── Submit ───────────────────────────────────────────────── */

  const askSubmit = (exam: QuestionExam) => {
    if (exam.questions.some((q) => drafts[q.id] !== undefined)) {
      toast.warning("Save or discard your unsaved changes before submitting.");
      return;
    }
    if (exam.written_count < exam.question_count) {
      const missing = exam.questions
        .filter((q) => !q.is_written)
        .map((q) => q.original_question_no)
        .join(", ");
      toast.warning(`Write question${missing.includes(",") ? "s" : ""} ${missing} first.`);
      return;
    }
    setSubmitTarget(exam);
  };

  const handleSubmit = async () => {
    if (!submitTarget) return;
    setIsSubmitting(true);
    try {
      const result = await submitQuestionExam(teacherId, submitTarget.id);
      setSection(result.data);
      toast.success(result.message);
      setSubmitTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  /* ─── Totals ───────────────────────────────────────────────── */

  const totals = useMemo(() => {
    const exams = (section?.categories ?? [])
      .map((c) => c.exam)
      .filter((e): e is QuestionExam => e !== null);
    return {
      questions: exams.reduce((s, e) => s + e.question_count, 0),
      written: exams.reduce((s, e) => s + e.written_count, 0),
      submitted: exams.filter((e) => e.is_submitted === 1).length,
      drafts: exams.filter((e) => e.is_submitted !== 1).length,
      exams: exams.length,
    };
  }, [section]);

  /* ─── Render ───────────────────────────────────────────────── */

  const backButton = (
    <CustomButton
      variant="outline"
      size="sm"
      leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
      onClick={() => navigate("/my-courses")}>
      My Courses
    </CustomButton>
  );

  if (!sessionCourseId) {
    return (
      <CardBox variant="flat">
        <div className="flex flex-col items-center py-10 gap-3 text-center">
          <p className="text-xs text-slate-500">No section selected.</p>
          {backButton}
        </div>
      </CardBox>
    );
  }

  if (isLoading && !section) {
    return (
      <div className="flex justify-center py-20">
        <SpinLoader size="lg" />
      </div>
    );
  }

  if (loadError) {
    return (
      <CardBox variant="flat">
        <div className="flex flex-col items-center py-10 gap-3 text-center">
          <AlertTriangle className="w-6 h-6 text-amber-500" />
          <p className="text-xs text-slate-600 dark:text-slate-300">{loadError}</p>
          {backButton}
        </div>
      </CardBox>
    );
  }

  const renderCategory = (category: QuestionCategory) => {
    const exam = category.exam;

    if (!exam) {
      return (
        <CardBox
          key={category.id}
          title={category.display_name}
          subtitle={`${category.tbl_sessioncourse_column} · not declared`}
          icon={<FileQuestion className="w-4 h-4 text-slate-400" />}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              This section has no {category.display_name} yet. Declare it and its question
              numbers with CLO marks in CLO Entry first.
            </p>
            {editable && (
              <CustomButton
                variant="outline"
                size="xs"
                leftIcon={<ClipboardList className="w-3.5 h-3.5" />}
                onClick={() => navigate(`/clo-enter?sessioncourse_id=${sessionCourseId}`)}>
                Open CLO Entry
              </CustomButton>
            )}
          </div>
        </CardBox>
      );
    }

    const submitted = exam.is_submitted === 1;
    const canEdit = editable && !submitted;
    const percent = exam.question_count
      ? Math.round((exam.written_count / exam.question_count) * 100)
      : 0;
    const over = Number(exam.question_marks) > Number(exam.totalMark);

    return (
      <CardBox
        key={category.id}
        title={
          exam.exam.toLowerCase() === category.display_name.toLowerCase()
            ? category.display_name
            : `${category.display_name} · ${exam.exam}`
        }
        subtitle={`Total ${fmt(exam.totalMark)} · Questions ${fmt(exam.question_marks)}${
          over ? " (includes optional)" : ""
        } · ${exam.written_count}/${exam.question_count} written`}
        icon={<FileQuestion className="w-4 h-4 text-indigo-500" />}
        headerAction={
          submitted ? (
            <Chip tone="emerald">
              <CheckCircle2 className="w-3 h-3" /> Submitted {formatDateTime(exam.submitted_at)}
            </Chip>
          ) : (
            editable && (
              <CustomButton
                variant="success"
                size="xs"
                leftIcon={<Send className="w-3.5 h-3.5" />}
                disabled={exam.question_count === 0}
                onClick={() => askSubmit(exam)}>
                Submit to committee
              </CustomButton>
            )
          )
        }>
        <div className="space-y-4">
          {/* Progress */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  submitted ? "bg-emerald-500" : "bg-indigo-500"
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <span className="text-[10px] font-mono tabular-nums text-slate-500">{percent}%</span>
          </div>

          {submitted && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Lock className="w-3 h-3" />
              Submitted to the exam committee. These questions and their CLO marks can no
              longer be changed.
            </p>
          )}

          {exam.questions.length === 0 ? (
            <p className="text-xs text-slate-400">
              No questions declared. Add question numbers with CLO marks in CLO Entry.
            </p>
          ) : (
            exam.questions.map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                teacherId={teacherId}
                canEdit={canEdit}
                isDirty={drafts[q.id] !== undefined}
                isSaving={savingId === q.id}
                isImageBusy={imageBusyId === q.id}
                editorKey={`${q.id}-${editorNonce[q.id] ?? 0}`}
                onChange={handleChange}
                onSave={handleSave}
                onDiscard={handleDiscard}
                onUploadImage={handleUploadImage}
                onRemoveImage={handleRemoveImage}
              />
            ))
          )}
        </div>
      </CardBox>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Make Question{section ? ` · ${section.coursename}` : ""}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {section && (
              <>
                <Chip tone="indigo">{section.coursecode}</Chip>
                <Chip tone="indigo">Section {section.sectionname}</Chip>
                <Chip>{section.sessionname}</Chip>
                <Chip>
                  {section.program} · Semester {section.semester}
                </Chip>
              </>
            )}
            {totals.exams > 0 && (
              <Chip tone={totals.written === totals.questions ? "emerald" : "sky"}>
                {totals.written}/{totals.questions} written
              </Chip>
            )}
            {!editable && (
              <Chip tone="rose">
                <Lock className="w-3 h-3" /> Session not running — read only
              </Chip>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {backButton}
          <CustomButton
            variant="outline"
            size="sm"
            leftIcon={<ClipboardList className="w-3.5 h-3.5" />}
            onClick={() => navigate(`/clo-enter?sessioncourse_id=${sessionCourseId}`)}>
            CLO Entry
          </CustomButton>
          <CustomButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void load(true)}
            disabled={isLoading || dirtyCount > 0}
            title={dirtyCount > 0 ? "Save or discard your changes first" : undefined}
            isLoading={isLoading}>
            Refresh
          </CustomButton>
        </div>
      </div>

      {editable && totals.drafts > 0 && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-2">
          Write each question and <span className="font-semibold">Save draft</span>. Drafts stay
          editable. When every question is written, <span className="font-semibold">Submit to
          committee</span> locks the exam for moderation.
        </p>
      )}

      {section?.categories.length === 0 ? (
        <CardBox variant="flat">
          <p className="text-xs text-slate-500 text-center py-6">
            This section's MD rule has no Mid Term or Final, so there are no questions to write.
          </p>
        </CardBox>
      ) : (
        section?.categories.map(renderCategory)
      )}

      {/* Submit confirmation */}
      <ConfirmModal
        isOpen={submitTarget !== null}
        onClose={() => !isSubmitting && setSubmitTarget(null)}
        onConfirm={() => void handleSubmit()}
        title="Submit to committee?"
        message={
          submitTarget
            ? `Submit ${submitTarget.exam} (${submitTarget.question_count} questions) to the exam committee? After submitting, you can no longer change these questions or their CLO marks.`
            : ""
        }
        confirmText="Submit"
        confirmVariant="success"
        isLoading={isSubmitting}
      />

      {/* Leaving with unsaved drafts */}
      <ConfirmModal
        isOpen={blocker.state === "blocked"}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
        title="Leave without saving?"
        message={`You have unsaved changes in ${dirtyCount} question${
          dirtyCount === 1 ? "" : "s"
        }. They will be lost if you leave this page.`}
        confirmText="Leave"
        cancelText="Stay"
        confirmVariant="danger"
      />
    </div>
  );
};

export default MakeQuestionPage;
