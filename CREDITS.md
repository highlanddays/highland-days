# Kredit Aset

Setiap aset pihak ketiga **wajib** dicatat di sini (lihat `docs/42-aset-lisensi.md`). Salinan teks lisensi disimpan di `public/assets/licenses/`. Isi file ini ditampilkan di layar **Kredit** dalam game (P16-07).

> ❌ Dilarang memakai sprite hasil rip dari Harvest Moon, Stardew Valley, The Sims, GTA, atau game komersial lain, serta logo/merek asli (`docs/42` §3).

## Grafis
| Aset (path) | Pembuat | Sumber (URL) | Lisensi | Modifikasi |
|---|---|---|---|---|
| `public/assets/ui/icons/*.png` (ikon aplikasi stroberi 16×16, diperbesar nearest-neighbor) | Dibuat sendiri untuk proyek ini (AI agent, palet `config/palette.ts`) | — | Milik proyek | — |
| `public/assets/models/characters/*.glb` + `Textures/colormap.png` (karakter pemain & NPC) | Kenney (www.kenney.nl), Mini Characters 2.0 | https://www.kenney.nl/assets/mini-characters-1 | CC0 1.0 (`public/assets/licenses/CC0-Kenney-MiniCharacters.txt`) | Diwarnai ulang saat runtime (palet per karakter); tekstur bawaan dibuang dari GLB (palet `colormap.png` tetap terpisah); dikompres `npm run assets` (meshopt, P1B-06g2; file asli di `assets-src/models/`) |
| `public/assets/models/polyhaven/*.glb` (batu berlumut 6 bentuk & batu sungai) | Poly Haven (polyhaven.com): `rock_moss_set_01`, `rock_07` | https://polyhaven.com/a/rock_moss_set_01 · https://polyhaven.com/a/rock_07 | CC0 1.0 (`public/assets/licenses/CC0-PolyHaven.txt`) | Diubah ke GLB, segitiga disederhanakan ke 4–4,5% (meshopt), tekstur 1K dikonversi KTX2 (P1B-07a3b) |
| `public/assets/textures/flowers/atlas-*.ktx2` (kepala bunga, daun & tangkai, alang-alang, teratai) | Poly Haven (polyhaven.com): `periwinkle_plant`, `flower_gazania`, `dandelion_01`, `grass_medium_02`, `grass_medium_01`, `anthurium_botany_01` (tekstur `diff_1k`) | https://polyhaven.com/a/periwinkle_plant · https://polyhaven.com/a/flower_gazania · https://polyhaven.com/a/dandelion_01 · https://polyhaven.com/a/grass_medium_02 · https://polyhaven.com/a/grass_medium_01 · https://polyhaven.com/a/anthurium_botany_01 | CC0 1.0 (`public/assets/licenses/CC0-PolyHaven.txt`) | Bagian foto dipotong dari latar hitam, sebagian kelopak diwarnai ulang (putih, ungu, merah), tangkai diluruskan, disusun ke atlas 4×4, KTX2 ETC1S (P1B-07a4b); helai & malai alang-alang diluruskan, daun teratai dipotong bulat bertakik & dicerahkan, gazania diwarnai pink pucat untuk teratai (P1B-07a4c) |
| `public/assets/models/trees/*.glb` (pohon mangga, ketapang & pinus Lembang, rumpun bambu, pisang, semak; daun, daun jarum & kulit kayu) | Bentuk: dibuat sendiri untuk proyek ini (pembangkit pohon `scripts/models/trees/`, AI agent). Tekstur batang & daun bambu serta batang semu & daun pisang dibuat lewat kode (`scripts/models/trees/procedural.ts`), tanpa aset luar. Tekstur: ambientCG (Lennart Demes) LeafSet019 (daun jarum pinus), LeafSet022, LeafSet024, Bark012, Bark014 | https://ambientcg.com | Bentuk milik proyek; tekstur CC0 1.0 (`public/assets/licenses/CC0-ambientCG.txt`) | Daun satuan dipisahkan dari atlas lalu disusun jadi kartu ranting berdaun (normal ikut diputar, kekasaran dinaikkan), kulit kayu dikemas ORM; diubah ke KTX2 per ukuran tingkat (P1B-07a1/07a2a) |
| `public/assets/models/furniture/*.glb` (kasur, lemari, meja, laptop, buku, kursi, sofa, TV, meja tamu, rak buku, dapur, kulkas, meja makan, meja rias, karpet) | Kenney (www.kenney.nl), Furniture Kit 2.0 | https://www.kenney.nl/assets/furniture-kit | CC0 1.0 (`public/assets/licenses/CC0-Kenney-FurnitureKit.txt`) | Material diganti Lambert, kayu bertekstur papan pixel proyek, kain diwarnai per peta, ukuran disesuaikan tapak; dikompres `npm run assets` (meshopt, P1B-06g2; file asli di `assets-src/models/`) |
| `public/assets/ui/frame-ornate.svg` (bingkai pixel 9-slice kotak dialog: kayu + ornamen emas & permata stroberi di sudut) | Dibuat sendiri untuk proyek ini (AI agent, digambar lewat kode) | — | Milik proyek | — |
| `public/assets/tilesets/ground.png` (atlas tanah placeholder 16px: rumput, jalan, tanah garapan, pasir, air, batu, lantai kayu, tebing, aspal, paving, keramik, karpet + penanda ketinggian/garapan) | Dibuat sendiri untuk proyek ini (AI agent, digambar lewat kode) | — | Milik proyek | — |
| `public/assets/maps/*.tmj` (`sandbox`, `lembang`, `buahbatu`, `kos_a`, `rumah_pemain`; prototipe) | Dibuat sendiri untuk proyek ini (AI agent, dibangkitkan `scripts/maps/`) | — | Milik proyek | — |

