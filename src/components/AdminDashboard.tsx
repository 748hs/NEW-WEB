import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  KeyRound,
  Trash2,
  FileUp,
  Pencil,
  CheckCircle2,
  X,
  Users,
  ClipboardList,
  Award,
  Megaphone,
  Ban,
  ShieldCheck,
  Loader2,
  Sparkles,
  Eye,
} from "lucide-react";
import type {
  Announcement,
  Exam,
  ExamAttempt,
  ExamQuestion,
  UserProfile,
} from "../types";
import {
  createAnnouncement,
  createExam,
  deleteAnnouncement,
  deleteAttempt,
  deleteExam,
  deleteUserRecord,
  listAllUsers,
  seedSampleDrivingExams,
  toggleUserBlocked,
  updateExam,
} from "../services/db";
import { MarkingKeysModal } from "./MarkingKeysModal";
import { PdfUploadPreview } from "./PdfUploadPreview";

interface AdminDashboardProps {
  user: UserProfile;
  exams: Exam[];
  attempts: ExamAttempt[];
  announcements: Announcement[];
  isPhoneMode: boolean;
  hasFirebaseSession: boolean;
  onViewAttempt: (attempt: ExamAttempt) => void;
  onConnectFirebase: () => void;
}

type AdminTab = "exams" | "students" | "results" | "announcements";

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  exams,
  attempts,
  announcements,
  isPhoneMode,
  hasFirebaseSession,
  onViewAttempt,
  onConnectFirebase,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>("exams");
  const [searchTerm, setSearchTerm] = useState("");
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<UserProfile | null>(null);

  // Exam creation / editing
  const [showCreateExam, setShowCreateExam] = useState(false);
  const [showExtractor, setShowExtractor] = useState(false);
  const [editingQuestionsExam, setEditingQuestionsExam] = useState<Exam | null>(null);
  const [markingKeysExam, setMarkingKeysExam] = useState<Exam | null>(null);

  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newCategory, setNewCategory] = useState("Road Signs");
  const [newDuration, setNewDuration] = useState(30);
  const [newPassMark, setNewPassMark] = useState(75);
  const [draftQuestions, setDraftQuestions] = useState<ExamQuestion[]>([]);
  const [savingExam, setSavingExam] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Quick inline edit on exam row/card
  const [quickEditId, setQuickEditId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickDuration, setQuickDuration] = useState(30);
  const [quickPassMark, setQuickPassMark] = useState(75);

  // Announcements
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");
  const [annCategory, setAnnCategory] = useState("Exam Notice");
  const [savingAnn, setSavingAnn] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);

  const loadStudents = async () => {
    setLoadingStudents(true);
    try {
      const list = await listAllUsers();
      setStudents(list);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Unable to load students.");
    } finally {
      setLoadingStudents(false);
    }
  };

  useEffect(() => {
    if (activeTab === "students") {
      void loadStudents();
    }
  }, [activeTab]);

  const filteredExams = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    );
  }, [exams, searchTerm]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [students, searchTerm]);

  const filteredAttempts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return attempts;
    return attempts.filter(
      (a) =>
        a.studentName.toLowerCase().includes(q) ||
        a.studentEmail.toLowerCase().includes(q) ||
        a.examTitle.toLowerCase().includes(q)
    );
  }, [attempts, searchTerm]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSavingExam(true);
    try {
      await createExam(
        {
          title: newTitle,
          description: newDescription,
          category: newCategory,
          durationMinutes: newDuration,
          passMarkPercent: newPassMark,
          published: false,
          questions:
            draftQuestions.length > 0
              ? draftQuestions
              : [
                  {
                    id: `q_${Date.now()}_1`,
                    number: 1,
                    text: "Sample question: What does a red octagonal STOP sign require?",
                    type: "mcq",
                    options: [
                      "Come to a complete standstill",
                      "Slow down only",
                      "Proceed if no pedestrians",
                    ],
                    correctAnswer: "Come to a complete standstill",
                    markingRubric: "1 mark for complete standstill.",
                    expectedResponse: "Come to a complete standstill",
                    marks: 1,
                    explanation: "All wheels must stop behind the stop line.",
                  },
                ],
        },
        user.uid
      );
      setNewTitle("");
      setNewDescription("");
      setDraftQuestions([]);
      setShowCreateExam(false);
      setNotice("Examination created as draft.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to create exam.");
    } finally {
      setSavingExam(false);
    }
  };

  const handleSaveQuickEdit = async (examId: string) => {
    try {
      await updateExam(examId, {
        title: quickTitle,
        durationMinutes: quickDuration,
        passMarkPercent: quickPassMark,
      });
      setQuickEditId(null);
      setNotice("Examination details updated.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to update exam.");
    }
  };

  const handleTogglePublish = async (exam: Exam) => {
    try {
      await updateExam(exam.id, { published: !exam.published });
      setNotice(
        !exam.published
          ? `"${exam.title}" is now published to students.`
          : `"${exam.title}" moved back to draft.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleAddQuestionToExam = () => {
    if (!editingQuestionsExam) return;
    const nextNum = editingQuestionsExam.questions.length + 1;
    const newQ: ExamQuestion = {
      id: `q_${Date.now()}_${nextNum}`,
      number: nextNum,
      text: "",
      type: "mcq",
      options: ["Option A", "Option B", "Option C", "Option D"],
      correctAnswer: "Option A",
      markingRubric: "Award 1 mark for selecting the correct option.",
      expectedResponse: "Option A",
      marks: 1,
      explanation: "",
    };
    setEditingQuestionsExam({
      ...editingQuestionsExam,
      questions: [...editingQuestionsExam.questions, newQ],
    });
  };

  const handleSaveQuestionsEditor = async () => {
    if (!editingQuestionsExam) return;
    setSavingExam(true);
    try {
      await updateExam(editingQuestionsExam.id, {
        questions: editingQuestionsExam.questions,
      });
      setEditingQuestionsExam(null);
      setNotice("Exam questions saved.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to save questions.");
    } finally {
      setSavingExam(false);
    }
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    try {
      const count = await seedSampleDrivingExams(user.uid);
      setNotice(`Seeded ${count} Botswana driving theory practice tests.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to seed sample tests.");
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    setSavingAnn(true);
    try {
      await createAnnouncement(
        {
          title: annTitle,
          message: annMessage,
          category: annCategory,
          published: true,
        },
        user.uid
      );
      setAnnTitle("");
      setAnnMessage("");
      setNotice("Announcement posted.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to post announcement.");
    } finally {
      setSavingAnn(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-[#e9f3fb]">
            Instructor & Administration Portal
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#9cb4cb] mt-0.5">
            Manage Botswana driving theory tests, post-publish marking keys, students, and results.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExtractor(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#132741] text-[#e9f3fb] border border-[#2c394a] hover:border-[#25afd2]"
          >
            <FileUp className="w-3.5 h-3.5 text-[#25afd2]" />
            Import PDF / Word (OCR)
          </button>
          <button
            type="button"
            onClick={() => setShowCreateExam(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#25afd2] text-[#020d20] hover:bg-[#3cc0e1]"
          >
            <Plus className="w-3.5 h-3.5" />
            New Test
          </button>
        </div>
      </div>

      {!hasFirebaseSession && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-[#e2b000] flex flex-wrap items-center justify-between gap-3">
          <span>
            Signed in with Admin Credentials ({user.email}). Connect a verified Google account to sync live cloud database records.
          </span>
          <button
            type="button"
            onClick={onConnectFirebase}
            className="px-3.5 py-1.5 rounded-lg font-semibold bg-[#25afd2] text-[#020d20]"
          >
            Connect Google Session
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-[#6de18b] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a]">
          {[
            { id: "exams" as const, label: "Examinations", icon: <ClipboardList className="w-3.5 h-3.5" /> },
            { id: "students" as const, label: "Students", icon: <Users className="w-3.5 h-3.5" /> },
            { id: "results" as const, label: "All Results Logs", icon: <Award className="w-3.5 h-3.5" /> },
            { id: "announcements" as const, label: "Announcements", icon: <Megaphone className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-[#132741] text-[#e9f3fb] border border-[#25afd2]/50"
                  : "text-slate-600 dark:text-[#9cb4cb] hover:text-slate-900 dark:hover:text-[#e9f3fb]"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
          />
        </div>
      </div>

      {activeTab === "exams" && (
        <div className="space-y-4">
          {exams.length === 0 ? (
            <div className="p-8 rounded-2xl groar-card-surface text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-[#9cb4cb]">
                No driving theory tests created yet.
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedSamples}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#e2b000] text-[#020d20]"
              >
                {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Populate Botswana Sample Tests
              </button>
            </div>
          ) : isPhoneMode ? (
            <div className="space-y-3">
              {filteredExams.map((exam) => {
                const isQuick = quickEditId === exam.id;
                return (
                  <div key={exam.id} className="p-4 rounded-2xl groar-card-surface space-y-3">
                    {isQuick ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={quickTitle}
                          onChange={(e) => setQuickTitle(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg text-xs bg-[#091628] border border-[#2c394a] text-[#e9f3fb]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            value={quickDuration}
                            onChange={(e) => setQuickDuration(Number(e.target.value))}
                            className="px-3 py-2 rounded-lg text-xs bg-[#091628] border border-[#2c394a] text-[#e9f3fb]"
                          />
                          <input
                            type="number"
                            value={quickPassMark}
                            onChange={(e) => setQuickPassMark(Number(e.target.value))}
                            className="px-3 py-2 rounded-lg text-xs bg-[#091628] border border-[#2c394a] text-[#e9f3fb]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setQuickEditId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs border border-[#2c394a] text-[#9cb4cb]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveQuickEdit(exam.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#6de18b] text-[#020d20]"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm text-slate-900 dark:text-[#e9f3fb]">
                              {exam.title}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-[#9cb4cb] mt-0.5">
                              {exam.category} · {exam.questions.length} Qs · {exam.durationMinutes}m · Pass {exam.passMarkPercent}%
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(exam)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                              exam.published
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-[#6de18b]"
                                : "bg-amber-500/15 text-amber-700 dark:text-[#e2b000]"
                            }`}
                          >
                            {exam.published ? "Published" : "Draft"}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-[#2c394a]">
                          <button
                            type="button"
                            onClick={() => {
                              setQuickEditId(exam.id);
                              setQuickTitle(exam.title);
                              setQuickDuration(exam.durationMinutes);
                              setQuickPassMark(exam.passMarkPercent);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#132741] text-[#e9f3fb] border border-[#2c394a]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingQuestionsExam(exam)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#132741] text-[#e9f3fb] border border-[#2c394a]"
                          >
                            Edit Questions
                          </button>
                          <button
                            type="button"
                            onClick={() => setMarkingKeysExam(exam)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#e2b000] text-[#020d20]"
                          >
                            <KeyRound className="w-3 h-3" />
                            Marking Keys
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExam(exam.id)}
                            className="ml-auto p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl groar-card-surface overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 dark:bg-[#091628] border-b border-slate-200 dark:border-[#2c394a] text-xs text-slate-600 dark:text-[#9cb4cb]">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Examination</th>
                    <th className="px-5 py-3.5 font-semibold">Category</th>
                    <th className="px-5 py-3.5 font-semibold text-right">Questions</th>
                    <th className="px-5 py-3.5 font-semibold text-right">Duration</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#2c394a]">
                  {filteredExams.map((exam) => {
                    const isQuick = quickEditId === exam.id;
                    return (
                      <tr key={exam.id} className="hover:bg-slate-100/50 dark:hover:bg-[#091628]/50">
                        <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-[#e9f3fb]">
                          {isQuick ? (
                            <input
                              type="text"
                              value={quickTitle}
                              onChange={(e) => setQuickTitle(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[#091628] border border-[#2c394a] text-[#e9f3fb]"
                            />
                          ) : (
                            exam.title
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-[#9cb4cb]">
                          {exam.category}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-right tabular-nums text-xs">
                          {exam.questions.length}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-right tabular-nums text-xs">
                          {isQuick ? (
                            <input
                              type="number"
                              value={quickDuration}
                              onChange={(e) => setQuickDuration(Number(e.target.value))}
                              className="w-16 px-2 py-1 rounded-lg text-xs bg-[#091628] border border-[#2c394a] text-[#e9f3fb] text-right"
                            />
                          ) : (
                            `${exam.durationMinutes}m`
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(exam)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                              exam.published
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-[#6de18b]"
                                : "bg-amber-500/15 text-amber-700 dark:text-[#e2b000]"
                            }`}
                          >
                            {exam.published ? "Published" : "Draft"}
                          </button>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            {isQuick ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSaveQuickEdit(exam.id)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#6de18b] text-[#020d20]"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickEditId(null)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs border border-[#2c394a] text-[#9cb4cb]"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickEditId(exam.id);
                                    setQuickTitle(exam.title);
                                    setQuickDuration(exam.durationMinutes);
                                    setQuickPassMark(exam.passMarkPercent);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-600 dark:text-[#9cb4cb] hover:bg-slate-200 dark:hover:bg-[#132741]"
                                  title="Edit Exam Details"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingQuestionsExam(exam)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#132741] text-[#e9f3fb] border border-[#2c394a] hover:border-[#25afd2]"
                                >
                                  Edit Questions
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMarkingKeysExam(exam)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#e2b000] text-[#020d20] hover:bg-[#f0bf14]"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  Marking Keys
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteExam(exam.id)}
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                  title="Delete Exam"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "students" && (
        <div className={`grid gap-5 ${isPhoneMode ? "grid-cols-1" : "lg:grid-cols-3"}`}>
          <div className={isPhoneMode ? "" : "lg:col-span-2"}>
            {loadingStudents ? (
              <div className="p-8 rounded-2xl groar-card-surface flex items-center justify-center gap-2 text-sm text-[#9cb4cb]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading students...
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-8 rounded-2xl groar-card-surface text-center text-sm text-slate-500 dark:text-[#9cb4cb]">
                No students found.
              </div>
            ) : isPhoneMode ? (
              <div className="space-y-3">
                {filteredStudents.map((s) => {
                  const sAttempts = attempts.filter((a) => a.studentUid === s.uid);
                  return (
                    <div
                      key={s.uid}
                      onClick={() => setSelectedStudent(s)}
                      className="p-4 rounded-2xl groar-card-surface space-y-2.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-slate-900 dark:text-[#e9f3fb]">
                            {s.displayName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#9cb4cb]">{s.email}</div>
                          <div className="text-[11px] font-mono text-[#25afd2] mt-0.5">
                            {sAttempts.length} {sAttempts.length === 1 ? "attempt" : "attempts"}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            s.blocked ? "text-red-400" : "text-[#6de18b]"
                          }`}
                        >
                          {s.blocked ? "Blocked" : "Active"}
                        </span>
                      </div>
                      <div
                        className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-[#2c394a]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            const nextBlocked = !s.blocked;
                            await toggleUserBlocked(s.uid, nextBlocked);
                            setStudents((prev) =>
                              prev.map((u) => (u.uid === s.uid ? { ...u, blocked: nextBlocked } : u))
                            );
                            if (selectedStudent?.uid === s.uid) {
                              setSelectedStudent({ ...s, blocked: nextBlocked });
                            }
                            setNotice(
                              nextBlocked
                                ? `${s.displayName} has been blocked.`
                                : `${s.displayName} has been unblocked.`
                            );
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            s.blocked
                              ? "bg-emerald-500/15 text-[#6de18b]"
                              : "bg-amber-500/15 text-[#e2b000]"
                          }`}
                        >
                          {s.blocked ? "Unblock User" : "Block User"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(s)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#132741] text-[#e9f3fb] border border-[#2c394a]"
                        >
                          Results ({sAttempts.length})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl groar-card-surface overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-100 dark:bg-[#091628] border-b border-slate-200 dark:border-[#2c394a] text-xs text-slate-600 dark:text-[#9cb4cb]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Learner</th>
                      <th className="px-4 py-3 font-semibold">Email</th>
                      <th className="px-4 py-3 font-semibold text-right">Tests</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#2c394a]">
                    {filteredStudents.map((s) => {
                      const sAttempts = attempts.filter((a) => a.studentUid === s.uid);
                      return (
                        <tr
                          key={s.uid}
                          onClick={() => setSelectedStudent(s)}
                          className={`cursor-pointer hover:bg-slate-100/50 dark:hover:bg-[#091628]/50 ${
                            selectedStudent?.uid === s.uid ? "bg-[#132741]/40" : ""
                          }`}
                        >
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#e9f3fb]">
                            {s.displayName}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-[#9cb4cb]">
                            {s.email}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-right tabular-nums text-[#25afd2]">
                            {sAttempts.length}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span className={s.blocked ? "text-red-400" : "text-[#6de18b]"}>
                              {s.blocked ? "Blocked" : "Active"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div
                              className="inline-flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextBlocked = !s.blocked;
                                  await toggleUserBlocked(s.uid, nextBlocked);
                                  setStudents((prev) =>
                                    prev.map((u) =>
                                      u.uid === s.uid ? { ...u, blocked: nextBlocked } : u
                                    )
                                  );
                                  if (selectedStudent?.uid === s.uid) {
                                    setSelectedStudent({ ...s, blocked: nextBlocked });
                                  }
                                  setNotice(
                                    nextBlocked
                                      ? `${s.displayName} has been blocked.`
                                      : `${s.displayName} has been unblocked.`
                                  );
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                                  s.blocked
                                    ? "bg-emerald-500/15 text-[#6de18b]"
                                    : "bg-amber-500/15 text-[#e2b000]"
                                }`}
                                title={s.blocked ? "Unblock User" : "Block User"}
                              >
                                {s.blocked ? (
                                  <>
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    Unblock
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5" />
                                    Block
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteUserRecord(s.uid);
                                  if (selectedStudent?.uid === s.uid) setSelectedStudent(null);
                                  await loadStudents();
                                }}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl groar-card-surface space-y-4 h-fit">
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-[#e9f3fb]">
              Student Details & Results
            </h3>
            {selectedStudent ? (
              (() => {
                const studentResults = attempts.filter(
                  (a) => a.studentUid === selectedStudent.uid
                );
                const avg =
                  studentResults.length > 0
                    ? Math.round(
                        studentResults.reduce((acc, r) => acc + r.percentage, 0) /
                          studentResults.length
                      )
                    : 0;
                return (
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-[#e9f3fb]">
                        {selectedStudent.displayName}
                      </div>
                      <div className="text-slate-500 dark:text-[#9cb4cb]">
                        {selectedStudent.email}
                      </div>
                    </div>
                    <div className="text-slate-700 dark:text-[#e9f3fb]">
                      Licence Target: {selectedStudent.targetLicenceClass || "Class B"}
                    </div>
                    <div className="text-slate-700 dark:text-[#e9f3fb]">
                      Phone: {selectedStudent.phone || "Not set"}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#2c394a]">
                        <div className="text-[11px] text-slate-500 dark:text-[#9cb4cb]">
                          Attempts
                        </div>
                        <div className="font-mono font-bold text-base text-[#25afd2]">
                          {studentResults.length}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#2c394a]">
                        <div className="text-[11px] text-slate-500 dark:text-[#9cb4cb]">
                          Average Score
                        </div>
                        <div className="font-mono font-bold text-base text-[#6de18b]">
                          {avg}%
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextBlocked = !selectedStudent.blocked;
                          await toggleUserBlocked(selectedStudent.uid, nextBlocked);
                          setStudents((prev) =>
                            prev.map((u) =>
                              u.uid === selectedStudent.uid ? { ...u, blocked: nextBlocked } : u
                            )
                          );
                          setSelectedStudent({ ...selectedStudent, blocked: nextBlocked });
                          setNotice(
                            nextBlocked
                              ? `${selectedStudent.displayName} has been blocked.`
                              : `${selectedStudent.displayName} has been unblocked.`
                          );
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          selectedStudent.blocked
                            ? "bg-emerald-500/15 text-[#6de18b]"
                            : "bg-amber-500/15 text-[#e2b000]"
                        }`}
                      >
                        {selectedStudent.blocked ? "Unblock User" : "Block User"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteUserRecord(selectedStudent.uid);
                          setSelectedStudent(null);
                          await loadStudents();
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/15 text-red-400"
                      >
                        Delete
                      </button>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-[#2c394a] space-y-2">
                      <div className="font-semibold text-slate-700 dark:text-[#e9f3fb]">
                        Exam Results ({studentResults.length})
                      </div>
                      {studentResults.length === 0 ? (
                        <p className="text-slate-500 dark:text-[#9cb4cb]">
                          No exam attempts recorded for this student yet.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {studentResults.map((res) => (
                            <div
                              key={res.id}
                              className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#2c394a] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 dark:text-[#e9f3fb] truncate">
                                  {res.examTitle}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-[#9cb4cb]">
                                  {res.score}/{res.totalMarks} ({res.percentage}%) ·{" "}
                                  {new Date(res.createdAt).toLocaleDateString()}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onViewAttempt(res)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#132741] text-[#e9f3fb] border border-[#2c394a] shrink-0"
                              >
                                <Eye className="w-3 h-3 text-[#25afd2]" />
                                View
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <p className="text-xs text-slate-500 dark:text-[#9cb4cb]">
                Select a student to inspect their exam results and manage access.
              </p>
            )}
          </div>
        </div>
      )}

      {activeTab === "results" && (
        <div>
          {filteredAttempts.length === 0 ? (
            <div className="p-8 rounded-2xl groar-card-surface text-center text-sm text-slate-500 dark:text-[#9cb4cb]">
              No test submissions logged yet.
            </div>
          ) : isPhoneMode ? (
            <div className="space-y-3">
              {filteredAttempts.map((a) => (
                <div key={a.id} className="p-4 rounded-2xl groar-card-surface space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-[#e9f3fb]">
                        {a.studentName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#9cb4cb]">
                        {a.examTitle}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-sm text-[#25afd2]">
                      {a.percentage}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#2c394a] text-xs">
                    <span className="font-mono text-slate-500 dark:text-[#9cb4cb]">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onViewAttempt(a)}
                        className="text-[#25afd2] font-semibold"
                      >
                        View Results
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAttempt(a.id)}
                        className="text-red-400 font-semibold"
                      >
                        Reset Score
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl groar-card-surface overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 dark:bg-[#091628] border-b border-slate-200 dark:border-[#2c394a] text-xs text-slate-600 dark:text-[#9cb4cb]">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Student</th>
                    <th className="px-5 py-3.5 font-semibold">Examination</th>
                    <th className="px-5 py-3.5 font-semibold text-right">Score</th>
                    <th className="px-5 py-3.5 font-semibold">Date</th>
                    <th className="px-5 py-3.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#2c394a]">
                  {filteredAttempts.map((a) => (
                    <tr key={a.id}>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-[#e9f3fb]">
                          {a.studentName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#9cb4cb]">
                          {a.studentEmail}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-[#e9f3fb]">
                        {a.examTitle}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-right tabular-nums">
                        <span className={a.passed ? "text-[#6de18b]" : "text-red-400"}>
                          {a.score}/{a.totalMarks} ({a.percentage}%)
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-[#9cb4cb]">
                        {new Date(a.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onViewAttempt(a)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#132741] text-[#e9f3fb] border border-[#2c394a] hover:border-[#25afd2]"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#25afd2]" />
                            View Results
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteAttempt(a.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/10"
                          >
                            Reset Score
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "announcements" && (
        <div className={`grid gap-5 ${isPhoneMode ? "grid-cols-1" : "lg:grid-cols-3"}`}>
          <form
            onSubmit={handleCreateAnnouncement}
            className="p-5 rounded-2xl groar-card-surface space-y-3 h-fit"
          >
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-[#e9f3fb]">
              Post Notice
            </h3>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Notice title"
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
            />
            <input
              type="text"
              value={annCategory}
              onChange={(e) => setAnnCategory(e.target.value)}
              placeholder="Category"
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
            />
            <textarea
              rows={4}
              required
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              placeholder="Announcement details..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
            />
            <button
              type="submit"
              disabled={savingAnn}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#25afd2] text-[#020d20]"
            >
              {savingAnn ? "Posting..." : "Publish Notice"}
            </button>
          </form>

          <div className={`space-y-3 ${isPhoneMode ? "" : "lg:col-span-2"}`}>
            {announcements.length === 0 ? (
              <div className="p-8 rounded-2xl groar-card-surface text-center text-sm text-slate-500 dark:text-[#9cb4cb]">
                No announcements posted.
              </div>
            ) : (
              announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="p-4 rounded-2xl groar-card-surface flex items-start justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-mono text-[#25afd2]">
                      {ann.category} · {new Date(ann.createdAt).toLocaleDateString()}
                    </div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-[#e9f3fb] mt-1">
                      {ann.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#9cb4cb] mt-1">
                      {ann.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAnnouncement(ann.id)}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {showCreateExam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020d20]/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateExam}
            className="w-full max-w-lg p-6 rounded-2xl groar-card-surface border border-slate-300 dark:border-[#2c394a] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#e9f3fb]">
                Create Practice Test
              </h2>
              <button type="button" onClick={() => setShowCreateExam(false)}>
                <X className="w-5 h-5 text-[#9cb4cb]" />
              </button>
            </div>

            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Test Title"
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
            />
            <textarea
              rows={3}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Test description..."
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
            />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#9cb4cb] mb-1">Category</label>
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9cb4cb] mb-1">Minutes</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={newDuration}
                  onChange={(e) => setNewDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9cb4cb] mb-1">Pass %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newPassMark}
                  onChange={(e) => setNewPassMark(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                />
              </div>
            </div>

            {draftQuestions.length > 0 && (
              <div className="text-xs text-[#6de18b]">
                {draftQuestions.length} extracted questions ready to attach.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateExam(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#2c394a] text-[#9cb4cb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExam}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#25afd2] text-[#020d20]"
              >
                {savingExam ? "Creating..." : "Create Exam"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingQuestionsExam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020d20]/85 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl groar-card-surface border border-slate-300 dark:border-[#2c394a] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2c394a] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#e9f3fb]">
                Questions — {editingQuestionsExam.title}
              </h2>
              <button type="button" onClick={() => setEditingQuestionsExam(null)}>
                <X className="w-5 h-5 text-[#9cb4cb]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {editingQuestionsExam.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#091628] border border-slate-200 dark:border-[#2c394a] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[#25afd2]">
                      Question {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingQuestionsExam({
                          ...editingQuestionsExam,
                          questions: editingQuestionsExam.questions
                            .filter((item) => item.id !== q.id)
                            .map((item, i) => ({ ...item, number: i + 1 })),
                        })
                      }
                      className="text-xs text-red-400"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={q.text}
                    onChange={(e) => {
                      const next = editingQuestionsExam.questions.map((item) =>
                        item.id === q.id ? { ...item, text: e.target.value } : item
                      );
                      setEditingQuestionsExam({ ...editingQuestionsExam, questions: next });
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0d1928] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const type: ExamQuestion["type"] =
                          e.target.value === "short_answer" ? "short_answer" : "mcq";
                        const next = editingQuestionsExam.questions.map((item) =>
                          item.id === q.id ? { ...item, type } : item
                        );
                        setEditingQuestionsExam({ ...editingQuestionsExam, questions: next });
                      }}
                      className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0d1928] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                    >
                      <option value="mcq">Multiple Choice</option>
                      <option value="short_answer">Short Answer</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={q.marks}
                      onChange={(e) => {
                        const marks = Number(e.target.value) || 1;
                        const next = editingQuestionsExam.questions.map((item) =>
                          item.id === q.id ? { ...item, marks } : item
                        );
                        setEditingQuestionsExam({ ...editingQuestionsExam, questions: next });
                      }}
                      className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0d1928] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                    />
                  </div>
                  {q.type === "mcq" && (
                    <input
                      type="text"
                      value={q.options.join(" | ")}
                      onChange={(e) => {
                        const options = e.target.value
                          .split("|")
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const next = editingQuestionsExam.questions.map((item) =>
                          item.id === q.id ? { ...item, options } : item
                        );
                        setEditingQuestionsExam({ ...editingQuestionsExam, questions: next });
                      }}
                      placeholder="Options separated by |"
                      className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0d1928] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                    />
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddQuestionToExam}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#132741] text-[#e9f3fb] border border-[#2c394a]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Question
              </button>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#2c394a] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingQuestionsExam(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#2c394a] text-[#9cb4cb]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingExam}
                onClick={handleSaveQuestionsEditor}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#6de18b] text-[#020d20]"
              >
                {savingExam ? "Saving..." : "Save Questions"}
              </button>
            </div>
          </div>
        </div>
      )}

      {markingKeysExam && (
        <MarkingKeysModal
          exam={markingKeysExam}
          editorUid={user.uid}
          editorEmail={user.email}
          onClose={() => setMarkingKeysExam(null)}
          onQuestionsUpdated={(examId, updatedQuestions) => {
            if (markingKeysExam.id === examId) {
              setMarkingKeysExam({ ...markingKeysExam, questions: updatedQuestions });
            }
          }}
        />
      )}

      {showExtractor && (
        <PdfUploadPreview
          onClose={() => setShowExtractor(false)}
          onApplyQuestions={(questions) => {
            setDraftQuestions(questions);
            setShowCreateExam(true);
          }}
        />
      )}
    </div>
  );
};
