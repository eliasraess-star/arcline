export default {
  slug: 'alekhine',
  name: 'Alekhine’s Defence',
  also: ['Alekhine Defence'],
  eco: 'B02–B05',
  side: 'black',
  moves: 'e4 Nf6',
  names: ['Alekhine Defense'],
  year: '1921',
  tagline: 'Please chase my knight.',
  lead: 'White has pushed one pawn, and Black already invites it to come further. The knight will be hunted across the board, and White will gain space with every step. The question is who has to look after all those pawns in the end.',
  sections: [
    {
      id: 'origin',
      title: 'Budapest, September 1921',
      body: [
        'Alexander Alekhine left Soviet Russia in 1921 [alekhine]. That August he answered 1. e4 with 1... Nf6 in a consultation game in Zurich. In September he took the move to the tournament in Budapest and used it twice: a draw with Sämisch on the 10th, a win against Endre Steiner on the 15th [winter].',
        'He was not the first to think of it. Allgaier’s textbook gave the move in 1819, Petroff’s in 1824. George Walker remembered Alexander McDonnell, who died in 1835, tempting the white pawn forward “and then coolly retiring knight home, ‘biding his time’” [winter]. What Alekhine added was a reason to believe in it.',
        'It is often written that he never played his own defence again. That is wrong. He used it three times against Nimzowitsch alone, in 1926 and 1927, though without a win [winter]. Fischer chose it twice in his match with Spassky in 1972, for a win and a draw [reykjavik].',
      ],
    },
    {
      id: 'name',
      title: 'Named within a year',
      body: [
        'At first editors were at a loss. Alekhine’s win over Steiner was printed under the heading “Irregular” [winter]. In May 1922 the British Chess Magazine called the move a novelty of considerable importance and reported: “It has been named, tentatively, Aljechin’s Defence” [bcm].',
        'In the same month a booklet of 28 pages appeared in Berne. Its author, Hans Fahrni, wrote that he was hereby introducing the name “Aljechin-Verteidigung” [winter]. Tartakower later linked a second name with the move, that of the Moscow player Mikhail Klyatskin, who had favoured it earlier [winter].',
      ],
    },
    {
      id: 'idea',
      title: 'Bait on f6',
      body: [
        'If White plays e5, the knight goes to d5. If White plays c4, it goes to b6. White now has a proud row of pawns, and Black has developed one piece that has moved three times. By the old rules that is a scandal.',
        'But pawns cannot move back. The further they go, the more squares they leave behind unguarded, and the more pieces White needs to hold them. Black strikes with ...d6, often pins a knight with ...Bg4, and aims everything at d4 [defence]. If the centre falls, Black is better. If it holds, Black is squeezed. There is not much in between.',
      ],
    },
  ],
  people: [
    {
      name: 'Alexander Alekhine',
      years: '1892 – 1946',
      text: 'Born in Moscow, later a citizen of France. He took the world title from Capablanca in 1927, lost it to Euwe in 1935, won it back in 1937 and died as champion [alekhine].',
    },
    {
      name: 'John Edmund Hall',
      years: '1853 – 1941',
      text: 'A Yorkshire amateur who answered 1. e4 with the knight as early as 1893. The Standard remarked that he was “very partial to this move”, and that it had never seen any other player adopt it [winter].',
    },
    {
      name: 'Endre Steiner',
      years: '1901 – 1944',
      text: 'He was twenty when he lost the first famous game of this defence. Later he won three team gold medals with Hungary. He died on 29 December 1944 as a Jewish forced labourer in the battle for Budapest [steiner].',
    },
  ],
  variations: [
    {
      name: 'Four Pawns Attack',
      moves: 'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4',
      text: 'White takes everything Black offers. The sharpest test of the whole idea [defence]. Alekhine himself called it “the most dangerous line of play for Black” [best].',
    },
    {
      name: 'Exchange Variation',
      moves: 'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6',
      text: 'White gives back a little of the space and has less to defend [defence].',
    },
    {
      name: 'Modern Variation',
      moves: 'e4 Nf6 e5 Nd5 d4 d6 Nf3',
      text: 'The most common choice today: develop first, keep a modest advantage in space [defence].',
    },
    {
      name: 'Two Pawns Attack',
      moves: 'e4 Nf6 e5 Nd5 c4 Nb6 c5',
      text: 'The knight is chased once more. White hopes for an attack, and it may cost a pawn [defence].',
    },
  ],
  games: [
    {
      title: 'The new defence',
      white: 'Endre Steiner',
      black: 'Alexander Alekhine',
      place: 'Budapest',
      year: 1921,
      result: '0-1',
      moves:
        'e4 Nf6 e5 Nd5 d4 d6 Bg5 dxe5 dxe5 Nc6 Bb5 Bf5 Nf3 Nb4 Na3 Qxd1+ Rxd1 Nxc2+ Nxc2 Bxc2 Rc1 Be4 Nd4 Bxg2 Rg1 O-O-O Nxc6 Bxc6 Bxc6 bxc6 Rxc6 Rd5 Bf4 e6 Ke2 Bc5 b4 Bxb4 Rxg7 Rd7 Be3 a5 Rc4 h5 Rh4 Bc3 Rg5 Rd5 f4 f6 Rgxh5 Rxh5 Rxh5 fxe5 fxe5 Bxe5 Rh7 Rb5 Kf3 Rb2 Rh5 Bxh2 Rxa5 Bd6 Ke4 Kd7 Bd4 Rd2 Be3 Re2 Kd3 Re1 Bd4 Rc1 Be3 Rd1+ Ke4 Re1 Kd3 e5 Bf2 Rf1 Be3 Ke6 Ke4 Rh1 Bf2 Rh2 Be3 Rh4+ Kd3 Bb4 Ra7 c5 a3 c4+ Ke2 Bd6 Ra8 Rh2+ Kd1 Rh3 Kd2 Kd5 Rd8 c3+ Ke2 Ke4 Rxd6 Rxe3+ Kf2 Rd3 Rc6 Rd2+ Ke1 Kd3 Rd6+ Kc2 Re6 Rd5 Ke2 Kb3 Rc6 c2',
      text: 'Played on 15 September 1921 [winter]. No storm, no sacrifice: Black wins one pawn early and needs fifty moves to make it count. Alekhine thought it his most difficult game of the tournament [bcm].',
      moments: [
        { ply: 2, text: 'The knight steps out and dares the pawn to move.' },
        {
          ply: 14,
          text: 'It aims at c2. The pawn it wins there needed, Alekhine wrote, “a minute examination of all its consequences” [best].',
        },
        {
          ply: 36,
          text: 'By his own account the only move that keeps the advantage [best].',
        },
        {
          ply: 80,
          text: 'After long manoeuvres the pawn may finally advance. “At last”, he noted [best].',
        },
        {
          ply: 106,
          text: '“The coup-de-grâce” [best]. The bishop on d6 is given up, and the pawn cannot be stopped.',
        },
      ],
      sources: ['best', 'bcm'],
    },
    {
      title: 'The king goes for a walk',
      white: 'Nigel Short',
      black: 'Jan Timman',
      place: 'Tilburg',
      year: 1991,
      result: '1-0',
      moves:
        'e4 Nf6 e5 Nd5 d4 d6 Nf3 g6 Bc4 Nb6 Bb3 Bg7 Qe2 Nc6 O-O O-O h3 a5 a4 dxe5 dxe5 Nd4 Nxd4 Qxd4 Re1 e6 Nd2 Nd5 Nf3 Qc5 Qe4 Qb4 Bc4 Nb6 b3 Nxc4 bxc4 Re8 Rd1 Qc5 Qh4 b6 Be3 Qc6 Bh6 Bh8 Rd8 Bb7 Rad1 Bg7 R8d7 Rf8 Bxg7 Kxg7 R1d4 Rae8 Qf6+ Kg8 h4 h5 Kh2 Rc8 Kg3 Rce8 Kf4 Bc8 Kg5',
      text: 'Here the hunted piece is not the knight. With all the heavy pieces on the board, the white king walks up to the black one and helps to mate him. The game stands in a well-known list of the hundred greatest ever played [walk].',
      moments: [
        {
          ply: 47,
          text: 'A rook settles on Black’s back rank. Soon a second one stands behind it.',
        },
        {
          ply: 57,
          text: 'The queen lands next to the black king, and nothing can drive her away.',
        },
        {
          ply: 61,
          text: 'The first step. Black’s pieces are so tied up that White has time for anything.',
        },
        {
          ply: 67,
          text: 'The king will go to h6, and the queen will mate on g7. Timman resigned.',
        },
      ],
      sources: ['lichess', 'walk'],
    },
  ],
  notes: null,
  photos: [],
  sources: [
    {
      id: 'winter',
      title: 'Alekhine’s Defence',
      author: 'Edward Winter',
      publisher: 'Chess Notes',
      year: 2025,
      url: 'https://www.chesshistory.com/winter/extra/alekhinedefence.html',
    },
    {
      id: 'alekhine',
      title: 'Alexander Alekhine',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Alexander_Alekhine',
    },
    {
      id: 'reykjavik',
      title: 'World Chess Championship 1972',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/World_Chess_Championship_1972',
    },
    {
      id: 'bcm',
      title: 'British Chess Magazine, May 1922, pp. 213–215',
      publisher: 'London',
      year: 1922,
      url: 'https://archive.org/details/bcm42',
    },
    {
      id: 'defence',
      title: 'Alekhine’s Defence',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Alekhine%27s_Defence',
    },
    {
      id: 'best',
      title: 'My Best Games of Chess 1908–1923, game 58',
      author: 'Alexander Alekhine',
      publisher: 'First published 1927, Chessage edition',
      year: 1927,
      url: 'https://archive.org/details/chessage-my-best-games-1908-1923',
    },
    {
      id: 'steiner',
      title: 'Endre Steiner',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Endre_Steiner',
    },
    {
      id: 'lichess',
      title: 'Short–Timman, Tilburg 1991',
      publisher: 'Lichess study',
      url: 'https://lichess.org/study/dU9dV6hQ',
    },
    {
      id: 'walk',
      title: 'King walk',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/King_walk',
    },
  ],
};
