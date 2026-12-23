export default {
  slug: 'grunfeld',
  name: 'Grünfeld Defence',
  also: ['Gruenfeld'],
  eco: 'D70–D99',
  side: 'black',
  moves: 'd4 Nf6 c4 g6 Nc3 d5',
  names: ['Grünfeld Defense', 'Neo-Grünfeld Defense'],
  year: '1922',
  tagline: 'Let White build the finest centre in chess, then take it apart.',
  lead: 'Three pawns side by side are the dream of every classical player, and Black hands them over on purpose. The Grünfeld is a bet that a big centre is not a fortress but a target. Alekhine, who lost to it in 1922, called it “so rich in possibilities” [newyork].',
  sections: [
    {
      id: 'origin',
      title: 'Twice invented',
      body: [
        'In April 1922, at the tournament in Pistyan, now Piešťany in Slovakia, the Viennese master Ernst Grünfeld answered Friedrich Sämisch with 3... d5. The game was a quiet draw in 22 moves. On 18 November he tried it again in Vienna, this time against Alekhine, and won [defence].',
        'The move was in fact much older. In Calcutta a Brahmin named Moheschunder Bannerjee had played it against John Cochrane, president of the local chess club. A newspaper of 1879 dates the game to May 1855, before Morphy’s career and 38 years before Grünfeld was born [hyper]. The year 1851 is also found in print, so the date is not quite certain [banerjee].',
      ],
    },
    {
      id: 'name',
      title: 'Because he worked at it',
      body: [
        'In 1923 the British Chess Magazine still spoke of “the so-called Grünfeld variation” [bcma]. In January 1924 it printed a survey of “The Grünfeld Defence”. A remark by the master O. C. Müller made the editor hesitate: Blackburne, he said, had played it many years ago. But Blackburne had not played it regularly, the editor wrote, and “Grünfeld has investigated it much”. So the name could stand [bcmb].',
        'It is a fair rule, and it holds for many openings. The name goes not to the first to play a move, but to the one who shows what it is for.',
      ],
    },
    {
      id: 'idea',
      title: 'The centre as a target',
      body: [
        'Black offers a pawn exchange on d5. In the main line White takes, plays e4, and after a trade on c3 owns a broad chain of pawns. Black owns a bishop on g7 that looks straight at it.',
        'Then the siege begins. The pawn goes to c5, a knight to c6, a bishop to g4, the queen perhaps to a5, and all of them press on d4 [defence]. Alekhine described this blow with the c-pawn as the “leading opening idea of the discoverer” [newyork]. White must use the centre before it crumbles: push it forward, or turn it into an attack on the king. A quiet game is hard to get for either side.',
      ],
    },
  ],
  people: [
    {
      name: 'Ernst Grünfeld',
      years: '1893 – 1962',
      text: 'Born in Vienna into poverty, he lost a leg as a small child. He filled his flat with a library of opening theory. With White he is said to have played only 1. d4, because he made no mistakes in the opening. His own defence he used rather seldom [ernst].',
    },
    {
      name: 'Donald Byrne',
      years: '1930 – 1976',
      text: 'US Open champion of 1953 and a professor of English [byrne]. He is remembered above all for a game he lost, and he played it on until he was mated.',
    },
    {
      name: 'Garry Kasparov',
      years: 'b. 1963',
      text: 'He took the Grünfeld into his title matches with Karpov in 1986, 1987 and 1990. In 2000 Kramnik beat it with a new idea, and Kasparov gave the defence up for the rest of his career [defence].',
    },
  ],
  variations: [
    {
      name: 'Exchange Variation',
      moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7',
      text: 'The main argument. White has the big centre, Black has the long diagonal and the move ...c5 [defence].',
    },
    {
      name: 'Russian System',
      moves: 'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3',
      text: 'The queen attacks d5 at once. White gains ground in the centre, but the queen may become a target herself [defence].',
    },
    {
      name: 'Grünfeld Gambit',
      moves: 'd4 Nf6 c4 g6 Nc3 d5 Bf4 Bg7 e3 O-O',
      text: 'White chooses a smaller, calmer centre. Black simply castles and leaves the pawn on c7 to its fate [defence].',
    },
    {
      name: 'Neo-Grünfeld Defence',
      moves: 'd4 Nf6 c4 g6 g3 d5',
      text: 'White keeps the knight at home and prepares the bishop for g2. Black plays ...d5 all the same [defence].',
    },
  ],
  games: [
    {
      title: 'The Game of the Century',
      white: 'Donald Byrne',
      black: 'Bobby Fischer',
      place: 'Rosenwald tournament, New York',
      year: 1956,
      result: '0-1',
      moves:
        'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#',
      text: 'Fischer was 13. The famous title came from Hans Kmoch in Chess Review, who thought the game “matches the finest on record in the history of chess prodigies” [century]. Some later writers leave out the prodigies [winter].',
      moments: [
        { ply: 10, text: 'By another move order, a Grünfeld stands on the board.' },
        {
          ply: 22,
          text: 'If White takes the knight, the other one jumps to e4 and attacks queen and bishop together.',
        },
        {
          ply: 34,
          text: 'The queen on b6 is attacked, and Fischer moves a bishop. He offers her for the initiative.',
        },
        {
          ply: 46,
          text: 'One check after another, and each round trip of the knight picks something up. In the end Black has a rook, two bishops and a pawn for the queen [century].',
        },
        {
          ply: 82,
          text: 'Mate. The white queen has been a spectator on the far side.',
        },
      ],
      sources: ['winter', 'century'],
    },
    {
      title: 'A Grünfeld before Grünfeld',
      white: 'John Cochrane',
      black: 'Moheschunder Bannerjee',
      place: 'Calcutta',
      year: 1855,
      result: '1-0',
      moves:
        'd4 Nf6 c4 g6 Nc3 d5 e3 Bg7 Nf3 O-O cxd5 Nxd5 Be2 Nxc3 bxc3 c5 O-O cxd4 cxd4 Nc6 Bb2 Bg4 Rc1 Rc8 Ba3 Qa5 Qb3 Rfe8 Rc5 Qb6 Rb5 Qd8 Ng5 Bxe2 Nxf7 Na5',
      text: 'The inventor lost, but not because of his opening. For a dozen moves Black plays like a modern grandmaster: ...c5, ...Nc6, ...Bg4, all against d4. Wilhelm Steinitz annotated the game in The Field in 1874 [hyper].',
      moments: [
        { ply: 6, text: 'The move that would make Grünfeld’s name, 67 years early.' },
        {
          ply: 24,
          text: 'Every black minor piece has a good square, and d4 is under fire.',
        },
        {
          ply: 33,
          text: 'Cochrane leaves the bishop on e2 to its fate and goes for f7.',
        },
        {
          ply: 36,
          text: 'Black hits the queen, but White has mate in three: 19. Nh6+ Kh8 20. Qg8+ Rxg8 21. Nf7.',
        },
      ],
      sources: ['hyper', 'defence'],
    },
  ],
  notes: null,
  photos: [],
  sources: [
    {
      id: 'newyork',
      title: 'The Book of the New York International Chess Tournament 1924',
      author: 'Alexander Alekhine',
      publisher: 'First published 1925, Chessage edition',
      year: 1925,
      url: 'https://archive.org/details/chessage-new-york-1924',
    },
    {
      id: 'defence',
      title: 'Grünfeld Defence',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence',
    },
    {
      id: 'hyper',
      title: 'Hypermodern Chess',
      author: 'Edward Winter',
      publisher: 'Chess Notes',
      url: 'https://www.chesshistory.com/winter/extra/hypermodern.html',
    },
    {
      id: 'banerjee',
      title: 'Moheschunder Bannerjee',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Moheschunder_Bannerjee',
    },
    {
      id: 'bcma',
      title: 'British Chess Magazine, 1923, p. 284',
      publisher: 'London',
      year: 1923,
      url: 'https://archive.org/details/bcm43',
    },
    {
      id: 'bcmb',
      title: 'British Chess Magazine, January 1924, pp. 3–4',
      publisher: 'London',
      year: 1924,
      url: 'https://archive.org/details/bcm44',
    },
    {
      id: 'ernst',
      title: 'Ernst Grünfeld',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Ernst_Gr%C3%BCnfeld',
    },
    {
      id: 'byrne',
      title: 'Donald Byrne',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Donald_Byrne',
    },
    {
      id: 'century',
      title: 'The Game of the Century',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Game_of_the_Century_(chess)',
    },
    {
      id: 'winter',
      title: 'The Byrne v Fischer ‘Game of the Century’',
      author: 'Edward Winter',
      publisher: 'Chess Notes',
      year: 2025,
      url: 'https://www.chesshistory.com/winter/extra/byrnefischer.html',
    },
  ],
};
