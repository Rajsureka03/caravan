/* Caravan: motion for Sign up / Log in (Nov 8, 2026). Progressive enhancement of the existing page ([data-cv-auth] in
   index.html): no markup or sign-in logic changes, and if this file doesn't load the page works exactly as before.
   - Ambient: slow-drifting warm glow orbs behind the brown panel and a faint one behind the form.
   - Headline: "before you land." cycles with "before you pack." and "before day one." (fade and slide down).
   - Ask Caravan card: a short chat cycling through real F-1 questions: question bubble, "Checking official sources…", the answer
     streams in word by word, then its official source and the rating row. Dots show which question is playing.
   - Tabs: a white pill slides between Sign up and Log in.
   - Product preview cards on the panel (an answer with its official source, a verified student, "Was this helpful?"),
     floating gently and tilting with the pointer. They're illustrations of the product, not live numbers.
   - Fields: focus ring grows in, label lifts and turns orange.
   - Buttons: lift on hover, press down on click, spinner while "Logging in…", check mark when you get in.
   - Sign up <-> Log in: the form fades and slides in from the side of the tab you picked.
   - Errors: the field (or the form) gives a short polite shake, once per new error.
   Everything respects prefers-reduced-motion (no drift, tilt, typing or shake; plain fades only). */
(function () {
  'use strict';
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  var CSS = '' +
    /* ambient panel */
    '[data-cv-auth]>section{position:relative;overflow:hidden;isolation:isolate}' +
    '[data-cv-auth]>section>*{position:relative;z-index:1}' +
    '[data-cv-auth] .cvx-amb{position:absolute!important;inset:0;z-index:0!important;pointer-events:none;overflow:hidden}' +
    '[data-cv-auth] .cvx-orb{position:absolute;border-radius:50%;filter:blur(60px);opacity:.55;will-change:transform}' +
    '[data-cv-auth] .cvx-orb.a{width:420px;height:420px;left:-120px;top:-80px;background:radial-gradient(circle,#F59E0B 0%,rgba(245,158,11,0) 70%);animation:cvx-drift-a 22s ease-in-out infinite alternate}' +
    '[data-cv-auth] .cvx-orb.b{width:380px;height:380px;right:-140px;top:38%;background:radial-gradient(circle,#C2410C 0%,rgba(194,65,12,0) 70%);opacity:.6;animation:cvx-drift-b 26s ease-in-out infinite alternate}' +
    '[data-cv-auth] .cvx-orb.c{width:320px;height:320px;left:10%;bottom:-140px;background:radial-gradient(circle,#BE6A4B 0%,rgba(190,106,75,0) 70%);opacity:.45;animation:cvx-drift-c 30s ease-in-out infinite alternate}' +
    '[data-cv-auth] .cvx-grid{position:absolute;inset:0;background-image:radial-gradient(rgba(251,243,232,.08) 1px,transparent 1px);background-size:22px 22px;mask-image:radial-gradient(80% 70% at 30% 40%,#000,transparent);-webkit-mask-image:radial-gradient(80% 70% at 30% 40%,#000,transparent)}' +
    '@keyframes cvx-drift-a{to{transform:translate(90px,70px) scale(1.12)}}@keyframes cvx-drift-b{to{transform:translate(-80px,-60px) scale(.92)}}@keyframes cvx-drift-c{to{transform:translate(70px,-50px) scale(1.1)}}' +
    '[data-cv-auth]>main{position:relative;isolation:isolate}' +
    '[data-cv-auth] .cvx-glow{position:absolute;z-index:-1;width:520px;height:520px;right:-160px;top:-180px;border-radius:50%;pointer-events:none;background:radial-gradient(circle,rgba(251,191,36,.18) 0%,rgba(194,65,12,.06) 45%,transparent 70%);filter:blur(10px);animation:cvx-drift-b 28s ease-in-out infinite alternate}' +
    /* preview cards */
    '[data-cv-auth] .cvx-cards{position:relative;height:250px;max-width:440px;width:100%;perspective:900px}' +
    '[data-cv-auth] .cvx-card{position:absolute;box-sizing:border-box;padding:14px 16px;border-radius:16px;background:rgba(43,33,28,.55);border:1px solid rgba(251,243,232,.14);box-shadow:0 24px 50px -24px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#FBF3E8;font:500 13px/1.45 Figtree,system-ui,sans-serif;transform:translate3d(var(--px,0px),var(--py,0px),0) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .5s cubic-bezier(.2,.9,.3,1)}' +
    '[data-cv-auth] .cvx-card>.f{animation:cvx-float 7s ease-in-out infinite}' +
    '[data-cv-auth] .cvx-card.ans{left:0;top:0;width:min(100%,330px);animation-delay:.15s}[data-cv-auth] .cvx-card.ans>.f{animation-delay:-1s}' +
    '[data-cv-auth] .cvx-card.stu{right:0;top:272px;width:min(78%,240px);padding:10px 14px;animation-delay:.35s}[data-cv-auth] .cvx-card.stu>.f{animation-delay:-3.5s}' +
    '[data-cv-auth] .cvx-hr{height:1px;margin:10px 0 8px;background:rgba(251,243,232,.12)}[data-cv-auth] .cvx-rate{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;color:#D6C3AE}[data-cv-auth] .cvx-rate .cvx-thumbs{margin:0}' +
    '@keyframes cvx-card-in{from{opacity:0;translate:0 14px}to{opacity:1;translate:0 0}}@keyframes cvx-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}' +
    '[data-cv-auth] .cvx-k{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#FBBF24;margin-bottom:6px}' +
    '[data-cv-auth] .cvx-q{display:flex;align-items:center;min-height:38px;padding:0 12px;border-radius:10px;background:rgba(251,243,232,.07);border:1px solid rgba(251,243,232,.14);color:#FBF3E8}' +
    '[data-cv-auth] .cvx-k{justify-content:space-between}[data-cv-auth] .cvx-dots{display:flex;gap:4px}[data-cv-auth] .cvx-dots i{width:5px;height:5px;border-radius:3px;background:rgba(251,243,232,.25);transition:width .3s,background-color .3s}[data-cv-auth] .cvx-dots i.on{width:14px;background:#FBBF24}' +
    '[data-cv-auth] .cvx-chat{display:flex;flex-direction:column;gap:7px;height:172px}' +
    '[data-cv-auth] .cvx-ans[hidden]{display:none}[data-cv-auth] .cvx-lead{font-weight:600}' +
    '[data-cv-auth] .cvx-w{display:inline-block;opacity:0;filter:blur(3px);transform:translateY(4px);transition:opacity .3s ease-out,filter .3s ease-out,transform .35s cubic-bezier(.2,.9,.3,1)}[data-cv-auth] .cvx-w.in{opacity:1;filter:none;transform:none}' +
    '[data-cv-auth] .cvx-pts{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;font-weight:500;font-size:12.5px;color:#EADBC8}' +
    '[data-cv-auth] .cvx-pts li{display:flex;align-items:flex-start;gap:6px;opacity:0;transform:translateX(-10px);transition:opacity .35s ease-out,transform .45s cubic-bezier(.2,1.25,.4,1)}[data-cv-auth] .cvx-pts li.in{opacity:1;transform:none}' +
    '[data-cv-auth] .cvx-pts li>svg{flex:0 0 auto;margin-top:3px;color:#34D399;transform:scale(0);transition:transform .35s .15s cubic-bezier(.2,1.6,.4,1)}[data-cv-auth] .cvx-pts li.in>svg{transform:scale(1)}' +
    '[data-cv-auth] .cvx-key{font-weight:700;color:#fff;padding:0 2px;margin:0 -2px;border-radius:4px;background:linear-gradient(rgba(251,191,36,.2),rgba(251,191,36,.2)) no-repeat 0 100%/0% 100%;transition:background-size .55s cubic-bezier(.6,0,.2,1),color .3s}[data-cv-auth] .cvx-key.in{background-size:100% 100%;color:#FDE68A}' +
    '[data-cv-auth] .cvx-msg{max-width:88%;padding:7px 11px;border-radius:14px;line-height:1.4;opacity:0;transform:translateY(8px) scale(.96);transition:opacity .35s ease-out,transform .45s cubic-bezier(.2,1.2,.4,1)}[data-cv-auth] .cvx-msg.in{opacity:1;transform:none}' +
    '[data-cv-auth] .cvx-msg.me{align-self:flex-end;background:#C2410C;color:#fff;border-bottom-right-radius:5px;transform-origin:right bottom}' +
    '[data-cv-auth] .cvx-msg.bot{align-self:flex-start;background:rgba(251,243,232,.09);border:1px solid rgba(251,243,232,.14);color:#fff;font-weight:600;border-bottom-left-radius:5px;transform-origin:left bottom}' +
    '[data-cv-auth] .cvx-think{display:inline-flex;align-items:center;gap:3px;font-weight:500;color:#D6C3AE}[data-cv-auth] .cvx-think[hidden]{display:none}[data-cv-auth] .cvx-think span{margin-left:6px;font-size:12px}' +
    '[data-cv-auth] .cvx-think b{width:5px;height:5px;border-radius:50%;background:#FBBF24;animation:cvx-bob 1.1s ease-in-out infinite}[data-cv-auth] .cvx-think b:nth-child(2){animation-delay:.15s}[data-cv-auth] .cvx-think b:nth-child(3){animation-delay:.3s}' +
    '@keyframes cvx-bob{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-3px);opacity:1}}' +
    '[data-cv-auth] .cvx-chat .cvx-src{align-self:flex-start;margin-top:0;opacity:0;translate:0 6px;transition:opacity .35s ease-out,translate .4s cubic-bezier(.2,.9,.3,1)}[data-cv-auth] .cvx-chat .cvx-src.in{opacity:1;translate:0 0}' +
    '[data-cv-auth] .cvx-card.ans .cvx-rate{margin-top:10px;padding-top:8px;border-top:1px solid rgba(251,243,232,.12);opacity:.35;transition:opacity .35s}[data-cv-auth] .cvx-card.ans .cvx-rate.in{opacity:1}' +
    '[data-cv-auth] .cvx-rv{opacity:0;translate:0 10px;transition:opacity .45s ease-out,translate .5s cubic-bezier(.2,.9,.3,1)}[data-cv-auth] .cvx-rv.in{opacity:1;translate:0 0}' +
    '[data-cv-auth] .cvx-card.stu.cvx-rv{translate:0 16px}[data-cv-auth] .cvx-card.stu.cvx-rv.in{translate:0 0}' +
    '[data-cv-auth] .cvx-caret.off{visibility:hidden}' +
    /* rotating headline phrase */
    '[data-cv-auth] .cvx-rot{display:grid;margin-top:.02em;overflow:hidden;padding:0 .12em .1em 0;margin-bottom:-.1em}[data-cv-auth] .cvx-rot>span{grid-area:1/1;opacity:0;transform:translateY(-.45em);transition:opacity .45s ease-out,transform .55s cubic-bezier(.2,.9,.3,1)}' +
    '[data-cv-auth] .cvx-rot>span.on{opacity:1;transform:none}[data-cv-auth] .cvx-rot>span.out{opacity:0;transform:translateY(.45em)}[data-cv-auth] .cvx-rot em{font-style:italic;color:#FBBF24}' +
    '@media (min-width:1200px){[data-cv-auth]>section{flex-basis:420px!important}}[data-cv-auth]>section h1{font-size:clamp(38px,3.3vw,46px)!important}' +
    '[data-cv-auth] .cvx-caret{display:inline-block;width:2px;height:1em;margin-left:1px;vertical-align:-2px;background:#FBBF24;animation:cvx-blink 1s steps(1) infinite}@keyframes cvx-blink{50%{opacity:0}}' +
    '[data-cv-auth] .cvx-src{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:3px 9px;border-radius:999px;background:rgba(52,211,153,.14);border:1px solid rgba(52,211,153,.35);color:#A7F3D0;font-size:11.5px;font-weight:600}' +
    '[data-cv-auth] .cvx-row{display:flex;align-items:center;gap:10px}[data-cv-auth] .cvx-av{flex:0 0 36px;height:36px;border-radius:50%;display:grid;place-items:center;background:#7C2D12;color:#FDE68A;font-weight:700;font-size:13px;box-shadow:0 0 0 2px rgba(251,191,36,.5)}' +
    '[data-cv-auth] .cvx-nm{font-weight:700;color:#fff}[data-cv-auth] .cvx-sub{font-size:12px;color:#D6C3AE}' +
    '[data-cv-auth] .cvx-ver{display:inline-flex;align-items:center;gap:4px;margin-top:8px;font-size:11.5px;font-weight:700;color:#FBBF24}' +
    '[data-cv-auth] .cvx-thumbs{display:flex;gap:8px;margin-top:8px}[data-cv-auth] .cvx-th{display:grid;place-items:center;width:34px;height:26px;border-radius:10px;border:1px solid rgba(251,243,232,.2);background:rgba(251,243,232,.06);font-size:15px;transition:background .3s,border-color .3s,transform .3s}' +
    '[data-cv-auth] .cvx-th.on{background:rgba(251,191,36,.22);border-color:#FBBF24;transform:scale(1.08)}[data-cv-auth] .cvx-note{margin-top:8px;font-size:12px;color:#D6C3AE}' +
    '[data-cv-auth] .cvx-cards{height:362px;flex:0 0 auto}' +
    '@media (min-width:941px){[data-cv-auth]>section{position:sticky!important;top:0;align-self:flex-start;height:100vh;gap:24px!important}}' +
    '@media (min-width:941px) and (min-height:680px){[data-cv-auth] .cvx-bullets{display:none!important}}' +
    '@media (max-width:940px),(max-height:679px){[data-cv-auth] .cvx-cards{display:none}}' +
    '@media (min-width:941px) and (min-height:680px) and (max-height:819px){[data-cv-auth] .cvx-card.stu{display:none}[data-cv-auth] .cvx-cards{height:282px}}' +
    /* fields */
    '[data-cv-auth] main input:not([type=checkbox]):not([type=radio]),[data-cv-auth] main select,[data-cv-auth] main textarea{transition:border-color .2s ease-out,box-shadow .25s cubic-bezier(.2,.9,.3,1),background-color .2s,transform .25s cubic-bezier(.2,.9,.3,1)}' +
    '[data-cv-auth] main input:not([role=combobox]):not([type=checkbox]):focus,[data-cv-auth] main select:focus,[data-cv-auth] main textarea:focus{outline:none!important;border-color:#D97706!important;box-shadow:0 0 0 4px rgba(245,158,11,.2),0 12px 26px -14px rgba(217,119,6,.6)!important;transform:scale(1.01)}' +
    '[data-cv-auth] main div:has(> input[role=combobox]){transition:border-color .2s ease-out,box-shadow .25s cubic-bezier(.2,.9,.3,1),transform .25s cubic-bezier(.2,.9,.3,1)}' +
    '[data-cv-auth] main div:has(> input[role=combobox]:focus){border-color:#D97706!important;box-shadow:0 0 0 4px rgba(245,158,11,.2),0 12px 26px -14px rgba(217,119,6,.6)!important;transform:scale(1.01)}[data-cv-auth] main input[role=combobox]:focus{outline:none!important}' +
    '[data-cv-auth] main label{display:block;transition:color .2s ease-out,transform .25s cubic-bezier(.2,.9,.3,1);transform-origin:left center}' +
    '[data-cv-auth] main div:has(> input:focus)>label,[data-cv-auth] main div:has(> div input:focus)>label,[data-cv-auth] main div:has(> select:focus)>label{color:#B45309;transform:translateY(-2px)}' +
    /* buttons */
    '[data-cv-auth] button{transition:transform .15s ease-out,box-shadow .2s ease-out,background-color .2s,border-color .2s,color .2s}' +
    '[data-cv-auth] button:active:not(:disabled){transform:scale(.97)}' +
    '[data-cv-auth] .cvx-primary{position:relative;overflow:hidden}' +
    '[data-cv-auth] .cvx-primary:hover{box-shadow:0 12px 26px -12px rgba(194,65,12,.75);transform:translateY(-1px)}[data-cv-auth] .cvx-primary:active{transform:scale(.97)}' +
    '[data-cv-auth] .cvx-primary::after{content:"";position:absolute;top:0;bottom:0;left:-60%;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.22),transparent);transform:skewX(-20deg);transition:left .7s ease-out;pointer-events:none}[data-cv-auth] .cvx-primary:hover::after{left:120%}' +
    '[data-cv-auth] .cvx-primary{max-width:100%;transition:transform .15s ease-out,box-shadow .2s ease-out,max-width .45s cubic-bezier(.6,0,.2,1),border-radius .45s cubic-bezier(.6,0,.2,1),color .15s}' +
    '[data-cv-auth] .cvx-primary.cvx-busy{pointer-events:none;max-width:52px!important;width:52px;align-self:center;border-radius:26px!important;color:transparent!important;white-space:nowrap;box-shadow:0 10px 24px -10px rgba(194,65,12,.8)}' +
    '[data-cv-auth] .cvx-primary.cvx-busy::before{content:"";position:absolute;left:50%;top:50%;width:20px;height:20px;margin:-12px 0 0 -12px;border-radius:50%;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;animation:cvx-spin .7s linear infinite}@keyframes cvx-spin{to{transform:rotate(360deg)}}' +
    '[data-cv-auth] [role=tablist]{position:relative;isolation:isolate}[data-cv-auth] [role=tablist].cvx-has-pill [role=tab]{background:transparent!important;box-shadow:none!important;position:relative;z-index:1;transition:color .25s ease-out}' +
    '[data-cv-auth] .cvx-pill{position:absolute;z-index:0;top:4px;bottom:4px;left:var(--x,4px);width:var(--w,0px);border-radius:10px;background:#fff;box-shadow:0 1px 2px rgba(43,33,28,.08),0 6px 16px -8px rgba(43,33,28,.35);transition:left .38s cubic-bezier(.3,1.3,.5,1),width .38s cubic-bezier(.3,1.3,.5,1)}' +
    /* form swap + shake */
    '[data-cv-auth] .cvx-in-r{animation:cvx-in-r .38s cubic-bezier(.2,.9,.3,1) both}[data-cv-auth] .cvx-in-l{animation:cvx-in-l .38s cubic-bezier(.2,.9,.3,1) both}[data-cv-auth] .cvx-in-u{animation:cvx-in-u .38s cubic-bezier(.2,.9,.3,1) both}' +
    '@keyframes cvx-in-r{from{opacity:0;transform:translateX(28px)}}@keyframes cvx-in-l{from{opacity:0;transform:translateX(-28px)}}@keyframes cvx-in-u{from{opacity:0;transform:translateY(12px)}}' +
    '[data-cv-auth] .cvx-shake{animation:cvx-shake .6s cubic-bezier(.36,.07,.19,.97) both}@keyframes cvx-shake{0%{transform:translateX(0)}15%{transform:translateX(-9px)}30%{transform:translateX(7px)}45%{transform:translateX(-5px)}60%{transform:translateX(3px)}75%{transform:translateX(-1.5px)}100%{transform:translateX(0)}}' +
    /* success */
    '#cvx-ok{position:fixed;z-index:2147483000;display:grid;place-items:center;border-radius:50%;background:#C2410C;box-shadow:0 14px 34px -10px rgba(194,65,12,.8);pointer-events:none;animation:cvx-ok-pop .38s cubic-bezier(.2,1.4,.4,1) both,cvx-ok-burst .7s .85s cubic-bezier(.7,0,.3,1) forwards}' +
    '#cvx-ok path{stroke-dasharray:30;stroke-dashoffset:30;animation:cvx-draw .35s .2s ease-out forwards}' +
    '#cvx-ok-msg{position:fixed;z-index:2147483001;left:0;right:0;width:max-content;margin:0 auto;padding:6px 16px;border-radius:999px;background:#FDFBF7;box-shadow:0 10px 30px -12px rgba(0,0,0,.45);text-align:center;font:600 18px Newsreader,Georgia,serif;color:#1E293B;pointer-events:none;animation:cvx-in-u .35s .3s both,cvx-fadeout .3s .85s forwards}' +
    '@keyframes cvx-ok-pop{from{transform:scale(.6)}}@keyframes cvx-draw{to{stroke-dashoffset:0}}@keyframes cvx-ok-burst{to{transform:scale(var(--k,40));opacity:0}}@keyframes cvx-fadeout{to{opacity:0}}' +
    '@media (prefers-reduced-motion:reduce){[data-cv-auth] .cvx-orb,[data-cv-auth] .cvx-glow,[data-cv-auth] .cvx-card>.f,[data-cv-auth] .cvx-caret,[data-cv-auth] .cvx-shake,[data-cv-auth] .cvx-primary::after{animation:none!important}[data-cv-auth] .cvx-card{transition:none}[data-cv-auth] .cvx-in-r,[data-cv-auth] .cvx-in-l,[data-cv-auth] .cvx-in-u{animation:cvx-fade .2s both}@keyframes cvx-fade{from{opacity:0}}#cvx-ok path{animation:none;stroke-dashoffset:0}#cvx-ok{animation:cvx-fadeout .3s 1s forwards}[data-cv-auth] .cvx-rot>span,[data-cv-auth] .cvx-rv,[data-cv-auth] .cvx-msg,[data-cv-auth] .cvx-think b,[data-cv-auth] .cvx-pill,[data-cv-auth] .cvx-primary{transition:none!important}}';

  // Styles live only while the signup/login screen is showing (own id: caravan-verify.js / caravan-event-invites.js use 'cvx-css')
  function css() { if (!document.getElementById('cvx-auth-css')) document.head.appendChild(el('style', { id: 'cvx-auth-css', text: CSS })); }
  function uncss() { var st = document.getElementById('cvx-auth-css'); if (st && !document.querySelector('[data-cv-auth]') && !document.getElementById('cvx-ok')) st.remove(); }

  // ---------- ambient + cards (once per auth screen) ----------
  // Ask Caravan sample chats. **x** = key fact (bold, highlighted; numbers count up). No ice.gov: each answer names its own authority.
  var CHATS = [
    { q: 'Can I work on campus my first semester?', lead: 'Yes, starting your **first semester**.',
      pts: ['Up to **20 hrs/week** in session', '**Full-time** on official breaks', 'Hiring forms (**I-9**, SSN) via **DSO**'],
      src: 'Your school’s DSO · F-1 regulations' },
    { q: 'What do I bring to my visa interview?', lead: 'Pack these documents:',
      pts: ['Valid **passport** + **Form I-20**', '**DS-160** page + visa fee receipt', '**SEVIS** receipt + **proof of funds**'],
      src: 'travel.state.gov · U.S. Embassy' },
    { q: 'How much is the SEVIS fee?', lead: 'The F-1 I-901 fee is **$350**.',
      pts: ['Pay online at **fmjfee.com**', 'Pay **before** your visa interview', 'Bring the receipt to the interview'],
      src: 'DHS · fmjfee.com' },
    { q: 'How long can I stay after I graduate?', lead: 'You have a few options:',
      pts: ['**60-day** grace period after you finish', '**12 months** of OPT work permission', '**+24 months** STEM OPT extension'],
      src: 'uscis.gov' }
  ];
  // "**$350** fee" -> [text, <strong>] nodes; numbers inside <strong> carry data-n so they can count up
  function rich(str, wordSpans) {
    var out = [];
    str.split(/(\*\*[^*]+\*\*)/).forEach(function (seg) {
      if (!seg) return;
      var bold = seg.slice(0, 2) === '**', t = bold ? seg.slice(2, -2) : seg;
      if (bold) {
        var st = el('strong', { class: 'cvx-key', text: t }), m = t.match(/\d+/);
        if (m && /^[$+]?\d/.test(t)) { st.setAttribute('data-n', m[0]); st.setAttribute('data-t', t); }
        out.push(wordSpans ? el('span', { class: 'cvx-w' }, [st]) : st);
      } else if (wordSpans) {
        t.split(/(\s+)/).forEach(function (w) { if (!w) return; out.push(/^\s+$/.test(w) ? document.createTextNode(w) : el('span', { class: 'cvx-w', text: w })); });
      } else out.push(document.createTextNode(t));
    });
    return out;
  }
  function countUp(st) {
    var n = +st.getAttribute('data-n'), t = st.getAttribute('data-t'), steps = 14, i = 0;
    if (!n || n < 5) return;
    (function tick() { i++; st.textContent = t.replace(/\d+/, String(Math.round(n * i / steps))); if (i < steps) later(tick, 38); })();
  }
  var ICON_CHECK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function iconSpan(html) { var s = document.createElement('span'); s.innerHTML = html; return s.firstChild; }   // fixed markup only
  function cards() {
    var ans = el('div', { class: 'cvx-card ans' }, [el('div', { class: 'f' }, [
      el('div', { class: 'cvx-k' }, ['Ask Caravan', el('span', { class: 'cvx-dots' }, CHATS.map(function () { return el('i'); }))]),
      el('div', { class: 'cvx-chat' }, [
        el('div', { class: 'cvx-msg me' }),
        el('div', { class: 'cvx-msg bot' }, [el('span', { class: 'cvx-think' }, [el('b'), el('b'), el('b'), el('span', { text: 'Checking official sources…' })]), el('div', { class: 'cvx-ans' }, [el('div', { class: 'cvx-lead' }), el('ul', { class: 'cvx-pts' })])]),
        el('span', { class: 'cvx-src' }, [iconSpan(ICON_CHECK), el('span', { class: 'cvx-src-t' })])]),
      el('div', { class: 'cvx-rate' }, [el('span', { text: 'Was this helpful?' }), el('div', { class: 'cvx-thumbs' }, [el('span', { class: 'cvx-th up', text: '👍' }), el('span', { class: 'cvx-th', text: '👎' })])])])]);
    var stu = el('div', { class: 'cvx-card stu cvx-rv' }, [el('div', { class: 'f' }, [
      el('div', { class: 'cvx-row' }, [el('span', { class: 'cvx-av', text: 'PN' }), el('div', {}, [el('div', { class: 'cvx-nm', text: 'Priya N.' }), el('div', { class: 'cvx-sub', text: 'Current student · Georgia Tech' })])]),
      el('div', { class: 'cvx-ver' }, [iconSpan(ICON_CHECK), 'Verified student'])])]);
    return el('div', { class: 'cvx-cards', 'aria-hidden': 'true' }, [ans, stu]);
  }
  var timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  // Ask Caravan: a short chat that cycles through real questions (F-1 facts, each with its official source).
  function chatLoop(root) {
    var me = root.querySelector('.cvx-msg.me'), bot = root.querySelector('.cvx-msg.bot'), think = root.querySelector('.cvx-think'), ans = root.querySelector('.cvx-ans'),
      src = root.querySelector('.cvx-src'), srcT = root.querySelector('.cvx-src-t'), rate = root.querySelector('.cvx-rate'), th = root.querySelector('.cvx-th.up'),
      dots = root.querySelectorAll('.cvx-dots i'), stu = root.querySelector('.cvx-card.stu');
    if (!me) return;
    var lead = root.querySelector('.cvx-lead'), ul = root.querySelector('.cvx-pts');
    function fill(c) {
      me.textContent = c.q; srcT.textContent = 'Source · ' + c.src;
      lead.textContent = ''; rich(c.lead, true).forEach(function (n) { lead.appendChild(n); });
      ul.textContent = ''; c.pts.forEach(function (p) { ul.appendChild(el('li', {}, [iconSpan(ICON_CHECK), el('span', {}, rich(p))])); });
      [].forEach.call(dots, function (d, i) { d.classList.toggle('on', CHATS[i] === c); });
    }
    function showAll() { [].forEach.call(root.querySelectorAll('.cvx-w,.cvx-pts li,.cvx-key'), function (n) { n.classList.add('in'); }); }
    if (RM.matches) { fill(CHATS[0]); showAll(); [me, bot, src, rate, stu].forEach(function (n) { n.classList.add('in'); }); think.hidden = true; th.classList.add('on'); return; }
    var k = 0;
    (function round() {
      if (!document.contains(me)) return;
      var c = CHATS[k]; k = (k + 1) % CHATS.length;
      fill(c); think.hidden = false; ans.hidden = true; th.classList.remove('on');
      [me, bot, src, rate].forEach(function (n) { n.classList.remove('in'); });
      later(function () { me.classList.add('in'); }, 150);                                   // 1. the question pops in
      later(function () { bot.classList.add('in'); }, 750);                                  // 2. Caravan checks official sources
      var t0 = 1900, ws = lead.querySelectorAll('.cvx-w'), lis = ul.children;
      later(function () { think.hidden = true; ans.hidden = false; }, t0);
      [].forEach.call(ws, function (w, i) { later(function () { w.classList.add('in'); }, t0 + 40 + i * 85); });   // 3. the lead streams in word by word
      var tb = t0 + 40 + ws.length * 85 + 200;
      [].forEach.call(lis, function (li, i) {                                                // 4. each key fact slides in, its bold value highlights / counts up
        later(function () { li.classList.add('in'); }, tb + i * 520);
        later(function () { [].forEach.call(li.querySelectorAll('.cvx-key'), function (kk) { kk.classList.add('in'); countUp(kk); }); }, tb + i * 520 + 260);
      });
      later(function () { [].forEach.call(lead.querySelectorAll('.cvx-key'), function (kk) { kk.classList.add('in'); countUp(kk); }); }, tb - 150);
      var t1 = tb + lis.length * 520 + 150;
      later(function () { src.classList.add('in'); }, t1);                                   // 5. its official source
      later(function () { rate.classList.add('in'); stu.classList.add('in'); }, t1 + 250);
      later(function () { th.classList.add('on'); }, t1 + 1000);
      later(function () { [me, bot, src, rate].forEach(function (n) { n.classList.remove('in'); }); }, t1 + 4300);
      later(round, t1 + 4800);
    })();
  }
  // "Find your people <before you land.>" cycles: before you land / before you pack / before day one
  var PHRASES = [['before', ' you land.'], ['before', ' you pack.'], ['before', ' day one.']];
  function rotateHeadline(section) {
    var h1 = section.querySelector('h1'); if (!h1 || h1.querySelector('.cvx-rot')) return;
    var em = h1.querySelector('em'); if (!em) return;
    h1.setAttribute('aria-label', 'Find your people before you land.');
    while (em.nextSibling) h1.removeChild(em.nextSibling);
    var rot = el('span', { class: 'cvx-rot', 'aria-hidden': 'true' }, PHRASES.map(function (p, i) { return el('span', { class: i ? '' : 'on' }, [el('em', { text: p[0] }), p[1]]); }));
    h1.replaceChild(rot, em);
    // the words before the phrase: keep them, mark hidden from assistive tech (the h1 label says it all)
    [].slice.call(h1.childNodes).forEach(function (n) { if (n.nodeType === 3 && n.textContent.trim()) { var s2 = el('span', { 'aria-hidden': 'true', text: n.textContent.trim() }); h1.replaceChild(s2, n); } });
    if (RM.matches) return;
    var k = 0, items = rot.children;
    (function cycle() {
      later(function () {
        if (!document.contains(rot)) return;
        var cur = items[k]; k = (k + 1) % items.length; var nx = items[k];
        cur.classList.remove('on'); cur.classList.add('out');
        nx.classList.remove('out'); void nx.offsetWidth; nx.classList.add('on');
        later(function () { cur.classList.remove('out'); }, 600);
        cycle();
      }, 3200);
    })();
  }
  // Sliding pill behind the selected Sign up / Log in tab
  var pillPos = null;
  function pill(auth) {
    var list = auth.querySelector('main [role=tablist]'); if (!list) return;
    var sel = list.querySelector('[role=tab][aria-selected=true]'); if (!sel) return;
    var p = list.querySelector('.cvx-pill');
    if (!p) { p = el('span', { class: 'cvx-pill', 'aria-hidden': 'true' }); if (pillPos) { p.style.setProperty('--x', pillPos[0] + 'px'); p.style.setProperty('--w', pillPos[1] + 'px'); } list.insertBefore(p, list.firstChild); list.classList.add('cvx-has-pill'); }
    var x = sel.offsetLeft, w = sel.offsetWidth;
    if (!pillPos || pillPos[0] !== x || pillPos[1] !== w || p.style.getPropertyValue('--w') !== w + 'px') {
      pillPos = [x, w];
      requestAnimationFrame(function () { p.style.setProperty('--x', x + 'px'); p.style.setProperty('--w', w + 'px'); });
    }
  }
  function tilt(section, box) {
    if (RM.matches || !matchMedia('(pointer: fine)').matches) return;
    var raf = 0, cs = [].slice.call(box.querySelectorAll('.cvx-card')), depth = [14, 26];   // the answer card moves less than the student card: parallax
    section.addEventListener('pointermove', function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0; var r = section.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        cs.forEach(function (c, i) { c.style.setProperty('--px', (x * depth[i]).toFixed(1) + 'px'); c.style.setProperty('--py', (y * depth[i]).toFixed(1) + 'px'); c.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg'); });
      });
    });
    section.addEventListener('pointerleave', function () { cs.forEach(function (c) { ['--px', '--py', '--rx', '--ry'].forEach(function (p) { c.style.removeProperty(p); }); }); });
  }
  function decorate(auth) {
    var section = auth.querySelector(':scope > section'), main = auth.querySelector(':scope > main');
    if (section && !section.querySelector('.cvx-amb')) {
      section.insertBefore(el('div', { class: 'cvx-amb', 'aria-hidden': 'true' }, [el('div', { class: 'cvx-orb a' }), el('div', { class: 'cvx-orb b' }), el('div', { class: 'cvx-orb c' }), el('div', { class: 'cvx-grid' })]), section.firstChild);
      var blocks = [].slice.call(section.children).filter(function (c) { return !c.classList.contains('cvx-amb'); });
      var box = cards();
      if (blocks.length >= 3) { blocks[blocks.length - 1].classList.add('cvx-bullets'); section.insertBefore(box, blocks[blocks.length - 1]); } else section.appendChild(box);
      chatLoop(box); tilt(section, box); rotateHeadline(section);
    }
    if (main && !main.querySelector('.cvx-glow')) main.insertBefore(el('div', { class: 'cvx-glow', 'aria-hidden': 'true' }), main.firstChild);
  }

  // ---------- per-render enhancements ----------
  function isPrimary(b) { if (b.classList.contains('cvx-primary')) return true; return b.offsetHeight >= 48 && getComputedStyle(b).backgroundColor === 'rgb(194, 65, 12)'; }
  var lastHead = '', lastTab = '', errSeen = {}, lastPrimaryClick = 0, wasBusy = false, clickedBtn = null, errAfterClick = false, lastRect = null;
  function scan() {
    var auth = document.querySelector('[data-cv-auth]');
    if (!auth) return;
    decorate(auth); pill(auth);
    // Form swap: animate the panel whenever the heading changes (Sign up <-> Log in, forgot password, confirm email)
    var h = auth.querySelector('main h2'), head = h ? h.textContent.trim() : '';
    var sel = auth.querySelector('main [role=tab][aria-selected=true]'), tab = sel ? sel.textContent.trim() : '';
    if (h && head !== lastHead) {
      var panel = h.parentElement && h.parentElement.parentElement;
      if (lastHead && panel) {
        var cls = tab && lastTab && tab !== lastTab ? (tab === 'Log in' ? 'cvx-in-r' : 'cvx-in-l') : 'cvx-in-u';
        panel.classList.remove('cvx-in-r', 'cvx-in-l', 'cvx-in-u'); void panel.offsetWidth; panel.classList.add(cls);
        setTimeout(function () { panel.classList.remove(cls); }, 450);
      }
      lastHead = head; errSeen = {}; clickedBtn = null;
    }
    lastTab = tab;
    // Errors: shake the field (or the whole form for a sign-in error) once per new message
    var now = {}, shook = false;   // one shake per submit: the first field that needs fixing
    [].forEach.call(auth.querySelectorAll('main [role=alert], main span:not([aria-hidden])'), function (n) {
      if (n.getAttribute('role') !== 'alert' && (n.children.length || getComputedStyle(n).color !== 'rgb(185, 28, 28)')) return;
      var t = n.textContent.trim(); if (!t) return;
      var field = n.getAttribute('role') === 'alert' ? (h && h.parentElement && h.parentElement.parentElement) || n.closest('form') || n.parentElement : n.parentElement;
      var key = (field && (field.querySelector('input,select') || {}).id || 'form') + '|' + t;
      now[key] = 1;
      if (!errSeen[key]) errAfterClick = true;
      if (!errSeen[key] && field && !RM.matches && !shook) { shook = true; field.classList.remove('cvx-shake'); void field.offsetWidth; field.classList.add('cvx-shake'); setTimeout(function () { field.classList.remove('cvx-shake'); }, 650); }
    });
    errSeen = now;
    // Main buttons: shimmer on hover; morph into a spinner while signing in (after errors are read, so a failed check never flashes it)
    var busyNow = false;
    [].forEach.call(auth.querySelectorAll('main button'), function (b) {
      if (!isPrimary(b)) return;
      b.classList.add('cvx-primary');
      var busy = /…$/.test(b.textContent.trim()) || (b === clickedBtn && Date.now() - lastPrimaryClick < 4000 && !errAfterClick);
      b.classList.toggle('cvx-busy', busy); if (busy) { busyNow = true; b.setAttribute('aria-busy', 'true'); } else b.removeAttribute('aria-busy');
      if (b === clickedBtn || busy) { var r = b.getBoundingClientRect(); if (r.width) lastRect = r; }
    });
    wasBusy = busyNow || wasBusy;
  }
  function success() {   // the button (a spinner by now) becomes a check mark, then bursts open to reveal the app
    if (document.getElementById('cvx-ok')) return;
    var r = lastRect || { left: innerWidth / 2 - 26, top: innerHeight / 2 - 26, width: 52, height: 52 };
    var size = 52, cx = Math.min(Math.max(r.left + r.width / 2, 40), innerWidth - 40), cy = Math.min(Math.max(r.top + r.height / 2, 40), innerHeight - 90);
    var k = Math.ceil(2 * Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) / size) + 1;
    var ok = el('div', { id: 'cvx-ok', role: 'status', 'aria-label': 'Signed in', style: 'left:' + (cx - size / 2) + 'px;top:' + (cy - size / 2) + 'px;width:' + size + 'px;height:' + size + 'px;--k:' + k });
    ok.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';   // fixed markup only
    var nm = (function () { try { return (JSON.parse(localStorage.getItem('caravan.session') || '{}').first || ''); } catch (e) { return ''; } })();
    var msg = el('div', { id: 'cvx-ok-msg', 'aria-hidden': 'true', text: nm ? 'Welcome, ' + nm : 'You’re in', style: 'top:' + (cy + 40) + 'px' });
    document.body.appendChild(ok); document.body.appendChild(msg);
    setTimeout(function () { ok.remove(); msg.remove(); }, 1700);
  }

  var hadAuth = false, pend = false;
  function tick() {
    pend = false;
    var has = !!document.querySelector('[data-cv-auth]');
    if (has) { css(); scan(); }
    else if (hadAuth) {   // left the auth screen: if it was because they just submitted, celebrate briefly
      if (Date.now() - lastPrimaryClick < 20000) success();
      setTimeout(uncss, 1800);   // after the sign-in burst finishes
      timers.forEach(clearTimeout); timers = []; lastHead = ''; lastTab = ''; errSeen = {}; wasBusy = false; clickedBtn = null; lastRect = null; pillPos = null;
    }
    hadAuth = has;
  }
  function boot() {
    tick();
    new MutationObserver(function () { if (!pend) { pend = true; requestAnimationFrame(tick); } }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected'] });
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-cv-auth] button'); if (b && isPrimary(b)) { lastPrimaryClick = Date.now(); clickedBtn = b; errAfterClick = false; lastRect = b.getBoundingClientRect(); setTimeout(function () { if (!pend) { pend = true; requestAnimationFrame(tick); } }, 4100); } }, true);
    window.addEventListener('resize', function () { var a = document.querySelector('[data-cv-auth]'); if (a) { pillPos = null; pill(a); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
