export default {
  slug: 'ruy-lopez',
  name: 'Ruy Lopez',
  also: ['Spanish Opening', 'Spanish Game'],
  eco: 'C60–C99',
  side: 'white',
  moves: 'e4 e5 Nf3 Nc6 Bb5',
  names: ['Ruy Lopez'],
  year: 'c. 1500',
  tagline: 'One bishop, one question, five centuries of answers.',
  lead: 'The bishop goes to b5 and nothing happens. It takes no pawn, gives no check and leans on a knight that is well protected. Yet this quiet third move has been studied since the birth of modern chess, and some of its lines are now mapped beyond move thirty [ruylopez].',
  sections: [
    {
      id: 'origin',
      title: 'Before the priest',
      body: [
        'The oldest known trace is not Spanish. A Latin manuscript in Göttingen sets out twelve openings for an unnamed prince, and the sixth of them is this one, with Black’s bishop coming to c5 [murray]. Nobody knows who wrote it or exactly when; around 1500 is a fair guess [gottingen].',
        'In 1561 Ruy López, a priest from Zafra in Estremadura, published his own book on chess at Alcalá. In it he attacked the Portuguese author Damiano, who had praised 2... Nc6 as the best reply. López tried to prove that 3. Bb5 then gives White the better game, and that Black should play 2... d6 instead [murray].',
        'His opening had to wait. It became popular only in the middle of the nineteenth century, after the theorist Carl Jaenisch had examined it at length in the Paris magazine Le Palamède in December 1847 [ruylopez].',
      ],
    },
    {
      id: 'name',
      title: 'One man, one country',
      body: [
        'López himself had no name for it. The historian H. J. R. Murray credits the great German Handbuch of 1843 with calling it the Ruy Lopez. German players later preferred “the Spanish Game” [murray]. Both names are still in use, and so is a third, less friendly one: the Spanish Torture, a phrase that Tartakower used in 1924 [ruylopez].',
      ],
    },
    {
      id: 'idea',
      title: 'Pressure without a threat',
      body: [
        'The knight on c6 guards the pawn on e5. The bishop attacks the guard. A beginner expects White to take the knight and then the pawn, but that does not work yet: after 3... a6 4. Bxc6 dxc6 5. Nxe5 Qd4 Black hits knight and pawn at once and wins the pawn back [ruylopez].',
        'So the threat is a slow one. White castles, puts a rook on e1 and prepares c3 and d4 to build a broad centre. Once the pawn on e4 is safe, the pressure on e5 becomes real. Black has to decide early: hold the centre patiently, or hit back before White is ready.',
      ],
    },
  ],
  people: [
    {
      name: 'Ruy López de Segura',
      years: 'c. 1530 – c. 1580',
      text: 'Church business took him to Rome in 1559, and the players there found that they still had much to learn. For nearly twenty years he was the first player of Spain. King Philip II gave him a golden chain with a rook hanging from it [murray]. The dates of his life are only estimates [lopez].',
    },
    {
      name: 'Carl Jaenisch',
      years: '1813 – 1872',
      text: 'Born in Vyborg, he taught mechanics in St Petersburg and looked for the mathematics in chess. A sharp gambit against the Ruy Lopez, 3... f5, carries his name [jaenisch].',
    },
    {
      name: 'Frank Marshall',
      years: '1877 – 1944',
      text: 'Champion of the United States from 1909 to 1936 [marshall]. The pawn sacrifice he offered in 1918 lost its most famous game and became popular all the same [attack].',
      photo: 'marshall-norwich',
    },
  ],
  variations: [
    {
      name: 'Closed Defence',
      moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
      text: 'The classical main line. Both kings are safe, no pawn has been exchanged, and the real fight is still to come [ruylopez].',
    },
    {
      name: 'Open Defence',
      moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6',
      text: 'Black takes the pawn, gives it back and uses the time to claim a place in the centre [ruylopez].',
    },
    {
      name: 'Berlin Defence',
      moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
      text: 'The queens go and Black’s king cannot castle, but his position is hard to break. In 2000 Kramnik used it four times against Kasparov in their title match and drew every game [ruylopez].',
    },
    {
      name: 'Exchange Variation',
      moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6',
      text: 'White gives up the bishop to double Black’s pawns. Black keeps two bishops in return. Lasker and Fischer both won with it [ruylopez].',
    },
    {
      name: 'Marshall Attack',
      moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5',
      text: 'A pawn for a direct attack on the king. Many White players now sidestep it on move eight [ruylopez].',
    },
  ],
  games: [
    {
      title: 'The Prepared Surprise',
      white: 'José Raúl Capablanca',
      black: 'Frank Marshall',
      place: 'Manhattan Chess Club, New York',
      year: 1918,
      result: '1-0',
      moves:
        'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5 Nxe5 Rxe5 Nf6 Re1 Bd6 h3 Ng4 Qf3 Qh4 d4 Nxf2 Re2 Bg4 hxg4 Bh2+ Kf1 Bg3 Rxf2 Qh1+ Ke2 Bxf2 Bd2 Bh4 Qh3 Rae8+ Kd3 Qf1+ Kc2 Bf2 Qf3 Qg1 Bd5 c5 dxc5 Bxc5 b4 Bd6 a4 a5 axb5 axb4 Ra6 bxc3 Nxc3 Bb4 b6 Bxc3 Bxc3 h6 b7 Re3 Bxf7+',
      text: 'Legend says that Marshall hid his gambit for almost ten years to spring it on Capablanca. The historian Edward Winter calls this a myth: Marshall had simply avoided the opening against him, and had tried a similar idea in New York that February [winter]. Capablanca himself wrote of two years [career].',
      moments: [
        {
          ply: 16,
          text: 'The pawn offer. Capablanca now knew that he “had fallen into a prepared variation” [career].',
        },
        {
          ply: 19,
          text: 'He takes it, against an attack his opponent has studied at home: “The lust of battle, however, had been aroused within me” [career].',
        },
        {
          ply: 26,
          text: 'The knight jumps in and cannot be taken: ... Qh4 would follow with a winning attack [career].',
        },
        {
          ply: 30,
          text: 'The boldest move, and probably a mistake. In the tournament book Capablanca suggested 15... h5 instead [winter].',
        },
        {
          ply: 47,
          text: 'The white king has walked to c2 and is safe. The attack has run dry.',
        },
        {
          ply: 71,
          text: 'White’s pieces have come home and gone out again. Mate is now forced [career].',
        },
      ],
      sources: ['career', 'winter'],
    },
    {
      title: 'The Knight on e6',
      white: 'Emanuel Lasker',
      black: 'José Raúl Capablanca',
      place: 'St Petersburg',
      year: 1914,
      result: '1-0',
      moves:
        'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 d4 exd4 Qxd4 Qxd4 Nxd4 Bd6 Nc3 Ne7 O-O O-O f4 Re8 Nb3 f6 f5 b6 Bf4 Bb7 Bxd6 cxd6 Nd4 Rad8 Ne6 Rd7 Rad1 Nc8 Rf2 b5 Rfd2 Rde7 b4 Kf7 a3 Ba8 Kf2 Ra7 g4 h6 Rd3 a5 h4 axb4 axb4 Rae7 Kf3 Rg8 Kf4 g6 Rg3 g5+ Kf3 Nb6 hxg5 hxg5 Rh3 Rd7 Kg3 Ke8 Rdh1 Bb7 e5 dxe5 Ne4 Nd5 N6c5 Bc8 Nxd7 Bxd7 Rh7 Rf8 Ra1 Kd8 Ra8+ Bc8 Nc5',
      text: 'Round eighteen of twenty-one, and Lasker, the world champion, was behind the young Capablanca. He needed a win and chose one of the quietest lines there is. The defeat cost Capablanca first prize [stpetersburg].',
      moments: [
        { ply: 7, text: 'Bishop for knight. The queens will be gone three moves later.' },
        {
          ply: 23,
          text: 'A strange advance: it leaves the e-pawn behind. Lasker argued that it also shuts in Black’s bishop [stpetersburg].',
        },
        {
          ply: 31,
          text: 'The knight lands on e6. With such a knight “you may go to sleep”, Anderssen used to say; the game plays itself [stpetersburg].',
        },
        {
          ply: 69,
          text: 'White gives a pawn to clear the square e4 for his second knight.',
        },
        {
          ply: 83,
          text: 'Black resigned. He has no defence to all the threats at once.',
        },
      ],
      sources: ['stpetersburg', 'lichess'],
    },
  ],
  notes: [
    'I like the Ruy Lopez because of its tradition. It is one of the oldest openings, and almost all world champions have played it.',
  ],
  photos: [
    {
      id: 'marshall-norwich',
      file: 'ruy-lopez/marshall-norwich-1912.jpg',
      width: 1280,
      height: 878,
      alt: 'A man in a dark suit and bow tie stands between two long rows of chess boards. Players and onlookers sit on both sides.',
      caption:
        'Frank Marshall among his opponents at the Norfolk and Norwich Chess Club, 11 October 1912.',
      credit: 'Unknown photographer, Cleveland Public Library',
      licence: 'Public domain (United States)',
      licenceUrl: 'https://rightsstatements.org/page/NoC-US/1.0/',
      source:
        'https://commons.wikimedia.org/wiki/File:Marshall,_Frank_1912_-_DPLA_-_4d7ed5131a2b96cacf9ee1a135608c77.jpg',
    },
    {
      id: 'lasker-eugene',
      file: 'ruy-lopez/lasker-frank-eugene.jpg',
      width: 695,
      height: 1000,
      alt: 'Profile of a man with dark hair and a thick moustache in front of a chequered wall. Below him his name and drawn chess pieces.',
      caption: 'Emanuel Lasker, photographed by Frank Eugene, 1909 or earlier.',
      credit: 'Frank Eugene, in Deutsche Kunst und Dekoration 25, 1909–1910',
      licence: 'Public domain',
      licenceUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
      source:
        'https://commons.wikimedia.org/wiki/File:Frank_Eugene_Smith_-_Bildnis_Schachweltmeister_Dr._Emanuel_Lasker.jpg',
    },
  ],
  sources: [
    {
      id: 'murray',
      title: 'A History of Chess',
      author: 'H. J. R. Murray',
      publisher: 'Clarendon Press',
      year: 1913,
      url: 'https://archive.org/details/AHistoryOfChessHJRMurray',
    },
    {
      id: 'career',
      title: 'My Chess Career',
      author: 'J. R. Capablanca',
      publisher: 'Macmillan, reprinted by Dover 1966',
      year: 1920,
      url: 'https://archive.org/details/15748865AJoseRaulMyChessCareer',
    },
    {
      id: 'winter',
      title: 'The Marshall Gambit',
      author: 'Edward Winter',
      publisher: 'Chess Notes',
      year: 2026,
      url: 'https://www.chesshistory.com/winter/extra/marshallgambit.html',
    },
    {
      id: 'stpetersburg',
      title: 'The Grand International Masters’ Chess Tournament at St. Petersburg, 1914',
      publisher: 'David McKay, Philadelphia',
      year: 1914,
      url: 'https://archive.org/details/grandinternation00unse',
    },
    {
      id: 'lichess',
      title: 'Lasker–Capablanca, St Petersburg 1914',
      publisher: 'Lichess study',
      url: 'https://lichess.org/study/V1Wye31i',
    },
    {
      id: 'ruylopez',
      title: 'Ruy Lopez',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Ruy_Lopez',
    },
    {
      id: 'lopez',
      title: 'Ruy López de Segura',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Ruy_L%C3%B3pez_de_Segura',
    },
    {
      id: 'gottingen',
      title: 'Göttingen manuscript',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/G%C3%B6ttingen_manuscript',
    },
    {
      id: 'jaenisch',
      title: 'Carl Jaenisch',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Carl_Jaenisch',
    },
    {
      id: 'marshall',
      title: 'Frank Marshall (chess player)',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Frank_Marshall_(chess_player)',
    },
    {
      id: 'attack',
      title: 'Marshall Attack',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Marshall_Attack',
    },
  ],
};
