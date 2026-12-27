import { genesisPlugin } from './genesis9.mjs';
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const temp = mkdtempSync(join(tmpdir(), 'switch-'));
try {
  // Tweego incorpora tudo no HTML, inclusive os GLBs e o motor do jogo.
  await build({
    plugins:[genesisPlugin(process.env.SWITCH_G9 || 'assets/genesis9')],
    entryPoints: ['src/story.js', 'src/style.css'], outdir: temp, bundle: true,
    loader: {'.html':'text','.webp':'dataurl','.webm':'dataurl','.png':'dataurl','.glb':'binary','.woff2':'dataurl'},
    minify: true, target: 'es2022', legalComments: 'inline'
  });
  execFileSync(process.env.TWEEGO || 'tweego', ['--head=src/head.html','-f','sugarcube-2','-o','Switch.html',
    'Switch.twee', 'Prologo.twee', join(temp,'style.css'), join(temp,'story.js')], {stdio:'inherit'});
} finally {
  rmSync(temp, {recursive:true,force:true});
}
