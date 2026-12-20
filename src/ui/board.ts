import { Chess, type Move } from 'chess.js'
import { BORDER_TYPE, Chessboard, COLOR, INPUT_EVENT_TYPE } from 'cm-chessboard/src/Chessboard.js'
import { MARKER_TYPE, Markers } from 'cm-chessboard/src/extensions/markers/Markers.js'
import { PROMOTION_DIALOG_RESULT_TYPE, PromotionDialog } from 'cm-chessboard/src/extensions/promotion-dialog/PromotionDialog.js'
import { Accessibility } from 'cm-chessboard/src/extensions/accessibility/Accessibility.js'
import { describe } from './describe'

// Game-over colours, as on chess.com. Checkmate: the beaten king's square turns red and the winner's
// green, each with a small badge (# for the loser, a crown for the winner). A draw: both kings grey, with ½.
const MATE = {
  lostSquare: { class: 'marker-mate-lost', slice: 'markerSquare' },
  wonSquare: { class: 'marker-mate-won', slice: 'markerSquare' },
  drawSquare: { class: 'marker-draw', slice: 'markerSquare' },
  lostBadge: { class: 'marker-badge', slice: 'mateLost', position: 'above' },
  wonBadge: { class: 'marker-badge', slice: 'mateWon', position: 'above' },
  drawBadge: { class: 'marker-badge', slice: 'drawBadge', position: 'above' },
}

/** Where each king stands, if the side to move is checkmated: `lost` is the mated king. */
export function mateSquares(fen: string): { lost: string; won: string } | undefined {
  const game = new Chess(fen)
  if (!game.isCheckmate()) return undefined
  const loser = game.turn()
  const king = (color: 'w' | 'b') => game.findPiece({ type: 'k', color })[0]!
  return { lost: king(loser), won: king(loser === 'w' ? 'b' : 'w') }
}

/**
 * Both kings' squares if the game is drawn: stalemate, too little material, or the 50-move rule.
 * Repetition can't be seen from one position, so the caller passes `repeated` when it knows.
 */
export function drawSquares(fen: string, repeated = false): string[] | undefined {
  const game = new Chess(fen)
  if (game.isCheckmate()) return undefined
  if (!repeated && !game.isStalemate() && !game.isInsufficientMaterial() && !game.isDrawByFiftyMoves()) return undefined
  return (['w', 'b'] as const).map((color) => game.findPiece({ type: 'k', color })[0]!)
}

/** A tap-or-drag board. The owner decides what each move does. */
export class Board {
  private readonly board: any
  private fen = new Chess().fen()
  /** Read out by screen readers: each new move, in words. */
  private readonly live: HTMLElement
  private announced = ''

  constructor(element: HTMLElement, onMove: (from: string, to: string, promotion?: string) => void) {
    this.board = new Chessboard(element, {
      position: this.fen,
      assetsUrl: './',
      style: { borderType: BORDER_TYPE.none, pieces: { file: 'pieces/standard.svg' } },
      extensions: [
        { class: Markers, props: { sprite: 'pieces/markers.svg' } },
        { class: PromotionDialog },
        // For keyboards and screen readers: Tab to the board, arrow keys to choose a square, Enter to pick up
        // and put down a piece. The position is also given as a table for screen readers.
        { class: Accessibility, props: { language: 'en', keyboardMoveInput: true, movePieceForm: false, boardAsTable: true, piecesAsList: false } },
      ],
    })
    this.board.view.svg.setAttribute('aria-label', 'Chessboard. Use the arrow keys to choose a square and Enter to pick up or put down a piece.')
    this.live = document.createElement('p')
    this.live.className = 'sr-only'
    this.live.setAttribute('aria-live', 'polite')
    element.append(this.live)

    this.board.enableMoveInput((event: any) => {
      if (event.type === INPUT_EVENT_TYPE.moveInputStarted) {
        const moves = new Chess(this.fen).moves({ square: event.squareFrom, verbose: true })
        this.board.removeLegalMovesMarkers()
        if (moves.length) this.board.addLegalMovesMarkers(moves)
        return moves.length > 0
      }
      if (event.type === INPUT_EVENT_TYPE.validateMoveInput) {
        this.board.removeLegalMovesMarkers()
        const { squareFrom: from, squareTo: to } = event
        const move = new Chess(this.fen).moves({ square: from, verbose: true }).find((m) => m.to === to)
        if (!move) return false
        if (move.promotion) {
          this.board.showPromotionDialog(to, move.color, (result: any) => {
            if (result.type === PROMOTION_DIALOG_RESULT_TYPE.pieceSelected) onMove(from, to, result.piece[1])
            else this.board.setPosition(this.fen)
          })
        } else {
          setTimeout(() => onMove(from, to))
        }
        return true
      }
      if (event.type === INPUT_EVENT_TYPE.moveInputCanceled) this.board.removeLegalMovesMarkers()
      return true
    })
  }

  /** `game` is the whole game when the caller has it, so a draw by repetition shows too. */
  show(fen: string, lastMove?: { from: string; to: string }, game?: Chess): void {
    // A new move is read out once, in plain words.
    if (lastMove && 'san' in lastMove && fen !== this.announced && fen !== this.fen) {
      this.live.textContent = describe(lastMove as Move)
    }
    this.announced = fen
    this.fen = fen
    this.board.removeLegalMovesMarkers()
    this.board.removeMarkers(MARKER_TYPE.square)
    this.board.removeMarkers(MARKER_TYPE.framePrimary)
    for (const type of Object.values(MATE)) this.board.removeMarkers(type)
    if (lastMove) {
      this.board.addMarker(MARKER_TYPE.square, lastMove.from)
      this.board.addMarker(MARKER_TYPE.square, lastMove.to)
    }
    const mate = mateSquares(fen)
    if (mate) {
      this.board.addMarker(MATE.lostSquare, mate.lost)
      this.board.addMarker(MATE.wonSquare, mate.won)
      this.board.addMarker(MATE.lostBadge, mate.lost)
      this.board.addMarker(MATE.wonBadge, mate.won)
    }
    for (const square of drawSquares(fen, game?.isThreefoldRepetition()) ?? []) {
      this.board.addMarker(MATE.drawSquare, square)
      this.board.addMarker(MATE.drawBadge, square)
    }
    this.board.setPosition(fen, true)
  }

  hint(from: string, to: string): void {
    this.board.addMarker(MARKER_TYPE.framePrimary, from)
    this.board.addMarker(MARKER_TYPE.framePrimary, to)
  }

  orient(side: 'w' | 'b'): void {
    const color = side === 'w' ? COLOR.white : COLOR.black
    if (this.board.getOrientation() !== color) this.board.setOrientation(color)
  }

  flip(): void {
    this.orient(this.board.getOrientation() === COLOR.white ? 'b' : 'w')
  }
}
