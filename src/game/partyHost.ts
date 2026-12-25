import {
  AVATARS,
  JHOOTA_CAUGHT_LINES,
  JHOOTA_ESCAPED_LINES,
  JHOOTA_STOLE_LINES,
  LOSER_TITLES,
  REACTIONS,
  TIE_LINES,
  WINNER_TITLES,
  pickCategoryAndWord,
  type CategoryId,
  type CategorySelection,
} from './words';
import type {
  ClientMessage,
  ClueEntry,
  FinalAward,
  GamePhase,
  GuessOptionsPayload,
  HostMessage,
  PlayerPublic,
  PrivateRolePayload,
  PublicGameState,
  ReactionBurst,
  RoundResult,
  VoteTallyItem,
} from './types';

interface HostPlayerRecord {
  id: string; // stable sessionId
  peerId: string | null; // null for host or disconnected peer
  name: string;
  avatarId: string;
  avatarEmoji: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  roleReady: boolean;
  hasClue: boolean;
  voteTargetId: string | null;
}

export interface HostIO {
  sendToGuest: (peerId: string, msg: HostMessage) => void;
  broadcast: (msg: HostMessage) => void;
  onLocalPublicState: (state: PublicGameState) => void;
  onLocalPrivateRole: (role: PrivateRolePayload) => void;
  onLocalGuessOptions: (payload: GuessOptionsPayload | null) => void;
  onLocalReaction: (burst: ReactionBurst) => void;
  onLocalNotice: (text: string) => void;
}

const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;
const ROLE_TIME_MS = 22000;
const CLUE_TIME_MS = 45000;
const DISCUSSION_TIME_MS = 60000;
const VOTING_TIME_MS = 40000;
const GUESS_TIME_MS = 30000;

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Dost';
  const trimmed = raw.replace(/\s+/g, ' ').trim().slice(0, 14);
  return trimmed.length > 0 ? trimmed : 'Dost';
}

function cleanClueWord(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const first = raw.trim().split(/\s+/)[0] ?? '';
  return first.replace(/[^\p{L}\p{N}-]/gu, '').slice(0, 22);
}

function getAvatarEmoji(avatarId: string): string {
  return AVATARS.find((a) => a.id === avatarId)?.emoji ?? AVATARS[0].emoji;
}

export class PartyHostController {
  private io: HostIO;
  private roomCode: string;
  private players: HostPlayerRecord[] = [];
  private peerToSession = new Map<string, string>();
  private phase: GamePhase = 'LOBBY';
  private roundNumber = 0;
  private totalRounds = 5;
  private selectedCategory: CategorySelection = 'mix';
  private usedWords = new Set<string>();

  // Secret server-authoritative round state (NEVER placed in PublicGameState!)
  private activeCategoryId: CategoryId | null = null;
  private activeCategoryName: string | null = null;
  private activeCategoryEmoji: string | null = null;
  private secretWord: string | null = null;
  private guessChoices: string[] = [];
  private jhootaId: string | null = null;
  private turnOrder: string[] = [];
  private turnIndex = 0;
  private clues: ClueEntry[] = [];
  private phaseEndsAt: number | null = null;
  private accusedId: string | null = null;
  private lastResult: RoundResult | null = null;
  private finalAward: FinalAward | null = null;
  private phaseTimer: number | null = null;
  private burstSeq = 0;

  constructor(
    roomCode: string,
    hostSessionId: string,
    hostName: string,
    hostAvatarId: string,
    io: HostIO,
  ) {
    this.roomCode = roomCode;
    this.io = io;
    this.players.push({
      id: hostSessionId,
      peerId: null,
      name: cleanName(hostName),
      avatarId: hostAvatarId,
      avatarEmoji: getAvatarEmoji(hostAvatarId),
      score: 0,
      isHost: true,
      connected: true,
      roleReady: false,
      hasClue: false,
      voteTargetId: null,
    });
    this.emitPublicState();
  }

