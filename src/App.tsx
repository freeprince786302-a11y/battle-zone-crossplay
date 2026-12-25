import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { GameView } from './components/GameView';
import { HomeScreen } from './components/HomeScreen';
import { LobbyView } from './components/LobbyView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PartyNetwork, sanitizeRoomCode, type NetworkStatus } from './game/network';
import { PartyHostController } from './game/partyHost';
import { partySound } from './game/sound';
import { AVATARS, type CategorySelection } from './game/words';
import type {
  GuessOptionsPayload,
  HostMessage,
  PrivateRolePayload,
  PublicGameState,
  ReactionBurst,
} from './game/types';

const SESSION_KEY = 'jhoota_kaun_session_v1';
const PROFILE_KEY = 'jhoota_kaun_profile_v1';

function getOrCreateSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 6) return existing;
    const id = `p-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    window.localStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function loadProfile(): { name: string; avatarId: string; muted: boolean } {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: '', avatarId: AVATARS[0].id, muted: false };
    const parsed = JSON.parse(raw) as Partial<{ name: string; avatarId: string; muted: boolean }>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name.slice(0, 14) : '',
      avatarId: typeof parsed.avatarId === 'string' ? parsed.avatarId : AVATARS[0].id,
      muted: parsed.muted === true,
    };
  } catch {
    return { name: '', avatarId: AVATARS[0].id, muted: false };
  }
}

function saveProfile(name: string, avatarId: string, muted: boolean): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, avatarId, muted }));
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const sessionIdRef = useRef<string>(getOrCreateSessionId());
  const netRef = useRef<PartyNetwork | null>(null);
  const hostRef = useRef<PartyHostController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<string>('LOBBY');

  const initialProfile = useRef(loadProfile()).current;
  const [name, setName] = useState(initialProfile.name);
  const [avatarId, setAvatarId] = useState(initialProfile.avatarId);
  const [muted, setMuted] = useState(initialProfile.muted);
  const [joinCode, setJoinCode] = useState(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('room') ?? '';
      return sanitizeRoomCode(param);
    } catch {
      return '';
    }
  });

  const [netStatus, setNetStatus] = useState<NetworkStatus>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [publicState, setPublicState] = useState<PublicGameState | null>(null);
  const [privateRole, setPrivateRole] = useState<PrivateRolePayload | null>(null);
  const [guessOptions, setGuessOptions] = useState<GuessOptionsPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);

  useEffect(() => {
    partySound.setMuted(muted);
    saveProfile(name, avatarId, muted);
  }, [name, avatarId, muted]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const pushReaction = useCallback((burst: ReactionBurst) => {
    partySound.playPop();
    setReactions((prev) => [...prev.slice(-3), burst]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== burst.id));
    }, 2100);
  }, []);

  const cleanupRoom = useCallback(() => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    hostRef.current?.destroy();
    hostRef.current = null;
    netRef.current?.destroy();
    netRef.current = null;
    setPublicState(null);
    setPrivateRole(null);
    setGuessOptions(null);
    setActiveRoomCode(null);
    setIsHost(false);
    setNetStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      cleanupRoom();
    };
  }, [cleanupRoom]);

  // Play crisp phase transition sound effects
  useEffect(() => {
    const curr = publicState?.phase ?? 'LOBBY';
    if (curr !== prevPhaseRef.current) {
      if (curr === 'ROLE_REVEAL') partySound.playFlip();
      else if (curr === 'CLUES') partySound.playPop();
      else if (curr === 'GUESS') partySound.playCaught();
      else if (curr === 'RESULTS') {
        const jhootaWon = publicState?.lastResult?.winner === 'jhoota';
        if (jhootaWon) partySound.playEscape();
        else partySound.playWin();
      } else if (curr === 'FINAL') partySound.playWin();
      prevPhaseRef.current = curr;
    }
  }, [publicState?.phase, publicState?.lastResult?.winner]);

  const handleHostIncoming = useCallback((msg: HostMessage) => {
    switch (msg.type) {
      case 'public_state':
        setPublicState(msg.state);
        break;
      case 'private_role':
        setPrivateRole(msg.role);
        break;
      case 'guess_options':
        setGuessOptions(msg.payload);
        break;
      case 'reaction':
        pushReaction(msg.burst);
        break;
      case 'notice':
        showToast(msg.text);
        break;
    }
  }, [pushReaction, showToast]);

  const handleCreateRoom = useCallback(async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorText('Pehle apna naam likho!');
      return;
    }
    setErrorText(null);
    cleanupRoom();

    const net = new PartyNetwork({
      onStatus: (status, msg) => {
        setNetStatus(status);
        if (status === 'error' && msg) setErrorText(msg);
      },
      onData: (peerId, data) => {
        hostRef.current?.handleClientMessage(peerId, data);
      },
      onPeerOpen: () => {
        partySound.playJoin();
      },
      onPeerClose: (peerId) => {
        hostRef.current?.handleGuestDisconnect(peerId);
      },
    });
    netRef.current = net;

    const code = await net.createRoom();
    if (!code) {
      cleanupRoom();
      return;
    }

    const host = new PartyHostController(
      code,
      sessionIdRef.current,
      trimmed,
      avatarId,
      {
        sendToGuest: (peerId, msg) => net.sendToGuest(peerId, msg),
        broadcast: (msg) => net.broadcast(msg),
        onLocalPublicState: (st) => setPublicState(st),
        onLocalPrivateRole: (role) => setPrivateRole(role),
        onLocalGuessOptions: (opt) => setGuessOptions(opt),
        onLocalReaction: (burst) => pushReaction(burst),
        onLocalNotice: (text) => showToast(text),
      },
    );
    hostRef.current = host;
    setIsHost(true);
    setActiveRoomCode(code);
    partySound.playJoin();
  }, [avatarId, cleanupRoom, name, pushReaction, showToast]);

  const attemptJoin = useCallback(
    async (code: string, isReconnect = false) => {
      const trimmed = name.trim();
      if (!trimmed) {
        setErrorText('Pehle apna naam likho!');
        return;
      }
      const cleanCode = sanitizeRoomCode(code);
      if (cleanCode.length !== 4) {
        setErrorText('4 huroof ka sahi code likho!');
        return;
      }
      setErrorText(null);
      if (!isReconnect) cleanupRoom();

      const net = new PartyNetwork({
        onStatus: (status, msg) => {
          setNetStatus(status);
          if (status === 'error' && msg && !isReconnect) setErrorText(msg);
        },
        onData: (_peerId, data) => {
          if (data && typeof data === 'object') {
            handleHostIncoming(data as HostMessage);
          }
        },
        onPeerClose: () => {
          setNetStatus('reconnecting');
          showToast('Connection toot gaya — dobara jur rahe hain...');
          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = window.setTimeout(() => {
            void attemptJoin(cleanCode, true).then((ok) => {
              if (!ok) {
                setErrorText('Host chala gaya! Naya room banao.');
                cleanupRoom();
              }
            });
          }, 1800);
        },
      });
      netRef.current = net;

      const ok = await net.joinRoom(cleanCode);
      if (!ok) {
        if (!isReconnect) cleanupRoom();
        return false;
      }
      setIsHost(false);
      setActiveRoomCode(cleanCode);
      net.sendToHost({
        type: 'hello',
        sessionId: sessionIdRef.current,
        name: trimmed,
        avatarId,
      });
      partySound.playJoin();
      return true;
    },
    [avatarId, cleanupRoom, handleHostIncoming, name, showToast],
  );

  const sendAction = useCallback(
    (msg: Record<string, unknown>) => {
      if (isHost && hostRef.current) {
        hostRef.current.handleClientMessage(null, { ...msg, sessionId: sessionIdRef.current });
      } else if (netRef.current) {
        netRef.current.sendToHost({ ...msg, sessionId: sessionIdRef.current });
      }
    },
    [isHost],
  );

  const getInviteUrl = useCallback(() => {
    const code = publicState?.roomCode ?? activeRoomCode ?? '';
    return `${window.location.origin}/?room=${code}`;
  }, [activeRoomCode, publicState?.roomCode]);

  const handleCopyCode = useCallback(async () => {
    const code = publicState?.roomCode ?? '';
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Code "${code}" copy ho gaya!`);
    } catch {
      showToast(`Room code: ${code}`);
    }
  }, [publicState?.roomCode, showToast]);

  const handleShareInvite = useCallback(async () => {
    const code = publicState?.roomCode ?? '';
    const url = getInviteUrl();
    const text = `Aa jao "Jhoota Kaun?" khelte hain! Room Code: ${code}\n${url}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Jhoota Kaun?', text, url });
        return;
      }
    } catch {
      // Fallback to copy
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Invite link copy ho gaya!');
    } catch {
      showToast(`Code bhejo: ${code}`);
    }
  }, [getInviteUrl, publicState?.roomCode, showToast]);

  const handleShareFinalResult = useCallback(async () => {
    const award = publicState?.finalAward;
    if (!award) return;
    const text = `"Jhoota Kaun?" ka nateeja!\n👑 ${award.winnerTitle}: ${award.winnerName} (${award.winnerScore} pts)\n😅 ${award.loserTitle}: ${award.loserName} (${award.loserScore} pts)\nAgli baar tum bhi khelna!`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Jhoota Kaun?', text });
        return;
      }
    } catch {
      // Fallback
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Nateeja copy ho gaya!');
    } catch {
      showToast('Screenshot doston ko bhej do!');
    }
  }, [publicState?.finalAward, showToast]);

  const handleLeave = useCallback(() => {
    partySound.playPop();
    cleanupRoom();
    setErrorText(null);
  }, [cleanupRoom]);

  return (
    <div className="party-bg relative flex min-h-dvh w-full flex-col items-center overflow-x-hidden">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="animate-pop pointer-events-none fixed top-4 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-2xl border border-amber-300/60 bg-[#1a1133]/95 px-4 py-2 font-display text-xs font-bold text-amber-200 shadow-2xl"
        >
          {toast}
        </div>
      )}

      {/* Floating Reaction Bursts */}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-40" aria-hidden="true">
        {reactions.map((r, i) => (
          <div
            key={r.id}
            style={{ left: `${28 + ((i * 22) % 46)}%` }}
            className="animate-reaction fixed flex items-center gap-1.5 rounded-2xl border border-white/20 bg-[#1a1133]/90 px-3 py-1 font-display text-xs font-bold text-white shadow-lg"
          >
            <span className="text-lg">{r.emoji}</span>
            <span>{r.playerName}</span>
          </div>
        ))}
      </div>

      {/* Main Mobile-First Column */}
      <main className="safe-area-pad relative z-10 flex min-h-dvh w-full max-w-[460px] flex-col">
        {/* Compact Header */}
        <header className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="/icons/icon.svg"
              alt="Jhoota Kaun?"
              className="h-9 w-9 shrink-0 rounded-xl shadow-md ring-1 ring-amber-200/30"
            />
            <div className="min-w-0">
              <div className="font-display truncate text-base font-bold text-amber-100">
                Jhoota Kaun?
              </div>
              {publicState && (
                <div className="text-[10.5px] font-semibold text-purple-200/75 tabular-nums">
                  Room {publicState.roomCode} · {publicState.players.filter((p) => p.connected).length} online
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Awaaz kholo' : 'Awaaz band karo'}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-amber-100 transition active:scale-95"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-slate-300" />
              ) : (
                <Volume2 className="h-4 w-4 text-amber-300" />
              )}
            </button>
          </div>
        </header>

        {/* Active Screen */}
        {!publicState ? (
          <HomeScreen
            name={name}
            avatarId={avatarId}
            joinCode={joinCode}
            busy={netStatus === 'connecting'}
            errorText={errorText}
            onNameChange={setName}
            onAvatarChange={setAvatarId}
            onJoinCodeChange={setJoinCode}
            onCreateRoom={() => void handleCreateRoom()}
            onJoinRoom={() => void attemptJoin(joinCode)}
          />
        ) : publicState.phase === 'LOBBY' ? (
          <LobbyView
            state={publicState}
            isHost={isHost}
            myId={sessionIdRef.current}
            onCopyCode={() => void handleCopyCode()}
            onShareInvite={() => void handleShareInvite()}
            onSettingsChange={(cat: CategorySelection, rounds: number) =>
              hostRef.current?.setSettings(cat, rounds)
            }
            onStartGame={() => hostRef.current?.startGame()}
            onLeave={handleLeave}
          />
        ) : (
          <GameView
            state={publicState}
            myId={sessionIdRef.current}
            isHost={isHost}
            privateRole={privateRole}
            guessOptions={guessOptions}
            onRoleReady={() => sendAction({ type: 'role_ready' })}
            onSubmitClue={(word) => sendAction({ type: 'submit_clue', word })}
            onCastVote={(targetId) => sendAction({ type: 'cast_vote', targetId })}
            onSubmitGuess={(word) => sendAction({ type: 'submit_guess', word })}
            onSendReaction={(reactionId) => sendAction({ type: 'send_reaction', reactionId })}
            onHostAdvance={() => hostRef.current?.forceAdvancePhase()}
            onPlayAgain={() => hostRef.current?.startGame()}
            onReturnToLobby={() => hostRef.current?.returnToLobby()}
            onShareResult={() => void handleShareFinalResult()}
          />
        )}
      </main>
    </div>
  );
}
