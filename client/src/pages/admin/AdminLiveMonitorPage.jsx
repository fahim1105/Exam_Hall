import { useEffect, useRef, useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import {
  Mic,
  MicOff,
  Radio,
  Volume2,
  VolumeX,
  AlertTriangle,
  Send,
  Power,
  Bell,
  Users,
} from "lucide-react";
import { format } from "date-fns";
import { api } from "../../lib/api";
import { createAuthedSocket } from "../../lib/socket";
import { getIceConfiguration } from "../../lib/webrtc";
import { Navbar } from "../../components/Navbar";

function playAlertBeep() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 660;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // Ignore audio context block
  }
}

export function AdminLiveMonitorPage() {
  const queryClient = useQueryClient();
  const [selectedExamId, setSelectedExamId] = useState("");
  const [students, setStudents] = useState({});
  const [streams, setStreams] = useState({});
  const [violations, setViolations] = useState([]);
  const [unreadViolations, setUnreadViolations] = useState(0);
  const [focusedAttemptId, setFocusedAttemptId] = useState(null);
  const [unmutedAttemptId, setUnmutedAttemptId] = useState(null);
  const [warningText, setWarningText] = useState("");
  const [talkingTo, setTalkingTo] = useState(null); // attemptId | "broadcast" | null

  const socketRef = useRef(null);
  const pcsRef = useRef(new Map());
  const voicePcsRef = useRef(new Map());
  const adminMicStreamRef = useRef(null);

  const { data: examsData } = useQuery({
    queryKey: ["admin-exams"],
    queryFn: async () => (await api.get("/exams")).data.exams,
  });

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  const requestStudentStream = useCallback((attemptId) => {
    if (!socketRef.current) return;
    socketRef.current.emit("admin:request_stream", { attemptId });
  }, []);

  useEffect(() => {
    let active = true;
    createAuthedSocket().then((socket) => {
      if (!active) {
        socket.disconnect();
        return;
      }
      socketRef.current = socket;

      socket.on("connect", () => {
        socket.emit("admin:join_monitor", { examId: selectedExamId || undefined });
      });

      socket.on("admin:presence_snapshot", ({ students: list }) => {
        const map = {};
        for (const s of list) {
          map[s.attemptId] = s;
          requestStudentStream(s.attemptId);
        }
        setStudents(map);
      });

      socket.on("student:presence", (presence) => {
        setStudents((prev) => {
          const isNew = !prev[presence.attemptId] || prev[presence.attemptId].socketId !== presence.socketId;
          if (isNew && presence.status === "online") {
            requestStudentStream(presence.attemptId);
          }
          return { ...prev, [presence.attemptId]: presence };
        });
      });

      socket.on("student:status", ({ attemptId, status }) => {
        setStudents((prev) => {
          if (!prev[attemptId]) return prev;
          return { ...prev, [attemptId]: { ...prev[attemptId], status } };
        });
      });

      socket.on("student:left", ({ attemptId }) => {
        setStudents((prev) => {
          if (!prev[attemptId]) return prev;
          const next = { ...prev };
          delete next[attemptId];
          return next;
        });
        setStreams((prev) => {
          if (!prev[attemptId]) return prev;
          const next = { ...prev };
          delete next[attemptId];
          return next;
        });
        if (pcsRef.current.has(attemptId)) {
          pcsRef.current.get(attemptId).close();
          pcsRef.current.delete(attemptId);
        }
        setFocusedAttemptId((prev) => (prev === attemptId ? null : prev));
      });

      socket.on("admin:violation", (event) => {
        setViolations((prev) => [event, ...prev].slice(0, 100));
        if (event.type === "tab_returned" || event.type === "window_focus") {
          return;
        }
        setUnreadViolations((c) => c + 1);
        playAlertBeep();

        const durationText = event.meta?.durationMs
          ? ` (away ${Math.round(event.meta.durationMs / 1000)}s)`
          : "";
        const label = `${event.studentName}: ${event.type.replace(/_/g, " ")}${durationText}`;

        toast.error(label, { duration: 4000 });

        if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
          new Notification("ExamHall Proctoring Alert", { body: label });
        }
      });

      socket.on("webrtc:offer", async ({ offer, attemptId, fromSocketId }) => {
        if (pcsRef.current.has(attemptId)) {
          pcsRef.current.get(attemptId).close();
        }
        const pc = new RTCPeerConnection(getIceConfiguration());
        pcsRef.current.set(attemptId, pc);

        pc.ontrack = (e) => {
          setStreams((prev) => ({ ...prev, [attemptId]: e.streams[0] }));
        };

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit("webrtc:ice_candidate", {
              targetSocketId: fromSocketId,
              candidate: e.candidate,
              attemptId,
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc:answer", {
          targetSocketId: fromSocketId,
          answer,
          attemptId,
        });
      });

      socket.on("webrtc:ice_candidate", async ({ attemptId, candidate }) => {
        const pc = pcsRef.current.get(attemptId);
        if (pc && candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      });

      socket.on("admin:voice_answer", async ({ fromSocketId, answer }) => {
        const pc = voicePcsRef.current.get(fromSocketId);
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
      });

      socket.on("admin:voice_ice", async ({ fromSocketId, candidate }) => {
        const pc = voicePcsRef.current.get(fromSocketId);
        if (pc && candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      });
    });

    return () => {
      active = false;
      pcsRef.current.forEach((pc) => pc.close());
      pcsRef.current.clear();
      voicePcsRef.current.forEach((pc) => pc.close());
      voicePcsRef.current.clear();
      if (adminMicStreamRef.current) {
        adminMicStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [selectedExamId, requestStudentStream]);

  const stopTalking = () => {
    if (talkingTo === "broadcast") {
      socketRef.current?.emit("admin:voice_stop", { isBroadcast: true });
    } else if (talkingTo) {
      socketRef.current?.emit("admin:voice_stop", { attemptId: talkingTo });
    }
    voicePcsRef.current.forEach((pc) => pc.close());
    voicePcsRef.current.clear();
    if (adminMicStreamRef.current) {
      adminMicStreamRef.current.getTracks().forEach((t) => t.stop());
      adminMicStreamRef.current = null;
    }
    setTalkingTo(null);
  };

  const startTalking = async (targetAttemptId, isBroadcast = false) => {
    if (talkingTo) {
      stopTalking();
      return;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      adminMicStreamRef.current = micStream;

      const targets = isBroadcast
        ? Object.values(students)
        : [students[targetAttemptId]].filter(Boolean);

      for (const stu of targets) {
        const pc = new RTCPeerConnection(getIceConfiguration());
        voicePcsRef.current.set(stu.socketId, pc);
        micStream.getTracks().forEach((t) => pc.addTrack(t, micStream));

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socketRef.current?.emit("admin:voice_ice", {
              targetSocketId: stu.socketId,
              candidate: e.candidate,
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current?.emit("admin:voice_offer", {
          attemptId: stu.attemptId,
          offer,
          isBroadcast: false,
        });
      }

      setTalkingTo(isBroadcast ? "broadcast" : targetAttemptId);
      toast.success(isBroadcast ? "Broadcasting voice to all students" : "Mic live to student");
    } catch (err) {
      toast.error(`Microphone error: ${err.message}`);
    }
  };

  const sendWarning = () => {
    if (!focusedAttemptId || !warningText.trim()) return;
    socketRef.current?.emit("admin:send_warning", {
      attemptId: focusedAttemptId,
      message: warningText.trim(),
    });
    setWarningText("");
    toast.success("Warning sent to student");
  };

  const forceEndStudent = async (attemptId) => {
    const res = await Swal.fire({
      title: "Force end this student's exam?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Force End",
    });
    if (res.isConfirmed) {
      socketRef.current?.emit("admin:force_end", { attemptId });
      setFocusedAttemptId(null);
      toast.success("Student attempt terminated");
    }
  };

  const forceEndAll = async () => {
    if (!selectedExamId) {
      toast.error("Select an exam first to end all attempts");
      return;
    }
    const res = await Swal.fire({
      title: "End exam for all students?",
      text: "This will auto-submit every active attempt in the selected exam.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "End All",
    });
    if (res.isConfirmed) {
      socketRef.current?.emit("admin:force_end", { examId: selectedExamId });
      setSelectedExamId("");
      queryClient.invalidateQueries({ queryKey: ["admin-exams"] });
      toast.success("All active attempts ended");
    }
  };

  const activeExams = (examsData || []).filter(
    (ex) => ex.status === "published" || ex.status === "live"
  );
  const studentList = Object.values(students);
  const focusedStudent = focusedAttemptId ? students[focusedAttemptId] : null;

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              Live Monitor
              {unreadViolations > 0 && (
                <button
                  onClick={() => setUnreadViolations(0)}
                  className="badge badge-error gap-1 text-xs"
                  title="Click to clear unread count"
                >
                  <Bell className="w-3 h-3" />
                  {unreadViolations} new
                </button>
              )}
            </h1>
            <p className="text-sm text-base-content/70">
              Watch live student feeds, speak to students, and review incoming violations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="select select-bordered select-sm"
            >
              <option value="">All Active Exams</option>
              {activeExams.map((ex) => (
                <option key={ex._id} value={ex._id}>
                  {ex.title}
                </option>
              ))}
            </select>

            <button
              onClick={() => startTalking(null, true)}
              className={`btn btn-sm gap-1.5 ${
                talkingTo === "broadcast" ? "btn-error" : "btn-outline"
              }`}
            >
              <Radio className="w-4 h-4" />
              {talkingTo === "broadcast" ? "Stop Broadcast" : "Broadcast to All"}
            </button>

            {selectedExamId && (
              <button onClick={forceEndAll} className="btn btn-error btn-sm gap-1.5">
                <Power className="w-4 h-4" />
                End All
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 space-y-4">
            {studentList.length === 0 ? (
              <div className="border border-dashed border-base-300 rounded-xl p-12 text-center space-y-2">
                <Users className="w-8 h-8 text-base-content/40 mx-auto" />
                <p className="font-medium">No students currently in an exam</p>
                <p className="text-sm text-base-content/65">
                  Students will appear here automatically as soon as they enter the exam room.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {studentList.map((stu) => (
                  <StudentTile
                    key={stu.attemptId}
                    student={stu}
                    stream={streams[stu.attemptId]}
                    muted={unmutedAttemptId !== stu.attemptId}
                    onSelect={() => setFocusedAttemptId(stu.attemptId)}
                  />
                ))}
              </div>
            )}
          </section>

          <aside className="border border-base-300 rounded-xl p-4 bg-base-100 flex flex-col max-h-[640px]">
            <div className="flex items-center justify-between pb-3 border-b border-base-300">
              <h2 className="font-semibold text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-warning" />
                Violations Feed
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-base-content/60">
                  {violations.length} events
                </span>
                {violations.length > 0 && (
                  <button
                    onClick={() => {
                      setViolations([]);
                      setUnreadViolations(0);
                    }}
                    className="btn btn-ghost btn-xs text-error"
                    title="Clear violations feed"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-base-300 mt-2">
              {violations.length === 0 ? (
                <p className="text-xs text-base-content/60 py-8 text-center">
                  No violations reported yet.
                </p>
              ) : (
                <AnimatePresence initial={false}>
                  {violations.map((v, idx) => (
                    <motion.div
                      key={v._id || `${v.attemptId}-${idx}`}
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="py-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-xs">{v.studentName}</span>
                        <span
                          className={`badge badge-xs capitalize ${
                            v.severity === "high"
                              ? "badge-error"
                              : v.severity === "medium"
                              ? "badge-warning"
                              : "badge-ghost"
                          }`}
                        >
                          {v.severity}
                        </span>
                      </div>
                      <p className="text-xs text-base-content/80">
                        {v.type.replace(/_/g, " ")}
                        {v.meta?.durationMs
                          ? ` — away ${Math.round(v.meta.durationMs / 1000)}s`
                          : ""}
                      </p>
                      <p className="text-[11px] font-mono text-base-content/50">
                        {format(new Date(v.createdAt), "hh:mm:ss a")}
                      </p>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>
          </aside>
        </div>
      </main>

      {focusedStudent && (
        <div className="modal modal-open">
          <div className="modal-box max-w-2xl border border-base-300 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg">{focusedStudent.name}</h3>
                <p className="text-xs text-base-content/65">
                  {focusedStudent.email} · Answered: {focusedStudent.answeredCount ?? 0} · Warnings: {focusedStudent.violationCount ?? 0}
                </p>
              </div>
              <span
                className={`badge capitalize ${
                  focusedStudent.status === "online"
                    ? "badge-success"
                    : focusedStudent.status === "away"
                    ? "badge-warning"
                    : "badge-error"
                }`}
              >
                {focusedStudent.status}
              </span>
            </div>

            <VideoPreview
              stream={streams[focusedStudent.attemptId]}
              muted={unmutedAttemptId !== focusedStudent.attemptId}
              className="w-full aspect-video rounded-lg bg-base-200 object-cover"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() =>
                  setUnmutedAttemptId((prev) =>
                    prev === focusedStudent.attemptId ? null : focusedStudent.attemptId
                  )
                }
                className="btn btn-outline btn-sm gap-1.5"
              >
                {unmutedAttemptId === focusedStudent.attemptId ? (
                  <>
                    <Volume2 className="w-4 h-4 text-primary" /> Mute Student
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4" /> Listen to Student
                  </>
                )}
              </button>

              <button
                onClick={() => startTalking(focusedStudent.attemptId, false)}
                className={`btn btn-sm gap-1.5 ${
                  talkingTo === focusedStudent.attemptId ? "btn-error" : "btn-primary"
                }`}
              >
                {talkingTo === focusedStudent.attemptId ? (
                  <>
                    <MicOff className="w-4 h-4" /> Stop Talking
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" /> Talk to Student
                  </>
                )}
              </button>

              <button
                onClick={() => forceEndStudent(focusedStudent.attemptId)}
                className="btn btn-error btn-outline btn-sm gap-1.5 ml-auto"
              >
                <Power className="w-4 h-4" />
                Force End
              </button>
            </div>

            <div className="flex gap-2 pt-2 border-t border-base-300">
              <input
                type="text"
                value={warningText}
                onChange={(e) => setWarningText(e.target.value)}
                placeholder="Send a warning or instruction to this student..."
                className="input input-bordered input-sm flex-1"
              />
              <button onClick={sendWarning} className="btn btn-primary btn-sm gap-1.5">
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </div>

            <div className="modal-action">
              <button onClick={() => setFocusedAttemptId(null)} className="btn btn-ghost btn-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StudentTile({ student, stream, muted, onSelect }) {
  return (
    <div
      onClick={onSelect}
      className="border border-base-300 rounded-xl overflow-hidden bg-base-100 cursor-pointer hover:border-primary transition-colors"
    >
      <div className="aspect-video bg-base-200 relative">
        <VideoPreview
          stream={stream}
          muted={muted}
          className="w-full h-full object-cover"
        />
        <span
          className={`badge badge-xs absolute top-2 left-2 capitalize ${
            student.status === "online"
              ? "badge-success"
              : student.status === "away"
              ? "badge-warning"
              : "badge-error"
          }`}
        >
          {student.status}
        </span>
        <span
          className={`badge badge-xs font-mono absolute top-2 right-2 ${
            student.violationCount >= 3
              ? "badge-error"
              : student.violationCount > 0
              ? "badge-warning"
              : "badge-ghost"
          }`}
        >
          {student.violationCount || 0} warnings
        </span>
      </div>
      <div className="p-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{student.name}</p>
          <p className="text-xs text-base-content/60 font-mono">
            Answered: {student.answeredCount ?? 0}
          </p>
        </div>
      </div>
    </div>
  );
}

function VideoPreview({ stream, muted, className }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && stream) {
      ref.current.srcObject = stream;
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className={`${className} flex items-center justify-center text-xs text-base-content/50`}>
        Waiting for camera stream...
      </div>
    );
  }

  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />;
}
