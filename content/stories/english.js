export default {
  slug: 'english',
  name: 'English Opening',
  also: ['1. c4'],
  eco: 'A10–A39',
  side: 'white',
  moves: 'c4',
  names: ['English Opening'],
  year: 'c. 1500',
  tagline: 'One quiet step to the side, and Black has to guess what comes next.',
  lead: 'White does not touch the two central pawns. The pawn on c4 looks at d5 from the side and says very little about the rest. Blackburne gave the best excuse for it in 1904: “I play this move not that I like it, but because my opponent likes it less” [winter].',
  sections: [
    {
      id: 'origin',
      title: 'From Göttingen to Paris',
      body: [
        'The move is as old as modern chess itself. The Göttingen manuscript, written around 1500, sets out twelve openings as rules, and the twelfth begins with 1. c4. The historian H. J. R. Murray thought the move was a habit from the older, slower game of the Middle Ages [murray].',
        'Its great moment came late in 1843, when Howard Staunton travelled to Paris for his match with Pierre Saint-Amant. He had prepared new lines, above all with 1. c4, and he won 13–8 [staunton]. He played it again in London in 1851, at the first international tournament. His contemporaries were not tempted, and the opening only caught on in the twentieth century [english]. In Seville in 1987 Kasparov had to win the last game to keep his title. He opened with the English, and won [seville].',
      ],
    },
    {
      id: 'name',
      title: 'A name he may never have heard',
      body: [
        'Everyone agrees that the opening is called English because of Staunton. When that began is less clear. In April 1874 Potter and Steinitz wrote in The Field of “what is called the ‘English Opening’”, without saying why. Staunton died two months later [staunton]. The historian Edward Winter has looked for a text from his lifetime that links the name to him, and has found none so far [winter].',
        'The earliest link he gives dates from June 1879, when the American G. Reichhelm noted that the opening was “now justly called” English, because the great English champion had introduced it [winter]. In Staunton’s own book of the 1851 tournament, a game with 1. c4 is headed “Irregular Opening” [book].',
      ],
    },
    {
      id: 'idea',
      title: 'Aim at d5, promise nothing',
      body: [
        'Richard Réti explained the logic. Black’s strongest point in the centre ought to be d5, because the queen already protects it. “Therefore, the ideal initial move is 1 c4, immediately taking aim at d5” [winter].',
        'White usually adds a knight on c3 and a bishop on g2, and all three pieces look at the same square. The centre pawns can wait. Should White play d4 after all, the game may turn into a Queen’s Gambit or a King’s Indian, often in a version that Black wanted to avoid [english]. If you like plans more than forced lines, you will feel at home here.',
      ],
    },
  ],
  people: [
    {
      name: 'Howard Staunton',
      years: '1810 – 1874',
      text: 'From 1843 to 1851 he was widely regarded as the strongest player in the world. He organised the first international tournament and lent his name to the chessmen we still use. Later he gave up serious chess to edit Shakespeare [staunton].',
    },
    {
      name: 'Savielly Tartakower',
      years: '1887 – 1956',
      text: 'He called 1. c4 “the strongest initial move in the world”. In 1934 he learnt that a German master had scorned it as an opening of “Eastern Jews”. His printed answer had six numbered points, and the first was that an Englishman had introduced it [winter]. In the war he joined the French Resistance [tartakower].',
    },
    {
      name: 'Carl Carls',
      years: '1880 – 1958',
      text: 'The master from Bremen [carls] played 1. c4 for some thirty years. Many books say that he only ever began differently once, when a joker had glued the pawn to the board. That is a legend: other first moves by him are on record [winter].',
    },
  ],
  variations: [
    {
      name: 'Symmetrical Variation',
      moves: 'c4 c5',
      text: 'Black copies the move. Quiet at first, until one side breaks the symmetry with a push in the centre [english].',
    },
    {
      name: 'Reversed Sicilian',
      moves: 'c4 e5',
      text: 'White plays a Sicilian Defence with an extra move. It sounds like a present, but the best lines are often quite different ones [english].',
    },
    {
      name: 'Mikėnas–Carls Variation',
      moves: 'c4 Nf6 Nc3 e6 e4',
      text: 'The direct way: White takes the centre at once and asks Black to react [english].',
    },
    {
      name: 'Botvinnik System',
      moves: 'c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 e4 d6 Nge2 Nge7 d3',
      text: 'Pawns on c4, d3 and e4 hold the square d5 in a firm grip. The set-up works against many defences [english].',
    },
  ],
  games: [
    {
      title: 'An opening without a name',
      white: 'Howard Staunton',
      black: 'Bernhard Horwitz',
      place: 'London tournament',
      year: 1851,
      result: '1-0',
      moves:
        'c4 e6 Nc3 f5 g3 Nf6 Bg2 c6 d3 Na6 a3 Be7 e3 O-O Nge2 Nc7 O-O d5 b3 Qe8 Bb2 Qf7 Rc1 Bd7 e4 fxe4 dxe4 Rad8 e5 Nfe8 f4 dxc4 bxc4 Bc5+ Kh1 Be3 Rb1 g6 Qb3 Bc8 Ne4 Bb6 Rbd1 Na6 Qc3 Rxd1 Rxd1 Nc5 Nd6 Qc7 Qc2 Ng7 g4 Qe7 Bd4 Qc7 a4 Na6 c5 Ba5 Qb3 b6 Ne4 bxc5 Nf6+ Kh8 Qh3 Ne8 Ba1 Nxf6 exf6 Kg8 Be5 Qb7 Be4 Qf7 Ng1 Bd8 g5 Bb7 Nf3 Re8 Bd6 Bxf6 gxf6 Qxf6 Ng5 Qg7 Be5 Qe7 Bxg6',
      text: 'The seventh and last game between the two in the first international tournament. Staunton was unwell, and he had a low opinion of most openings he saw there: he regretted their “monotony” [book]. His own set-up could have been played a hundred years later.',
      moments: [
        {
          ply: 10,
          text: 'Both bishops will go to the long diagonals. White has not hurried a single pawn past the fourth rank.',
        },
        {
          ply: 29,
          text: 'The pawn on e5 cramps Black and marks out the square d6, where a white knight will soon settle.',
        },
        {
          ply: 67,
          text: 'White is winning now. Staunton wrote of himself that “if the contest had lasted six or seven hours longer, he would, in all probability, have lost it” [book].',
        },
        {
          ply: 77,
          text: 'A step back before the final attack. Staunton called the knight “an indispensable auxiliary” for the attack [book].',
        },
        { ply: 91, text: 'If Black takes the bishop, the queen mates on h8. Horwitz resigned.' },
      ],
      sources: ['book', 'lichess'],
    },
  ],
  notes: null,
  photos: [],
  sources: [
    {
      id: 'winter',
      title: 'The English Opening',
      author: 'Edward Winter',
      publisher: 'Chess Notes',
      year: 2026,
      url: 'https://www.chesshistory.com/winter/extra/english.html',
    },
    {
      id: 'murray',
      title: 'A History of Chess',
      author: 'H. J. R. Murray',
      publisher: 'Clarendon Press',
      year: 1913,
      url: 'https://archive.org/details/AHistoryOfChessHJRMurray',
    },
    {
      id: 'staunton',
      title: 'Howard Staunton',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Howard_Staunton',
    },
    {
      id: 'english',
      title: 'English Opening',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/English_Opening',
    },
    {
      id: 'seville',
      title: 'World Chess Championship 1987',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/World_Chess_Championship_1987',
    },
    {
      id: 'book',
      title: 'The Chess Tournament, pp. 86–88',
      author: 'Howard Staunton',
      publisher: 'Henry G. Bohn, London',
      year: 1852,
      url: 'https://archive.org/details/chesstournament01staugoog',
    },
    {
      id: 'tartakower',
      title: 'Savielly Tartakower',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Savielly_Tartakower',
    },
    {
      id: 'carls',
      title: 'Carl Carls',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Carl_Carls',
    },
    {
      id: 'lichess',
      title: 'Staunton–Horwitz, London 1851',
      publisher: 'Lichess study',
      url: 'https://lichess.org/study/R2BTFvDi',
    },
  ],
};