  private clearTimer(): void {
    if (this.phaseTimer !== null) {
      window.clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
  }

  private schedulePhaseTimeout(ms: number, fn: () => void): void {
    this.clearTimer();
    this.phaseEndsAt = Date.now() + ms;
    this.phaseTimer = window.setTimeout(() => {
      this.phaseTimer = null;
      fn();
    }, ms);
  }

  private buildPublicState(): PublicGameState {
    const publicPlayers: PlayerPublic[] = this.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      avatarEmoji: p.avatarEmoji,
      score: p.score,
      isHost: p.isHost,
      connected: p.connected,
      roleReady: p.roleReady,
      hasClue: p.hasClue,
      hasVoted: p.voteTargetId !== null,
    }));

    const connectedVoters = this.players.filter((p) => p.connected);
    const votesSubmitted = connectedVoters.filter((p) => p.voteTargetId !== null).length;
    const accusedPlayer = this.accusedId
      ? this.players.find((p) => p.id === this.accusedId) ?? null
      : null;

    const currentTurnPlayerId =
      this.phase === 'CLUES' ? this.turnOrder[this.turnIndex] ?? null : null;

    return {
      roomCode: this.roomCode,
      phase: this.phase,
      roundNumber: this.roundNumber,
      totalRounds: this.totalRounds,
      selectedCategory: this.selectedCategory,
      activeCategoryId: this.activeCategoryId,
      activeCategoryName: this.activeCategoryName,
      activeCategoryEmoji: this.activeCategoryEmoji,
      players: publicPlayers,
      turnOrder: this.turnOrder,
      currentTurnPlayerId,
      clues: this.clues,
      phaseEndsAt: this.phaseEndsAt,
      votesSubmittedCount: votesSubmitted,
      totalVotersExpected: connectedVoters.length,
      accusedId: this.accusedId,
      accusedName: accusedPlayer?.name ?? null,
      lastResult: this.lastResult,
      finalAward: this.finalAward,
    };
  }

  private emitPublicState(): void {
    const state = this.buildPublicState();
    this.io.onLocalPublicState(state);
    this.io.broadcast({ type: 'public_state', state });
  }

  private sendPrivateRole(p: HostPlayerRecord): void {
    if (!this.activeCategoryId || !this.activeCategoryName || !this.activeCategoryEmoji || !this.secretWord) {
      return;
    }
    const isJhoota = p.id === this.jhootaId;
    // CRITICAL PRIVACY RULE: secretWord is NEVER included for the Jhoota!
    const role: PrivateRolePayload = isJhoota
      ? {
          roundNumber: this.roundNumber,
          isJhoota: true,
          categoryId: this.activeCategoryId,
          categoryName: this.activeCategoryName,
          categoryEmoji: this.activeCategoryEmoji,
        }
      : {
          roundNumber: this.roundNumber,
          isJhoota: false,
          categoryId: this.activeCategoryId,
          categoryName: this.activeCategoryName,
          categoryEmoji: this.activeCategoryEmoji,
          secretWord: this.secretWord,
        };

    if (p.isHost) {
      this.io.onLocalPrivateRole(role);
    } else if (p.peerId) {
      this.io.sendToGuest(p.peerId, { type: 'private_role', role });
    }
  }

  private sendGuessOptionsToJhoota(): void {
    if (!this.jhootaId || !this.activeCategoryName) return;
    const jhoota = this.players.find((p) => p.id === this.jhootaId);
    if (!jhoota) return;
    const payload: GuessOptionsPayload = {
      roundNumber: this.roundNumber,
      categoryName: this.activeCategoryName,
      choices: this.guessChoices,
    };
    if (jhoota.isHost) {
      this.io.onLocalGuessOptions(payload);
    } else if (jhoota.peerId) {
      this.io.sendToGuest(jhoota.peerId, { type: 'guess_options', payload });
    }
  }

  private sendNotice(p: HostPlayerRecord, text: string): void {
    if (p.isHost) {
      this.io.onLocalNotice(text);
    } else if (p.peerId) {
      this.io.sendToGuest(p.peerId, { type: 'notice', text });
    }
  }

  private emitReaction(sender: HostPlayerRecord, reactionId: string): void {
    const def = REACTIONS.find((r) => r.id === reactionId);
    if (!def) return;
    const burst: ReactionBurst = {
      id: `${Date.now()}-${++this.burstSeq}`,
      playerName: sender.name,
      emoji: def.emoji,
      label: def.label,
    };
    this.io.onLocalReaction(burst);
    this.io.broadcast({ type: 'reaction', burst });
  }

  // --- Host UI Settings & Actions ---
  setSettings(category: CategorySelection, totalRounds: number): void {
    if (this.phase !== 'LOBBY' && this.phase !== 'FINAL') return;
    this.selectedCategory = category;
    this.totalRounds = [3, 5, 7].includes(totalRounds) ? totalRounds : 5;
    this.emitPublicState();
  }

  startGame(): void {
    const connected = this.players.filter((p) => p.connected);
    if (connected.length < MIN_PLAYERS) {
      this.io.onLocalNotice(`Kam az kam ${MIN_PLAYERS} dost chahiye khelne ke liye!`);
      return;
    }
    for (const p of this.players) p.score = 0;
    this.roundNumber = 0;
    this.usedWords.clear();
    this.finalAward = null;
    this.lastResult = null;
    this.startNextRound();
  }

  startNextRound(): void {
    const connected = this.players.filter((p) => p.connected);
    if (connected.length < MIN_PLAYERS) {
      this.phase = 'LOBBY';
      this.clearTimer();
      this.phaseEndsAt = null;
      this.io.onLocalNotice('Dost kam reh gaye — lobby wapas aa gayi!');
      this.emitPublicState();
      return;
    }

    if (this.roundNumber >= this.totalRounds) {
      this.finishGame();
      return;
    }

    this.roundNumber += 1;
    const { category, word, decoys } = pickCategoryAndWord(this.selectedCategory, this.usedWords);
    this.usedWords.add(word);
    this.activeCategoryId = category.id;
    this.activeCategoryName = category.name;
    this.activeCategoryEmoji = category.emoji;
    this.secretWord = word;
    this.guessChoices = shuffle([word, ...decoys]);
    this.jhootaId = pickRandom(connected).id;

    for (const p of this.players) {
      p.roleReady = false;
      p.hasClue = false;
      p.voteTargetId = null;
    }

    this.clues = [];
    this.accusedId = null;
    this.lastResult = null;
    this.turnOrder = shuffle(connected.map((p) => p.id));
    this.turnIndex = 0;
    this.phase = 'ROLE_REVEAL';
    this.io.onLocalGuessOptions(null);

    this.schedulePhaseTimeout(ROLE_TIME_MS, () => {
      if (this.phase === 'ROLE_REVEAL') this.enterCluesPhase();
    });

    // Send private role cards individually (secret word hidden from Jhoota!)
    for (const p of this.players) {
      this.sendPrivateRole(p);
    }
    this.emitPublicState();
  }

  private enterCluesPhase(): void {
    this.turnOrder = this.turnOrder.filter((id) => {
      const p = this.players.find((pl) => pl.id === id);
      return Boolean(p && p.connected);
    });
    this.turnIndex = 0;
    if (this.turnOrder.length === 0) {
      this.enterDiscussionPhase();
      return;
    }
    this.phase = 'CLUES';
    this.scheduleTurnTimer();
    this.emitPublicState();
  }

  private scheduleTurnTimer(): void {
    this.schedulePhaseTimeout(CLUE_TIME_MS, () => {
      if (this.phase !== 'CLUES') return;
      const currId = this.turnOrder[this.turnIndex];
      const curr = this.players.find((p) => p.id === currId);
      if (curr && !curr.hasClue) {
        curr.hasClue = true;
        this.clues.push({
          playerId: curr.id,
          playerName: curr.name,
          avatarEmoji: curr.avatarEmoji,
          word: '...(chup)',
        });
      }
      this.advanceTurn();
    });
  }

  private advanceTurn(): void {
    this.turnIndex += 1;
    while (this.turnIndex < this.turnOrder.length) {
      const next = this.players.find((p) => p.id === this.turnOrder[this.turnIndex]);
      if (next && next.connected && !next.hasClue) {
        this.scheduleTurnTimer();
        this.emitPublicState();
        return;
      }
      this.turnIndex += 1;
    }
    this.enterDiscussionPhase();
  }

  forceAdvancePhase(): void {
    if (this.phase === 'ROLE_REVEAL') this.enterCluesPhase();
    else if (this.phase === 'CLUES') this.advanceTurn();
    else if (this.phase === 'DISCUSSION') this.enterVotingPhase();
    else if (this.phase === 'VOTING') this.tallyVotes();
    else if (this.phase === 'GUESS') this.resolveGuess(null);
    else if (this.phase === 'RESULTS') this.startNextRound();
  }

  private enterDiscussionPhase(): void {
    this.phase = 'DISCUSSION';
    this.schedulePhaseTimeout(DISCUSSION_TIME_MS, () => {
      if (this.phase === 'DISCUSSION') this.enterVotingPhase();
    });
    this.emitPublicState();
  }

  enterVotingPhase(): void {
    // 2 players: vote hamesha tie hota, is liye Jhoota seedha lafz guess karta hai
    const jhootaActive = this.players.some((p) => p.id === this.jhootaId && p.connected);
    if (this.turnOrder.length === 2 && jhootaActive) {
      this.accusedId = this.jhootaId;
      this.phase = 'GUESS';
      this.schedulePhaseTimeout(GUESS_TIME_MS, () => {
        if (this.phase === 'GUESS') this.resolveGuess(null);
      });
      this.sendGuessOptionsToJhoota();
      this.emitPublicState();
      return;
    }

    this.phase = 'VOTING';
    for (const p of this.players) p.voteTargetId = null;
    this.schedulePhaseTimeout(VOTING_TIME_MS, () => {
      if (this.phase === 'VOTING') this.tallyVotes();
    });
    this.emitPublicState();
  }

  private tallyVotes(): void {
    this.clearTimer();
    this.phaseEndsAt = null;

    const counts = new Map<string, { count: number; voters: string[] }>();
    for (const p of this.players) {
      if (p.voteTargetId) {
        const entry = counts.get(p.voteTargetId) ?? { count: 0, voters: [] };
        entry.count += 1;
        entry.voters.push(p.name);
        counts.set(p.voteTargetId, entry);
      }
    }

    const voteTally: VoteTallyItem[] = [];
    let maxVotes = 0;
    counts.forEach((val, targetId) => {
      const target = this.players.find((p) => p.id === targetId);
      if (!target) return;
      if (val.count > maxVotes) maxVotes = val.count;
      voteTally.push({
        targetId,
        targetName: target.name,
        count: val.count,
        voters: val.voters,
      });
    });
    voteTally.sort((a, b) => b.count - a.count);

    const topTargets = voteTally.filter((v) => v.count === maxVotes && maxVotes > 0);
    const isTie = topTargets.length !== 1;
    const accusedId = isTie ? null : topTargets[0].targetId;
    this.accusedId = accusedId;

    const jhoota = this.players.find((p) => p.id === this.jhootaId);
    const jhootaCaught = !isTie && accusedId === this.jhootaId;

    if (jhootaCaught && jhoota && jhoota.connected) {
      this.phase = 'GUESS';
      this.schedulePhaseTimeout(GUESS_TIME_MS, () => {
        if (this.phase === 'GUESS') this.resolveGuess(null);
      });
      this.sendGuessOptionsToJhoota();
      this.emitPublicState();
      return;
    }

    // Jhoota escaped (tie or wrong accusation or disconnected)
    this.buildAndEmitResults(voteTally, isTie, jhootaCaught, null, false);
  }

  private resolveGuess(guessWord: string | null): void {
    this.clearTimer();
    this.phaseEndsAt = null;
    this.io.onLocalGuessOptions(null);

    const counts = new Map<string, { count: number; voters: string[] }>();
    for (const p of this.players) {
      if (p.voteTargetId) {
        const entry = counts.get(p.voteTargetId) ?? { count: 0, voters: [] };
        entry.count += 1;
        entry.voters.push(p.name);
        counts.set(p.voteTargetId, entry);
      }
    }
    const voteTally: VoteTallyItem[] = [];
    counts.forEach((val, targetId) => {
      const target = this.players.find((p) => p.id === targetId);
      if (!target) return;
      voteTally.push({
        targetId,
        targetName: target.name,
        count: val.count,
        voters: val.voters,
      });
    });
    voteTally.sort((a, b) => b.count - a.count);

    const guessCorrect =
      typeof guessWord === 'string' &&
      this.secretWord !== null &&
      guessWord.trim().toLowerCase() === this.secretWord.trim().toLowerCase();

    this.buildAndEmitResults(voteTally, false, true, guessWord, guessCorrect);
  }

  private buildAndEmitResults(
    voteTally: VoteTallyItem[],
    isTie: boolean,
    jhootaCaught: boolean,
    jhootaGuess: string | null,
    guessCorrect: boolean,
  ): void {
    const jhoota = this.players.find((p) => p.id === this.jhootaId);
    const accused = this.accusedId
      ? this.players.find((p) => p.id === this.accusedId) ?? null
      : null;

    const scoreDeltas: Record<string, number> = {};
    const winner: 'citizens' | 'jhoota' = !jhootaCaught || guessCorrect ? 'jhoota' : 'citizens';

    for (const p of this.players) {
      let delta = 0;
      if (winner === 'jhoota') {
        if (p.id === this.jhootaId) {
          delta = guessCorrect ? 3 : 2;
        }
      } else {
        if (p.id !== this.jhootaId) {
          delta = p.voteTargetId === this.jhootaId ? 2 : 1;
        }
      }
      scoreDeltas[p.id] = delta;
      p.score += delta;
    }

    let headline = '';
    if (isTie) headline = pickRandom(TIE_LINES);
    else if (!jhootaCaught) headline = pickRandom(JHOOTA_ESCAPED_LINES);
    else if (guessCorrect) headline = pickRandom(JHOOTA_STOLE_LINES);
    else headline = pickRandom(JHOOTA_CAUGHT_LINES);

    this.lastResult = {
      roundNumber: this.roundNumber,
      categoryId: this.activeCategoryId ?? 'food',
      categoryName: this.activeCategoryName ?? 'Khana',
      categoryEmoji: this.activeCategoryEmoji ?? '🍛',
      secretWord: this.secretWord ?? '',
      jhootaId: this.jhootaId ?? '',
      jhootaName: jhoota?.name ?? 'Jhoota',
      jhootaAvatar: jhoota?.avatarEmoji ?? '😼',
      accusedId: this.accusedId,
      accusedName: accused?.name ?? null,
      isTie,
      jhootaCaught,
      jhootaGuess,
      guessCorrect,
      winner,
      headline,
      voteTally,
      scoreDeltas,
    };

    this.phase = 'RESULTS';
    this.emitPublicState();
  }

  private finishGame(): void {
    this.clearTimer();
    this.phaseEndsAt = null;
    const sorted = this.players.slice().sort((a, b) => b.score - a.score);
    const w = sorted[0];
    const l = sorted[sorted.length - 1];

    this.finalAward = {
      winnerId: w.id,
      winnerName: w.name,
      winnerAvatar: w.avatarEmoji,
      winnerScore: w.score,
      winnerTitle: pickRandom(WINNER_TITLES),
      loserId: l.id,
      loserName: l.name,
      loserAvatar: l.avatarEmoji,
      loserScore: l.score,
      loserTitle: pickRandom(LOSER_TITLES),
    };
    this.phase = 'FINAL';
    this.emitPublicState();
  }

  returnToLobby(): void {
    this.clearTimer();
    this.phaseEndsAt = null;
    this.phase = 'LOBBY';
    this.lastResult = null;
    this.finalAward = null;
    this.io.onLocalGuessOptions(null);
    this.emitPublicState();
  }

  // --- Incoming Messages (Host local or remote guests) ---
  handleGuestDisconnect(peerId: string): void {
    const sessionId = this.peerToSession.get(peerId);
    if (!sessionId) return;
    this.peerToSession.delete(peerId);

    const player = this.players.find((p) => p.id === sessionId);
    if (!player) return;
    player.connected = false;
    player.peerId = null;

    if (this.phase === 'CLUES' && this.turnOrder[this.turnIndex] === player.id) {
      this.advanceTurn();
      return;
    }

    if (this.phase === 'VOTING') {
      const connectedVoters = this.players.filter((p) => p.connected);
      if (connectedVoters.length > 0 && connectedVoters.every((p) => p.voteTargetId !== null)) {
        this.tallyVotes();
        return;
      }
    }

    if (this.phase === 'ROLE_REVEAL') {
      const connected = this.players.filter((p) => p.connected);
      if (connected.length > 0 && connected.every((p) => p.roleReady)) {
        this.enterCluesPhase();
        return;
      }
    }

    this.emitPublicState();
  }

  handleClientMessage(peerId: string | null, raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const obj = raw as Record<string, unknown>;
    if (typeof obj.type !== 'string') return;

    if (obj.type === 'ping') {
      if (peerId) {
        this.io.sendToGuest(peerId, {
          type: 'pong',
          ts: typeof obj.ts === 'number' ? obj.ts : Date.now(),
        });
      }
      return;
    }

    const sessionId = typeof obj.sessionId === 'string' ? obj.sessionId.slice(0, 48) : '';
    if (!sessionId) return;

    const msg = obj as Partial<Exclude<ClientMessage, { type: 'ping' }>>;

    if (msg.type === 'hello') {
      this.handleHello(peerId, sessionId, msg.name, msg.avatarId);
      return;
    }

    const player = this.players.find((p) => p.id === sessionId);
    if (!player) return;

    switch (msg.type) {
      case 'role_ready': {
        if (this.phase !== 'ROLE_REVEAL') return;
        player.roleReady = true;
        const connected = this.players.filter((p) => p.connected);
        if (connected.every((p) => p.roleReady)) {
          this.enterCluesPhase();
        } else {
          this.emitPublicState();
        }
        break;
      }

      case 'submit_clue': {
        if (this.phase !== 'CLUES') return;
        if (this.turnOrder[this.turnIndex] !== player.id || player.hasClue) return;
        const word = cleanClueWord(msg.word);
        if (!word) {
          this.sendNotice(player, 'Kam az kam 1 lafz likho!');
          return;
        }
        // Prevent innocent players from accidentally leaking the exact secret word!
        if (
          player.id !== this.jhootaId &&
          this.secretWord &&
          word.toLowerCase() === this.secretWord.toLowerCase()
        ) {
          this.sendNotice(player, 'Oye! Asli lafz seedha mat likho — ishara do!');
          return;
        }
        player.hasClue = true;
        this.clues.push({
          playerId: player.id,
          playerName: player.name,
          avatarEmoji: player.avatarEmoji,
          word,
        });
        this.advanceTurn();
        break;
      }

      case 'cast_vote': {
        if (this.phase !== 'VOTING') return;
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        if (targetId === player.id) {
          this.sendNotice(player, 'Khud ko vote nahi kar sakte!');
          return;
        }
        const target = this.players.find((p) => p.id === targetId && p.connected);
        if (!target) return;
        player.voteTargetId = targetId;
        const connectedVoters = this.players.filter((p) => p.connected);
        if (connectedVoters.every((p) => p.voteTargetId !== null)) {
          this.tallyVotes();
        } else {
          this.emitPublicState();
        }
        break;
      }

      case 'submit_guess': {
        if (this.phase !== 'GUESS') return;
        if (player.id !== this.jhootaId) return;
        const guess = typeof msg.word === 'string' ? msg.word.trim().slice(0, 40) : '';
        this.resolveGuess(guess || null);
        break;
      }

      case 'send_reaction': {
        if (typeof msg.reactionId !== 'string') return;
        this.emitReaction(player, msg.reactionId);
        break;
      }
    }
  }

  private handleHello(
    peerId: string | null,
    sessionId: string,
    rawName: unknown,
    rawAvatar: unknown,
  ): void {
    const existing = this.players.find((p) => p.id === sessionId);
    if (existing) {
      // Seamless reconnect! Restore slot, score, clues, and private role card.
      if (peerId) {
        existing.peerId = peerId;
        this.peerToSession.set(peerId, sessionId);
      }
      existing.connected = true;
      existing.name = cleanName(rawName);
      if (typeof rawAvatar === 'string') {
        existing.avatarId = rawAvatar;
        existing.avatarEmoji = getAvatarEmoji(rawAvatar);
      }
      if (peerId) {
        this.io.sendToGuest(peerId, { type: 'welcome', yourId: existing.id });
      }
      this.emitPublicState();
      if (this.phase !== 'LOBBY' && this.phase !== 'FINAL') {
        this.sendPrivateRole(existing);
        if (this.phase === 'GUESS' && existing.id === this.jhootaId) {
          this.sendGuessOptionsToJhoota();
        }
      }
      return;
    }

    if (this.players.length >= MAX_PLAYERS) {
      if (peerId) {
        this.io.sendToGuest(peerId, {
          type: 'notice',
          text: 'Room full hai! (Max 8 dost)',
        });
      }
      return;
    }

    const avatarId = typeof rawAvatar === 'string' ? rawAvatar : AVATARS[this.players.length % AVATARS.length].id;
    const newcomer: HostPlayerRecord = {
      id: sessionId,
      peerId,
      name: cleanName(rawName),
      avatarId,
      avatarEmoji: getAvatarEmoji(avatarId),
      score: 0,
      isHost: false,
      connected: true,
      roleReady: this.phase !== 'ROLE_REVEAL',
      hasClue: true, // If joining mid-round, watch this round & join next!
      voteTargetId: null,
    };
    this.players.push(newcomer);
    if (peerId) {
      this.peerToSession.set(peerId, sessionId);
      this.io.sendToGuest(peerId, { type: 'welcome', yourId: newcomer.id });
    }
    this.emitPublicState();
    if (this.phase !== 'LOBBY' && this.phase !== 'FINAL') {
      this.sendNotice(newcomer, 'Round chal raha hai — agle round se tum bhi kheloge!');
    }
  }

  destroy(): void {
    this.clearTimer();
  }
}
