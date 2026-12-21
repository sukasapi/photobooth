import { cp, rm } from 'node:fs/promises';

// web-gphoto2 memuat worker dan wasm dengan alamat relatif, jadi berkasnya disajikan apa adanya, tidak dibundel.
await rm('public/gphoto2', { recursive: true, force: true });
await cp('node_modules/web-gphoto2/build', 'public/gphoto2/build', { recursive: true });
await cp('node_modules/web-gphoto2/LICENSE', 'public/gphoto2/LICENSE');