| `public/assets/textures/ground/*.ktx2` (tekstur tanah bergaya lukis: albedo, normal map, ORM untuk 14 jenis tanah; KTX2 Basis per ukuran 512/1024) | Dibuat sendiri untuk proyek ini (AI agent, dibangkitkan `scripts/textures/`) | — | Milik proyek | — |
| `public/assets/textures/surfaces/*.ktx2` (tekstur permukaan prop & bangunan bergaya lukis: kayu, plester, bata, genteng, seng, bilik bambu, batu, tebing, tanah, rumput, aspal, paving, kanstin, riak & buih air + normal map & ORM; KTX2 Basis per ukuran 512/1024) | Dibuat sendiri untuk proyek ini (AI agent, dibangkitkan `scripts/textures/`) | — | Milik proyek | — |

*Tekstur prop 3D (`src/world/props/textures.ts`) digambar lewat kode (milik proyek).*
*Gerumbul rumput 3D (`src/render/foliage.ts`, P1B-06a) dimodelkan lewat kode oleh AI agent untuk proyek ini (milik proyek).*

## Pustaka yang ikut diunduh
| File | Pembuat | Sumber | Lisensi | Modifikasi |
|---|---|---|---|---|
| `public/assets/libs/basis/basis_transcoder.js`, `.wasm` (pengurai tekstur KTX2/Basis di browser) | Binomial LLC (Basis Universal), dibundel three.js | https://github.com/BinomialLLC/basis_universal | Apache-2.0 (`public/assets/licenses/Apache-2.0-BasisUniversal.txt`) | Tidak diubah (salinan `three/examples/jsm/libs/basis`) |

