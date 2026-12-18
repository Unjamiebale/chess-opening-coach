import type { Opening } from './book'

export interface FunLine extends Opening {
  group: 'Quick mates' | 'Gambits and traps' | 'Just for laughs'
  /** Who is playing the trick. */
  side: 'w' | 'b'
  note: string
}

const line = (group: FunLine['group'], name: string, side: 'w' | 'b', moves: string, note: string): FunLine => ({
  eco: side === 'w' ? 'White' : 'Black',
  group,
  name,
  side,
  moves: moves.split(' '),
  note,
})

export const FUN_LINES: FunLine[] = [
  line('Quick mates', "Scholar's Mate", 'w', 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
    'The queen and bishop both aim at f7. To stop it, Black plays g6 instead of Nf6.'),
  line('Quick mates', "Légal's Mate", 'w', 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
    'White gives up the queen and mates with three small pieces. Black is safe taking the knight on e5 (5...dxe5) instead of the queen.'),
  line('Quick mates', "Fool's Mate", 'b', 'f3 e5 g4 Qh4#',
    'The fastest mate in chess. It only works if White opens up their own king.'),
  line('Quick mates', 'Englund Gambit: queen mate trap', 'b', 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#',
    'White avoids it by playing 6. Nc3 instead of 6. Bc3.'),
  line('Quick mates', 'Stafford Gambit: bishop mate trap', 'b', 'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Bg5 Nxe4 Bxd8 Bxf2+ Ke2 Bg4#',
    'Taking the queen loses. White should play 6. Be2 instead of 6. Bg5.'),
  line('Quick mates', 'Blackburne Shilling Gambit', 'b', 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#',
    'It relies on White grabbing the pawn on e5. Simply taking the knight on d4 is good for White.'),
  line('Quick mates', 'Siberian Trap', 'b', 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3 Nd4 Nxd4 Qh2#',
    'A trap against the Smith-Morra Gambit. After ...Ng4, White must not play h3: the knight jump to d4 lures away the knight that guards h2.'),
  line('Quick mates', 'Fishing Pole trap', 'b', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Ng4 h3 h5 hxg4 hxg4 Nxe5 Qh4 Nxc6 Qh2#',
    'Black dangles the knight on g4 as bait. Taking it opens the h-file for Black’s rook and queen.'),
  line('Quick mates', 'Kieninger Trap', 'b', 'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4 Nd3#',
    'A Budapest Gambit trap. White grabs the bishop, and the knight mates because the e2-pawn is pinned by the queen.'),
  line('Gambits and traps', 'Mortimer Trap', 'b', 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Ne7 Nxe5 c6 Bc4 Qa5+ c3 Qxe5',
    'Black lets White take e5, then a queen check wins the knight. White should not grab the pawn with 5.Nxe5.'),
  line('Gambits and traps', 'Monticelli Trap', 'w', 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Bb4+ Bd2 Be7 Nc3 O-O O-O Ne4 Qc2 Nxc3 Ng5',
    'A Queen’s Indian trap. Ng5 threatens mate on h7 and the bishop on b7 at the same time, so White wins material.'),
  line('Gambits and traps', 'Damiano Defence trap', 'w', 'e4 e5 Nf3 f6 Nxe5 fxe5 Qh5+ g6 Qxe5+ Qe7 Qxh8',
    'Black’s 2...f6 is a weak way to defend e5. White sacrifices the knight and wins a rook with queen checks.'),
  line('Gambits and traps', 'ICBM Gambit (White): Tennison Gambit', 'w', 'e4 d5 Nf3 dxe4 Ng5 Nf6 d3 exd3 Bxd3 h6 Nxf7 Kxf7 Bg6+ Kxg6 Qxd8',
    'The knight and bishop are launched so the queen on d1 can take the queen on d8. Black escapes by not playing 5...h6.'),
  line('Gambits and traps', 'ICBM Gambit (White): knight first', 'w', 'Nf3 d5 e4 dxe4 Ng5 Nf6 d3 exd3 Bxd3 h6 Nxf7 Kxf7 Bg6+ Kxg6 Qxd8',
    'The same missile, starting with 1. Nf3 so Black plays ...d5 first. Black escapes by not playing 5...h6.'),
  line('Gambits and traps', "Black's ICBM: Budapest Gambit trap", 'b', 'd4 Nf6 c4 e5 dxe5 Ng4 Nf3 d6 exd6 Bxd6 h3 Nxf2 Kxf2 Bg3+ Kxg3 Qxd1',
    'A nickname: this works like the ICBM with colours swapped. White should not play 6. h3.'),
  line('Gambits and traps', 'Fried Liver Attack', 'w', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3',
    'White gives a knight to drag the black king into the middle. Black does better with 5...Na5.'),
  line('Gambits and traps', 'Albin Countergambit: knight promotion trap', 'b', 'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+',
    'The pawn becomes a knight, with check. White should meet 4...Bb4+ without playing 5. Bd2 and 6. Bxb4.'),
  line('Gambits and traps', 'Elephant Trap', 'b', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8',
    'White seems to win a pawn and a queen, but Black ends up a piece ahead.'),
  line('Gambits and traps', 'Halloween Gambit', 'w', 'e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5 Nxe5 d4 Ng6 e5 Ng8',
    'White gives a knight for two pawns and chases the black knights home. Risky, but scary.'),
  line('Just for laughs', 'Jerome Gambit', 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5 Bxf7+ Kxf7 Nxe5+ Nxe5 Qh5+ g6 Qxe5 d6 Qxh8 Qh4',
    'White gives two pieces to drag out the king. It is unsound, but Black has to know how to hit back, as here with ...Qh4.'),
  line('Just for laughs', 'Bongcloud Attack', 'w', 'e4 e5 Ke2',
    'The famous joke opening: the king walks out on move two. It is bad, on purpose.'),
]

/** The trick that has just been completed on the board, if any. */
export const completedFunLine = (moves: string[]): FunLine | undefined =>
  FUN_LINES.find((f) => f.moves.every((san, i) => moves[i] === san))
