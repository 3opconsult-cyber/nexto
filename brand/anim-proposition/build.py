"""Proposition de présentation de PING (15/12/2026) : lecteur jouable des trois films.
Source : scenarios.py (textes, durées) + template.html (dessin, lecteur). Polices : brand/anim/fonts (déjà utilisées par les animations).
Générer : `python3 brand/anim-proposition/build.py` -> public/proposition-presentation.html (fichier unique, aucun appel réseau).
Ne touche à aucune animation existante ni à public/admin.html.
Le QR de fin pointe vers le lien général d'inscription du hub (scenarios.URL_INSCRIPTION) ; rien n'est envoyé ni publié."""
import base64, json, pathlib, sys

import segno

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
import scenarios as SC  # noqa: E402


def b64(name):
    return base64.b64encode((HERE.parent / "anim" / "fonts" / name).read_bytes()).decode()


def qr(data):
    m = segno.make(data, error="m").matrix
    out = []
    for y, row in enumerate(m):
        x = 0
        while x < len(row):
            if row[x]:
                r = 1
                while x + r < len(row) and row[x + r]:
                    r += 1
                out.append(f'<rect x="{x}" y="{y}" width="{r + 0.02}" height="1.02" fill="#123644"/>')
                x += r
            else:
                x += 1
    return {"n": len(m), "svg": "".join(out)}


def main():
    err = SC.controle()
    if err:
        sys.exit("\n".join(err))
    fonts = ("@font-face{font-family:'Quicksand';font-weight:700;font-display:block;"
             f"src:url(data:font/woff2;base64,{b64('quicksand.woff2')}) format('woff2');}}\n"
             "@font-face{font-family:'Inter';font-weight:100 900;font-display:block;"
             f"src:url(data:font/woff2;base64,{b64('inter.woff2')}) format('woff2');}}")
    qrs = {"end": qr(SC.URL_INSCRIPTION), "mission": qr("PING-EXEMPLE-QA")}
    html = (HERE / "template.html").read_text()
    html = (html.replace("%%FONTS%%", fonts)
                .replace("%%DATA%%", json.dumps(SC.FORMATS, ensure_ascii=False))
                .replace("%%QRS%%", json.dumps(qrs))
                .replace("%%URL_INSCRIPTION%%", SC.URL_INSCRIPTION)
                .replace("%%PILOTE%%", SC.PILOTE))
    out = ROOT / "public" / "proposition-presentation.html"
    out.write_text(html)
    print(f"{out} : {len(html)//1024} Ko")


if __name__ == "__main__":
    main()
