export type GamePhase = 'loading' | 'running' | 'stopped'

export interface GameState {
  phase: GamePhase
  elapsedFrames: number
  score: number
}
