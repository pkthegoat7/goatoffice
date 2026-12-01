'use strict';

// Gera electron/icon.ico (frames PNG de 16 a 256 px) a partir de um SVG. Uso:
//   node scripts/gerar-icone.js <icone.svg> [icone-pequeno.svg]
// O segundo SVG (opcional) é usado em 16 e 24 px, onde detalhes finos viram ruído:
// faça uma versão simplificada do desenho para esses tamanhos.
// Precisa do sharp (devDependency do template).

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const TAMANHOS = [16, 24, 32, 48, 64, 128, 256];
const RAIZ = path.join(__dirname, '..');

async function main() {
	const [svg, svgPequeno] = process.argv.slice(2);
	if (!svg) {
		console.error('uso: node scripts/gerar-icone.js <icone.svg> [icone-pequeno.svg]');
		process.exit(1);
	}
	const fonte = fs.readFileSync(svg);
	const fontePequena = svgPequeno ? fs.readFileSync(svgPequeno) : fonte;

	const pngs = [];
	for (const t of TAMANHOS) {
		const entrada = t <= 24 ? fontePequena : fonte;
		// density alta para o SVG ser rasterizado nítido antes de reduzir
		pngs.push(await sharp(entrada, { density: 384 }).resize(t, t).png().toBuffer());
	}

	// ICO com frames PNG: cabeçalho (6 bytes) + 16 bytes por frame + os PNGs
	const cabecalho = Buffer.alloc(6);
	cabecalho.writeUInt16LE(0, 0);
	cabecalho.writeUInt16LE(1, 2); // tipo 1 = ícone
	cabecalho.writeUInt16LE(pngs.length, 4);
	const entradas = [];
	let deslocamento = 6 + 16 * pngs.length;
	pngs.forEach((png, i) => {
		const t = TAMANHOS[i];
		const e = Buffer.alloc(16);
		e.writeUInt8(t >= 256 ? 0 : t, 0); // 0 significa 256
		e.writeUInt8(t >= 256 ? 0 : t, 1);
		e.writeUInt8(0, 2);
		e.writeUInt8(0, 3);
		e.writeUInt16LE(1, 4); // planos
		e.writeUInt16LE(32, 6); // bits por pixel
		e.writeUInt32LE(png.length, 8);
		e.writeUInt32LE(deslocamento, 12);
		deslocamento += png.length;
		entradas.push(e);
	});
	const ico = Buffer.concat([cabecalho, ...entradas, ...pngs]);

	const arqIco = path.join(RAIZ, 'electron', 'icon.ico');
	fs.writeFileSync(arqIco, ico);
	console.log(`ok: ${path.relative(RAIZ, arqIco)} (${TAMANHOS.join(', ')} px)`);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
