// Caravan Culture: Meshy 3D models (Nov 29, 2026, Raj)
// -----------------------------------------------------------------------------------------------------------------
// One entry per landmark. The Culture viewer uses the Meshy .glb when `ready: true`; otherwise it shows the landmark
// built in code (models.js), so nothing breaks while models are still being made.
//
// HOW TO ADD A MESHY EXPORT
//   1. In Meshy, export as GLB. Optimize it before uploading (recommended, keeps phones fast):
//        npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp --texture-size 2048
//      Aim for under ~8 MB per model. Draco-compressed files are supported.
//   2. Drop the file at:  caravan-site/site/culture/models/<id>.glb   (e.g. caravan-site/site/culture/models/taj.glb)
//      Optional card picture: caravan-site/site/culture/<id>-card.jpg (already there for all ten).
//   3. Set `ready: true` below, tweak scale / rotationY / cameraPosition if needed, rebuild, deploy.
//
// FIELDS
//   id              matches a landmark id in models.js (taj, wall, gbg, t101, chichen, cristo, fuji, boro, hagia, giza)
//   name, region    shown in the viewer
//   modelUrl        where the .glb is served from
//   thumbnailUrl    2D card picture shown before any 3D loads
//   ready           true once the .glb is uploaded
//   scale           size multiplier after auto-fit (1 = the model's longest side fills ~120 units, the viewer's scale)
//   brightness      photo-scanned (unlit) models only: multiply the photo's brightness (1 = as captured)
//   sink            push the model into the ground by this share of its height (scans with ragged edges)
//   rotationY       turn the model (radians) so its front faces the camera
//   cameraPosition  [x, y, z] starting camera, in the fitted model's units; null = automatic framing
//   target          [x, y, z] point the camera orbits around; null = centre of the model
//   credit          { text, license, url } shown in the viewer, REQUIRED for Creative Commons (CC BY) models
//   pins            [[x,y,z], ...] pin spots for the models.js stories, when culturalNotes isn't given
//   culturalNotes   the numbered stories: { title, text, highlights?: [..], anchor?: [x, y, z] }
//                   anchor = where the gold pin sits on the model (fitted units, y = up, ground at 0). Leave it out and
//                   pins are spread around the model automatically. Leave culturalNotes out to reuse models.js facts.
// -----------------------------------------------------------------------------------------------------------------
const M = (id, name, region, extra = {}) => ({
  id, name, region,
  modelUrl: '/culture/models/' + id + '.glb',          // ← drop the Meshy export here
  thumbnailUrl: '/culture/' + id + '-card.jpg',
  ready: false,                                        // ← set to true once the .glb is uploaded
  scale: 1, rotationY: 0, cameraPosition: null, target: null, culturalNotes: null,
  ...extra,
});

