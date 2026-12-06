# Builds redesign/99-skins.css: 20 visual designs ("skins") for Caravan v2. Design only: colours, type, shapes, header,
# cards, buttons, chips and the phone tab bar. No page, feature or data changes. Pick one with ?skin=1..20 (?skin=0 = classic).
import json, os
D = os.path.dirname(os.path.abspath(__file__))
S = [
 # n, name, fonts(google), display, body, bg, card, ink, mute, rule, primary, on_primary, accent, head_bg, head_ink, radius, border, shadow, extra
 (1,'Clean Bento','Plus+Jakarta+Sans:wght@500;700;800','Plus Jakarta Sans','Plus Jakarta Sans','#F6F7F9','#FFFFFF','#0F172A','#64748B','#E5E7EB','#0F172A','#FFFFFF','#10B981','#FFFFFF','#0F172A','24px','1px solid #E5E7EB','none',''),
 (2,'Midnight','Inter:wght@500;700;800','Inter','Inter','#0B1220','#131C2E','#E6ECF7','#93A1B8','#22304A','#7C9CFF','#0B1220','#F6C342','#0B1220','#E6ECF7','18px','1px solid #22304A','0 10px 30px -18px rgba(0,0,0,.8)',''),
 (3,'Terracotta','DM+Serif+Display&family=DM+Sans:wght@500;700','DM Serif Display','DM Sans','#F5EDE3','#FFF9F2','#3B2418','#7A5C4B','#E6D3C1','#C0583A','#FFFFFF','#2F6F5E','#C0583A','#FFF9F2','14px','1px solid #E6D3C1','0 6px 18px -12px rgba(92,48,24,.35)',''),
 (4,'Neo-Brutalist','Archivo+Black&family=Archivo:wght@500;700','Archivo Black','Archivo','#FFF6D6','#FFFFFF','#111111','#333333','#111111','#FF4F1F','#111111','#3E5BFF','#FFE14D','#111111','6px','3px solid #111111','6px 6px 0 #111111','html[data-skin="4"] .btn{border:3px solid #111!important}'),
 (5,'Aurora Glass','Outfit:wght@500;700;800','Outfit','Outfit','linear-gradient(135deg,#C7D2FE 0%,#FBCFE8 50%,#A7F3D0 100%)','rgba(255,255,255,.55)','#1E1B4B','#4C4A72','rgba(255,255,255,.7)','#6D28D9','#FFFFFF','#EC4899','rgba(255,255,255,.45)','#1E1B4B','26px','1px solid rgba(255,255,255,.7)','0 20px 40px -24px rgba(76,29,149,.45)','html[data-skin="5"] .card,html[data-skin="5"] .sheet,html[data-skin="5"] .hm-card,html[data-skin="5"] .item{-webkit-backdrop-filter:blur(18px)!important;backdrop-filter:blur(18px)!important}'),
 (6,'Editorial','Fraunces:opsz,wght@9..144,600;9..144,800&family=Source+Serif+4:wght@400;600','Fraunces','Source Serif 4','#FBF8F1','#FFFDF8','#1C1A17','#6B655C','#D9D2C3','#1C1A17','#FBF8F1','#B3261E','#FBF8F1','#1C1A17','2px','1px solid #D9D2C3','none','html[data-skin="6"] .app-head{border-bottom:3px double #1C1A17!important}'),
 (7,'Mint Fresh','Nunito:wght@600;800;900','Nunito','Nunito','#EFFAF6','#FFFFFF','#0F3D33','#4D7A6E','#CFEDE3','#14B8A6','#FFFFFF','#F97316','#14B8A6','#FFFFFF','20px','1px solid #CFEDE3','0 8px 20px -14px rgba(20,184,166,.45)',''),
 (8,'Sunset Pop','Poppins:wght@500;700;800','Poppins','Poppins','#FFF4EE','#FFFFFF','#2A1033','#7A5A73','#FFD9CC','linear-gradient(135deg,#FF6B35,#E83F8B)','#FFFFFF','#7B2FF7','linear-gradient(90deg,#FF6B35,#E83F8B)','#FFFFFF','22px','1px solid #FFD9CC','0 12px 28px -18px rgba(232,63,139,.5)',''),
 (9,'Swiss Mono','Inter+Tight:wght@500;700;900','Inter Tight','Inter Tight','#FFFFFF','#FFFFFF','#000000','#555555','#000000','#000000','#FFFFFF','#E30613','#FFFFFF','#000000','0px','1px solid #000000','none','html[data-skin="9"] h1,html[data-skin="9"] h2{text-transform:uppercase;letter-spacing:-.01em}'),
 (10,'Ocean','Manrope:wght@500;700;800','Manrope','Manrope','#EEF5FB','#FFFFFF','#0B2A45','#56708A','#D3E3F1','#1570C7','#FFFFFF','#00A3A3','#0B2A45','#FFFFFF','18px','1px solid #D3E3F1','0 8px 22px -16px rgba(21,112,199,.45)',''),
 (11,'Forest','Lora:wght@600;700&family=Work+Sans:wght@500;700','Lora','Work Sans','#F3F1E7','#FFFEF8','#1F3324','#5E6E5F','#D9DCCB','#2E5E3E','#FFFFFF','#C08A2C','#1F3324','#F3F1E7','12px','1px solid #D9DCCB','0 6px 16px -12px rgba(31,51,36,.4)',''),
 (12,'Lavender','Quicksand:wght@600;700','Quicksand','Quicksand','#F6F3FF','#FFFFFF','#2E2452','#6E6694','#E4DDFB','#8B5CF6','#FFFFFF','#F472B6','#FFFFFF','#2E2452','30px','1px solid #E4DDFB','0 10px 26px -18px rgba(139,92,246,.45)',''),
 (13,'Retro 70s','Righteous&family=Rubik:wght@500;700','Righteous','Rubik','#F7E9CF','#FFF6E5','#3D2314','#7D5A3C','#E3C99A','#D9731F','#FFF6E5','#2C7A6B','#8C3B1F','#F7E9CF','28px','2px solid #3D2314','4px 4px 0 #E3A33B',''),
 (14,'Cyber Neon','Space+Grotesk:wght@500;700','Space Grotesk','Space Grotesk','#05060A','#0D1018','#E7FFF6','#8DA3A0','#1C2A2A','#00FFA3','#05060A','#FF2E97','#05060A','#00FFA3','10px','1px solid #1C3B34','0 0 22px -6px rgba(0,255,163,.35)','html[data-skin="14"] h1,html[data-skin="14"] h2{text-shadow:0 0 18px rgba(0,255,163,.35)}'),
 (15,'Kyoto Minimal','Noto+Serif+JP:wght@500;700&family=Noto+Sans+JP:wght@400;700','Noto Serif JP','Noto Sans JP','#F7F5F0','#FFFFFF','#1F2A44','#6B7280','#E3DFD6','#1F2A44','#FFFFFF','#C2410C','#F7F5F0','#1F2A44','4px','1px solid #E3DFD6','none',''),
 (16,'Candy','Baloo+2:wght@600;800','Baloo 2','Baloo 2','#FFF0F6','#FFFFFF','#3A1D4D','#8A6A99','#FFD1E6','#FF3E8A','#FFFFFF','#2EC4F1','#FFD23F','#3A1D4D','32px','2px solid #FFD1E6','0 8px 0 -2px #FFD1E6',''),
 (17,'Corporate Slate','IBM+Plex+Sans:wght@500;600;700','IBM Plex Sans','IBM Plex Sans','#F2F4F7','#FFFFFF','#101828','#667085','#D0D5DD','#2F54EB','#FFFFFF','#12B76A','#101828','#FFFFFF','8px','1px solid #D0D5DD','0 1px 2px rgba(16,24,40,.06)',''),
 (18,'Desert Sand','Cormorant+Garamond:wght@600;700&family=Karla:wght@500;700','Cormorant Garamond','Karla','#F4EBDD','#FBF6EE','#3A2E1F','#7C6A55','#E2D3BA','#B08436','#FFFFFF','#5B7B7A','#3A2E1F','#F4EBDD','16px','1px solid #E2D3BA','0 8px 20px -16px rgba(58,46,31,.4)',''),
 (19,'High Contrast','Atkinson+Hyperlegible:wght@400;700','Atkinson Hyperlegible','Atkinson Hyperlegible','#000000','#000000','#FFFFFF','#E5E5E5','#FFFFFF','#FFE500','#000000','#00E5FF','#000000','#FFE500','12px','2px solid #FFFFFF','none','html[data-skin="19"] a{color:#FFE500!important}'),
 (20,'Global Mosaic','Sora:wght@500;700;800','Sora','Sora','#FBF7F0','#FFFFFF','#1A1A2E','#5D5D73','#EADFCF','#0F766E','#FFFFFF','#E11D48','#1A1A2E','#FBF7F0','20px','1px solid #EADFCF','0 10px 24px -18px rgba(26,26,46,.4)','html[data-skin="20"] body{background-image:radial-gradient(circle at 12px 12px,rgba(225,29,72,.10) 2px,transparent 2.5px),radial-gradient(circle at 36px 36px,rgba(15,118,110,.10) 2px,transparent 2.5px)!important;background-size:48px 48px!important}'),
]
out = ['/* 99-skins.css: 20 visual designs for Caravan v2. GENERATED by skins/make_skins.py — edit that file, not this one.',
       '   Design only: colours, type, shapes. Every page, feature and button is the same. Pick with ?skin=N (0 = classic). */']
