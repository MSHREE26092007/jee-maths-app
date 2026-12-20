export type Role = 'student' | 'teacher' | 'parent' | 'admin';

export type ClassLevel = 'Class 11' | 'Class 12';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatar: string;
  targetYear: '2025' | '2026' | '2027';
  targetExam: 'JEE Main' | 'JEE Advanced' | 'Both';
  enrolledBatches: string[];
}

export interface VideoLecture {
  id: string;
  title: string;
  durationMinutes: number;
  videoUrl: string; // YouTube embed or direct URL
  thumbnailUrl: string;
  chapterId: string;
  topicName: string;
  facultyName: string;
  facultyCredential: string;
  syncedNotes: SyncedNote[];
  completed?: boolean;
}

export interface SyncedNote {
  timestampSeconds: number;
  timeFormatted: string;
  title: string;
  contentLatex: string;
  keyTakeaway?: string;
}

export interface FormulaSheet {
  id: string;
  title: string;
  chapterId: string;
  classLevel: ClassLevel;
  pdfUrl: string;
  pageCount: number;
  keyFormulasLatex: string[];
}

export interface DPPItem {
  id: string;
  questionNumber: number;
  questionLatex: string;
  options?: string[];
  correctOptionIndex?: number;
  numericalAnswer?: number;
  solutionLatex: string;
  difficulty: 'Easy' | 'Medium' | 'Challenging (JEE Adv)';
}

export interface DPP {
  id: string;
  title: string;
  chapterId: string;
  totalQuestions: number;
  estimatedMinutes: number;
  questions: DPPItem[];
  pdfUrl?: string;
}

export interface Chapter {
  id: string;
  title: string;
  classLevel: ClassLevel;
  slug: string;
  description: string;
  weightagePercent: number; // e.g. 10% in JEE
  importanceBadge: 'Critical' | 'High' | 'Medium';
  topicsCount: number;
  lectures: VideoLecture[];
  formulaSheets: FormulaSheet[];
  dpps: DPP[];
  progressPercent: number;
  colorAccent: string;
}

export interface DoubtQuestion {
  id: string;
  chapterId: string;
  lectureId?: string;
  timestampSeconds?: number;
  studentName: string;
  studentAvatar: string;
  questionLatex: string;
  createdAt: string;
  upvotes: number;
  resolved: boolean;
  replies: DoubtReply[];
}

export interface DoubtReply {
  id: string;
  authorName: string;
  authorRole: 'Teacher' | 'Mentor' | 'Student';
  authorAvatar: string;
  replyLatex: string;
  createdAt: string;
  isOfficialAnswer: boolean;
}

export interface LiveClass {
  id: string;
  title: string;
  chapter: string;
  classLevel: ClassLevel;
  teacherName: string;
  scheduledTime: string; // ISO string
  durationMinutes: number;
  meetingUrl: string;
  status: 'Upcoming' | 'Live Now' | 'Completed';
  registeredCount: number;
  agendaLatex: string[];
}

export type QuestionType = 'SINGLE_MCQ' | 'MULTI_MCQ' | 'NUMERICAL';

export interface CBTQuestion {
  id: string;
  examId: string;
  questionNumber: number;
  section: 'Section A (MCQ)' | 'Section B (Numerical)';
  type: QuestionType;
  chapter: string;
  difficulty: 'Moderate' | 'Challenging' | 'Advanced';
  questionLatex: string;
  options?: {
    id: string;
    textLatex: string;
  }[];
  correctOptionIds?: string[];
  numericalAnswer?: number;
  tolerance?: number;
  positiveMarks: number;
  negativeMarks: number;
  solutionLatex: string;
  solutionSummary: string;
}

export type QuestionState = 
  | 'NOT_VISITED'
  | 'NOT_ANSWERED'
  | 'ANSWERED'
  | 'MARKED_FOR_REVIEW'
  | 'ANSWERED_AND_MARKED_FOR_REVIEW';

export interface CBTExam {
  id: string;
  title: string;
  pattern: 'JEE Main' | 'JEE Advanced';
  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
  classFocus: 'Class 11' | 'Class 12' | 'Full Syllabus';
  description: string;
  sections: {
    name: string;
    description: string;
    questionIds: string[];
    mandatoryToAttempt?: number;
  }[];
  questions: CBTQuestion[];
}

export interface StudentExamResponse {
  questionId: string;
  state: QuestionState;
  selectedOptionIds: string[];
  numericalValue?: string;
  timeSpentSeconds: number;
}

export interface CBTExamResult {
  attemptId: string;
  examId: string;
  examTitle: string;
  timestamp: string;
  timeTakenSeconds: number;
  totalMarksScored: number;
  maxMarks: number;
  accuracyPercent: number;
  percentileProjected: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  responses: Record<string, StudentExamResponse>;
}