## Audio
| Aset (path) | Pembuat | Sumber (URL) | Lisensi | Modifikasi |
|---|---|---|---|---|
| `public/assets/audio/sfx/ui-click.*` (klik tombol UI) | Kenney Vleugels (www.kenney.nl), UI SFX Set | https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks | CC0 1.0 (`public/assets/licenses/CC0-Kenney-UISFX.txt`) | Hening awal dipotong, dinormalisasi, mono, OGG + M4A |
| `public/assets/audio/sfx/step-*.*` (langkah kaki: rumput, kerikil, kayu, keras, air) | Kumpulan oleh congusbongus ("Footsteps on different surfaces"); rekaman asli swuing, Ali_6868, ceberation, EminYILDIRIM (Freesound) | https://opengameart.org/content/footsteps-on-different-surfaces | CC BY 3.0 (kerikil: CC0) (`public/assets/licenses/CC-BY-3.0-OGA-Footsteps.txt`) | Hening awal dipotong, dinormalisasi, mono, OGG + M4A |
| `public/assets/audio/ambience/stream.*`, `waterfall.*` (gemericik sungai & curug, loop) | kurt ("Stream Sounds") | https://opengameart.org/content/stream-sounds | CC BY 3.0 (`public/assets/licenses/CC-BY-3.0-OGA-StreamSounds.txt`) | Dipotong 30 dtk, loudness dinormalisasi, ujung di-crossfade ke awal (loop mulus), OGG + M4A |
| `public/assets/audio/ambience/pond.*` (riak air tenang kolam/danau, loop) | RandomMind ("Sea and river wave sounds") | https://opengameart.org/content/sea-and-river-wave-sounds | CC0 1.0 (`public/assets/licenses/CC0-OGA-SeaRiverWaves.txt`) | Potongan 25 dtk, low-pass, dinormalisasi, loop crossfade, OGG + M4A |
| `public/assets/audio/music/title.*` (musik layar judul) | Aureolus_Omicron ("4 Music Box Tracks": cute tune) | https://opengameart.org/content/4-music-box-tracks | CC0 1.0 (`public/assets/licenses/MUSIC-OGA.txt`) | Loudness dinormalisasi, OGG + M4A |
| `public/assets/audio/music/day-fields.*` (musik pagi/siang) | ARoachIFoundOnMyPillow ("Fields of Cabbage") | https://opengameart.org/content/fields-of-cabbage | CC0 1.0 (`public/assets/licenses/MUSIC-OGA.txt`) | Loudness dinormalisasi, OGG + M4A |
| `public/assets/audio/music/day-shepherd.*` (musik pagi/siang) | Zane ("Shepherd Dog - Day 13") | https://opengameart.org/content/shepherd-dog-day-13 | CC0 1.0 (`public/assets/licenses/MUSIC-OGA.txt`) | Loudness dinormalisasi, OGG + M4A |
| `public/assets/audio/music/evening-pastoral.*` (musik sore) | Yubatake ("Pastoral") | https://opengameart.org/content/pastoral | CC BY 4.0 (`public/assets/licenses/MUSIC-OGA.txt`) | 200 dtk pertama + fade-out, dinormalisasi, OGG + M4A |
| `public/assets/audio/music/night-bedtime.*` (musik malam) | Machine ("Bedtime Music Box") | https://opengameart.org/content/bedtime-music-box | CC BY 3.0 (`public/assets/licenses/MUSIC-OGA.txt`) | Loudness dinormalisasi, OGG + M4A |

## Font
| Font | Pembuat | Sumber | Lisensi |
|---|---|---|---|
| Pixelify Sans (`public/assets/fonts/pixelify-sans-400.woff2`, `-700.woff2`) | Copyright 2021 The Pixelify Sans Project Authors | https://github.com/eifetx/Pixelify-Sans · file woff2 subset latin dari https://fontsource.org/fonts/pixelify-sans | SIL OFL 1.1 (`public/assets/licenses/OFL-PixelifySans.txt`) |
| Press Start 2P (`public/assets/fonts/press-start-2p-400.woff2`) | Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), Reserved Font Name "Press Start 2P" | https://fonts.google.com/specimen/Press+Start+2P · file woff2 subset latin dari https://fontsource.org/fonts/press-start-2p | SIL OFL 1.1 (`public/assets/licenses/OFL-PressStart2P.txt`) |
| Nunito (`public/assets/fonts/nunito-400.woff2`, `-700`, `-800`) | Copyright 2014 The Nunito Project Authors | https://github.com/googlefonts/nunito · file woff2 subset latin dari https://fontsource.org/fonts/nunito | SIL OFL 1.1 (`public/assets/licenses/OFL-Nunito.txt`) |
| Fredoka (`public/assets/fonts/fredoka-500.woff2`, `-600`, `-700`) | Copyright 2016 The Fredoka Project Authors | https://github.com/hafontia/Fredoka-One · file woff2 subset latin dari https://fontsource.org/fonts/fredoka | SIL OFL 1.1 (`public/assets/licenses/OFL-Fredoka.txt`) |

## Library
Library open source mengikuti lisensi masing-masing (lihat `package.json` dan `node_modules/<paket>/LICENSE`). Yang dibundel ke game: Three.js (MIT), Preact (MIT), zod (MIT), Immer (MIT), idb-keyval (Apache-2.0), EasyStar.js (MIT), supabase-js (MIT).