meta = {}
for n, name, gf, disp, body, bg, card, ink, mute, rule, pri, onpri, acc, hbg, hink, rad, border, shadow, extra in S:
    k = f'html[data-skin="{n}"]'
    solid = bg if not bg.startswith('linear') else card
    out.append(f'/* {n}. {name} */')
    out.append(f'{k}{{--paper:{solid};--sheet:{solid};--card:{card};--ink:{ink};--mute:{mute};--rule:{rule};--blue:{ink};--blue-deep:{ink};--blue-ink:{ink};--red:{acc};--red-deep:{acc};--gold:{acc};'
               f'--display:"{disp}",system-ui,sans-serif;--body:"{body}",system-ui,sans-serif;--sk-pri:{pri};--sk-on:{onpri};--sk-acc:{acc};--sk-rad:{rad}}}')
    out.append(f'{k} body{{background:{bg}!important;background-attachment:fixed!important;color:{ink}!important;font-family:var(--body)!important}}')
    out.append(f'{k} #amb,{k} .chevrons{{display:none!important}}')
    out.append(f'{k} .app-head{{background:{hbg}!important;color:{hink}!important;border-bottom:{border}!important;box-shadow:none!important}}')
    out.append(f'{k} .app-head .word,{k} .app-head .tabs a,{k} .app-head .who,{k} .app-head .who span,{k} .app-head .hmsg,{k} .app-head [data-bell]{{color:{hink}!important}}')
    out.append(f'{k} .app-head .word span{{color:{acc}!important}}')
    out.append(f'{k} .app-head .tabs a[aria-current="page"]{{background:{hink}!important;color:{hbg if not hbg.startswith("linear") and not hbg.startswith("rgba") else card}!important;border-radius:999px;box-shadow:none!important}}')
    out.append(f'{k} .app-head .tabs a[aria-current="page"]::after{{display:none!important}}')
    out.append(f'{k} .cbpill{{background:{pri}!important;color:{onpri}!important;box-shadow:none!important;border:0!important}}')
    surf = ','.join(f'{k} {s}' for s in ['.card','.sheet','.hm-card','.item','.svc','.mklive','.rd-fn','.mk-empty','.rd-ftabs','.np-card','.amb-glass','.amb-glass-in','.evd'])
    out.append(f'{surf}{{background:{card}!important;border:{border}!important;border-radius:{rad}!important;box-shadow:{shadow}!important;color:{ink}}}')
    out.append(f'{k} h1,{k} h2,{k} h3,{k} .pagehead h1{{font-family:var(--display)!important;color:{ink}!important}}')
    out.append(f'{k} p,{k} small,{k} .hint,{k} .rd-note{{color:inherit}}')
    out.append(f'{k} .btn{{background:{pri}!important;color:{onpri}!important;border-radius:{rad if rad not in ("0px","2px","4px") else rad}!important;box-shadow:none!important;font-family:var(--body)!important}}')
    out.append(f'{k} .btn.ghost{{background:transparent!important;color:{ink}!important;border:{border}!important}}')
    out.append(f'{k} .chip,{k} .rd-toggle,{k} .seg{{background:{card}!important;color:{ink}!important;border:{border}!important;box-shadow:none!important;border-radius:999px!important}}')
    out.append(f'{k} .chip[aria-pressed="true"],{k} .rd-toggle[aria-pressed="true"],{k} .seg button[aria-pressed="true"],{k} .seg [aria-selected="true"]{{background:{pri}!important;color:{onpri}!important;border-color:transparent!important}}')
    out.append(f'{k} .tag{{border-radius:999px}}')
    out.append(f'{k} .rd-link,{k} .linkbtn{{color:{ink}!important}}')
    out.append(f'{k} .bnav{{background:{card}!important;border-top:{border}!important;box-shadow:{shadow if shadow!="none" else "0 -1px 0 "+rule}!important}}')
    out.append(f'{k} .bnav a{{color:{mute}!important}}{k} .bnav a[aria-current="page"]{{color:{ink}!important}}')
    out.append(f'{k} .bnav .mn-plus{{background:{pri}!important;color:{onpri}!important;box-shadow:none!important}}')
    out.append(f'{k} .mdock.closed .mrail2{{background:{hbg if not hbg.startswith("rgba") else ink}!important;border-radius:{rad}!important}}')
    out.append(f'{k} .price,{k} .num{{font-variant-numeric:tabular-nums}}')
    out.append(f'{k} .mback{{background:{solid}!important;color:{ink}!important;border-bottom:1px solid {rule}!important}}')
    out.append(f'{k} .evmi,{k} .tag{{background:color-mix(in srgb,{acc} 16%,{card})!important;color:{ink}!important;border-color:transparent!important}}')
    if extra: out.append(extra)
    meta[n] = {'name': name, 'font': gf}
open(os.path.join(D, '..', 'redesign', '99-skins.css'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')
open(os.path.join(D, 'skins.json'), 'w', encoding='utf-8').write(json.dumps(meta, indent=1))
print('wrote', len(S), 'skins')
