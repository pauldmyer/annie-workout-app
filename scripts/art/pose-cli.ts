// npm run art:pose -- <exercise-id>          → print each keyframe's bone angles and lengths
// npm run art:pose -- --build <spec.json>    → print keyframes built from angles (paste into the art file)
// The spec format is documented at the top of scripts/art/pose.ts.

import { readFileSync } from 'node:fs';
import { dist, keyPose, type Pt } from '../../shared/art-pose';
import { BONES } from '../../shared/art-style';
import { buildKeys, type Spec } from './pose';

const angle = (a: Pt, b: Pt) => Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 1800) / Math.PI) / 10;

async function explain(id: string) {
  const { ART } = await import('../../shared/art-registry'); // loaded only here, so --build works on a broken file
  const art = ART.get(id);
  if (!art) throw new Error(`No picture for "${id}" (shared/art/${id}.json)`);
  console.log(`${art.label} · ${art.view} view · facing ${art.facing}`);
  art.keys.forEach((k, i) => {
    const s = keyPose(art, i);
    const row = (name: string, a: Pt, b: Pt, want: number) => `  ${name.padEnd(10)} ${String(angle(a, b)).padStart(7)}°  ${dist(a, b).toFixed(2).padStart(6)} (style ${want})`;
    console.log(`\n${i + 1}. ${k.label}`);
    console.log([
      row('torso', s.hip, s.sh, BONES.torso), row('neck', s.sh, s.hd, BONES.neck),
      row('upperArm', s.arm.root, s.arm.mid, BONES.upperArm), row('forearm', s.arm.mid, s.arm.end, BONES.forearm),
      row('upperArm2', s.arm2.root, s.arm2.mid, BONES.upperArm), row('forearm2', s.arm2.mid, s.arm2.end, BONES.forearm),
      row('thigh', s.leg.root, s.leg.mid, BONES.thigh), row('shin', s.leg.mid, s.leg.end, BONES.shin),
      row('thigh2', s.leg2.root, s.leg2.mid, BONES.thigh), row('shin2', s.leg2.mid, s.leg2.end, BONES.shin),
    ].join('\n'));
  });
}

const args = process.argv.slice(2).filter((a) => a !== '--');
const i = args.indexOf('--build');
if (i >= 0) console.log(JSON.stringify(buildKeys(JSON.parse(readFileSync(args[i + 1]!, 'utf8')) as Spec), null, 2));
else if (args[0]) void explain(args[0]);
else console.log('Usage: npm run art:pose -- <exercise-id> | --build <spec.json>');
