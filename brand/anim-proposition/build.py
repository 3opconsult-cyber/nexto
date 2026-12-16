"""Proposition de présentation de PING : trois films montés avec les scènes EXISTANTES de brand/anim-courte (moteur, logo, polices, couleurs, tagline repris tels quels).
Dérivé de brand/anim-courte/build.py (copie réduite : seuls l'URL du QR final, le texte du lien et le bouton changent). Ne modifie aucun fichier existant.
Générer : `python3 brand/anim-proposition/build.py` -> public/proposition-tiktok.html, proposition-facebook.html, proposition-qr.html, proposition-presentation.html (choix)
et brand/anim-proposition/voix/*.srt. Les films sont en 9:16 (le moteur existant dessine en 540 x 960) ; un recadrage 4:5 est à prévoir pour le fil Facebook."""
import importlib.util
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
import scenarios as P  # noqa: E402

COURTE = HERE.parent / "anim-courte"
PRES = HERE.parent / "anim-presentation"
PUB = ROOT / "public"


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


bc = load("courte_build", COURTE / "build.py")   # fournit pres (polices, tête, lecteur), EXTRA_CSS, esc, srt_time
pres, SC = bc.pres, P.SC


def build(key, v):
    scenes, t0, srt = [], 0.0, []
    for n, s in enumerate(v["scenes"], 1):
        s = dict(s)
        s["sl"] = SC.split_sub(s["v"])
        vs = s.get("v0", 0.35)
        ve = s["d"] if n == len(v["scenes"]) else s["d"] - 0.25
        srt.append(f"{n}\n{bc.srt_time(t0 + vs)} --> {bc.srt_time(t0 + ve)}\n" + "\n".join(s["sl"]) + "\n")
        s["t0"] = t0
        scenes.append(s)
        t0 += s["d"]
    total = t0
    cfg = dict(scenes=scenes, voice="/brand/files/" + v["voice"], who=v["who"], code=v["code"], sequestre=False, urltext=v["urltext"])
    esc = bc.esc
    transcript = "".join(f"<li><b>{esc(' / '.join(' '.join(m['lines']) for m in s['msgs']))}</b> : {esc(s['v'])}</li>" for s in scenes)
    trans_html = ('\n    <details class="trans" id="transcript"><summary>Transcription (texte à l\'écran et voix off)</summary><ol>' + transcript + "</ol></details>")
    aria = (f"Proposition de film {v['title']} ({total:.0f} secondes, sous-titres activables). Scènes : " + " ".join(s["desc"] for s in scenes) + " Le paiement est présenté par virement, prix validé.")
    href = v["qr"] or f"/l/{v['code']}"
    cta = ('<div class="sub" id="sub" aria-hidden="true"></div>\n<div class="cta-wrap" id="cta"><a class="signup-cta" href="' + href
           + '" target="_blank" rel="noopener">Je m\'inscris</a></div>\n<script>if (window.top !== window) { var a = document.querySelector("#cta a"); a.target = "_top"; a.removeAttribute("rel"); }</script>\n')
    side = f"""  <aside class="side" id="side">
    <div class="eyebrow">Proposition à valider · {total:.1f} s · 9:16 · vitesse 1×</div>
    <h1>{esc(v['title'])}</h1>
    <p class="lead">{esc(v['lead'])} Un clic sur une scène pour y aller directement. Le bouton d'inscription n'apparaît que sur cette page.</p>
    <ol class="scenes" id="scenes"></ol>
    <p class="foot">Scènes, logo, polices, couleurs et tagline : ceux des vidéos existantes (brand/anim-courte). Version SANS séquestre (paiement par virement, prix validé). Rien n'est publié ni envoyé. Voix off : fichier <code>public/brand/files/{v['voice']}</code> (absent : la page reste muette).</p>
  </aside>
"""
    parts = [(PRES / "parts" / p).read_text() for p in ("a_head.html", "b_body.html", "c_helpers.js")]
    tail = (COURTE / "parts" / "e_courte.js").read_text().replace("%%CFG%%", json.dumps(cfg, ensure_ascii=False))
    assert "'nexto-eta.vercel.app/l/' + CFG.code" in tail
    tail = tail.replace("'nexto-eta.vercel.app/l/' + CFG.code", "CFG.urltext")
    src = "".join(parts) + tail
    src = src.replace('<div class="layout">', bc.EXTRA_CSS + '<div class="layout">', 1)
    src = src.replace("%%PLAYER_CONTROLS%%", "%%PLAYER_CONTROLS%%" + trans_html, 1)
    end, n = pres.qr_rects(v["qr"] or (pres.BASE + v["code"]))
    html = (src.replace("%%FONTS%%", pres.fonts).replace("%%TITLE%%", v["title"]).replace("%%ARIA%%", esc(aria).replace('"', "&quot;"))
            .replace("%%CTA%%", cta).replace("%%SIDE%%", side).replace("%%QR_END%%", end).replace("%%QR_END_SCALE%%", f"{156 / n:.4f}").replace("%%QR_N%%", str(n)))
    out = PUB / v["out"]
    out.write_text(pres.head + "<!-- PROPOSITION (15/12/2026) à valider : scènes de brand/anim-courte, version SANS séquestre -->\n" + pres.player.apply(html))
    (HERE / "voix").mkdir(exist_ok=True)
    (HERE / "voix" / (v["voice"].replace(".mp3", "") + ".srt")).write_text("\n".join(srt))
    print("écrit", out, f"{total:.1f} s")
    return total