export const MESHY = [
  M('taj', 'Taj Mahal', 'South Asia', {
    ready: true,   // Nov 29, 2026: free CC BY model from Sketchfab (not Meshy), converted from STL, 120k triangles, Draco
    credit: { text: '“Taj Mahal” by Meshick', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/taj-mahal-1c7e6ccc93d74681ae74c3d71c252789' },
    // Pins measured on the real model (Nov 29, 2026): facade, dome, front-right minaret, inlaid wall, plinth.
    culturalNotes: [
      { title: 'A tomb built from love and grief', anchor: [0, 27, 25],
        text: 'Emperor Shah Jahan built the Taj Mahal between 1632 and about 1653 as a tomb for his wife Mumtaz Mahal, who died giving birth to their fourteenth child.',
        highlights: ['Mughal architecture', 'Built over about 20 years', 'UNESCO World Heritage Site since 1983'] },
      { title: 'The onion dome', anchor: [0, 52, 14.5],
        text: 'The central marble dome rises about 35 m and sits on a tall drum, which makes it look even taller from the gardens.',
        highlights: ['Double dome: a lower inner ceiling hides the tall outer shell', 'Lotus finial crowns the top'] },
      { title: 'Four leaning minarets', anchor: [52, 40, 52],
        text: 'The four minarets lean very slightly outward, so that in an earthquake they would fall away from the tomb instead of onto it.',
        highlights: ['About 40 m tall each', 'Frame the dome from every angle'] },
      { title: 'Stone that changes colour', anchor: [-18, 12, 23.5],
        text: 'White Makrana marble picks up the light: pink at dawn, bright white at noon and gold at sunset. Inlaid semi-precious stones (pietra dura) form flowers and calligraphy.',
        highlights: ['Pietra dura inlay', 'Quran verses in black marble calligraphy'] },
      { title: 'Perfect symmetry', anchor: [0, 4, 59.5],
        text: 'The tomb, gardens, reflecting pool and the mosque and guest house on either side mirror each other. The only thing off-centre is Shah Jahan’s own tomb, added beside his wife’s.',
        highlights: ['Charbagh: a garden in four parts, an image of paradise'] },
    ],
  }),
  M('wall', 'Great Wall', 'East Asia', {
    ready: true,   // Nov 29, 2026: free CC BY drone scan from Sketchfab (not Meshy), 994k -> 180k triangles, 2K WebP texture, Draco
    credit: { text: '“14th century Great Wall” by DroneScan China', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/14th-century-great-wall-405928f2624742d18408896d26fc0d28' },
    brightness: 1.35, rotationY: -0.86, sink: 0.22,
    // pins for the 6 stories in models.js, measured on the scan: tower bricks, far wall, battlements, tower top, wall face, hillside
    pins: [[7.3, 30.5, 6.4], [-0.8, 16.9, 47], [0.5, 20.9, 30.4], [-1.6, 40.2, -5], [5.8, 21.4, 15.7], [34.1, 10, 3.9]],
  }),
  M('gbg', 'Gyeongbokgung Palace', 'East Asia'),
  M('t101', 'Taipei 101', 'East Asia'),
  M('chichen', 'Chichén Itzá', 'Latin America'),
  M('cristo', 'Christ the Redeemer', 'Latin America', {
    ready: true,   // Nov 29, 2026: free CC BY sculpt from Sketchfab (statue + pedestal), 78k triangles, soapstone finish, Draco
    rotationY: 0.75, cameraPosition: [140, 92, 205], target: [0, 60, 0],
    // pins for the 6 models.js stories: open hand, head above the city, soapstone chest, robe, pedestal (chapel inside), base
    pins: [[27.3, 102.9, -24.3], [2.7, 112.8, 4.9], [-1.3, 89.9, 6.4], [2, 45.2, 4.6], [9.1, 18.9, 13.1], [19, 4.1, 5.4]],
    credit: { text: '“Christ the Redeemer” by JuanG3D', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/christ-the-redeemer-d143e5357efd42529777438d0f72c79c' },
  }),
  M('fuji', 'Mount Fuji', 'East Asia', {
    ready: true,   // Nov 29, 2026: free CC BY satellite-textured terrain from Sketchfab, 2K WebP, Draco (1.3 MB)
    credit: { text: '“Mount Fuji Volcano - Japan” by Nate Loper', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/mount-fuji-volcano-japan-bb83a647e5a8481d85a4bb33119d40a5' },
    brightness: 1.1,
    // pins for the 6 models.js stories: summit, crater rim, snow flank, foot (Five Lakes side), lower slope, climbing trail
    pins: [[5.4, 26.6, 5.5], [-7.9, 20.4, 17.9], [24.9, 18.2, -0.6], [45.8, 7.9, 40.2], [-8.6, 9.3, 44.7], [17.4, 15.2, 26.4]],
  }),
  M('boro', 'Borobudur', 'Southeast Asia', {
    ready: true,   // Nov 29, 2026: free CC BY model from Sketchfab, 2.1M -> 250k triangles, 2K WebP PBR textures, Draco (3.2 MB)
    credit: { text: '“Candi Borobudur” by PixForge', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/candi-borobudur-d42b4ad2e4fd443e838df1d8df1830d0' },
    // pins for the 6 models.js stories: main stupa, stupa terraces, relief galleries, east stairway, base, side stairway
    pins: [[2.6, 40.9, 2.9], [-9, 31.2, 15.9], [24, 20.5, 39.5], [2.3, 8.3, 52.9], [49.8, 5, 43.1], [47.7, 12.9, 1.8]],
  }),
  M('hagia', 'Hagia Sophia', 'Europe & Middle East', {
    ready: true,   // Nov 29, 2026: free CC BY model from Sketchfab, 394k triangles, 1K WebP textures, Draco (1.6 MB)
    credit: { text: '“Hagia Sophia (Ayasofya-i Kebir Camii)” by mikaillbayramm18', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/hagia-sophia-ayasofya-i-kebir-camii-3d-model-04b270ff57b34b10a787eadb7081366e' },
    // pins for the 6 models.js stories: walls, main dome, dome drum, minaret, half-dome (mosaics inside), tomb annexes
    pins: [[-5.5, 27.9, 8.7], [12.5, 48.7, 1.8], [14, 39.5, 9], [26.6, 38.8, -24.6], [30.4, 31.9, 0.5], [52.8, 17.6, 50.2]],
  }),
  M('giza', 'Pyramids of Giza', 'Middle East & North Africa', {
    ready: true,   // Nov 29, 2026: free CC BY photo scan from Sketchfab (Great Pyramid + plateau), 360k -> 200k triangles, 2K WebP, Draco (1.2 MB)
    credit: { text: '“The Great Pyramid of Giza” by ianicolo', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/the-great-pyramid-of-giza-4a251113722f4d969b6cf2ca5f35c502' },
    brightness: 1.15,
    // pins for the 6 models.js stories: pyramid face, apex, corner, queens' pyramids, causeway side (towards the Sphinx), plateau edge
    pins: [[11.4, 19.1, 13], [-1.3, 34.3, 1.8], [23.5, 6, -23.1], [42.3, 3.8, 25.3], [3.5, 4.7, 31.7], [-42.8, 1.5, 29]],
  }),
];
export const meshyFor = id => MESHY.find(m => m.id === id) || null;
export const DRACO_PATH = '/vendor/draco/';   // decoder files, copied from three/examples/jsm/libs/draco/gltf/
