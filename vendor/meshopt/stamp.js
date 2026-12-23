// Fingerabdruck des Teils von src/pieces.js, aus dem die Netze entstehen
module.exports=src=>{const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);if(i<0||j<0)throw new Error('pieces.js: '+a);return src.slice(i,j)};
  return require('crypto').createHash('sha256').update(cut('function buildPieceGeometries','const WOOD=')+cut('function smoothSeam','function buildGeometries')).digest('hex').slice(0,12)};
