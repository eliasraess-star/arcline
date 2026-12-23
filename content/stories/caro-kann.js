export default {
  slug: 'caro-kann',
  name: 'Caro-Kann Defence',
  also: [],
  eco: 'B10–B19',
  side: 'black',
  moves: 'e4 c6',
  names: ['Caro-Kann Defense'],
  year: 1886,
  tagline: 'A small step that opens a door for the bishop.',
  lead: 'One pawn moves one square. It is the least dramatic answer to 1. e4, and for years it was filed under irregular openings [winter]. Then players noticed how little goes wrong in it. The Caro-Kann became the quiet choice of champions, from Capablanca to Karpov [caro].',
  sections: [
    {
      id: 'origin',
      title: 'Thirtieth of October 1886',
      body: [
        'The move 1... c6 is older than its name. A player called Withers won with it in Bristol in 1844, and nobody made a fuss [winter]. The plan behind it is best read in a small Berlin weekly, Die Brüderschaft. On 30 October 1886 it printed an analysis by one of its contributors, Horatio Caro, who was counted among the strongest players in the city [bruderschaft].',
        'The French Defence, the paper wrote, was thought to be the safest reply to 1. e4, but White could push on to e5 and press. Caro’s idea was to move the queen’s pawn at once, bring the bishop on c8 into play, and only then make the position firm with ... e6 [bruderschaft]. As a summary of the opening, that still holds.',
      ],
    },
    {
      id: 'name',
      title: 'Who was Kann?',
      body: [
        'The paper headed one of its games “Caro’s Eröffnung”, Caro’s opening. It did not mention anybody called Kann. Yet Marcus Kann of Vienna had played 1... c6 in 1884 and 1885, and Steinitz wrote in 1891 that Kann had first brought it into practice and Caro had analysed it afterwards [winter].',
        'The double name appears in an article by Curt von Bardeleben in July 1890. It took time to settle: in 1905 a French magazine still called the opening simply “Défense Kann”. Even the Oxford Companion says that the two men’s analysis appeared in Die Brüderschaft side by side. The magazine itself shows Caro alone [winter].',
      ],
    },
    {
      id: 'idea',
      title: 'First the bishop, then the wall',
      body: [
        'Black wants a pawn on d5 that can be supported by another pawn. The French Defence does this with ... e6 and locks in the bishop on c8. The Caro-Kann does it with ... c6 and leaves the bishop’s diagonal open. That is the whole secret.',
        'It has a price. Black often strikes at the centre with ... c5 later on, and the pawn then needs two moves for a journey it could have made in one [carokann]. In return Black gets few weaknesses and a position that is hard to break. White must build something slowly, and Black waits for the moment when it is overbuilt.',
      ],
    },
  ],
  people: [
    {
      name: 'Horatio Caro',
      years: '1862 – 1920',
      text: 'Born in Newcastle, he came to Berlin at the age of two and once beat Emanuel Lasker in fourteen moves [caro]. An acquaintance remembered a brooding mind that liked to ponder possibilities. He died in a London workhouse [winter].',
      photo: 'horatio-caro',
    },
    {
      name: 'Marcus Kann',
      years: '1820 – 1886',
      text: 'A strong amateur from Vienna, who died nearly nine months before Caro’s article came out. The Deutsche Schachzeitung gave his death two and a half lines and did not mention the opening [winter].',
    },
    {
      name: 'Mikhail Botvinnik',
      years: '1911 – 1995',
      text: 'World champion three times [botvinnik]. He took the Caro-Kann into his return match with Tal in 1961, won back the title, and called the defence “a very efficient weapon” in match play [winter].',
    },
  ],
  variations: [
    {
      name: 'Classical Variation',
      moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7',
      text: 'The bishop comes out and is chased, but finds shelter on h7. Much of the opening’s solid reputation was made here [carokann].',
    },
    {
      name: 'Karpov Variation',
      moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7',
      text: 'Black prepares to exchange a pair of knights. It needs care: in 1997 Kasparov lost here to the computer Deep Blue in nineteen moves, and with that game the match [deepblue].',
    },
    {
      name: 'Advance Variation',
      moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5',
      text: 'White takes space and Black’s bishop slips out in time. For many years it was thought inferior, not least because of the second game below; in this century it has become the most popular line [carokann].',
    },
    {
      name: 'Panov Attack',
      moves: 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6',
      text: 'White opens the game and accepts a lonely pawn on d4 in exchange for quick development and attacking chances [carokann].',
    },
  ],
  games: [
    {
      title: 'An Irregular Opening',
      white: 'Jacques Mieses',
      black: 'Marcus Kann',
      place: 'Hamburg',
      year: 1885,
      result: '0-1',
      moves:
        'e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 f4 c5 c3 Nc6 Nf3 Qb6 O-O Nh6 b3 cxd4 cxd4 Nf5 Bb2 Rc8 a3 Ncxd4 Nxd4 Bc5 Rd1 Nxd4 Bxd4 Bxd4+ Qxd4 Rc1 Kf2 Rxd1 Qxb6 axb6 Ke2 Rc1 Kd2 Rg1 g3 Kd7 a4 Rc8 b4 Rcc1',
      text: 'An amateur in his sixties meets a future master in a side event of the Hamburg congress. The tournament book had no name for the opening. It praised the elegance and vigour with which Black used his advantage [winter].',
      moments: [
        {
          ply: 6,
          text: 'The point of the whole defence: the bishop is outside before ... e6 is played.',
        },
        {
          ply: 10,
          text: 'The bishop has been exchanged, the wall is built, and Black’s problem piece is gone.',
        },
        {
          ply: 26,
          text: 'The knight takes on d4. If White recaptures, ... Bc5 pins the new knight against the king.',
        },
        {
          ply: 34,
          text: 'A lovely blow. The rook goes to c1, and White must lose material.',
        },
        {
          ply: 48,
          text: 'White resigned. His rook on a1 and his knight on b1 have never moved.',
        },
      ],
      sources: ['winter', 'carokann'],
    },
    {
      title: 'Forty-Two Years Later',
      white: 'Aron Nimzowitsch',
      black: 'José Raúl Capablanca',
      place: 'New York',
      year: 1927,
      result: '0-1',
      moves:
        'e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nc3 Qb6 Nge2 c5 dxc5 Bxc5 O-O Ne7 Na4 Qc6 Nxc5 Qxc5 Be3 Qc7 f4 Nf5 c3 Nc6 Rad1 g6 g4 Nxe3 Qxe3 h5 g5 O-O Nd4 Qb6 Rf2 Rfc8 a3 Rc7 Rd3 Na5 Re2 Re8 Kg2 Nc6 Red2 Rec8 Re2 Ne7 Red2 Rc4 Qh3 Kg7 Rf2 a5 Re2 Nf5 Nxf5+ gxf5 Qf3 Kg6 Red2 Re4 Rd4 Rc4 Qf2 Qb5 Kg3 Rcxd4 cxd4 Qc4 Kg2 b5 Kg1 b4 axb4 axb4 Kg2 Qc1 Kg3 Qh1 Rd3 Re1 Rf3 Rd1 b3 Rc1 Re3 Rf1',
      text: 'The world champion follows Kann for five moves. What comes next is slow and merciless. The British Chess Magazine wrote that Black played the ending “with the most beautiful precision” and gave White a lesson on “the inevitability of gradualness” [bcm].',
      moments: [
        { ply: 10, text: 'The same position that Kann reached in Hamburg.' },
        {
          ply: 30,
          text: 'A small precaution. It takes the sting out of White’s attack before it has begun [bcm].',
        },
        {
          ply: 40,
          text: 'Black’s rooks begin to gather on the c-file, the road into White’s position.',
        },
        {
          ply: 62,
          text: 'The last minor pieces are gone. White dare not exchange everything, because the pawn ending would be lost [bcm].',
        },
        {
          ply: 92,
          text: 'The rook attacks the queen, and she has no good square. White resigned.',
        },
      ],
      sources: ['bcm', 'lichess'],
    },
  ],
  notes: [
    'I like the Caro-Kann because of its solid structure. The pawns are stable, and the bishop on c8 gets out.',
  ],
  photos: [
    {
      id: 'horatio-caro',
      file: 'caro-kann/horatio-caro.jpg',
      width: 387,
      height: 534,
      alt: 'Studio portrait of a man with a turned-up moustache, in a tweed jacket and a wide dark tie.',
      caption: 'Horatio Caro in an undated portrait.',
      credit: 'Unknown photographer',
      licence: 'Public domain',
      licenceUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
      source: 'https://commons.wikimedia.org/wiki/File:Horatio_Caro.jpg',
    },
  ],
  sources: [
    {
      id: 'winter',
      title: 'The Caro-Kann Defence',
      author: 'Edward Winter',
      publisher: 'Chess Notes',
      year: 2026,
      url: 'https://www.chesshistory.com/winter/extra/carokann.html',
    },
    {
      id: 'bruderschaft',
      title: 'Zur Theorie der Eröffnungen',
      publisher: 'Die Brüderschaft, Berlin, no. 44, 30 October',
      year: 1886,
      url: 'https://archive.org/details/jbc.bj.uj.edu.pl.NDIGCZAS017812_1886_044',
    },
    {
      id: 'bcm',
      title: 'Games from the New York Tournament',
      publisher: 'The British Chess Magazine, vol. 47, pp. 232–233',
      year: 1927,
      url: 'https://archive.org/details/the-british-chess-magazine-volume-47-1927',
    },
    {
      id: 'carokann',
      title: 'Caro–Kann Defence',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence',
    },
    {
      id: 'caro',
      title: 'Horatio Caro',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Horatio_Caro',
    },
    {
      id: 'botvinnik',
      title: 'Mikhail Botvinnik',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Mikhail_Botvinnik',
    },
    {
      id: 'deepblue',
      title: 'Deep Blue versus Kasparov, 1997, Game 6',
      author: 'Wikipedia contributors',
      publisher: 'Wikipedia',
      year: 2026,
      url: 'https://en.wikipedia.org/wiki/Deep_Blue_versus_Kasparov,_1997,_Game_6',
    },
    {
      id: 'lichess',
      title: 'Nimzowitsch–Capablanca, New York 1927',
      publisher: 'Lichess study',
      url: 'https://lichess.org/study/McJpSbY8',
    },
  ],
};
