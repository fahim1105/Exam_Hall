import { useState, useRef } from "react";
import { useParams, Link } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Papa from "papaparse";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Plus,
  Upload,
  Eye,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  CheckCircle2,
  Copy,
} from "lucide-react";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function AdminExamBuilderPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [tab, setTab] = useState("questions");
  const [questionModal, setQuestionModal] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [qText, setQText] = useState("");
  const [qOptions, setQOptions] = useState(["", "", "", ""]);
  const [qCorrect, setQCorrect] = useState(0);
  const [qMarks, setQMarks] = useState(1);
  const [qExplanation, setQExplanation] = useState("");

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin-exam", id],
    queryFn: async () => (await api.get(`/exams/${id}`)).data,
  });

  const updateExamMutation = useMutation({
    mutationFn: async (payload) => (await api.patch(`/exams/${id}`, payload)).data.exam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exam", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-exams"] });
      toast.success("Exam updated");
    },
    onError: (err) => toast.error(err.message),
  });

  const saveQuestionMutation = useMutation({
    mutationFn: async ({ qId, payload }) => {
      if (qId) {
        return (await api.patch(`/questions/${qId}`, payload)).data.question;
      }
      return (await api.post(`/questions/exam/${id}`, payload)).data.question;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exam", id] });
      toast.success("Question saved");
      setQuestionModal(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: async (qId) => api.delete(`/questions/${qId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exam", id] });
      toast.success("Question deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const reorderMutation = useMutation({
    mutationFn: async (orderedIds) =>
      api.patch(`/questions/exam/${id}/reorder`, { orderedIds }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-exam", id] }),
    onError: (err) => toast.error(err.message),
  });

  const bulkImportMutation = useMutation({
    mutationFn: async (questions) =>
      (await api.post(`/questions/exam/${id}/bulk`, { questions })).data,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin-exam", id] });
      toast.success(`Imported ${res.insertedCount} questions`);
    },
    onError: (err) => toast.error(err.message),
  });

  const openNewQuestion = () => {
    setQText("");
    setQOptions(["", "", "", ""]);
    setQCorrect(0);
    setQMarks(data?.exam?.settings?.marksPerQuestion || 1);
    setQExplanation("");
    setQuestionModal({ mode: "create" });
  };

  const openEditQuestion = (q) => {
    setQText(q.text);
    setQOptions([...q.options]);
    setQCorrect(q.correctIndex);
    setQMarks(q.marks);
    setQExplanation(q.explanation || "");
    setQuestionModal({ mode: "edit", qId: q._id });
  };

  const handleSaveQuestion = (e) => {
    e.preventDefault();
    const cleanedOptions = qOptions.map((o) => o.trim()).filter(Boolean);
    if (!qText.trim() || cleanedOptions.length < 2) {
      toast.error("Enter question text and at least 2 options");
      return;
    }
    if (qCorrect >= cleanedOptions.length) {
      toast.error("Select a valid correct option");
      return;
    }
    saveQuestionMutation.mutate({
      qId: questionModal.qId,
      payload: {
        text: qText.trim(),
        options: cleanedOptions,
        correctIndex: Number(qCorrect),
        marks: Number(qMarks) || 1,
        explanation: qExplanation.trim(),
      },
    });
  };

  const handleCopyCsvPrompt = async () => {
    const prompt = `Convert or generate multiple-choice questions into valid CSV format for ExamHall.

Strict CSV rules:
1. Header row (exact column names):
text,option1,option2,option3,option4,correctIndex,marks,explanation
2. Output ONLY the raw CSV inside a single code block (no extra text before or after).
3. Wrap any field containing a comma or double quote in double quotes ("..."), and escape inner quotes as "".
4. Do not leave text or option1-option4 empty.
5. correctIndex must be a 0-based integer: 0 = option1, 1 = option2, 2 = option3, 3 = option4.
6. marks should be a positive number (default 1); explanation is optional.

Example row:
"What is 2 + 2?",3,4,5,6,1,1,"2 plus 2 equals 4."

Now generate/convert the following questions into this exact CSV format:
[PASTE YOUR TOPIC OR QUESTIONS HERE]`;

    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("CSV prompt copied! Paste it into any AI with your questions.");
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed = results.data
          .map((row) => {
            const options = [
              row.option1 || row.A || "",
              row.option2 || row.B || "",
              row.option3 || row.C || "",
              row.option4 || row.D || "",
            ]
              .map((s) => String(s).trim())
              .filter(Boolean);
            const correctIndex = Number(row.correctIndex ?? row.correct ?? 0);
            return {
              text: String(row.text || row.question || "").trim(),
              options,
              correctIndex: Number.isNaN(correctIndex) ? 0 : correctIndex,
              marks: Number(row.marks) || 1,
              explanation: String(row.explanation || "").trim(),
            };
          })
          .filter((q) => q.text && q.options.length >= 2);

        if (parsed.length === 0) {
          toast.error("No valid questions found in CSV. Expected columns: text, option1, option2, option3, option4, correctIndex");
          return;
        }
        bulkImportMutation.mutate(parsed);
      },
      error: (err) => toast.error(err.message),
    });
    e.target.value = "";
  };

  const moveQuestion = (index, direction) => {
    const list = [...(data?.questions || [])];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    reorderMutation.mutate(list.map((q) => q._id));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-6xl mx-auto p-6 space-y-4">
          <div className="skeleton h-10 w-64" />
          <div className="skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-6xl mx-auto p-6">
          <div className="alert alert-error">{error.message}</div>
        </div>
      </div>
    );
  }

  const { exam, questions } = data;

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/admin/exams" className="btn btn-ghost btn-sm btn-square">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
              <p className="text-sm text-base-content/70">
                {questions.length} questions ·{" "}
                {exam.timing?.mode === "unlimited"
                  ? "Unlimited time"
                  : `${exam.timing?.durationMinutes} min`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exam.status}
              onChange={(e) => updateExamMutation.mutate({ status: e.target.value })}
              className="select select-bordered select-sm"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="live">Live</option>
              <option value="ended">Ended</option>
            </select>
            <button onClick={() => setPreviewOpen(true)} className="btn btn-outline btn-sm gap-1.5">
              <Eye className="w-4 h-4" />
              Preview
            </button>
            <Link to={`/admin/exams/${id}/invites`} className="btn btn-primary btn-sm">
              Invite Links
            </Link>
          </div>
        </div>

        <div className="tabs tabs-bordered">
          <button
            className={`tab ${tab === "questions" ? "tab-active font-semibold" : ""}`}
            onClick={() => setTab("questions")}
          >
            Questions ({questions.length})
          </button>
          <button
            className={`tab ${tab === "settings" ? "tab-active font-semibold" : ""}`}
            onClick={() => setTab("settings")}
          >
            Exam Settings &amp; Proctoring
          </button>
        </div>

        {tab === "questions" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={openNewQuestion} className="btn btn-primary btn-sm gap-1.5">
                  <Plus className="w-4 h-4" />
                  Add Question
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-outline btn-sm gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  Import CSV
                </button>
                <button
                  type="button"
                  onClick={handleCopyCsvPrompt}
                  className="btn btn-ghost btn-sm gap-1.5"
                  title="Copy an AI prompt that generates questions in the exact CSV format"
                >
                  <Copy className="w-4 h-4" />
                  Copy CSV Prompt
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleCsvUpload}
                />
              </div>
              <span className="text-xs text-base-content/60">
                CSV columns: text, option1, option2, option3, option4, correctIndex (0-based), marks
              </span>
            </div>

            {questions.length === 0 ? (
              <div className="border border-dashed border-base-300 rounded-xl p-10 text-center text-sm text-base-content/70">
                No questions added yet. Add your first MCQ or import from CSV.
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q, idx) => (
                  <div
                    key={q._id}
                    className="border border-base-300 rounded-xl p-5 bg-base-100 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <span className="text-xs font-mono text-base-content/60">
                          Q{idx + 1} · {q.marks} {q.marks === 1 ? "mark" : "marks"}
                        </span>
                        <p className="font-medium text-base">{q.text}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => moveQuestion(idx, -1)}
                          disabled={idx === 0}
                          className="btn btn-ghost btn-xs"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveQuestion(idx, 1)}
                          disabled={idx === questions.length - 1}
                          className="btn btn-ghost btn-xs"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditQuestion(q)}
                          className="btn btn-ghost btn-xs"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteQuestionMutation.mutate(q._id)}
                          className="btn btn-ghost btn-xs text-error"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className={`px-3 py-2 rounded-lg border text-sm flex items-center gap-2 ${
                            oIdx === q.correctIndex
                              ? "border-success bg-success/10 text-base-content font-medium"
                              : "border-base-300 bg-base-200/40"
                          }`}
                        >
                          {oIdx === q.correctIndex && (
                            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                          )}
                          <span>{opt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <ExamSettingsForm
            exam={exam}
            onSave={(payload) => updateExamMutation.mutate(payload)}
            saving={updateExamMutation.isPending}
          />
        )}
      </main>

      {questionModal && (
        <div className="modal modal-open">
          <div className="modal-box max-w-xl border border-base-300">
            <h3 className="font-bold text-lg">
              {questionModal.mode === "edit" ? "Edit Question" : "Add Question"}
            </h3>
            <form onSubmit={handleSaveQuestion} className="space-y-4 mt-4">
              <div className="form-control space-y-1">
                <label className="text-sm font-medium">Question Text</label>
                <textarea
                  rows={3}
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  className="textarea textarea-bordered w-full"
                  placeholder="Enter the question..."
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium block">
                  Options (select the radio button for the correct answer)
                </label>
                {qOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOption"
                      checked={qCorrect === idx}
                      onChange={() => setQCorrect(idx)}
                      className="radio radio-primary radio-sm"
                    />
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...qOptions];
                        next[idx] = e.target.value;
                        setQOptions(next);
                      }}
                      placeholder={`Option ${idx + 1}`}
                      className="input input-bordered input-sm flex-1"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="form-control space-y-1">
                  <label className="text-sm font-medium">Marks</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={qMarks}
                    onChange={(e) => setQMarks(e.target.value)}
                    className="input input-bordered input-sm font-mono"
                  />
                </div>
                <div className="form-control space-y-1">
                  <label className="text-sm font-medium">Explanation (optional)</label>
                  <input
                    type="text"
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    className="input input-bordered input-sm"
                  />
                </div>
              </div>

              <div className="modal-action">
                <button
                  type="button"
                  onClick={() => setQuestionModal(null)}
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveQuestionMutation.isPending}
                  className="btn btn-primary"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewOpen && (
        <div className="modal modal-open">
          <div className="modal-box max-w-2xl border border-base-300 space-y-4">
            <h3 className="font-bold text-lg">Exam Preview: {exam.title}</h3>
            <div className="max-h-96 overflow-y-auto space-y-4 pr-1">
              {questions.map((q, i) => (
                <div key={q._id} className="p-4 border border-base-300 rounded-lg space-y-2">
                  <p className="font-medium text-sm">
                    {i + 1}. {q.text}
                  </p>
                  <ul className="space-y-1 text-sm text-base-content/80">
                    {q.options.map((o, oi) => (
                      <li key={oi} className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full border border-base-300 inline-flex items-center justify-center text-xs font-mono">
                          {String.fromCharCode(65 + oi)}
                        </span>
                        {o}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="modal-action">
              <button onClick={() => setPreviewOpen(false)} className="btn btn-primary btn-sm">
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ExamSettingsForm({ exam, onSave, saving }) {
  const [title, setTitle] = useState(exam.title);
  const [description, setDescription] = useState(exam.description || "");
  const [mode, setMode] = useState(exam.timing?.mode || "fixed");
  const [durationMinutes, setDurationMinutes] = useState(exam.timing?.durationMinutes || 60);
  const [settings, setSettings] = useState(exam.settings || {});

  const toggle = (key) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      title,
      description,
      timing: {
        mode,
        durationMinutes: Number(durationMinutes) || 60,
      },
      settings: {
        ...settings,
        marksPerQuestion: Number(settings.marksPerQuestion) || 1,
        negativeMarkValue: Number(settings.negativeMarkValue) || 0.25,
        maxViolations: Number(settings.maxViolations) || 5,
        snapshotIntervalSeconds: Number(settings.snapshotIntervalSeconds) || 0,
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="border border-base-300 rounded-xl p-6 space-y-6 bg-base-100">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="form-control space-y-1">
          <label className="text-sm font-medium">Exam Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input input-bordered"
          />
        </div>
        <div className="form-control space-y-1">
          <label className="text-sm font-medium">Timing Mode</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="select select-bordered"
          >
            <option value="fixed">Fixed Duration</option>
            <option value="unlimited">Unlimited (Manual End)</option>
          </select>
        </div>
      </div>

      {mode === "fixed" && (
        <div className="form-control max-w-xs space-y-1">
          <label className="text-sm font-medium">Duration (minutes)</label>
          <input
            type="number"
            min={1}
            max={600}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            className="input input-bordered font-mono"
          />
        </div>
      )}

      <div className="form-control space-y-1">
        <label className="text-sm font-medium">Description</label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="textarea textarea-bordered"
        />
      </div>

      <div className="divider text-xs text-base-content/50">PROCTORING &amp; GRADING RULES</div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          ["requireCamera", "Require Camera"],
          ["requireMic", "Require Microphone"],
          ["requireFullscreen", "Require Fullscreen"],
          ["shuffleQuestions", "Shuffle Questions"],
          ["shuffleOptions", "Shuffle Options"],
          ["negativeMarking", "Negative Marking"],
          ["showResultToStudent", "Show Result to Student"],
          ["autoSubmitOnMaxViolations", "Auto-Submit on Max Violations"],
          ["allowOneAttempt", "Allow Only One Attempt"],
        ].map(([key, label]) => (
          <label key={key} className="flex items-center gap-3 cursor-pointer p-3 rounded-lg border border-base-300">
            <input
              type="checkbox"
              checked={Boolean(settings[key])}
              onChange={() => toggle(key)}
              className="checkbox checkbox-primary checkbox-sm"
            />
            <span className="text-sm font-medium">{label}</span>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="form-control space-y-1">
          <label className="text-sm font-medium">Max Violations</label>
          <input
            type="number"
            min={1}
            max={50}
            value={settings.maxViolations ?? 5}
            onChange={(e) => setSettings({ ...settings, maxViolations: e.target.value })}
            className="input input-bordered font-mono"
          />
        </div>
        <div className="form-control space-y-1">
          <label className="text-sm font-medium">Default Marks / Question</label>
          <input
            type="number"
            step="0.5"
            min="0.5"
            value={settings.marksPerQuestion ?? 1}
            onChange={(e) => setSettings({ ...settings, marksPerQuestion: e.target.value })}
            className="input input-bordered font-mono"
          />
        </div>
        <div className="form-control space-y-1">
          <label className="text-sm font-medium">Negative Mark Value</label>
          <input
            type="number"
            step="0.05"
            min="0"
            value={settings.negativeMarkValue ?? 0.25}
            onChange={(e) => setSettings({ ...settings, negativeMarkValue: e.target.value })}
            className="input input-bordered font-mono"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="btn btn-primary gap-2">
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </div>
    </form>
  );
}
