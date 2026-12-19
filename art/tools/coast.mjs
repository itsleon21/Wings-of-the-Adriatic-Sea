// node --experimental-strip-types art/tools/coast.mjs after editing terrain.
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {bakeShore,charts} from '../../src/world/CoastalAtlas.ts';
import {bakeCoastLight} from '../../src/rendering/CoastLight.ts';
import {pineDawnHorizon} from '../../src/world/PineDawn.ts';
import {allLandforms} from '../../src/world/WorldConfig.ts';
const pine=allLandforms.find(d=>d.id==='pine');
const raw=Buffer.concat([bakeShore(),bakeCoastLight().image.data,pineDawnHorizon(pine).texture.image.data]);
charts(raw);
writeFileSync(new URL('../../public/textures/coast-v1.bin',import.meta.url),gzipSync(raw,{level:9}));
