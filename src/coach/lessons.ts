// A short lesson for each tactics theme: the idea, how to spot it, and worked examples.
import { Chess } from 'chess.js'

export interface Example {
  /** The position: a FEN, or moves from the start. */
  fen?: string
  from?: string
  /** The solution and replies, in SAN, starting with the side to move. */
  moves: string[]
  /** Other good first moves that also count as right. */
  accept?: string[]
  intro: string
  /** What each move does, one per move. */
  captions: string[]
}

export interface Lesson {
  idea: string[]
  spot: string[]
  examples: Example[]
}

export function exampleStart(example: Example): Chess {
  if (example.fen) return new Chess(example.fen)
  const game = new Chess()
  for (const san of example.from?.split(' ') ?? []) game.move(san)
  return game
}

export const LESSONS: Record<string, Lesson> = {
  hangingPiece: {
    idea: [
      'A piece is “hanging” when it can be taken and nothing defends it. Taking it wins material for free.',
      'Most games between club players are decided by hanging pieces, so this is the first thing to check, for both sides.',
    ],
    spot: [
      'After every move your opponent makes, ask: what does it attack, and what did it stop defending?',
      'Count attackers and defenders. If a piece is attacked more times than it is defended, it can be won.',
      'Before you move, check that your own pieces are still defended.',
    ],
    examples: [
      {
        fen: '6k1/5ppp/8/3n4/8/8/5PPP/3R2K1 w - - 0 1', moves: ['Rxd5'],
        intro: 'White to move. Look at the black knight.',
        captions: ['The knight on d5 has no defender, so the rook simply takes it.'],
      },
      {
        fen: 'r5k1/2p2ppp/8/8/8/6P1/5PBP/6K1 w - - 0 1', moves: ['Bxa8'],
        intro: 'White to move. Follow the long diagonal from g2.',
        captions: ['The diagonal is open all the way to a8, and the rook there has no defender. White wins a whole rook.'],
      },
    ],
  },
  fork: {
    idea: [
      'A fork is one piece attacking two (or more) enemy pieces at once. The opponent can save only one.',
      'Knights are the best forkers because they attack in an L-shape that is easy to miss, but pawns, queens and every other piece can fork too.',
    ],
    spot: [
      'Look for two enemy pieces that are not defended, or a king and a valuable piece, that one of your pieces could hit together.',
      'Checks are the strongest forks: the king must move, then you take the other piece.',
      'Knight forks often land on c7, f7, c2 and f2.',
    ],
    examples: [
      {
        fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', moves: ['Nc7+', 'Kd7', 'Nxa8'],
        intro: 'White to move. The black king and rook are both on the eighth rank.',
        captions: ['The knight checks the king and attacks the rook at the same time.', 'The king has to move out of check.', 'Now the knight takes the rook.'],
      },
      {
        fen: '4k3/8/2n1n3/8/3P4/8/8/4K3 w - - 0 1', moves: ['d5', 'Ne5', 'dxe6'],
        intro: 'White to move. Even a pawn can fork.',
        captions: ['The pawn attacks both knights at once.', 'Black saves one knight.', 'The pawn takes the other.'],
      },
    ],
  },
  pin: {
    idea: [
      'A pin is an attack on a piece that cannot move without exposing a more valuable piece behind it.',
      'If the piece behind is the king, the pinned piece cannot legally move at all. Then you can attack it again, often with a pawn, and win it.',
    ],
    spot: [
      'Look for an enemy piece standing in a line (file, rank or diagonal) in front of the king or queen.',
      'Bishops, rooks and queens make pins. Once a piece is pinned, pile up on it.',
    ],
    examples: [
      {
        fen: '4k3/8/2n5/1B6/3P4/8/8/4K3 w - - 0 1', moves: ['d5', 'Kd8', 'dxc6'],
        intro: 'White to move. The bishop on b5 pins the knight on c6 to the king.',
        captions: ['The pawn attacks the pinned knight. It can’t run away, because the king is behind it.', 'Black can only move the king, but it is too late: the knight is still attacked.', 'The pawn takes the knight.'],
      },
      {
        fen: '4k3/3q4/8/8/P7/8/5PPP/5BK1 w - - 0 1', moves: ['Bb5', 'Qxb5', 'axb5'],
        intro: 'White to move. The black queen and king are on the same diagonal.',
        captions: ['The bishop pins the queen to the king. The pawn on a4 protects the bishop.', 'The queen can’t step out of the pin, so the best Black can do is give it up for the bishop.', 'White takes back and is a queen for a bishop ahead.'],
      },
    ],
  },
  skewer: {
    idea: [
      'A skewer is a pin the other way round: you attack a valuable piece, it moves out of the way, and you take the piece behind it.',
      'The most common skewer is a check: the king must move, and the queen or rook behind it falls.',
    ],
    spot: [
      'Look for the enemy king or queen on the same line as another piece, with the valuable piece in front.',
      'Rooks skewer along files and ranks; bishops and queens along diagonals.',
    ],
    examples: [
      {
        fen: '4q3/8/8/8/4k3/8/8/R5K1 w - - 0 1', moves: ['Re1+', 'Kd5', 'Rxe8'],
        intro: 'White to move. The black king and queen are on the e-file.',
        captions: ['Check along the e-file.', 'The king has to step off the file.', 'The rook takes the queen behind it.'],
      },
      {
        fen: 'r5k1/5ppp/8/3q4/8/8/4BPPP/6K1 w - - 0 1', moves: ['Bf3', 'Qd6', 'Bxa8'],
        intro: 'White to move. The black queen and rook share a diagonal.',
        captions: ['The bishop attacks the queen. The pawn on g2 protects it.', 'The queen moves away.', 'The bishop takes the rook behind it.'],
      },
    ],
  },
  discoveredAttack: {
    idea: [
      'A discovered attack happens when one piece moves out of the way and uncovers an attack by the piece behind it.',
      'It is really two attacks at once: the piece that moved can make its own threat. A discovered check is the strongest kind.',
    ],
    spot: [
      'Look for your bishop, rook or queen lined up with an enemy piece, with one of your own pieces in between.',
      'Then find the best square for the piece in front: one that also attacks something.',
    ],
    examples: [
      {
        fen: '4k3/8/8/q3N3/8/8/8/4R1K1 w - - 0 1', moves: ['Nc4+', 'Kd7', 'Nxa5'],
        intro: 'White to move. The rook on e1 is lined up with the black king, but the knight is in the way.',
        captions: ['The knight moves, uncovering check from the rook, and attacks the queen at the same time.', 'Black must answer the check.', 'The knight takes the queen.'],
      },
      {
        fen: '7q/4k3/8/8/3N4/8/1B6/6K1 w - - 0 1', moves: ['Nf5+', 'Ke6', 'Bxh8'],
        intro: 'White to move. The bishop on b2 aims at h8, but the knight on d4 blocks it.',
        captions: ['The knight jumps out with check, and the bishop now attacks the queen.', 'The king must move.', 'The bishop takes the queen.'],
      },
    ],
  },
  mateIn1: {
    idea: [
      'Checkmate ends the game at once, so always look for it first.',
      'A mate in 1 is a check that leaves the king no escape: no square to run to, nothing to block with, and no way to take the checking piece.',
    ],
    spot: [
      'Look at every check you have. For each, ask: can the king move, block or capture?',
      'Kings trapped by their own pawns are the usual victims.',
    ],
    examples: [
      {
        from: 'e4 e5 Bc4 Nc6 Qh5 Nf6', moves: ['Qxf7#'],
        intro: 'White to move. Count the pieces attacking f7.',
        captions: ['Scholar’s Mate: the queen takes on f7, protected by the bishop. The king can’t take it and has nowhere to go.'],
      },
      {
        fen: '6k1/5p1p/6pQ/8/8/8/1B3PPP/6K1 w - - 0 1', moves: ['Qg7#'],
        intro: 'White to move. The bishop on b2 points at g7.',
        captions: ['The queen mates on g7, protected by the bishop. The king’s own pawns block f7 and h7.'],
      },
    ],
  },
  mateIn2: {
    idea: [
      'A mate in 2 is a first move that forces checkmate on the next move, whatever the opponent does.',
      'The first move is often a check or a sacrifice that drags a defender away, or a quiet move that cuts off the king.',
    ],
    spot: [
      'If there is no mate in 1, ask what stops it. Can you remove, distract or block that defender?',
      'Look at checks first, then captures, then quiet moves that take away escape squares.',
    ],
    examples: [
      {
        fen: '7k/8/8/8/8/8/1R6/R5K1 w - - 0 1', moves: ['Ra7', 'Kg8', 'Rb8#'],
        intro: 'White to move. Two rooks can work like a ladder.',
        captions: ['The rook takes the seventh rank, so the king can’t come forward.', 'The king’s only move.', 'The other rook mates on the eighth rank.'],
      },
      {
        fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', moves: ['Qd8+', 'Rxd8', 'Rxd8#'],
        intro: 'White to move. The rook on c8 guards Black’s back rank.',
        captions: ['A queen sacrifice with check.', 'Black must take: the king has no squares.', 'The rook takes back with checkmate on the back rank.'],
      },
    ],
  },
  backRankMate: {
    idea: [
      'A back-rank mate is a rook or queen checkmating a king that is stuck on its first rank behind its own pawns.',
      'It is one of the most common ways to win (and lose) a game.',
    ],
    spot: [
      'Is the enemy king on its back rank with pawns in front and no escape square?',
      'Count the defenders of that rank. If you can attack it more times than it is defended, or drag a defender away, there may be a mate.',
      'For your own king, an escape square (such as h3 or h6) prevents this.',
    ],
    examples: [
      {
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', moves: ['Rd8#'],
        intro: 'White to move. Black’s king is stuck behind its pawns.',
        captions: ['The rook checks on the back rank. The pawns on f7, g7 and h7 block every escape: checkmate.'],
      },
      {
        fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', moves: ['Qd8+', 'Rxd8', 'Rxd8#'],
        intro: 'White to move. One black rook defends the back rank.',
        captions: ['The queen gives check on d8, offering herself.', 'The rook has to take.', 'Now the back rank has no defender: the white rook mates.'],
      },
    ],
  },
  trappedPiece: {
    idea: [
      'A piece is trapped when it is attacked and has no safe square to go to. Then you can win it, even if it is not hanging right now.',
      'Bishops that grab edge pawns and queens that go hunting deep in enemy territory are the usual victims.',
    ],
    spot: [
      'Look at enemy pieces near the edge or far from home. How many safe squares do they have?',
      'Take away the last squares with pawns, then attack the piece.',
    ],
    examples: [
      {
        fen: '2k5/ppp5/8/8/8/4B3/6PP/6K1 w - - 0 1', moves: ['Bxa7', 'b6', 'Kf2', 'Kb7'],
        intro: 'White to move. The pawn on a7 looks free.',
        captions: ['The bishop grabs the pawn.', 'Now the bishop is trapped: b8 is covered by the king, and b6 is a protected pawn.', 'White can’t save it.', 'The king comes to take the bishop. White lost a bishop for a pawn.'],
      },
      {
        from: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5', moves: ['c4'],
        intro: 'Black to move. This is the Noah’s Ark Trap. Look at the bishop on b3.',
        captions: ['The pawns on a6, b5 and c4 cage the bishop: it has no safe square. Black wins it.'],
      },
    ],
  },
  deflection: {
    idea: [
      'Deflection means forcing a defender away from its job, usually by attacking it or sacrificing something it has to take.',
      'Once the defender is gone, the square or piece it was guarding falls.',
    ],
    spot: [
      'Find the enemy piece doing an important job: guarding mate, guarding a piece, or guarding the back rank.',
      'Then look for a capture, check or sacrifice that pulls it away.',
    ],
    examples: [
      {
        fen: 'r4rk1/5ppp/5n2/6BQ/8/3B4/5PPP/6K1 w - - 0 1', moves: ['Bxf6', 'gxf6', 'Qxh7#'],
        intro: 'White to move. The queen and bishop both aim at h7, but the knight on f6 defends it.',
        captions: ['White takes the defender of h7.', 'Black takes back, and h7 has no defender left.', 'The queen mates on h7, protected by the bishop on d3.'],
      },
      {
        fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', moves: ['Qd8+', 'Rxd8', 'Rxd8#'],
        intro: 'White to move. The rook on c8 guards the back rank.',
        captions: ['The queen offers herself on d8.', 'Taking pulls the rook to d8, where it is no longer protected.', 'The white rook takes it with mate.'],
      },
    ],
  },
  defensiveMove: {
    idea: [
      'Not every puzzle is an attack. Sometimes the best move stops your opponent’s threat.',
      'Before you attack, always ask: what does my opponent want to do next?',
    ],
    spot: [
      'Look at your opponent’s checks, captures and threats against your king.',
      'Good defences often do two jobs: they stop the threat and develop or attack.',
    ],
    examples: [
      {
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1', moves: ['h6'], accept: ['g6', 'f6', 'h5', 'g5', 'f5', 'Kf8'],
        intro: 'Black to move. White threatens Rd8, a back-rank mate.',
        captions: ['A pawn move gives the king an escape square, so Rd8 is just a check. Moving the king to f8 also works.'],
      },
      {
        from: 'e4 e5 Bc4 Nc6 Qh5', moves: ['g6'], accept: ['Qe7', 'Qf6'],
        intro: 'Black to move. White threatens Qxf7 mate.',
        captions: ['...g6 blocks the queen’s path to f7 and attacks it, gaining time. ...Qe7 also defends f7.'],
      },
    ],
  },
  endgame: {
    idea: [
      'In the endgame the king becomes a fighter, and pawns become very valuable because they can become queens.',
      'Many endgames are won by simple rules: put your king in front of your pawn, and count whether the enemy king can catch it.',
    ],
    spot: [
      'Rule of the square: draw a square from the pawn to its promotion rank. If the enemy king can’t step into it, the pawn queens by itself.',
      'Use your king actively: bring it to the centre and next to your pawns.',
    ],
    examples: [
      {
        fen: '8/8/8/P7/5k2/8/8/K7 w - - 0 1', moves: ['a6', 'Ke5', 'a7', 'Kd6', 'a8=Q'],
        intro: 'White to move. Can the black king catch the pawn?',
        captions: ['The pawn runs. The black king is outside the pawn’s square.', 'The king chases.', 'One step from queening.', 'Too slow.', 'The pawn becomes a queen.'],
      },
      {
        fen: '4k3/8/4K3/8/4P3/8/8/8 w - - 0 1', moves: ['e5', 'Kf8', 'Kd7', 'Kf7', 'e6+', 'Kf8', 'e7+', 'Kf7', 'e8=Q+'],
        intro: 'White to move. The white king stands in front of its pawn on the sixth rank.',
        captions: ['The pawn moves up behind its king.', 'Black waits.', 'The king clears the way and guards e7 and e8.', 'Black tries to block.', 'The pawn advances with check.', 'The king must step back.', 'Another check.', 'The king steps aside.', 'The pawn becomes a queen with check.'],
      },
    ],
  },
  opening: {
    idea: [
      'Opening tricks punish natural-looking moves in the first few moves of the game.',
      'Most come from the same mistakes: grabbing pawns, bringing the queen out early, or leaving f7 or f2 weak.',
    ],
    spot: [
      'When your opponent offers material early, ask why. Is there a trap?',
      'Check every capture and check, even in the opening.',
    ],
    examples: [
      {
        from: 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6', moves: ['Nc6+'],
        intro: 'White to move. This is the Petrov trap: Black copied White’s moves one time too many.',
        captions: ['The knight moves with discovered check from the queen, and it attacks Black’s queen. White wins the queen.'],
      },
      {
        from: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5', moves: ['Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
        intro: 'Black to move. White grabbed the pawn on e5. This is the Blackburne Shilling Gambit.',
        captions: ['The queen attacks the knight and the pawn on g2.', 'White grabs more.', 'The queen takes g2 and attacks the rook.', 'The rook runs.', 'Check.', 'Blocking is the only move.', 'The knight mates: the e2-bishop is pinned and White’s pieces block the king in.'],
      },
    ],
  },
}
