import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useParams, useNavigate } from "react-router-dom";
import { socket } from "../socket.js";
import { useUsercontext } from "@/context/userContext.jsx";
import CodeEditor from "@/components/CodeEditor";
import EditorNavbar from "@/components/EditorNavbar";
import ParticipantsPanel from "@/components/ParticipantsPanel";
import TimelinePanel from "@/components/TimelinePanel";
import { Separator } from "@/components/ui/separator";
import getGuestId from "@/utils/getGuestId.js";
import { toast } from "react-hot-toast";
import DialogueBox from "@/components/DialogueBox.jsx";
import { getFileExtension } from "@/utils/getFileExtension.js";
import {
  runCode,
  getSingleRoomDetails,
  getPistonStatus,
} from "@/api/room.api.js";
import { runInBrowser } from "@/utils/runInBrowser.js";
import DownloadDialog from "@/components/DownloadDialog.jsx";

function RoomEditor() {
  const { roomId } = useParams();

  // for kicking user
  const [targetUser, setTargetUser] = useState({});

  // code execution history
  const [executions, setExecutions] = useState([]);
  const [stdin, setStdin] = useState("");
  const [isRunning, setIsRunning] = useState(false);

  const [pistonReady, setPistonReady] = useState(false);
  const [cooldown, setCooldown] = useState(false);

  // for download dialog
  const [openDownload, setOpenDownload] = useState(false);

  // to handle leaving room on unmount
  const leaveTimer = useRef(null);
  useEffect(() => {
    clearTimeout(leaveTimer.current);

    return () => {
      leaveTimer.current = setTimeout(() => {
        if (socket.connected) socket.emit("leave-room");
      }, 0);
    };
  }, []);

  useEffect(() => {
    const onHide = () => socket.disconnect();
    const onShow = (e) => {
      if (e.persisted) socket.connect(); // page restored by Back/Forward
    };

    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  useEffect(() => {
    const check = () =>
      getPistonStatus()
        .then((res) => setPistonReady(res.data.ready))
        .catch(() => setPistonReady(false));

    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, []);

  // dialogue box states
  const [openCloseRoomDialog, setOpenCloseRoomDialog] = useState(false);
  const [openKickUserDialog, setKickUserDialog] = useState(false);

  const [events, setEvents] = useState([]);

  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState(
    "// Welcome to Syncode!\n// Start coding and collaborate in real-time.",
  );
  const debounceRef = useRef(null);
  const codeRef = useRef(
    "// Welcome to Syncode!\n// Start coding and collaborate in real-time.",
  );
  const languageRef = useRef("javascript");
  const isRemoteChange = useRef(false);
  const [participants, setParticipants] = useState([]);
  const [isOutputOpen, setIsOutputOpen] = useState(false);

  // room details
  const [isClosed, setIsClosed] = useState(false);
  const [roomData, setRoomData] = useState(null);

  // to show limits
  const [showLimits, setShowLimits] = useState(false);

  const navigate = useNavigate();

  const { user, loading } = useUsercontext();

  // auto scroll terminal to bottom on new output
  const terminalRef = useRef(null);

  useEffect(() => {
    terminalRef.current?.scrollTo({
      top: terminalRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [executions]);

  const currentUserId = user?._id || getGuestId();

  const currentUser = participants?.find((p) => p.userId === currentUserId);

  const isOwner =
    participants?.find((p) => p.userId === currentUserId)?.isOwner ?? false;

  // timeline
  useEffect(() => {
    socket.on("timeline-history", (history) => {
      setEvents(history);
    });

    socket.on("timeline-event", (event) => {
      setEvents((prev) => {
        if (prev.some((e) => e.id === event.id)) return prev;
        return [...prev, event];
      });
    });

    return () => {
      socket.off("timeline-history");
      socket.off("timeline-event");
    };
  }, []);

  // fetch room details
  useEffect(() => {
    const fetchRoom = async () => {
      try {
        const res = await getSingleRoomDetails(roomId);
        const room = res.data.data;

        setRoomData(room);

        if (!room.isActive) {
          setIsClosed(true);
        }
      } catch (error) {
        console.error("Failed to load room", error);
      }
    };

    fetchRoom();
  }, [roomId]);

  useEffect(() => {
    socket.on("participants", (item) => {
      setParticipants(item);
    });

    return () => {
      socket.off("participants");
    };
  }, []);

  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  // connect socket once
  useEffect(() => {
    if (isClosed) {
      socket.disconnect();
      return;
    }

    if (!socket.connected) {
      socket.connect();
    }
  }, [isClosed]);

  // join room
  useEffect(() => {
    // wait for this room's details, and join only if it's open
    if (loading || isClosed) return;
    if (roomData?.roomId !== roomId || !roomData.isActive) return;

    const joinRoom = () => {
      socket.emit("join-room", {
        roomId,
        userId: user?._id || getGuestId(),
        name: user?.username,
      });
    };

    socket.on("connect", joinRoom);

    if (socket.connected) {
      joinRoom();
    }

    return () => {
      socket.off("connect", joinRoom);
    };
  }, [roomId, user, loading, isClosed, roomData]);

  // listeners
  useEffect(() => {
    socket.on("code-change", ({ code, socketId }) => {
      if (socketId === socket.id) return;

      isRemoteChange.current = true;
      setCode(code);
    });

    socket.on("language-change", ({ language }) => setLanguage(language));

    socket.on("request-sync-code", (socketId) => {
      socket.emit("sync-code", {
        code: codeRef.current,
        language: languageRef.current,
        socketId,
      });
    });

    socket.on("sync-code", ({ code, language }) => {
      setCode(code);
      setLanguage(language);
    });

    socket.on("room-full", () => {
      toast.error("Room is full (max 10 participants)");
      navigate(user ? "/home" : "/");
    });

    socket.on("kicked", ({ message }) => {
      toast.error(message);
      navigate(user ? "/home" : "/");
    });

    return () => {
      socket.off("code-change");
      socket.off("language-change");
      socket.off("request-sync-code");
      socket.off("sync-code");
      socket.off("room-full");
      socket.off("kicked");
    };
  }, []);

  useEffect(() => {
    socket.on("room-closed", ({ message }) => {
      if (isOwner) {
        toast.success("Room closed successfully");
      } else {
        toast.error(message);
      }
      navigate(user ? "/home" : "/");
    });

    return () => socket.off("room-closed");
  }, [isOwner]);

  // code output
  useEffect(() => {
    socket.on("code-output", ({ output, executedBy, stdin }) => {
      const execution = {
        id: Date.now(),
        output,
        executedBy,
        stdin,
        timestamp: Date.now(),
      };

      setExecutions((prev) => [...prev.slice(-4), execution]);
      setIsOutputOpen(true);
      setIsRunning(false);
    });

    return () => socket.off("code-output");
  }, []);

  const handleCodeChange = (value) => {
    if (isRemoteChange.current) {
      isRemoteChange.current = false;
      return;
    }
    if (value === undefined) return;

    const valueCode = value;

    // update UI immediately
    setCode(valueCode);

    // clear previous debounce timer
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // emit change after small delay
    debounceRef.current = setTimeout(() => {
      socket.emit("code-change", {
        roomId,
        code: valueCode,
      });
    }, 200);
  };

  const handleLangChange = (language) => {
    setLanguage(language);

    socket.emit("language-change", {
      roomId,
      language: language,
    });
  };

  const handleKickUser = (userId, name) => {
    setTargetUser({ userId, name });
    setKickUserDialog(true);
  };

  const confirmKickUser = () => {
    if (!targetUser) return;

    socket.emit("kick-user", {
      roomId,
      userId: targetUser.userId,
    });

    setKickUserDialog(false);
    setTargetUser(null);

    toast.success(`${targetUser.name} was removed`);
  };

  const handleLeaveRoom = () => {
    socket.emit("leave-room");
    navigate(user ? "/home" : "/");
    toast.success("You left the room");
  };

  const handleCloseRoom = () => {
    setOpenCloseRoomDialog(true);
  };

  const confirmCloseRoom = () => {
    socket.emit("close-room", { roomId });
    setOpenCloseRoomDialog(false);
  };

  const handleRunCode = async () => {
    if (isRunning || cooldown || isClosed) return;

    const lang = languageRef.current;

    if (["javascript", "typescript", "python"].includes(lang)) {
      setIsRunning(true);
      setIsOutputOpen(true);
      try {
        const output = await runInBrowser(lang, codeRef.current, stdin);
        socket.emit("code-output", {
          output,
          stdin,
          executedBy: currentUser?.name,
        });
      } catch (error) {
        console.log("Error running code: ", error);
        toast.error("Failed to run code");
      } finally {
        setIsRunning(false);
      }
      return;
    }

    const needsPiston = ["c", "cpp", "java", "go"].includes(
      languageRef.current,
    );
    if (needsPiston && !pistonReady) {
      toast.error("Compiler service is unavailable");
      return;
    }

    try {
      setIsRunning(true);
      await runCode(roomId, {
        language: languageRef.current,
        code: codeRef.current,
        stdin,
        executedBy: currentUser?.name,
      });
      setIsOutputOpen(true);
    } catch (error) {
      console.log("Error running code: ", error);
      toast.error(error?.response?.data?.message || "Failed to run code");
      setIsRunning(false);

      if (error?.response?.status === 429) {
        const secs = Number(error.response.headers["retry-after"]) || 10;
        setCooldown(true);
        setTimeout(() => setCooldown(false), secs * 1000);
      }
    }
  };

  const handleDownloadCode = (fileName) => {
    const downloadCode = isClosed ? roomData?.code || "" : codeRef.current;
    const downloadLang = isClosed
      ? roomData?.language || "javascript"
      : languageRef.current;

    const blob = new Blob([downloadCode], { type: "text/plain" });

    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    // a.download = `syncode-${roomId}.${getFileExtension(downloadLang)}`;
    a.download = fileName;

    document.body.appendChild(a);
    a.click();

    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!roomData && !isClosed) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        Loading room...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <EditorNavbar
        roomId={roomId}
        language={!isClosed ? language : roomData?.language || "javascript"}
        onLanguageChange={handleLangChange}
        onLeaveRoom={handleLeaveRoom}
        isOwner={isOwner}
        onCloseRoom={handleCloseRoom}
        isOutputOpen={isOutputOpen}
        onCodeRun={handleRunCode}
        onDownload={() => setOpenDownload(true)}
        onToggleOutput={() => setIsOutputOpen((current) => !current)}
        isClosed={isClosed}
        pistonReady={pistonReady}
        cooldown={cooldown}
      />
      {!isClosed && (
        <div>
          <DialogueBox
            open={openCloseRoomDialog}
            onOpenChange={setOpenCloseRoomDialog}
            onConfirm={confirmCloseRoom}
            title={"Close the room?"}
            desc={"This will remove everyone from the room."}
            action={"Close Room"}
          />

          <DialogueBox
            open={openKickUserDialog}
            onOpenChange={setKickUserDialog}
            onConfirm={confirmKickUser}
            title={`Kick ${targetUser?.name}?`}
            desc="This user will be removed from the room."
            action="Kick User"
          />
        </div>
      )}
      <DownloadDialog
        open={openDownload}
        onOpenChange={setOpenDownload}
        defaultName={`syncode-${roomId}`}
        extension={getFileExtension(
          isClosed ? roomData?.language || "javascript" : language,
        )}
        onDownload={handleDownloadCode}
      />
      <main className="flex min-h-0 flex-1">
        {!isClosed && (
          <aside className="flex w-1/5 min-w-64 flex-col border-r border-zinc-800 bg-zinc-950 p-3">
            <div className="min-h-0 flex-1">
              <ParticipantsPanel
                participants={participants}
                currentUserId={currentUserId}
                isOwner={isOwner}
                onKickUser={handleKickUser}
              />
            </div>

            <Separator className="my-3 bg-zinc-800" />

            <div className="min-h-0 flex-1">
              <TimelinePanel events={events} />
            </div>
          </aside>
        )}

        <section className="flex min-w-0 flex-1 flex-col bg-zinc-950 p-3">
          {isClosed && (
            <div className="mb-3 rounded-md bg-zinc-800 px-3 py-2 text-sm text-zinc-400">
              🔒 This room is closed. You are viewing a read-only snapshot.
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
            <CodeEditor
              language={
                !isClosed ? language : roomData?.language || "javascript"
              }
              value={!isClosed ? code : roomData?.code || ""}
              onChange={!isClosed ? handleCodeChange : undefined}
              socket={!isClosed ? socket : null}
              roomId={roomId}
              participants={participants}
              readOnly={isClosed}
            />
          </div>
          <AnimatePresence initial={false}>
            {isOutputOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "40vh", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="overflow-hidden"
              >
                <div className="mt-3 flex h-[40vh] flex-col rounded-lg border border-zinc-800 bg-black font-mono text-sm text-emerald-300">
                  {" "}
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2 text-zinc-500">
                    <div className="flex items-center gap-3">
                      <span>&gt; Program Output</span>
                      <button
                        type="button"
                        onClick={() => setShowLimits((open) => !open)}
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        ⓘ Limits
                      </button>
                    </div>

                    <button
                      onClick={() => setExecutions([])}
                      className="text-xs text-zinc-400 hover:text-red-400 transition"
                    >
                      Clear
                    </button>
                  </div>
                  {/* Limits info */}
                  {showLimits && (
                    <div className="border-b border-zinc-800 px-4 py-2 text-xs text-zinc-400 space-y-1">
                      <p>
                        <b>Time:</b> a program is stopped if it runs longer than
                        5 seconds.
                      </p>
                      <p>
                        <b>JavaScript, TypeScript, Python:</b> run on your own
                        device, with no limit on the number of runs.
                      </p>
                      <p>
                        <b>C, C++, Java, Go:</b> run on our server. You can run
                        5 times a minute and 60 times an hour. People on the
                        same Wi-Fi may share this.
                      </p>
                      <p>
                        <b>In a room:</b> up to 10 people. Server languages
                        allow one run at a time, and 10 a minute.
                      </p>
                      <p>
                        <b>Size:</b> very long output is cut off. Server
                        programs can be up to 20,000 characters and are stopped
                        if they use too much memory.
                      </p>
                    </div>
                  )}
                  {/* Output history */}
                  <div
                    ref={terminalRef}
                    className="flex-1 overflow-y-auto px-4 py-3 space-y-4"
                  >
                    {executions.map((exec) => (
                      <div key={exec.id}>
                        {/* Execution header */}
                        <p className="text-xs text-zinc-500">
                          {new Date(exec.timestamp).toLocaleTimeString()} ⚡{" "}
                          {exec.executedBy}
                        </p>

                        {/* stdin preview */}
                        {exec.stdin && (
                          <>
                            <p className="text-[11px] text-zinc-500 mt-1">
                              Input:
                            </p>
                            <pre className="whitespace-pre-wrap text-yellow-300">
                              {exec.stdin}
                            </pre>
                          </>
                        )}

                        {/* output */}
                        <p className="text-[11px] text-zinc-500 mt-1">
                          Output:
                        </p>
                        <pre className="whitespace-pre-wrap text-zinc-300">
                          {exec.output}
                        </pre>
                      </div>
                    ))}

                    {isRunning && (
                      <p className="text-yellow-400">▶ Running...</p>
                    )}

                    {executions.length === 0 && !isRunning && (
                      <p className="text-zinc-500">Ready to run your code.</p>
                    )}
                  </div>
                  {/* stdin input */}
                  <div className="border-t border-zinc-800 p-2">
                    <textarea
                      value={stdin}
                      onChange={(e) => setStdin(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleRunCode();
                        }
                      }}
                      placeholder="Program input (stdin): Enter all required input before clicking Run."
                      className="w-full bg-zinc-900 text-zinc-300 text-xs px-2 py-1 rounded outline-none resize-none"
                      rows={2}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>
    </div>
  );
}

export default RoomEditor;
