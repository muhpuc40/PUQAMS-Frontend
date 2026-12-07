import axios from 'axios';
import apiClient from '@/Axios/axiosConfig';

/* ─── Types ───────────────────────────────────────────────────── */

export type ExamType = 'Mid_Term' | 'Final';
export type PaperStatus = '' | 'Draft' | 'Finalized';
/** "Administrator" = admin of the program's department (view only). */
export type ModerationRole = 'Chairman' | 'Member' | 'Administrator';

export interface ModerationCourseExam {
    exam_type: ExamType;
    display_name: string;
    sections_total: number;
    sections_declared: number;
    sections_submitted: number;
    paper_id: number;
    paper_status: PaperStatus;
    paper_question_count: number;
    paper_marks: number;
    total_mark: number;
    exam_date: string;
}

export interface ModerationCourse {
    tbl_course_id: number;
    coursecode: string;
    coursename: string;
    coursetype: string;
    section_count: number;
    exams: ModerationCourseExam[];
}

export interface ModerationCommittee {
    committee_id: number;
    tbl_session_id: number;
    sessionname: string;
    examname: string;
    program: string;
    department: string;
    semester: number;
    my_role: ModerationRole;
    can_edit: number;
    is_running: number;
    courses: ModerationCourse[];
}

export interface ModerationSection {
    sessioncourse_id: number;
    section: string;
    teacher: string;
    status: 'Not declared' | 'Draft' | 'Submitted';
    question_count: number;
    submitted_at: string;
}

export interface ModerationClo {
    clo_id: number;
    course_outcome: string;
    description: string;
    pool_marks: number;
    paper_marks: number;
}

export interface ModerationQuestionClo {
    clo_id: number;
    course_outcome: string;
    marks: number;
}

/** A submitted section question in the pool. */
export interface PoolQuestion {
    id: number;
    sessioncourse_id: number;
    section: string;
    teacher: string;
    question_no: string;
    ordering: number;
    marks: number;
    clos: ModerationQuestionClo[];
    content_html: string;
    has_image: number;
    updated_at: string;
    in_paper: number;
}

export interface PaperQuestion {
    assessment_question_id: number;
    question_number: number;
    part_label: string;
    display_no: string;
    ordering: number;
    marks: number;
    section: string;
    question_no: string;
    clos: ModerationQuestionClo[];
    content_html: string;
    has_image: number;
    updated_at: string;
}

export interface ModerationPaper {
    id: number;
    status: 'Draft' | 'Finalized';
    total_mark: number;
    default_total_mark: number;
    instructions: string;
    finalized_at: string;
    finalized_by: string;
    updated_at: string;
    questions: PaperQuestion[];
    question_marks: number;
    is_total_ok: number;
    uncovered_clos: string[];
}

export interface ModerationPaperPage {
    committee_id: number;
    sessionname: string;
    examname: string;
    program: string;
    semester: number;
    my_role: ModerationRole;
    can_edit: number;
    is_running: number;
    tbl_course_id: number;
    coursecode: string;
    coursename: string;
    coursecredit: number;
    exam_type: ExamType;
    display_name: string;
    exam_date: string;
    exam_time: string;
    sections: ModerationSection[];
    clos: ModerationClo[];
    pool: PoolQuestion[];
    paper: ModerationPaper;
}

export interface ModerationProposal {
    total_mark: number;
    question_marks: number;
    covered_clos: string[];
    uncovered_clos: string[];
    questions: PaperQuestion[];
}

export interface SavePaperQuestion {
    assessment_question_id: number;
    question_number: number;
    part_label: string;
}

export interface SavePaperPayload {
    teacher_id: number;
    committee_id: number;
    course_id: number;
    exam_type: ExamType;
    total_mark: number;
    instructions: string;
    questions: SavePaperQuestion[];
}

interface ApiResponse<T> {
    messageCode: number;
    message: string;
    data: T;
}

export interface Result<T> {
    data: T;
    message: string;
}

/* ─── Error helper ────────────────────────────────────────────── */

const toError = async (err: unknown): Promise<Error> => {
    if (axios.isAxiosError(err)) {
        let body = err.response?.data as unknown;
        if (body instanceof Blob) {
            try {
                body = JSON.parse(await body.text());
            } catch {
                body = undefined;
            }
        }
        const apiMessage = (body as { message?: string } | undefined)?.message;
        return new Error(apiMessage || err.message);
    }
    return err instanceof Error ? err : new Error('Request failed');
};

const run = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
        return await fn();
    } catch (err) {
        throw await toError(err);
    }
};

/* ─── Read ────────────────────────────────────────────────────── */

export const getCommitteeCourses = (committeeId: number, teacherId: number) =>
    run(async () => {
        const { data } = await apiClient.get<ApiResponse<ModerationCommittee>>(
            'Moderation/committee_courses',
            { params: { committee_id: committeeId, teacher_id: teacherId } }
        );
        return data.data;
    });

export const getPaper = (committeeId: number, courseId: number, examType: ExamType, teacherId: number) =>
    run(async () => {
        const { data } = await apiClient.get<ApiResponse<ModerationPaperPage>>('Moderation/get_paper', {
            params: { committee_id: committeeId, course_id: courseId, exam_type: examType, teacher_id: teacherId },
        });
        return data.data;
    });

/** A pool question's diagram as a Blob (images are not public files). */
export const getModerationImage = (questionId: number, committeeId: number, teacherId: number, version: string) =>
    run(async () => {
        const { data } = await apiClient.get<Blob>('Moderation/question_image', {
            params: { question_id: questionId, committee_id: committeeId, teacher_id: teacherId, v: version },
            responseType: 'blob',
        });
        return data;
    });

/* ─── Write (chairman) ────────────────────────────────────────── */

export const proposePaper = (
    teacherId: number,
    committeeId: number,
    courseId: number,
    examType: ExamType,
    totalMark: number
) =>
    run(async (): Promise<Result<ModerationProposal>> => {
        const { data } = await apiClient.post<ApiResponse<ModerationProposal>>('Moderation/propose_paper', {
            teacher_id: teacherId,
            committee_id: committeeId,
            course_id: courseId,
            exam_type: examType,
            total_mark: totalMark,
        });
        return { data: data.data, message: data.message };
    });

export const savePaper = (payload: SavePaperPayload) =>
    run(async (): Promise<Result<ModerationPaperPage>> => {
        const { data } = await apiClient.put<ApiResponse<ModerationPaperPage>>('Moderation/save_paper', payload);
        return { data: data.data, message: data.message };
    });

export const finalizePaper = (teacherId: number, paperId: number) =>
    run(async (): Promise<Result<ModerationPaperPage>> => {
        const { data } = await apiClient.post<ApiResponse<ModerationPaperPage>>('Moderation/finalize_paper', {
            teacher_id: teacherId,
            paper_id: paperId,
        });
        return { data: data.data, message: data.message };
    });