CHOICE = """<title>PING : proposition de présentation vidéo</title>
<style>
%s
  :root{--night:#0B1F27; --panel:#12303B; --line:#1E4250; --teal:#12B39C; --green:#2FD06E; --gold:#F2A93B; --text:#EEF4F3; --soft:#9DB4BC;
    --display:'Quicksand','Trebuchet MS',sans-serif; --body:'Inter',system-ui,sans-serif; color-scheme:dark;}
  *{box-sizing:border-box;} html,body{background:var(--night); color:var(--text); margin:0;}
  body{font-family:var(--body); padding:32px 16px 40px; min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center;}
  main{width:100%%; max-width:640px;}
  h1{font-family:var(--display); font-weight:700; font-size:clamp(26px,6vw,36px); line-height:1.2; margin:0 0 8px; text-wrap:balance;}
  h1 em{font-style:normal; color:var(--green);}
  .lead{color:var(--soft); font-size:15px; line-height:1.6; margin:0 0 22px;}
  .cards{display:grid; gap:14px;}
  a.card{display:flex; flex-direction:column; gap:6px; min-height:44px; padding:18px; border-radius:20px; background:var(--panel); color:var(--text); text-decoration:none; box-shadow:inset 0 0 0 1.5px var(--line);}
  a.card:hover{box-shadow:inset 0 0 0 2px var(--teal);} a.card:focus-visible{outline:3px solid var(--gold); outline-offset:3px;}
  a.card b{font-family:var(--display); font-size:20px;} a.card span{color:var(--soft); font-size:14px; line-height:1.5;}
  .foot{margin-top:18px; color:var(--soft); font-size:12.5px; line-height:1.6;}
</style>
<main>
  <h1>Et si ce que vous cherchiez se trouvait <em>juste à côté</em> ?</h1>
  <p class="lead">Proposition à valider : trois films montés avec les scènes, le logo, les polices et les couleurs des vidéos existantes. Rien n'est publié ni envoyé.</p>
  <div class="cards">
%s
  </div>
  <p class="foot">Texte détaillé, légendes et plan de test : docs/claude/PROPOSITION-PRESENTATION-2026-12-15.md</p>
</main>
<script>if (window.top !== window) Array.prototype.forEach.call(document.querySelectorAll('a.card'), function(a){ a.target = '_top'; });</script>
"""
CARDS = [("proposition-tiktok", "TikTok / Reels", "Un film pour les deux côtés : trouver et réserver en 4 appuis, passer Disponible, s'inscrire."),
         ("proposition-facebook", "Facebook / média, sous-titré", "Version complète : confiance, 4 appuis, demandes autour de soi, QR d'arrivée, inscription."),
         ("proposition-qr", "Film du QR code, en boucle", "Pour quelqu'un qui vient de flasher le QR : tagline, Disponible, Inscrivez-vous + QR.")]


def main():
    errs = P.controle()
    if errs:
        raise SystemExit("règle non tenue :\n" + "\n".join(errs))
    tot = {k: build(k, v) for k, v in P.FILMS.items()}
    cards = "\n".join(f'    <a class="card" href="/{h}"><b>{t}</b><span>{d} ({tot[h.split("-")[1]]:.0f} s)</span></a>' for h, t, d in CARDS)
    (PUB / "proposition-presentation.html").write_text(pres.head + CHOICE % (pres.fonts, cards))
    print("écrit proposition-presentation.html")


if __name__ == "__main__":
    main()
