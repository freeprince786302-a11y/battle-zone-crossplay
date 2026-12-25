import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  RotateCcw,
  Send,
  Share2,
  SkipForward,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { REACTIONS } from '../game/words';
import type {
  GuessOptionsPayload,
  PrivateRolePayload,
  PublicGameState,
} from '../game/types';

interface GameViewProps {
  state: PublicGameState;
  myId: string;
  isHost: boolean;
  privateRole: PrivateRolePayload | null;
  guessOptions: GuessOptionsPayload | null;
  onRoleReady: () => void;
  onSubmitClue: (word: string) => void;
  onCastVote: (targetId: string) => void;
  onSubmitGuess: (word: string) => void;
  onSendReaction: (reactionId: string) => void;
  onHostAdvance: () => void;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  onShareResult: () => void;
}

const CONFETTI = ['🎉', '⭐', '🕵️', '✨', '🔥', '👑', '🎊'];

function useCountdown(phaseEndsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!phaseEndsAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [phaseEndsAt]);
  if (!phaseEndsAt) return null;
  return Math.max(0, Math.ceil((phaseEndsAt - now) / 1000));
}

export const GameView: React.FC<GameViewProps> = ({
  state,
  myId,
  isHost,
  privateRole,
  guessOptions,
  onRoleReady,
  onSubmitClue,
  onCastVote,
  onSubmitGuess,
  onSendReaction,
  onHostAdvance,
  onPlayAgain,
  onReturnToLobby,
  onShareResult,
}) => {
  const [peeked, setPeeked] = useState(false);
  const [clueInput, setClueInput] = useState('');
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const secondsLeft = useCountdown(state.phaseEndsAt);

  useEffect(() => {
    setPeeked(false);
    setClueInput('');
    setSelectedVote(null);
  }, [state.roundNumber, state.phase]);

  const me = useMemo(
    () => state.players.find((p) => p.id === myId) ?? null,
    [state.players, myId],
  );
  const isMyTurn = state.phase === 'CLUES' && state.currentTurnPlayerId === myId;
  const currentTurnPlayer = useMemo(
    () => state.players.find((p) => p.id === state.currentTurnPlayerId) ?? null,
    [state.players, state.currentTurnPlayerId],
  );
  const sortedScores = useMemo(
    () => state.players.slice().sort((a, b) => b.score - a.score),
    [state.players],
  );

  const handleClueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const first = clueInput.trim().split(/\s+/)[0] ?? '';
    if (!first) return;
    onSubmitClue(first);
    setClueInput('');
  };

  // Header Round + Timer Strip
  const statusBar = (
    <div className="flex items-center justify-between text-xs font-bold tabular-nums">
      <div className="flex items-center gap-1.5 text-amber-200">
        <span>
          Round {state.roundNumber}/{state.totalRounds}
        </span>
        {state.activeCategoryName && (
          <>
            <span className="text-white/30">·</span>
            <span>
              {state.activeCategoryEmoji} {state.activeCategoryName}
            </span>
          </>
        )}
      </div>
      {secondsLeft !== null && (
        <span
          className={`flex items-center gap-1 rounded-xl px-2 py-0.5 ${
            secondsLeft <= 10
              ? 'bg-rose-500/30 text-rose-200'
              : 'bg-white/10 text-amber-100'
          }`}
        >
          <Clock className="h-3 w-3" />
          {secondsLeft}s
        </span>
      )}
    </div>
  );

  // Quick Reaction Bar (used in CLUES, DISCUSSION, VOTING, GUESS)
  const reactionBar = (
    <div className="flex items-center justify-between gap-1 rounded-2xl border border-white/10 bg-white/5 p-1.5">
      {REACTIONS.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => onSendReaction(r.id)}
          aria-label={r.label}
          className="flex h-10 flex-1 items-center justify-center rounded-xl text-xl transition hover:bg-white/10 active:scale-90"
        >
          {r.emoji}
        </button>
      ))}
    </div>
  );

  // --- PHASE 1: PRIVATE ROLE REVEAL ---
  if (state.phase === 'ROLE_REVEAL') {
    const readyCount = state.players.filter((p) => p.connected && p.roleReady).length;
    const totalCount = state.players.filter((p) => p.connected).length;
    const isJhoota = privateRole?.isJhoota === true;

    return (
      <div className="flex flex-1 flex-col justify-between gap-3 py-1">
        {statusBar}

        <div className="my-auto text-center">
          <p className="font-display text-sm font-semibold text-purple-100/85">
            Chupke se apna card dekho — kisi ko mat dikhana!
          </p>

          <button
            type="button"
            onClick={() => setPeeked((p) => !p)}
            className={`mt-4 flex min-h-[260px] w-full flex-col items-center justify-center rounded-[30px] border-2 p-6 text-center shadow-2xl transition active:scale-[0.98] ${
              !peeked
                ? 'animate-card-pulse border-amber-300/60 bg-gradient-to-b from-[#362061] to-[#231442]'
                : isJhoota
                  ? 'border-rose-400 bg-gradient-to-b from-[#5e1b33] to-[#361020]'
                  : 'border-emerald-300 bg-gradient-to-b from-[#134e4a] to-[#0f3533]'
            }`}
          >
            {!peeked ? (
              <>
                <Eye className="h-12 w-12 text-amber-300" />
                <div className="mt-3 font-display text-2xl font-bold text-amber-100">
                  Dekhne ke liye tap karo
                </div>
                <div className="mt-1 text-xs text-purple-200/75">
                  Phone apni taraf rakho!
                </div>
              </>
            ) : !privateRole ? (
              <div className="font-display text-lg text-white">Card aa raha hai...</div>
            ) : isJhoota ? (
              <>
                <div className="text-6xl">😈</div>
                <div className="mt-3 rounded-xl bg-rose-400/25 px-3 py-1 font-display text-sm font-bold text-rose-200 uppercase">
                  Tum Jhoota Ho!
                </div>
                <div className="mt-2 font-display text-xl font-bold text-white">
                  Category: {privateRole.categoryEmoji} {privateRole.categoryName}
                </div>
                <p className="mt-2 text-xs leading-snug text-rose-100/90">
                  Lafz chhupa hai! Doosron ke ishaare sun kar aisa dikhao jaise sab pata hai!
                </p>
                <div className="mt-3 flex items-center gap-1 text-[11px] font-semibold text-rose-200/75">
                  <EyeOff className="h-3.5 w-3.5" /> Dobara tap karke chhupao
                </div>
              </>
            ) : (
              <>
                <div className="text-6xl">{privateRole.categoryEmoji}</div>
                <div className="mt-2 font-display text-xs font-bold text-emerald-200 uppercase">
                  {privateRole.categoryName} · Chhupa Lafz
                </div>
                <div className="mt-1 font-display text-4xl font-bold text-white">
                  {privateRole.secretWord}
                </div>
                <p className="mt-2 text-xs leading-snug text-emerald-100/90">
                  1 lafz ka smart ishara do — magar Jhoota ko lafz mat pakrane dena!
                </p>
                <div className="mt-3 flex items-center gap-1 text-[11px] font-semibold text-emerald-200/75">
                  <EyeOff className="h-3.5 w-3.5" /> Dobara tap karke chhupao
                </div>
              </>
            )}
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-center font-display text-xs font-semibold text-purple-200/80 tabular-nums">
            Ready dost: {readyCount}/{totalCount}
          </div>
          {!me?.roleReady ? (
            <button
              type="button"
              onClick={onRoleReady}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 font-display text-lg font-bold text-amber-950 shadow-[0_5px_0_#b45309] active:translate-y-0.5 active:shadow-none"
            >
              <Check className="h-5 w-5" />
              <span>Dekh Liya! Ready</span>
            </button>
          ) : (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 py-3 text-center font-display text-sm font-bold text-emerald-200">
              Baqi doston ka intezaar...
            </div>
          )}
          {isHost && (
            <button
              type="button"
              onClick={onHostAdvance}
              className="flex h-10 w-full items-center justify-center gap-1 rounded-xl text-xs font-bold text-purple-200/75 hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Seedha Isharon Pe Jao</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // --- PHASE 2: CLUES (One-word turn order) ---
  if (state.phase === 'CLUES') {
    return (
      <div className="flex flex-1 flex-col justify-between gap-2.5 py-1">
        {statusBar}

        {/* Secret word reminder pill */}
        {privateRole && (
          <div
            className={`rounded-2xl border px-3 py-2 text-center font-display text-xs font-bold ${
              privateRole.isJhoota
                ? 'border-rose-400/50 bg-rose-950/60 text-rose-200'
                : 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200'
            }`}
          >
            {privateRole.isJhoota
              ? `😈 Tum Jhoota ho · Category: ${privateRole.categoryName}`
              : `🤫 Tumhara lafz: ${privateRole.secretWord}`}
          </div>
        )}

        {/* Turn banner */}
        <div className="rounded-2xl border border-amber-300/40 bg-white/10 p-3 text-center backdrop-blur-md">
          {isMyTurn ? (
            <div className="font-display text-lg font-bold text-amber-300">
              Tumhari Baari! 1 lafz ka ishara do!
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 font-display text-base font-bold text-white">
              <span className="text-2xl">{currentTurnPlayer?.avatarEmoji ?? '🤔'}</span>
              <span>{currentTurnPlayer?.name ?? 'Dost'} ishara likh raha hai...</span>
            </div>
          )}
        </div>

        {/* Live Clue Board */}
        <div className="flex-1 overflow-y-auto rounded-[24px] border border-white/15 bg-white/7 p-3">
          <div className="font-display text-[11px] font-bold tracking-wide text-amber-300 uppercase">
            Ab Tak ke Ishaare ({state.clues.length}/{state.players.length})
          </div>
          {state.clues.length === 0 ? (
            <p className="mt-6 text-center text-sm text-purple-200/60">
              Pehla ishara aane wala hai...
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {state.clues.map((c) => (
                <div
                  key={c.playerId}
                  className="animate-pop flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#160f2b]/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-2xl leading-none">{c.avatarEmoji}</span>
                    <span className="truncate font-display text-sm font-bold text-amber-100">
                      {c.playerName}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-xl bg-amber-400/20 px-3 py-1 font-display text-base font-bold text-amber-200">
                    {c.word}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Input for active player */}
        <div className="space-y-2">
          {isMyTurn ? (
            <form onSubmit={handleClueSubmit} className="flex gap-2">
              <input
                type="text"
                maxLength={22}
                value={clueInput}
                onChange={(e) => setClueInput(e.target.value)}
                placeholder="Sirf 1 lafz..."
                autoFocus
                className="h-12 flex-1 rounded-2xl border-2 border-amber-300 bg-[#160f2b]/90 px-4 font-display text-base font-semibold text-white placeholder:text-purple-200/45 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!clueInput.trim()}
                className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-amber-400 px-4 font-display text-base font-bold text-amber-950 shadow-[0_4px_0_#b45309] disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                <span>Bhejo</span>
              </button>
            </form>
          ) : (
            isHost && (
              <button
                type="button"
                onClick={onHostAdvance}
                className="flex h-10 w-full items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/8 text-xs font-bold text-purple-100"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>Agli Baari (Skip)</span>
              </button>
            )
          )}
          {reactionBar}
        </div>
      </div>
    );
  }

  // --- PHASE 3: DISCUSSION ---
  if (state.phase === 'DISCUSSION') {
    return (
      <div className="flex flex-1 flex-col justify-between gap-2.5 py-1">
        {statusBar}

        <div className="rounded-2xl border border-amber-300/40 bg-amber-400/15 p-3 text-center">
          <div className="font-display text-xl font-bold text-amber-200">
            Behas Shuru! Jhoota Kaun?
          </div>
          <p className="mt-0.5 text-xs text-purple-100/85">
            Sab ke ishaare dekho aur aapas mein baat karo!
          </p>
        </div>

        <div className="flex-1 overflow-y-auto rounded-[24px] border border-white/15 bg-white/7 p-3">
          <div className="grid grid-cols-1 gap-2">
            {state.clues.map((c) => (
              <div
                key={c.playerId}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#160f2b]/70 px-3 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-2xl leading-none">{c.avatarEmoji}</span>
                  <span className="truncate font-display text-sm font-bold text-white">
                    {c.playerName}
                  </span>
                </div>
                <span className="shrink-0 rounded-xl bg-amber-400/20 px-3 py-1 font-display text-base font-bold text-amber-200">
                  {c.word}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {reactionBar}
          {isHost ? (
            <button
              type="button"
              onClick={onHostAdvance}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-rose-400 font-display text-lg font-bold text-rose-950 shadow-[0_5px_0_#be123c] active:translate-y-0.5 active:shadow-none"
            >
              <span>{state.turnOrder.length === 2 ? 'Guess Shuru Karo!' : 'Vote Shuru Karo!'}</span>
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/6 py-2.5 text-center font-display text-xs font-semibold text-purple-100/85">
              Host agla step shuru karega (ya timer khatam hone do)...
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- PHASE 4: SECRET VOTING ---
  if (state.phase === 'VOTING') {
    const candidates = state.players.filter((p) => p.id !== myId && p.connected);
    const hasVoted = me?.hasVoted === true;

    return (
      <div className="flex flex-1 flex-col justify-between gap-2.5 py-1">
        {statusBar}

        <div className="rounded-2xl border border-rose-400/50 bg-rose-500/20 p-3 text-center">
          <div className="font-display text-xl font-bold text-rose-100">
            Kis Pe Shak Hai? Vote Do!
          </div>
          <div className="mt-0.5 font-display text-xs font-semibold text-rose-200/90 tabular-nums">
            Votes: {state.votesSubmittedCount}/{state.totalVotersExpected}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {hasVoted ? (
            <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-[26px] border border-emerald-400/40 bg-emerald-500/15 p-6 text-center">
              <div className="text-5xl">🗳️</div>
              <div className="mt-3 font-display text-2xl font-bold text-emerald-200">
                Vote Darj Ho Gaya!
              </div>
              <p className="mt-1 text-xs text-emerald-100/80">
                Baqi doston ka intezaar karo...
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {candidates.map((p) => {
                const clue = state.clues.find((c) => c.playerId === p.id)?.word;
                const chosen = selectedVote === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedVote(p.id)}
                    className={`flex flex-col items-center rounded-2xl border-2 p-3 text-center transition active:scale-95 ${
                      chosen
                        ? 'border-rose-300 bg-rose-500/35 shadow-[0_0_16px_rgba(251,113,133,0.4)]'
                        : 'border-white/15 bg-white/8 hover:bg-white/12'
                    }`}
                  >
                    <span className="text-4xl leading-none">{p.avatarEmoji}</span>
                    <span className="mt-1.5 font-display text-sm font-bold text-white">
                      {p.name}
                    </span>
                    {clue && (
                      <span className="mt-1 rounded-lg bg-black/30 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                        "{clue}"
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          {!hasVoted && (
            <button
              type="button"
              disabled={!selectedVote}
              onClick={() => {
                if (selectedVote) onCastVote(selectedVote);
              }}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-rose-400 font-display text-lg font-bold text-rose-950 shadow-[0_5px_0_#be123c] active:translate-y-0.5 active:shadow-none disabled:opacity-45"
            >
              <span>Pakka Vote Bhejo!</span>
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={onHostAdvance}
              className="flex h-10 w-full items-center justify-center gap-1 rounded-xl text-xs font-bold text-purple-200/75 hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Abhi Ginti Karo</span>
            </button>
          )}
          {reactionBar}
        </div>
      </div>
    );
  }

  // --- PHASE 5: CAUGHT JHOOTA'S LAST-CHANCE STEAL GUESS ---
  if (state.phase === 'GUESS') {
    const amJhoota = privateRole?.isJhoota === true;
    return (
      <div className="flex flex-1 flex-col justify-between gap-3 py-1">
        {statusBar}

        <div className="animate-stamp rounded-[26px] border-2 border-rose-400 bg-rose-950/75 p-4 text-center">
          <div className="text-4xl">🚨</div>
          <h2 className="mt-1 font-display text-2xl font-bold text-rose-100">
            {state.turnOrder.length === 2 ? `${state.accusedName} ki Baari!` : `${state.accusedName} Pakra Gaya!`}
          </h2>
          <p className="mt-0.5 text-xs text-rose-200">
            Aakhri chance: sahi lafz guess kar ke jeet chura lo!
          </p>
        </div>

        {amJhoota && guessOptions ? (
          <div className="flex-1 overflow-y-auto">
            <div className="mb-2 text-center font-display text-xs font-bold text-amber-300">
              {guessOptions.categoryName} ka sahi lafz chuno:
            </div>
            <div className="grid grid-cols-2 gap-2">
              {guessOptions.choices.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => onSubmitGuess(word)}
                  className="flex h-13 items-center justify-center rounded-2xl border-2 border-amber-300/60 bg-amber-400/20 px-2 font-display text-sm font-bold text-amber-50 transition hover:bg-amber-400 hover:text-amber-950 active:scale-95"
                >
                  {word}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="my-auto flex flex-col items-center justify-center rounded-[26px] border border-white/15 bg-white/8 p-6 text-center">
            <div className="text-5xl">😰</div>
            <div className="mt-3 font-display text-xl font-bold text-amber-200">
              Jhoota andaza laga raha hai...
            </div>
            <p className="mt-1 text-xs text-purple-100/80">
              Dua karo ke ghalat lafz chune!
            </p>
          </div>
        )}

        <div className="space-y-2">
          {reactionBar}
          {isHost && !amJhoota && (
            <button
              type="button"
              onClick={onHostAdvance}
              className="flex h-10 w-full items-center justify-center gap-1 rounded-xl text-xs font-bold text-purple-200/75"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Guess Skip Karo</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // --- PHASE 6: ROUND RESULTS ---
  if (state.phase === 'RESULTS' && state.lastResult) {
    const r = state.lastResult;
    const jhootaWon = r.winner === 'jhoota';

    return (
      <div className="flex flex-1 flex-col justify-between gap-2.5 py-1">
        <div
          className={`animate-stamp rounded-[28px] border-2 p-4 text-center shadow-2xl ${
            jhootaWon
              ? 'border-rose-400 bg-gradient-to-b from-[#5d1935] to-[#300d1e]'
              : 'border-emerald-300 bg-gradient-to-b from-[#115e59] to-[#0b3331]'
          }`}
        >
          <div className="text-5xl">{r.jhootaAvatar}</div>
          <div className="mt-1 font-display text-xs font-bold tracking-wide text-amber-300 uppercase">
            {jhootaWon ? 'Jhoota Jeet Gaya!' : 'Dost Jeet Gaye!'}
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Jhoota tha: {r.jhootaName}!
          </h2>
          <p className="mt-1 text-xs font-medium text-white/90">{r.headline}</p>
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-black/30 px-3 py-1 font-display text-sm font-bold text-amber-200">
            <span>{r.categoryEmoji} Asli Lafz:</span>
            <span className="text-white">{r.secretWord}</span>
          </div>
          {r.jhootaGuess && (
            <div className="mt-1 text-xs font-semibold text-white/85">
              Guess: "{r.jhootaGuess}" {r.guessCorrect ? '✅ Sahi!' : '❌ Ghalat!'}
            </div>
          )}
        </div>

        {/* Scores + Vote Breakdown */}
        <div className="flex-1 space-y-2.5 overflow-y-auto rounded-[24px] border border-white/15 bg-white/8 p-3">
          <div>
            <div className="font-display text-[11px] font-bold tracking-wide text-amber-300 uppercase">
              Scores
            </div>
            <div className="mt-1.5 space-y-1.5">
              {sortedScores.map((p, i) => {
                const delta = r.scoreDeltas[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-[#160f2b]/70 px-3 py-2 text-sm tabular-nums"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-display text-xs font-bold text-purple-300">
                        #{i + 1}
                      </span>
                      <span className="text-xl leading-none">{p.avatarEmoji}</span>
                      <span className="truncate font-display font-bold text-white">
                        {p.name}
                      </span>
                      {!p.connected && <WifiOff className="h-3 w-3 text-rose-400" />}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {delta > 0 && (
                        <span className="rounded-lg bg-emerald-400/20 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                          +{delta}
                        </span>
                      )}
                      <span className="font-display text-base font-bold text-amber-300">
                        {p.score}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {r.voteTally.length > 0 && (
            <div>
              <div className="font-display text-[11px] font-bold tracking-wide text-amber-300 uppercase">
                Votes ka Hisaab
              </div>
              <div className="mt-1 space-y-1 text-xs text-purple-100">
                {r.voteTally.map((vt) => (
                  <div
                    key={vt.targetId}
                    className="flex items-center justify-between rounded-xl bg-black/25 px-2.5 py-1.5"
                  >
                    <span>
                      <strong>{vt.targetName}</strong> ← {vt.voters.join(', ')}
                    </span>
                    <span className="font-display font-bold text-rose-300 tabular-nums">
                      {vt.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          {isHost ? (
            <button
              type="button"
              onClick={onHostAdvance}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 font-display text-lg font-bold text-amber-950 shadow-[0_5px_0_#b45309] active:translate-y-0.5 active:shadow-none"
            >
              <span>
                {state.roundNumber >= state.totalRounds ? 'Aakhri Nateeja!' : 'Agla Round!'}
              </span>
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/6 py-3 text-center font-display text-xs font-semibold text-purple-100/85">
              Host agla round shuru karne wala hai...
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- PHASE 7: FINAL PODIUM & SILLY TITLES ---
  if (state.phase === 'FINAL' && state.finalAward) {
    const a = state.finalAward;
    return (
      <div className="relative flex flex-1 flex-col justify-between gap-3 py-1">
        <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          {CONFETTI.map((s, i) => (
            <span
              key={i}
              className="animate-confetti fixed top-4 text-2xl"
              style={{ left: `${10 + i * 13}%`, animationDelay: `${i * 120}ms` }}
            >
              {s}
            </span>
          ))}
        </div>

        <div className="rounded-[28px] border-2 border-amber-300/65 bg-gradient-to-b from-[#3d2166] to-[#1e1238] p-4 text-center shadow-2xl">
          <Trophy className="mx-auto h-9 w-9 text-amber-300" />
          <h2 className="mt-1 font-display text-3xl font-bold text-amber-200">
            Khel Khatam!
          </h2>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-amber-300/50 bg-amber-400/15 p-3">
              <div className="text-3xl">{a.winnerAvatar}</div>
              <div className="mt-1 font-display text-[10px] font-bold text-amber-300 uppercase">
                👑 {a.winnerTitle}
              </div>
              <div className="truncate font-display text-base font-bold text-white">
                {a.winnerName}
              </div>
              <div className="text-xs font-bold text-amber-200 tabular-nums">
                {a.winnerScore} pts
              </div>
            </div>

            <div className="rounded-2xl border border-rose-300/35 bg-rose-500/15 p-3">
              <div className="text-3xl">{a.loserAvatar}</div>
              <div className="mt-1 font-display text-[10px] font-bold text-rose-300 uppercase">
                😅 {a.loserTitle}
              </div>
              <div className="truncate font-display text-base font-bold text-white">
                {a.loserName}
              </div>
              <div className="text-xs font-bold text-rose-200 tabular-nums">
                {a.loserScore} pts
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-[24px] border border-white/15 bg-white/8 p-3">
          <div className="space-y-1.5">
            {sortedScores.map((p, i) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-[#160f2b]/70 px-3 py-2 text-sm tabular-nums"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-xs font-bold text-amber-300">
                    #{i + 1}
                  </span>
                  <span className="text-xl">{p.avatarEmoji}</span>
                  <span className="truncate font-display font-bold text-white">
                    {p.name}
                  </span>
                </div>
                <span className="font-display text-base font-bold text-amber-300">
                  {p.score}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onShareResult}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-400 font-display text-sm font-bold text-emerald-950 shadow-[0_4px_0_#047857] active:translate-y-0.5 active:shadow-none"
          >
            <Share2 className="h-4 w-4" />
            <span>Nateeja Share Karo!</span>
          </button>

          {isHost && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-amber-400 font-display text-sm font-bold text-amber-950 shadow-[0_4px_0_#b45309]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Dobara Khelo</span>
              </button>
              <button
                type="button"
                onClick={onReturnToLobby}
                className="flex h-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10 font-display text-sm font-bold text-white"
              >
                Lobby
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
};
