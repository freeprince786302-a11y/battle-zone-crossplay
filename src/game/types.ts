import type { CategoryId, CategorySelection } from './words';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'CLUES'
  | 'DISCUSSION'
  | 'VOTING'
  | 'GUESS'
  | 'RESULTS'
  | 'FINAL';

export interface PlayerPublic {
  id: string;
  name: string;
  avatarId: string;
  avatarEmoji: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  roleReady: boolean;
  hasClue: boolean;
  hasVoted: boolean;
}

export interface ClueEntry {
  playerId: string;
  playerName: string;
  avatarEmoji: string;
  word: string;
}

export interface VoteTallyItem {
  targetId: string;
  targetName: string;
  count: number;
  voters: string[];
}

export interface RoundResult {
  roundNumber: number;
  categoryId: CategoryId;
  categoryName: string;
  categoryEmoji: string;
  secretWord: string;
  jhootaId: string;
  jhootaName: string;
  jhootaAvatar: string;
  accusedId: string | null;
  accusedName: string | null;
  isTie: boolean;
  jhootaCaught: boolean;
  jhootaGuess: string | null;
  guessCorrect: boolean;
  winner: 'citizens' | 'jhoota';
  headline: string;
  voteTally: VoteTallyItem[];
  scoreDeltas: Record<string, number>;
}

export interface FinalAward {
  winnerId: string;
  winnerName: string;
  winnerAvatar: string;
  winnerScore: number;
  winnerTitle: string;
  loserId: string;
  loserName: string;
  loserAvatar: string;
  loserScore: number;
  loserTitle: string;
}

/**
 * Broadcast to everyone — NEVER contains secretWord or jhootaId during active play!
 */
export interface PublicGameState {
  roomCode: string;
  phase: GamePhase;
  roundNumber: number;
  totalRounds: number;
  selectedCategory: CategorySelection;
  activeCategoryId: CategoryId | null;
  activeCategoryName: string | null;
  activeCategoryEmoji: string | null;
  players: PlayerPublic[];
  turnOrder: string[];
  currentTurnPlayerId: string | null;
  clues: ClueEntry[];
  phaseEndsAt: number | null;
  votesSubmittedCount: number;
  totalVotersExpected: number;
  accusedId: string | null;
  accusedName: string | null;
  lastResult: RoundResult | null;
  finalAward: FinalAward | null;
}

/**
 * Sent INDIVIDUALLY by Host to each player.
 * When isJhoota is true, secretWord is intentionally omitted on the wire!
 */
export interface PrivateRolePayload {
  roundNumber: number;
  isJhoota: boolean;
  categoryId: CategoryId;
  categoryName: string;
  categoryEmoji: string;
  secretWord?: string;
}

/**
 * Sent ONLY to the caught Jhoota during GUESS phase.
 */
export interface GuessOptionsPayload {
  roundNumber: number;
  categoryName: string;
  choices: string[];
}

export interface ReactionBurst {
  id: string;
  playerName: string;
  emoji: string;
  label: string;
}

// --- Client -> Host messages ---
export type ClientMessage =
  | { type: 'hello'; sessionId: string; name: string; avatarId: string }
  | { type: 'ping'; ts: number }
  | { type: 'role_ready'; sessionId: string }
  | { type: 'submit_clue'; sessionId: string; word: string }
  | { type: 'cast_vote'; sessionId: string; targetId: string }
  | { type: 'submit_guess'; sessionId: string; word: string }
  | { type: 'send_reaction'; sessionId: string; reactionId: string };

// --- Host -> Client messages ---
export type HostMessage =
  | { type: 'welcome'; yourId: string }
  | { type: 'pong'; ts: number }
  | { type: 'public_state'; state: PublicGameState }
  | { type: 'private_role'; role: PrivateRolePayload }
  | { type: 'guess_options'; payload: GuessOptionsPayload }
  | { type: 'reaction'; burst: ReactionBurst }
  | { type: 'notice'; text: string };
