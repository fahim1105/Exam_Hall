import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useDebouncedCallback } from "use-debounce";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import {
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  Wifi,
  WifiOff,
  Maximize,
  VideoOff,
  Volume2,
  Send,
  AlertTriangle,
} from "lucide-react";
import { api } from "../../lib/api";
import { createAuthedSocket } from "../../lib/socket";
import { getIceConfiguration } from "../../lib/webrtc";

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function ExamRoomPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [marked, setMarked] = useState({});
  const [connected, setConnected] = useState(false);
  const [violationCount, setViolationCount] = useState(0);

  const [remainingMs, setRemainingMs] = useState(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);
  const [mediaBlocked, setMediaBlocked] = useState(false);
  const [teacherSpeaking, setTeacherSpeaking] = useState(false);
  const [adminMessage, setAdminMessage] = useState(null);

  const socketRef = useRef(null);
  const localStreamRef = useRef(null);
  const selfVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const peerConnectionsRef = useRef(new Map());
  const voicePcRef = useRef(null);
  const awayStartRef = useRef(null);
  const submittingRef = useRef(false);
  const violationCountRef = useRef(0);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["attempt-room", attemptId],
    queryFn: async () => (await api.get(`/attempts/${attemptId}`)).data,
  });

  const attempt = data?.attempt;
  const exam = data?.exam;
  const questions = data?.questions || [];

  // Initialize answers & server clock offset from loaded attempt
  useEffect(() => {
    if (!data?.attempt) return;
    if (data.attempt.status !== "in_progress") {
      navigate(`/result/${attemptId}`, { replace: true });
      return;
    }

    const initialAnswers = {};
    for (const a of data.attempt.answers || []) {
      initialAnswers[a.questionId] = a.displayIndex ?? a.selectedIndex;
    }
    setAnswers(initialAnswers);
    const initialViolations = data.attempt.violationCount || 0;
    violationCountRef.current = initialViolations;
    setViolationCount(initialViolations);

    if (data.serverNow) {
      setServerOffsetMs(new Date(data.serverNow).getTime() - Date.now());
    }
  }, [data, attemptId, navigate]);

  // Sync with server every 30s to prevent clock tampering
  useEffect(() => {
    const interval = setInterval(() => {
      refetch();
    }, 30000);
    return () => clearInterval(interval);
  }, [refetch]);

  const handleFinalSubmit = useCallback(
    async (auto = false) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      try {
        await api.post(`/attempts/${attemptId}/submit`);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        toast.success(auto ? "Time expired. Exam submitted." : "Exam submitted!");
        navigate(`/result/${attemptId}`, { replace: true });
      } catch (err) {
        submittingRef.current = false;
        toast.error(err.message);
      }
    },
    [attemptId, navigate]
  );

  // Countdown / Elapsed timer tick
  useEffect(() => {
    if (!attempt || !exam) return;
    const tick = () => {
      const nowServer = Date.now() + serverOffsetMs;
      if (exam.timing?.mode === "fixed" && attempt.deadlineAt) {
        const diff = new Date(attempt.deadlineAt).getTime() - nowServer;
        setRemainingMs(Math.max(0, diff));
        if (diff <= 0) {
          handleFinalSubmit(true);
        }
      } else {
        setElapsedMs(Math.max(0, nowServer - new Date(attempt.startedAt).getTime()));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [attempt, exam, serverOffsetMs, handleFinalSubmit]);

  const captureSnapshot = useCallback(() => {
    try {
      const video = selfVideoRef.current;
      if (!video || video.videoWidth === 0) return null;
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.5);
    } catch {
      return null;
    }
  }, []);

  const emitViolation = useCallback(
    (type, severity = "medium", meta = {}) => {
      if (!socketRef.current || !exam) return;
      const maxV = exam.settings?.maxViolations ?? 5;
      const snapshot = severity === "high" ? captureSnapshot() : null;

      socketRef.current.emit("student:violation", {
        attemptId,
        examId: exam._id,
        type,
        severity,
        meta,
        snapshot,
      });

      const next = violationCountRef.current + 1;
      violationCountRef.current = next;
      setViolationCount(next);
      toast.error(`Warning ${next} of ${maxV}: ${type.replace(/_/g, " ")}`);
    },
    [attemptId, exam, captureSnapshot]
  );

  // Setup local media stream (camera & mic)
  const startLocalMedia = useCallback(async () => {
    if (!exam) return;
    const needCam = exam.settings?.requireCamera ?? true;
    const needMic = exam.settings?.requireMic ?? true;
    if (!needCam && !needMic) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: needCam,
        audio: needMic,
      });
      localStreamRef.current = stream;
      if (selfVideoRef.current && needCam) {
        selfVideoRef.current.srcObject = stream;
      }
      setMediaBlocked(false);

      stream.getTracks().forEach((track) => {
        track.onended = () => {
          setMediaBlocked(true);
          emitViolation(
            track.kind === "video" ? "camera_off" : "mic_off",
            "high"
          );
        };
      });
    } catch {
      setMediaBlocked(true);
    }
  }, [exam, emitViolation]);

  useEffect(() => {
    if (exam) startLocalMedia();
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [exam, startLocalMedia]);

  // Setup Socket.IO & WebRTC signaling
  useEffect(() => {
    if (!attempt || !exam) return;
    let active = true;

    createAuthedSocket().then((socket) => {
      if (!active) {
        socket.disconnect();
        return;
      }
      socketRef.current = socket;

      socket.on("connect", () => {
        setConnected(true);
        socket.emit("student:join_exam", { attemptId, examId: exam._id });
      });

      socket.on("disconnect", () => setConnected(false));

      socket.on("webrtc:request_offer", async ({ adminSocketId }) => {
        const pc = new RTCPeerConnection(getIceConfiguration());
        peerConnectionsRef.current.set(adminSocketId, pc);

        if (localStreamRef.current) {
          localStreamRef.current
            .getTracks()
            .forEach((track) => pc.addTrack(track, localStreamRef.current));
        }

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit("webrtc:ice_candidate", {
              targetSocketId: adminSocketId,
              candidate: e.candidate,
              attemptId,
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("webrtc:offer", {
          targetSocketId: adminSocketId,
          offer,
          attemptId,
        });
      });

      socket.on("webrtc:answer", async ({ fromSocketId, answer }) => {
        const pc = peerConnectionsRef.current.get(fromSocketId);
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
      });

      socket.on("webrtc:ice_candidate", async ({ fromSocketId, candidate }) => {
        const pc = peerConnectionsRef.current.get(fromSocketId);
        if (pc && candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      });

      // Admin -> Student voice
      socket.on("admin:voice_offer", async ({ offer, adminSocketId }) => {
        if (voicePcRef.current) voicePcRef.current.close();
        const pc = new RTCPeerConnection(getIceConfiguration());
        voicePcRef.current = pc;

        pc.ontrack = (e) => {
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = e.streams[0];
            remoteAudioRef.current.play().catch(() => {});
          }
          setTeacherSpeaking(true);
        };

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit("admin:voice_ice", {
              targetSocketId: adminSocketId,
              candidate: e.candidate,
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("admin:voice_answer", { targetSocketId: adminSocketId, answer });
      });

      socket.on("admin:voice_ice", async ({ candidate }) => {
        if (voicePcRef.current && candidate) {
          await voicePcRef.current
            .addIceCandidate(new RTCIceCandidate(candidate))
            .catch(() => {});
        }
      });

      socket.on("admin:voice_stop", () => {
        setTeacherSpeaking(false);
        if (voicePcRef.current) {
          voicePcRef.current.close();
          voicePcRef.current = null;
        }
      });

      socket.on("student:admin_message", (msg) => {
        setAdminMessage(msg);
      });

      socket.on("exam:force_ended", ({ reason }) => {
        toast.error(reason || "Exam ended");
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        navigate(`/result/${attemptId}`, { replace: true });
      });
    });

    return () => {
      active = false;
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      if (voicePcRef.current) voicePcRef.current.close();
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [attempt, exam, attemptId, navigate]);

  // Anti-cheating listeners
  useEffect(() => {
    if (!exam) return;

    const onVisibility = () => {
      if (document.hidden) {
        if (!awayStartRef.current) {
          awayStartRef.current = Date.now();
          emitViolation("tab_hidden", "high");
        }
      } else if (awayStartRef.current) {
        const durationMs = Date.now() - awayStartRef.current;
        awayStartRef.current = null;
        socketRef.current?.emit("student:violation", {
          attemptId,
          examId: exam._id,
          type: "tab_returned",
          severity: "low",
          meta: { durationMs },
        });
      }
    };

    const onBlur = () => {
      if (!awayStartRef.current) {
        awayStartRef.current = Date.now();
        emitViolation("window_blur", "high");
      }
    };

    const onFocus = () => {
      if (awayStartRef.current && !document.hidden) {
        const durationMs = Date.now() - awayStartRef.current;
        awayStartRef.current = null;
        socketRef.current?.emit("student:violation", {
          attemptId,
          examId: exam._id,
          type: "window_focus",
          severity: "low",
          meta: { durationMs },
        });
      }
    };

    const onFullscreenChange = () => {
      if (exam.settings?.requireFullscreen && !document.fullscreenElement) {
        setFullscreenBlocked(true);
        emitViolation("fullscreen_exit", "high");
      } else {
        setFullscreenBlocked(false);
      }
    };

    const onCopyOrCut = (e) => {
      e.preventDefault();
      const len = window.getSelection()?.toString()?.length || 0;
      emitViolation("copy_attempt", "high", { selectedLength: len });
    };

    const onPasteOrContext = (e) => e.preventDefault();

    const onKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (
        (mod && ["c", "a", "x", "p", "s", "u"].includes(key)) ||
        e.key === "F12" ||
        e.key === "PrintScreen"
      ) {
        e.preventDefault();
        emitViolation("copy_attempt", "high", { shortcut: e.key });
      }
    };

    const onBeforeUnload = (e) => {
      emitViolation("page_leave_attempt", "medium");
      e.preventDefault();
      e.returnValue = "";
    };

    const devToolsCheck = setInterval(() => {
      const widthDiff = window.outerWidth - window.innerWidth;
      const heightDiff = window.outerHeight - window.innerHeight;
      if (widthDiff > 180 || heightDiff > 180) {
        emitViolation("devtools_suspected", "high");
      }
    }, 10000);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("copy", onCopyOrCut);
    document.addEventListener("cut", onCopyOrCut);
    document.addEventListener("paste", onPasteOrContext);
    document.addEventListener("contextmenu", onPasteOrContext);
    document.addEventListener("dragstart", onPasteOrContext);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      clearInterval(devToolsCheck);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("copy", onCopyOrCut);
      document.removeEventListener("cut", onCopyOrCut);
      document.removeEventListener("paste", onPasteOrContext);
      document.removeEventListener("contextmenu", onPasteOrContext);
      document.removeEventListener("dragstart", onPasteOrContext);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [exam, attemptId, emitViolation]);

  const debouncedSave = useDebouncedCallback(async (questionId, selectedIndex) => {
    try {
      await api.patch(`/attempts/${attemptId}/answer`, { questionId, selectedIndex });
    } catch (err) {
      toast.error(err.message);
    }
  }, 350);

  const selectOption = (questionId, idx) => {
    const next = { ...answers, [questionId]: idx };
    setAnswers(next);
    debouncedSave(questionId, idx);
    socketRef.current?.emit("student:progress", {
      attemptId,
      examId: exam._id,
      answeredCount: Object.keys(next).length,
    });
  };

  const confirmSubmit = async () => {
    const unanswered = questions.length - Object.keys(answers).length;
    const res = await Swal.fire({
      title: "Submit exam?",
      text:
        unanswered > 0
          ? `You still have ${unanswered} unanswered question(s).`
          : "You have answered all questions. Ready to submit?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Submit Exam",
    });
    if (res.isConfirmed) {
      handleFinalSubmit(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-100 p-8">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="skeleton h-12 w-full" />
          <div className="skeleton h-80 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-base-100 p-8">
        <div className="max-w-xl mx-auto alert alert-error">{error.message}</div>
      </div>
    );
  }

  const currentQ = questions[currentIdx];

  return (
    <div className="min-h-screen bg-base-100 flex flex-col exam-no-select">
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      <header className="border-b border-base-300 bg-base-100 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="min-w-0">
          <h1 className="font-semibold text-base truncate">{exam.title}</h1>
          <p className="text-xs text-base-content/60">
            Question {currentIdx + 1} of {questions.length}
          </p>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {teacherSpeaking && (
            <span className="badge badge-warning gap-1.5 animate-pulse">
              <Volume2 className="w-3.5 h-3.5" />
              Teacher is speaking
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 text-xs ${
              connected ? "text-success" : "text-error"
            }`}
          >
            {connected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{connected ? "Connected" : "Reconnecting"}</span>
          </span>

          <div className="px-3 py-1.5 rounded-lg bg-base-200 border border-base-300 font-mono text-sm font-semibold flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            {exam.timing?.mode === "fixed" && remainingMs !== null
              ? formatDuration(remainingMs)
              : formatDuration(elapsedMs)}
          </div>

          <button onClick={confirmSubmit} className="btn btn-primary btn-sm gap-1.5">
            <Send className="w-3.5 h-3.5" />
            Submit
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        <section className="lg:col-span-3 space-y-6">
          {currentQ && (
            <div className="border border-base-300 rounded-xl p-6 sm:p-8 bg-base-100 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-mono text-base-content/60">
                    Question {currentIdx + 1} · {currentQ.marks} marks
                  </span>
                  <h2 className="text-lg sm:text-xl font-medium leading-relaxed">
                    {currentQ.text}
                  </h2>
                </div>
                <button
                  onClick={() =>
                    setMarked((prev) => ({
                      ...prev,
                      [currentQ._id]: !prev[currentQ._id],
                    }))
                  }
                  className={`btn btn-sm gap-1.5 shrink-0 ${
                    marked[currentQ._id] ? "btn-warning" : "btn-ghost"
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {marked[currentQ._id] ? "Marked" : "Review"}
                </button>
              </div>

              <div className="space-y-3">
                {currentQ.options.map((opt, idx) => {
                  const selected = answers[currentQ._id] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => selectOption(currentQ._id, idx)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center gap-3 ${
                        selected
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-base-300 hover:bg-base-200/50"
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-mono shrink-0 ${
                          selected
                            ? "border-primary bg-primary text-primary-content"
                            : "border-base-300 bg-base-200/60"
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="text-sm sm:text-base">{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-base-300">
                <button
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  disabled={currentIdx === 0}
                  className="btn btn-outline btn-sm gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <button
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                  }
                  disabled={currentIdx === questions.length - 1}
                  className="btn btn-primary btn-sm gap-1.5"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        <aside className="space-y-6">
          {(exam.settings?.requireCamera ?? true) && (
            <div className="border border-base-300 rounded-xl p-3 bg-base-100 space-y-2">
              <div className="flex items-center justify-between text-xs text-base-content/70">
                <span>Proctor Camera</span>
                <span className="font-mono">
                  Warnings: {violationCount}/{exam.settings?.maxViolations ?? 5}
                </span>
              </div>
              <video
                ref={selfVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full aspect-video rounded-lg bg-base-200 object-cover"
              />
            </div>
          )}

          <div className="border border-base-300 rounded-xl p-4 bg-base-100 space-y-3">
            <h3 className="font-semibold text-sm">Question Navigator</h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = answers[q._id] !== undefined;
                const isMarked = marked[q._id];
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q._id}
                    onClick={() => setCurrentIdx(idx)}
                    className={`btn btn-xs font-mono ${
                      isCurrent
                        ? "btn-neutral"
                        : isMarked
                        ? "btn-warning"
                        : isAnswered
                        ? "btn-primary"
                        : "btn-outline border-base-300"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </main>

      {fullscreenBlocked && (
        <div className="fixed inset-0 z-50 bg-base-100/95 flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-base-300 rounded-xl p-8 bg-base-100 text-center space-y-4">
            <Maximize className="w-10 h-10 text-warning mx-auto" />
            <h2 className="text-xl font-bold">Fullscreen Required</h2>
            <p className="text-sm text-base-content/70">
              You exited fullscreen mode. This has been logged. Return to fullscreen to continue your exam.
            </p>
            <button
              onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
              className="btn btn-primary"
            >
              Return to Fullscreen
            </button>
          </div>
        </div>
      )}

      {mediaBlocked && (
        <div className="fixed inset-0 z-50 bg-base-100/95 flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-base-300 rounded-xl p-8 bg-base-100 text-center space-y-4">
            <VideoOff className="w-10 h-10 text-error mx-auto" />
            <h2 className="text-xl font-bold">Camera or Microphone Lost</h2>
            <p className="text-sm text-base-content/70">
              Your camera or microphone stream stopped. Restore device access to continue.
            </p>
            <button onClick={startLocalMedia} className="btn btn-primary">
              Restore Camera &amp; Mic
            </button>
          </div>
        </div>
      )}

      {adminMessage && (
        <div className="modal modal-open">
          <div className="modal-box border border-warning">
            <h3 className="font-bold text-lg flex items-center gap-2 text-warning">
              <AlertTriangle className="w-5 h-5" />
              Message from {adminMessage.from || "Instructor"}
            </h3>
            <p className="py-4 text-sm">{adminMessage.message}</p>
            <div className="modal-action">
              <button onClick={() => setAdminMessage(null)} className="btn btn-primary btn-sm">
                Acknowledge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
