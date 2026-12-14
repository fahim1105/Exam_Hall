import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Camera,
  Mic,
  Maximize,
  ShieldAlert,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function ExamLobbyPage() {
  const { examId } = useParams();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get("invite") || undefined;
  const navigate = useNavigate();

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);

  const [consent, setConsent] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [micLevel, setMicLevel] = useState(0);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["lobby-exam", examId],
    queryFn: async () => (await api.get(`/exams/${examId}`)).data,
  });

  const exam = data?.exam;
  const needCamera = exam?.settings?.requireCamera ?? true;
  const needMic = exam?.settings?.requireMic ?? true;
  const needFullscreen = exam?.settings?.requireFullscreen ?? true;

  const requestDevices = async () => {
    setMediaError("");
    try {
      if (!needCamera && !needMic) {
        setMediaReady(true);
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: needCamera,
        audio: needMic,
      });

      streamRef.current = stream;
      if (videoRef.current && needCamera) {
        videoRef.current.srcObject = stream;
      }

      if (needMic && stream.getAudioTracks().length > 0) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }

      setMediaReady(true);
    } catch (err) {
      setMediaReady(false);
      setMediaError(
        err.name === "NotAllowedError"
          ? "Camera or microphone permission was denied. Please allow access in your browser address bar and try again."
          : `Could not access media devices: ${err.message}`
      );
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startMutation = useMutation({
    mutationFn: async () => {
      if (needFullscreen && !document.fullscreenElement) {
        try {
          await document.documentElement.requestFullscreen();
        } catch {
          // Fullscreen may be blocked if user waited; ExamRoom also enforces it
        }
      }
      return (await api.post("/attempts/start", { examId, inviteToken })).data;
    },
    onSuccess: (res) => {
      navigate(`/exam/${res.attempt._id}`, { replace: true });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-4xl mx-auto p-6 space-y-4">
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
        <div className="max-w-4xl mx-auto p-6">
          <div className="alert alert-error">{error.message}</div>
        </div>
      </div>
    );
  }

  const canStart = consent && (mediaReady || (!needCamera && !needMic));

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
          <p className="text-sm text-base-content/70">
            Complete the device check and review the proctoring rules before starting.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-base-300 rounded-xl p-6 bg-base-100 space-y-4">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-primary" />
              Proctoring &amp; Exam Rules
            </h2>
            <ul className="space-y-2.5 text-sm text-base-content/80 list-disc pl-5">
              <li>
                <strong>Duration:</strong>{" "}
                {exam.timing?.mode === "unlimited"
                  ? "Unlimited (ends when teacher closes exam)"
                  : `${exam.timing?.durationMinutes} minutes (server-enforced)`}
              </li>
              <li>
                <strong>Questions:</strong> {data.questionCount} multiple-choice questions
              </li>
              {needCamera && (
                <li>
                  <strong>Camera:</strong> Your webcam video is streamed live to the teacher during the exam.
                </li>
              )}
              {needMic && (
                <li>
                  <strong>Microphone:</strong> Your audio is monitored, and the teacher may speak to you directly.
                </li>
              )}
              {needFullscreen && (
                <li>
                  <strong>Fullscreen:</strong> Exiting fullscreen is logged as a violation.
                </li>
              )}
              <li>
                <strong>Activity logging:</strong> Tab switches, window focus loss, right-click, and copy/cut/paste attempts are logged and sent to the teacher in real time.
              </li>
              <li>
                <strong>Violation limit:</strong> Maximum {exam.settings?.maxViolations ?? 5} warnings
                {exam.settings?.autoSubmitOnMaxViolations
                  ? " (reaching the limit auto-submits your exam)."
                  : "."}
              </li>
            </ul>

            <label className="flex items-start gap-3 pt-3 border-t border-base-300 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="checkbox checkbox-primary checkbox-sm mt-0.5"
              />
              <span className="text-sm">
                I understand what is monitored and consent to camera, microphone, and activity proctoring during this exam.
              </span>
            </label>
          </div>

          <div className="border border-base-300 rounded-xl p-6 bg-base-100 space-y-4">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <Camera className="w-4 h-4 text-primary" />
              Device Check
            </h2>

            {needCamera && (
              <div className="aspect-video rounded-lg bg-base-200 border border-base-300 overflow-hidden flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${mediaReady ? "block" : "hidden"}`}
                />
                {!mediaReady && (
                  <p className="text-xs text-base-content/60 px-4 text-center">
                    Click &ldquo;Check Camera &amp; Mic&rdquo; below to preview your video.
                  </p>
                )}
              </div>
            )}

            {needMic && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-base-content/70">
                  <span className="flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5" />
                    Microphone level
                  </span>
                  <span className="font-mono">{micLevel}%</span>
                </div>
                <progress
                  className="progress progress-primary w-full"
                  value={micLevel}
                  max="100"
                />
              </div>
            )}

            {mediaError && (
              <div className="alert alert-error text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{mediaError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={requestDevices}
                className="btn btn-outline btn-sm gap-2"
              >
                {mediaReady ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-success" />
                    Devices Ready
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    Check Camera &amp; Mic
                  </>
                )}
              </button>

              {needFullscreen && (
                <span className="text-xs text-base-content/60 inline-flex items-center gap-1">
                  <Maximize className="w-3.5 h-3.5" />
                  Fullscreen starts on launch
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={() => startMutation.mutate()}
            disabled={!canStart || startMutation.isPending}
            className="btn btn-primary gap-2"
          >
            {startMutation.isPending ? "Starting Exam..." : "Start Exam"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
