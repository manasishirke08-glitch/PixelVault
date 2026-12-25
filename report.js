// Security audit report: builds a one-page A4 PDF (ASCII text only)
const PVReport = (() => {
  const n = v => v.toLocaleString('en-US') + ' bytes';
  function sections({op, image, status, iter}) {
    const img = op || image, cap = img ? Math.floor(img.w*img.h*3/8) : null;
    const none = 'Not available: hide or extract first';
    return [
      ['Message and capacity', [
        ['Original message size', op ? n(op.message) : none],
        ['Encrypted payload size', op ? n(op.payload) : none],
        ['Maximum image payload capacity', img ? n(cap) : 'Not available: no image'],
        ['Remaining capacity', op ? n(cap - op.payload) : none],
        ['Capacity used', op ? (op.payload/cap*100).toFixed(3) + ' %' : none]]],
      ['Image', img ? [['Source', img.source], ['File name', img.name], ['Dimensions', `${img.w} x ${img.h} pixels`]] : [['Status', 'No image used in this session']]],
      ['Operation', [['Latest status', status]]],
      ['Security architecture', [['Encryption', 'AES-256-GCM, 128-bit tag'], ['Key derivation', `PBKDF2-SHA256, ${iter.toLocaleString('en-US')} iterations`],
        ['Salt and nonce', 'Random 16-byte salt, 96-bit nonce'], ['Steganography', 'LSB of RGB channels, PNG output'], ['Processing', 'In the browser only']]]
    ];
  }
  const limits = ['Statistical analysis can detect LSB steganography.', 'Resizing, editing or JPG re-compression destroys the hidden data.', 'Weak passwords can be guessed offline.', 'A compromised device or browser can expose secrets.'];
  function build(data) {
    const esc = s => String(s).replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
    const text = (x,y,s,size=10,font=1,color='0.1 0.12 0.2') => `BT /F${font} ${size} Tf ${color} rg ${x} ${y} Td (${esc(s)}) Tj ET\n`;
    const box = (x,y,w,h,color) => `${color} rg ${x} ${y} ${w} ${h} re f\n`;
    let body = box(0,752,595,90,'0.04 0.06 0.19') + box(0,748,595,4,'0.13 0.83 0.93')
      + text(50,798,'PixelVault',24,2,'1 1 1') + text(50,776,'Security Audit Report',13,1,'0.13 0.83 0.93') + text(400,776,data.date,9,1,'1 1 1');
    let y = 720;
    const heading = t => { body += text(50,y,t,13,2,'0.3 0.11 0.58') + box(50,y-7,495,1,'0.49 0.23 0.93'); y -= 25; };
    for (const [title, rows] of sections(data)) {
      heading(title);
      rows.forEach(([k,v],i) => {
        const s = String(v), short = s.length > 52 ? s.slice(0,49) + '...' : s;
        if (i % 2 === 0) body += box(50,y-5,495,17,'0.95 0.96 0.99');
        body += text(56,y,k,10,2) + text(260,y,short); y -= 17;
      });
      y -= 14;
    }
    heading('Security limitations');
    for (const l of limits) { body += text(56,y,'- ' + l); y -= 16; }
    body += text(50,40,'This report contains no passwords, keys or message text.',8,1,'0.4 0.4 0.5');
    const font = f => `<</Type/Font/Subtype/Type1/BaseFont/${f}>>`;
    const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
      '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 4 0 R/F2 5 0 R>>>>/Contents 6 0 R>>',
      font('Helvetica'), font('Helvetica-Bold'), `<</Length ${body.length}>>\nstream\n${body}endstream`];
    let pdf = '%PDF-1.4\n';
    const off = objs.map((o,i) => { const p = pdf.length; pdf += `${i+1} 0 obj\n${o}\nendobj\n`; return p; });
    const x = pdf.length;
    return pdf + `xref\n0 7\n0000000000 65535 f \n${off.map(o => String(o).padStart(10,'0') + ' 00000 n \n').join('')}trailer\n<</Size 7/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  }
  return {build, sections};
})();
