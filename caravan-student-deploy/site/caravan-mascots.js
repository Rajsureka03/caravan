/* Caravan mascot art (Nov 12, 2026): friendly, original character illustrations for the split-screen connection moment.
   window.CaravanMascots.svg(art, palette, opts) -> SVG markup string (viewBox 0 0 160 160)
     art:     'yellowjacket' | 'hawk' | 'kingfisher' | 'owl' | 'beaver' | 'bear' | 'quaker' | 'scottie'   (bespoke heroes)
              'cardinal' | 'dog' | 'cat' | 'gator' | 'imp'                                                   (archetypes)
     palette: { p: primary, s: secondary, a: accent, fur: body colour (optional) } as #RRGGBB
     opts:    { facing: 'right' (default) | 'left', prop: null | 'pennant' | 'sparkler', mini: true (no drop-shadow filter),
                scarf: true, glasses: true, stripes: true }
   Trademark safety: every character is an original drawing of an animal or a generic spirit figure in the school's
   colours. No letters, monograms, wordmarks, seals, uniforms or official mascot costumes (no block letters, no
   "brass rat", no copied costume characters).
   Colours are checked against #RRGGBB before they go into the markup; nothing else from data is interpolated. */
(function () {
  'use strict';
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var INK = '#1B1B2F', CREAM = '#FFF4E0', BEAK = '#F6A623', BLUSH = '#FF8FA3', SKIN = '#E9B98F', SKIN_D = '#D99E70';

  function rgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  function ok(h, d) { return typeof h === 'string' && HEX.test(h) ? h.toUpperCase() : d; }
  var uid = 0;

  function eye(cx, cy, r) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#FFFFFF"/>' +
      '<circle cx="' + (cx + r * 0.28).toFixed(1) + '" cy="' + (cy + r * 0.08).toFixed(1) + '" r="' + (r * 0.6).toFixed(1) + '" fill="' + INK + '"/>' +
      '<circle cx="' + (cx + r * 0.5).toFixed(1) + '" cy="' + (cy - r * 0.22).toFixed(1) + '" r="' + (r * 0.22).toFixed(1) + '" fill="#FFFFFF"/>';
  }
  function cheek(cx, cy) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="6" ry="3.6" fill="' + BLUSH + '" opacity=".55"/>'; }
  function T(tpl, v) { return tpl.replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); }
  var LINE = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

  // ---------- the characters (all face right; "left" mirrors them) ----------
  var ART = {
    yellowjacket: function (v) {
      return T('<ellipse cx="60" cy="54" rx="15" ry="24" transform="rotate(-28 60 54)" fill="#E6F4FF" fill-opacity=".8" stroke="#FFFFFF" stroke-width="2"/>' +
        '<ellipse cx="86" cy="48" rx="15" ry="25" transform="rotate(14 86 48)" fill="#E6F4FF" fill-opacity=".85" stroke="#FFFFFF" stroke-width="2"/>' +
        '<path d="M42 110 L22 120 L44 126 Z" fill="{sD}"/>' +
        '<clipPath id="{u}c"><circle cx="82" cy="96" r="44"/></clipPath>' +
        '<circle cx="82" cy="96" r="44" fill="url(#{u}p)"/>' +
        '<g clip-path="url(#{u}c)"><path d="M30 106 Q82 96 134 106 L134 118 Q82 108 30 118 Z" fill="{s}"/><path d="M30 127 Q82 117 134 127 L134 142 Q82 132 30 142 Z" fill="{s}"/></g>' +
        '<path d="M76 56 Q70 36 58 31" stroke="{s}" stroke-width="4" ' + LINE + '/><circle cx="57" cy="30" r="5.5" fill="{s}"/>' +
        '<path d="M98 55 Q104 34 117 29" stroke="{s}" stroke-width="4" ' + LINE + '/><circle cx="118" cy="28" r="5.5" fill="{s}"/>', v) +
        eye(86, 82, 10) + eye(109, 82, 9) +
        T('<path d="M92 97 Q100 105 108 96" stroke="{ink}" stroke-width="3" ' + LINE + '/>' +
        '<path d="M124 90 Q138 84 140 70" stroke="{s}" stroke-width="5" ' + LINE + '/>' +
        '<ellipse cx="70" cy="139" rx="8" ry="4.5" fill="{sD}"/><ellipse cx="95" cy="140" rx="8" ry="4.5" fill="{sD}"/>', v) + cheek(80, 95) + cheek(116, 94);
    },
    hawk: function (v) {
      return T('<path d="M46 118 L22 138 L52 132 Z" fill="{sD}"/>' +
        '<ellipse cx="78" cy="100" rx="40" ry="42" fill="url(#{u}p)"/>' +
        '<ellipse cx="90" cy="112" rx="22" ry="26" fill="{cream}"/>' +
        '<path d="M82 104 l4 4 l4 -4 M92 114 l4 4 l4 -4 M82 124 l4 4 l4 -4" stroke="{pL}" stroke-width="2.6" ' + LINE + '/>' +
        '<path d="M46 86 Q36 118 58 136 Q74 114 64 88 Z" fill="url(#{u}s)"/>' +
        '<path d="M60 64 L52 46 L68 56 L70 38 L82 56 Z" fill="{p}"/>' +
        '<path d="M86 72 L102 75 M107 75 L121 71" stroke="{pD}" stroke-width="4" ' + LINE + '/>', v) +
        eye(95, 84, 9.5) + eye(115, 83, 8.5) +
        T('<path d="M116 91 Q136 92 133 110 Q127 101 114 103 Z" fill="{beak}"/>' +
        '<path d="M70 140 l-5 6 M70 140 l0 7 M70 140 l5 6 M92 141 l-5 6 M92 141 l0 7 M92 141 l5 6" stroke="{beak}" stroke-width="3.5" ' + LINE + '/>', v) + cheek(98, 100);
    },
    kingfisher: function (v) {
      return T('<path d="M44 118 L20 128 L46 134 Z" fill="{sD}"/>' +
        '<ellipse cx="72" cy="108" rx="34" ry="34" fill="url(#{u}s)"/>' +
        '<ellipse cx="84" cy="114" rx="22" ry="25" fill="#FFFFFF"/>' +
        '<path d="M62 110 Q84 121 106 108 L106 119 Q84 131 62 121 Z" fill="url(#{u}p)"/>' +
        '<path d="M48 98 Q42 124 66 138 Q76 116 64 98 Z" fill="{sD}"/>' +
        '<circle cx="54" cy="112" r="2" fill="#FFFFFF"/><circle cx="58" cy="122" r="2" fill="#FFFFFF"/><circle cx="62" cy="130" r="2" fill="#FFFFFF"/>' +
        '<path d="M62 64 L38 50 L58 54 L44 34 L66 46 L62 26 L78 44 Z" fill="{s}"/>' +
        '<circle cx="84" cy="70" r="31" fill="url(#{u}s)"/>' +
        '<path d="M60 90 Q84 104 112 88 L112 98 Q84 114 60 100 Z" fill="#FFFFFF"/>' +
        '<ellipse cx="80" cy="58" rx="6" ry="4" fill="#FFFFFF" opacity=".9"/>', v) +
        eye(91, 68, 9) + eye(110, 67, 8) +
        T('<path d="M112 73 L152 80 L112 88 Z" fill="{ink}"/><path d="M116 77 L142 80" stroke="#5B6474" stroke-width="2" ' + LINE + '/>' +
        '<path d="M68 141 l-4 5 M68 141 l3 5 M88 142 l-4 5 M88 142 l3 5" stroke="{p}" stroke-width="3.5" ' + LINE + '/>', v) + cheek(96, 84);
    },
    owl: function (v, o) {
      var out = T('<path d="M50 66 L44 40 L68 54 Z" fill="{furD}"/><path d="M112 62 L120 38 L96 52 Z" fill="{furD}"/>' +
        '<ellipse cx="80" cy="98" rx="44" ry="46" fill="url(#{u}f)"/>' +
        '<ellipse cx="42" cy="104" rx="10" ry="24" transform="rotate(12 42 104)" fill="{furD}"/><ellipse cx="120" cy="104" rx="10" ry="24" transform="rotate(-12 120 104)" fill="{furD}"/>' +
        '<ellipse cx="84" cy="117" rx="27" ry="24" fill="{cream}"/>' +
        '<path d="M68 110 q4 4 8 0 q4 4 8 0 q4 4 8 0 M74 122 q4 4 8 0 q4 4 8 0" stroke="{furL}" stroke-width="2.4" ' + LINE + '/>' +
        '<circle cx="71" cy="80" r="17" fill="{cream}"/><circle cx="101" cy="80" r="17" fill="{cream}"/>', v) +
        eye(73, 81, 10.5) + eye(103, 81, 10.5) +
        T('<path d="M84 89 L93 89 L88.5 99 Z" fill="{beak}"/>', v);
      if (o.glasses) out += T('<circle cx="73" cy="81" r="14" fill="none" stroke="{ink}" stroke-width="2.6"/><circle cx="103" cy="81" r="14" fill="none" stroke="{ink}" stroke-width="2.6"/><path d="M87 79 Q88 76 89 79" stroke="{ink}" stroke-width="2.6" ' + LINE + '/>', v);
      if (o.scarf) out += T('<path d="M44 104 Q84 122 120 102 L122 115 Q84 134 42 117 Z" fill="url(#{u}p)"/>' +
        '<path d="M96 118 L102 148 L114 146 L108 116 Z" fill="{p}"/>' +
        '<path d="M99 128 L110 126 M101 137 L112 135 M56 112 L58 118 M72 117 L73 124 M88 118 L88 125" stroke="{s}" stroke-width="3" ' + LINE + '/>', v);
      return out + T('<path d="M68 143 q4 -5 8 0 q4 -5 8 0 M88 143 q4 -5 8 0 q4 -5 8 0" stroke="{beak}" stroke-width="3.5" ' + LINE + '/>', v) + (o.glasses ? '' : cheek(64, 96) + cheek(110, 96));
    },
    beaver: function (v) {
      return T('<ellipse cx="34" cy="124" rx="24" ry="12" transform="rotate(-22 34 124)" fill="#5A3A28"/>' +
        '<path d="M20 124 L46 112 M24 132 L50 120 M28 116 L36 136 M38 112 L46 130" stroke="#46301F" stroke-width="2" ' + LINE + '/>' +
        '<ellipse cx="78" cy="108" rx="36" ry="34" fill="url(#{u}f)"/>' +
        '<ellipse cx="84" cy="116" rx="20" ry="22" fill="#D9B48F"/>' +
        '<circle cx="64" cy="48" r="8" fill="{furD}"/><circle cx="104" cy="46" r="8" fill="{furD}"/>' +
        '<circle cx="86" cy="70" r="29" fill="url(#{u}f)"/>' +
        '<path d="M60 92 Q86 106 112 90 L108 101 Q86 113 62 103 Z" fill="{s}"/>' +
        '<ellipse cx="101" cy="82" rx="15" ry="11" fill="#F2DCC2"/>' +
        '<ellipse cx="106" cy="76" rx="6" ry="4.5" fill="{ink}"/>' +
        '<rect x="96" y="89" width="5.5" height="8" rx="1.5" fill="#FFFFFF"/><rect x="101.5" y="89" width="5.5" height="8" rx="1.5" fill="#FFFFFF"/>' +
        '<path d="M96 88 Q101 91 108 87" stroke="{ink}" stroke-width="2.2" ' + LINE + '/>', v) +
        eye(87, 65, 7.5) + eye(105, 64, 7) +
        T('<rect x="96" y="106" width="42" height="27" rx="5" fill="url(#{u}p)"/><rect x="96" y="106" width="42" height="8" rx="4" fill="{pD}"/>' +
        '<path d="M109 106 V99 H125 V106" stroke="{s}" stroke-width="4" ' + LINE + '/>' +
        '<path d="M108 125 L122 118" stroke="#FFFFFF" stroke-width="3.2" ' + LINE + '/><circle cx="124.5" cy="116.5" r="3.6" fill="none" stroke="#FFFFFF" stroke-width="2.6"/>' +
        '<ellipse cx="100" cy="108" rx="7" ry="5" fill="{furD}"/><ellipse cx="134" cy="108" rx="6" ry="5" fill="{furD}"/>' +
        '<ellipse cx="66" cy="140" rx="11" ry="6" fill="{furD}"/><ellipse cx="90" cy="141" rx="11" ry="6" fill="{furD}"/>', v) + cheek(80, 82);
    },
    bear: function (v) {
      return T('<circle cx="60" cy="44" r="13" fill="{fur}"/><circle cx="60" cy="44" r="6.5" fill="{furD}"/><circle cx="108" cy="42" r="13" fill="{fur}"/><circle cx="108" cy="42" r="6.5" fill="{furD}"/>' +
        '<ellipse cx="46" cy="110" rx="9" ry="14" transform="rotate(20 46 110)" fill="{furD}"/>' +
        '<ellipse cx="80" cy="112" rx="38" ry="32" fill="url(#{u}f)"/>' +
        '<ellipse cx="84" cy="118" rx="22" ry="20" fill="{furL}"/>' +
        '<circle cx="84" cy="70" r="32" fill="url(#{u}f)"/>' +
        '<path d="M58 98 Q84 112 110 96 L108 105 Q84 119 60 107 Z" fill="{a}"/>' +
        '<ellipse cx="97" cy="82" rx="15" ry="11" fill="#FFF1D6"/>' +
        '<ellipse cx="101" cy="77" rx="6" ry="4.5" fill="{ink}"/>' +
        '<path d="M92 86 Q99 92 106 85" stroke="{ink}" stroke-width="2.6" ' + LINE + '/>', v) +
        eye(81, 64, 7.5) + eye(104, 63, 7) +
        T('<ellipse cx="124" cy="90" rx="10" ry="16" transform="rotate(-35 124 90)" fill="{fur}"/><ellipse cx="129" cy="82" rx="5" ry="4" fill="{furL}"/>' +
        '<ellipse cx="66" cy="141" rx="12" ry="6.5" fill="{furD}"/><ellipse cx="98" cy="142" rx="12" ry="6.5" fill="{furD}"/>', v) + cheek(76, 80) + cheek(116, 78);
    },
    quaker: function (v) {
      return T('<path d="M42 146 Q40 104 80 98 Q120 104 118 146 Z" fill="url(#{u}p)"/>' +
        '<path d="M80 101 L66 119 L73 146 M80 101 L94 119 L87 146" stroke="{pD}" stroke-width="3" ' + LINE + '/>' +
        '<path d="M72 100 L88 100 L84 113 L80 108 L76 113 Z" fill="#FFFFFF"/>' +
        '<circle cx="80" cy="125" r="2.8" fill="{s}"/><circle cx="80" cy="136" r="2.8" fill="{s}"/>' +
        '<path d="M112 114 Q126 102 128 88" stroke="{p}" stroke-width="12" ' + LINE + '/><circle cx="129" cy="83" r="7.5" fill="{skin}"/>' +
        '<circle cx="82" cy="74" r="27" fill="{skin}"/><circle cx="58" cy="77" r="5" fill="{skinD}"/>' +
        '<path d="M57 66 Q57 84 64 92 L62 68 Z" fill="#8B5E3C"/>' +
        '<path d="M76 74 q4 -5 8 0 M94 74 q4 -5 8 0" stroke="{ink}" stroke-width="3" ' + LINE + '/>' +
        '<path d="M83 85 Q90 92 98 85" stroke="{ink}" stroke-width="2.8" ' + LINE + '/>' +
        '<path d="M60 50 Q60 26 82 26 Q104 26 104 50 Z" fill="url(#{u}s)"/><rect x="60" y="43" width="44" height="6" fill="{p}"/>' +
        '<ellipse cx="82" cy="51" rx="40" ry="8" fill="{s}"/>', v) + cheek(74, 84) + cheek(104, 84);
    },
    scottie: function (v) {
      return T('<pattern id="{u}t" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="{p}"/><rect y="4" width="12" height="4" fill="{s}" opacity=".55"/><rect x="4" width="4" height="12" fill="{s}" opacity=".55"/><path d="M0 2 H12 M10 0 V12" stroke="#FFFFFF" stroke-width=".9" opacity=".7"/></pattern>' +
        '<path d="M32 98 L24 72 L42 92 Z" fill="{fur}"/>' +
        '<rect x="36" y="116" width="13" height="24" rx="6" fill="{furD}"/><rect x="54" y="118" width="13" height="23" rx="6" fill="{furD}"/><rect x="84" y="118" width="13" height="23" rx="6" fill="{furD}"/><rect x="100" y="116" width="13" height="24" rx="6" fill="{furD}"/>' +
        '<rect x="28" y="84" width="88" height="42" rx="20" fill="url(#{u}f)"/>' +
        '<path d="M32 118 l6 9 l6 -7 l6 9 l6 -7 l6 9 l6 -7 l6 9 l6 -7 l6 9 l6 -7 l6 9 l6 -7 l6 9 l4 -9 Z" fill="{fur}"/>' +
        '<path d="M88 50 L90 22 L104 46 Z" fill="{fur}"/><path d="M112 46 L120 20 L128 48 Z" fill="{fur}"/>' +
        '<rect x="82" y="42" width="54" height="50" rx="20" fill="url(#{u}f)"/>' +
        '<path d="M104 80 Q120 106 142 86 L140 77 Q124 84 106 76 Z" fill="{furL}"/>' +
        '<path d="M97 57 l12 -3 M117 55 l11 -1" stroke="{furL}" stroke-width="5" ' + LINE + '/>', v) +
        eye(106, 65, 6.5) + eye(124, 64, 6) +
        T('<ellipse cx="138" cy="72" rx="6" ry="5" fill="{ink}"/>' +
        '<path d="M120 84 q6 6 12 0" stroke="{ink}" stroke-width="2.4" ' + LINE + '/><ellipse cx="126" cy="89" rx="4" ry="3" fill="#FF7A8A"/>' +
        '<path d="M78 86 Q98 98 120 88 L120 100 Q98 112 76 98 Z" fill="url(#{u}t)"/>' +
        '<path d="M96 101 L92 124 L103 124 L105 103 Z" fill="url(#{u}t)"/>', v);
    },
    cardinal: function (v) {
      return T('<path d="M46 112 L18 132 L52 128 Z" fill="{pD}"/>' +
        '<ellipse cx="80" cy="102" rx="40" ry="40" fill="url(#{u}p)"/>' +
        '<ellipse cx="88" cy="116" rx="22" ry="22" fill="{pL}" opacity=".75"/>' +
        '<path d="M48 92 Q40 120 62 136 Q74 114 64 92 Z" fill="url(#{u}s)"/>' +
        '<path d="M70 66 L62 30 L82 56 L86 38 L94 62 Z" fill="{p}"/>' +
        '<path d="M88 74 Q106 68 124 80 Q120 100 100 100 Q92 92 88 74 Z" fill="{ink}" opacity=".85"/>', v) +
        eye(96, 80, 8.5) + eye(114, 79, 7.5) +
        T('<path d="M114 86 Q131 91 114 100 Z" fill="{beak}"/>' +
        '<path d="M70 140 l-4 6 M70 140 l0 7 M70 140 l4 6 M92 141 l-4 6 M92 141 l0 7 M92 141 l4 6" stroke="{beak}" stroke-width="3.5" ' + LINE + '/>', v);
    },
    dog: function (v) {
      return T('<path d="M44 122 Q24 116 28 96" stroke="{fur}" stroke-width="9" ' + LINE + '/>' +
        '<ellipse cx="78" cy="114" rx="36" ry="28" fill="url(#{u}f)"/>' +
        '<ellipse cx="84" cy="120" rx="20" ry="16" fill="#FFFFFF" opacity=".7"/>' +
        '<ellipse cx="58" cy="66" rx="11" ry="21" transform="rotate(22 58 66)" fill="{p}"/>' +
        '<ellipse cx="86" cy="72" rx="32" ry="29" fill="url(#{u}f)"/>' +
        '<ellipse cx="114" cy="62" rx="10" ry="19" transform="rotate(-24 114 62)" fill="{p}"/>' +
        '<ellipse cx="104" cy="68" rx="11" ry="10" fill="{p}" opacity=".85"/>' +
        '<ellipse cx="99" cy="85" rx="16" ry="11" fill="#FFFFFF"/>' +
        '<ellipse cx="105" cy="79" rx="6" ry="4.5" fill="{ink}"/>' +
        '<path d="M94 88 Q101 95 108 88" stroke="{ink}" stroke-width="2.4" ' + LINE + '/><ellipse cx="101" cy="93" rx="4" ry="3.4" fill="#FF7A8A"/>' +
        '<path d="M56 98 Q84 110 110 96" stroke="{s}" stroke-width="7" ' + LINE + '/><circle cx="86" cy="106" r="5" fill="#F6C343" stroke="#C99A1E" stroke-width="1.5"/>', v) +
        eye(84, 68, 7.5) + eye(105, 67, 7) +
        T('<ellipse cx="64" cy="140" rx="11" ry="6" fill="{furD}"/><ellipse cx="94" cy="141" rx="11" ry="6" fill="{furD}"/>', v) + cheek(78, 84);
    },
    cat: function (v, o) {
      return T('<path d="M46 120 Q16 112 26 84" stroke="{fur}" stroke-width="10" ' + LINE + '/>' +
        '<ellipse cx="78" cy="112" rx="36" ry="30" fill="url(#{u}f)"/>' +
        '<ellipse cx="84" cy="118" rx="20" ry="17" fill="{cream}"/>' +
        '<path d="M58 58 L56 26 L80 46 Z" fill="{fur}"/><path d="M62 52 L61 34 L74 46 Z" fill="#FFB3C1"/>' +
        '<path d="M110 52 L118 22 L94 42 Z" fill="{fur}"/><path d="M107 48 L113 30 L100 42 Z" fill="#FFB3C1"/>' +
        '<ellipse cx="86" cy="72" rx="34" ry="30" fill="url(#{u}f)"/>' +
        (o.stripes ? '<path d="M84 44 l2 10 M74 46 l4 9 M96 46 l-2 10 M56 70 l9 2 M56 80 l9 0" stroke="{s}" stroke-width="4" ' + LINE + '/>' : '') +
        '<ellipse cx="97" cy="85" rx="15" ry="10" fill="{cream}"/>' +
        '<path d="M97 80 L103 80 L100 84 Z" fill="#FF7A8A"/>' +
        '<path d="M100 84 q-4 5 -8 2 M100 84 q4 5 8 2" stroke="{ink}" stroke-width="2.2" ' + LINE + '/>' +
        '<path d="M112 84 L130 80 M112 88 L130 90 M84 84 L68 81 M84 88 L68 90" stroke="{ink}" stroke-width="1.6" opacity=".55" ' + LINE + '/>' +
        '<path d="M56 98 Q84 110 110 96" stroke="{s}" stroke-width="6" ' + LINE + '/>', v) +
        eye(82, 70, 8) + eye(104, 69, 7.5) +
        T('<ellipse cx="66" cy="140" rx="11" ry="6" fill="{furD}"/><ellipse cx="94" cy="141" rx="11" ry="6" fill="{furD}"/>', v) + cheek(76, 84);
    },
    gator: function (v) {
      return T('<path d="M44 122 Q16 126 14 104" stroke="{furD}" stroke-width="12" ' + LINE + '/>' +
        '<ellipse cx="76" cy="114" rx="38" ry="28" fill="url(#{u}f)"/>' +
        '<ellipse cx="82" cy="120" rx="22" ry="16" fill="#E8F2C8"/><path d="M68 116 H96 M70 124 H94" stroke="#C9DB9A" stroke-width="2" ' + LINE + '/>' +
        '<path d="M66 62 Q66 40 90 42 Q112 44 144 70 Q146 86 128 88 L88 92 Q66 90 66 62 Z" fill="url(#{u}f)"/>' +
        '<path d="M96 88 L100 94 L104 88 M110 88 L114 94 L118 88 M124 87 L128 93 L132 87" fill="#FFFFFF"/>' +
        '<path d="M88 86 Q116 84 140 76" stroke="{furD}" stroke-width="2.4" ' + LINE + '/>' +
        '<circle cx="84" cy="46" r="11" fill="{fur}"/><circle cx="104" cy="46" r="10" fill="{fur}"/>' +
        '<circle cx="136" cy="70" r="1.8" fill="{ink}"/><circle cx="131" cy="68" r="1.8" fill="{ink}"/>' +
        '<path d="M58 98 Q82 110 108 96 L106 104 Q82 118 60 106 Z" fill="{p}"/>', v) +
        eye(86, 47, 7) + eye(105, 47, 6.5) +
        T('<ellipse cx="62" cy="140" rx="12" ry="6" fill="{furD}"/><ellipse cx="92" cy="141" rx="12" ry="6" fill="{furD}"/>', v);
    },
    imp: function (v) {
      return T('<path d="M44 120 Q20 128 24 104" stroke="{pD}" stroke-width="5" ' + LINE + '/><path d="M17 104 L31 99 L26 111 Z" fill="{pD}"/>' +
        '<path d="M60 66 Q48 46 58 34 Q62 52 72 60 Z" fill="{s}"/><path d="M104 62 Q114 42 108 30 Q100 48 92 58 Z" fill="{s}"/>' +
        '<ellipse cx="80" cy="100" rx="40" ry="42" fill="url(#{u}p)"/>' +
        '<ellipse cx="84" cy="118" rx="22" ry="18" fill="{pL}" opacity=".7"/>', v) +
        eye(84, 88, 9.5) + eye(106, 87, 9) +
        T('<path d="M86 103 Q97 116 110 102 Z" fill="{ink}"/><path d="M92 108 Q97 112 103 108" stroke="#FF7A8A" stroke-width="3" ' + LINE + '/>' +
        '<ellipse cx="66" cy="140" rx="10" ry="6" fill="{pD}"/><ellipse cx="92" cy="141" rx="10" ry="6" fill="{pD}"/>', v) + cheek(78, 100) + cheek(116, 99);
    }
  };
  ART.bee = ART.yellowjacket;

  var PROPS = {
    pennant: '<path d="M134 44 L134 128" stroke="#8B5E3C" stroke-width="3.5" ' + LINE + '/><path d="M136 46 L158 58 L136 70 Z" fill="{s}"/><path d="M136 53 L148 58 L136 63 Z" fill="{p}"/><circle cx="134" cy="43" r="3" fill="#F6C343"/>',
    sparkler: '<path d="M128 128 L140 60" stroke="#9CA3AF" stroke-width="3" ' + LINE + '/><g stroke="#FDE68A" stroke-width="2.4" ' + LINE + '><path d="M141 56 L141 40 M141 56 L153 46 M141 56 L156 58 M141 56 L151 68 M141 56 L130 46 M141 56 L128 60"/></g><circle cx="141" cy="56" r="4" fill="#FFFFFF"/>'
  };

  function svg(art, pal, opts) {
    opts = opts || {}; pal = pal || {};
    var p = ok(pal.p, '#F97316'), s = ok(pal.s, '#374151'), a = ok(pal.a, s), fur = ok(pal.fur, p);
    var u = 'cvm' + (++uid) + '_', f = ART[art] ? art : 'owl';
    var v = { u: u, p: p, s: s, a: a, fur: fur, pD: mix(p, '#000000', 0.22), pL: mix(p, '#FFFFFF', 0.35), sD: mix(s, '#000000', 0.25), sL: mix(s, '#FFFFFF', 0.35),
      furD: mix(fur, '#000000', 0.22), furL: mix(fur, '#FFFFFF', lum(fur) > 0.6 ? 0.55 : 0.4), ink: INK, cream: CREAM, beak: BEAK, skin: SKIN, skinD: SKIN_D };
    var g = function (id, base, light) { return '<radialGradient id="' + u + id + '" cx=".36" cy=".28" r=".9"><stop offset="0" stop-color="' + light + '"/><stop offset=".7" stop-color="' + base + '"/><stop offset="1" stop-color="' + mix(base, '#000000', 0.16) + '"/></radialGradient>'; };
    var defs = '<defs>' + g('p', p, v.pL) + g('s', s, v.sL) + g('f', fur, mix(fur, '#FFFFFF', 0.3)) +
      (opts.mini ? '' : '<filter id="' + u + 'sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity=".22"/></filter>') + '</defs>';
    var body = ART[f](v, { scarf: !!opts.scarf, glasses: !!opts.glasses, stripes: !!opts.stripes });
    if (opts.prop && PROPS[opts.prop]) body += T(PROPS[opts.prop], v);
    var inner = '<ellipse cx="80" cy="148" rx="40" ry="5.5" fill="#000" opacity=".14"/><g' + (opts.mini ? '' : ' filter="url(#' + u + 'sh)"') + '>' + body + '</g>';
    if (opts.facing === 'left') inner = '<g transform="translate(160 0) scale(-1 1)">' + inner + '</g>';
    return '<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + defs + inner + '</svg>';
  }

  window.CaravanMascots = { svg: svg, arts: Object.keys(ART), props: Object.keys(PROPS), mix: mix, lum: lum };
})();
