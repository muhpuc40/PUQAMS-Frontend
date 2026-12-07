import axios from 'axios';
import apiClient from '@/Axios/axiosConfig';
import type { QuestionClo } from '@/services/cloEnterService';

/* ─── Types ───────────────────────────────────────────────────── */

export interface QuestionContent {
    id: number;
    tbl_assessment_id: number;
    original_question_no: string;
    ordering: number;
    max_marks: number;
    clos: QuestionClo[];
    /** Server-sanitized HTML; "" until written. */
    content_html: string;
    has_image: number;
    is_written: number;
    is_locked: number;
    /** UTC ISO; changes whenever the text or image changes. */
    updated_at: string;
}

export interface QuestionExam {
    id: number;
    exam: string;
    totalMark: number;
    question_marks: number;
    question_count: number;
    written_count: number;
    is_submitted: number;
    /** UTC ISO; "" while still a draft. */
    submitted_at: string;
    questions: QuestionContent[];
}

export interface QuestionCategory {
    id: number;
    tbl_sessioncourse_column: 'Mid_Term' | 'Final' | string;
    display_name: string;
    max_mark: number;
    /** Null when the exam is not declared in CLO Entry yet. */
    exam: QuestionExam | null;
}

export interface QuestionSection {
    sessioncourse_id: number;
    tbl_session_id: number;
    sessionname: string;
    program: string;
    semester: number;
    coursecode: string;
    coursename: string;
    sectionname: string;
    is_editable: number;
    categories: QuestionCategory[];
}

interface ApiResponse<T> {
    messageCode: number;
    message: string;
    data: T;
}

export interface QuestionResult {
    data: QuestionContent;
    message: string;
}

export interface SectionResult {
    data: QuestionSection;
    message: string;
}

/* ─── Error helper ────────────────────────────────────────────── */

// Surface the API's own message instead of axios' generic one. Blob
// responses (the image call) carry their JSON error as a Blob.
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

export const getQuestionExams = (sessionCourseId: number, teacherId: number) =>
    run(async () => {
        const { data } = await apiClient.get<ApiResponse<QuestionSection>>(
            'Question/get_question_exams',
            { params: { sessioncourse_id: sessionCourseId, teacher_id: teacherId } }
        );
        return data.data;
    });

/** The question's diagram as a Blob (images are not public files). */
export const getQuestionImage = (questionId: number, teacherId: number, version: string) =>
    run(async () => {
        const { data } = await apiClient.get<Blob>('Question/question_image', {
            params: { question_id: questionId, teacher_id: teacherId, v: version },
            responseType: 'blob',
        });
        return data;
    });

/* ─── Write ───────────────────────────────────────────────────── */

export const saveQuestion = (teacherId: number, questionId: number, contentHtml: string) =>
    run(async (): Promise<QuestionResult> => {
        const { data } = await apiClient.put<ApiResponse<QuestionContent>>(
            'Question/save_question',
            { teacher_id: teacherId, question_id: questionId, content_html: contentHtml }
        );
        return { data: data.data, message: data.message };
    });

export const uploadQuestionImage = (teacherId: number, questionId: number, file: File) =>
    run(async (): Promise<QuestionResult> => {
        const form = new FormData();
        form.append('teacher_id', String(teacherId));
        form.append('question_id', String(questionId));
        form.append('image', file);
        const { data } = await apiClient.post<ApiResponse<QuestionContent>>(
            'Question/upload_question_image',
            form,
            { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        return { data: data.data, message: data.message };
    });

export const deleteQuestionImage = (teacherId: number, questionId: number) =>
    run(async (): Promise<QuestionResult> => {
        const { data } = await apiClient.delete<ApiResponse<QuestionContent>>(
            'Question/delete_question_image',
            { params: { question_id: questionId, teacher_id: teacherId } }
        );
        return { data: data.data, message: data.message };
    });

export const submitQuestionExam = (teacherId: number, assessmentId: number) =>
    run(async (): Promise<SectionResult> => {
        const { data } = await apiClient.post<ApiResponse<QuestionSection>>(
            'Question/submit_exam',
            { teacher_id: teacherId, assessment_id: assessmentId }
        );
        return { data: data.data, message: data.message };
    });
