import { Chess } from 'chess.js'
import { BORDER_TYPE, Chessboard, COLOR, INPUT_EVENT_TYPE } from 'cm-chessboard/src/Chessboard.js'
import { MARKER_TYPE, Markers } from 'cm-chessboard/src/extensions/markers/Markers.js'
import { PROMOTION_DIALOG_RESULT_TYPE, PromotionDialog } from 'cm-chessboard/src/extensions/promotion-dialog/PromotionDialog.js'

/** A tap-or-drag board. The owner decides what each move does. */
export class Board {
  private readonly board: any
  private fen = new Chess().fen()

  constructor(element: HTMLElement, onMove: (from: string, to: string, promotion?: string) => void) {
    this.board = new Chessboard(element, {
      position: this.fen,
      assetsUrl: './',
      style: { borderType: BORDER_TYPE.none, pieces: { file: 'pieces/standard.svg' } },
      extensions: [
        { class: Markers, props: { sprite: 'pieces/markers.svg' } },
        { class: PromotionDialog },
      ],
    })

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

  show(fen: string, lastMove?: { from: string; to: string }): void {
    this.fen = fen
    this.board.removeLegalMovesMarkers()
    this.board.removeMarkers(MARKER_TYPE.square)
    this.board.removeMarkers(MARKER_TYPE.framePrimary)
    if (lastMove) {
      this.board.addMarker(MARKER_TYPE.square, lastMove.from)
      this.board.addMarker(MARKER_TYPE.square, lastMove.to)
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
