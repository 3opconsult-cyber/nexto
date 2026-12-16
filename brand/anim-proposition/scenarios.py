"""PROPOSITION de présentation de PING (15/12/2026, revue le 16/12 après la remarque de Romain) : trois films montés avec les scènes EXISTANTES
de brand/anim-courte (mêmes dessins, même logo « ping » à l'épingle, mêmes polices, mêmes couleurs, même tagline). Rien de redessiné.

Tagline (hub, anim-courte) : « Et si ce que vous cherchiez se trouvait juste à côté ? » ; fin : « Ils sont juste à côté. ».
Règles de lecture et de touchers : celles de brand/anim-courte/scenarios.py (seuil de lecture, doigt 0,8 s avant, scène >= 3,5 s), reprises à l'identique.
Paiement : version SANS séquestre (paiement par virement, prix validé), comme brand/anim-courte (SEQUESTRE = False). Le séquestre n'est jamais montré actif.
Scènes disponibles (kind) : hook, trust, find, route, times, pay, mission, scan, demands, online, paid, final."""
import importlib.util
import pathlib

HERE = pathlib.Path(__file__).parent
_spec = importlib.util.spec_from_file_location("courte_sc", HERE.parent / "anim-courte" / "scenarios.py")
SC = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(SC)

URL_HUB_QR = "https://nexto-eta.vercel.app/auth/signup?utm_source=hub_ping&utm_medium=qr&utm_campaign=prospection"
TAG = ["Et si ce que vous cherchiez", "se trouvait juste à côté ?"]
HOOK_V = "Avant d’aller chercher plus loin, regardez autour de vous."


def hook(d):
    return dict(id="accroche", kind="hook", d=d, lib="Accroche", desc="Logo PING, la tagline sur la carte, les prestataires qui apparaissent autour de vous.",
                msgs=[dict(id="m1", lines=TAG, at=0.2, style="tag", hl=1)], v=HOOK_V)


def final(d=6.1, v="Clients ou prestataires, inscrivez-vous : ils sont juste à côté."):
    return dict(id="final", kind="final", d=d, lib="Inscrivez-vous", desc="Logo PING, « Inscrivez-vous », « Ils sont juste à côté. », QR d'inscription et bouton « Je m'inscris » (page web seulement).",
                msgs=[dict(id="m1", lines=["Inscrivez-vous"], at=0.2, style="big"),
                      dict(id="m2", lines=["Ils sont juste à côté."], at=2.8, style="tag2", hl=0)], v=v, v0=0.5)


FIND = dict(id="appuis", kind="find", d=9.4, lib="4 appuis", desc="Client : Trouver un prestataire, Ménage, Voir les prestataires, Réserver : le prix validé s'affiche.",
            msgs=[dict(id="m1", lines=["Je trouve et je réserve", "en 4 appuis"], at=0.2, style="cap")],
            taps=[(1.2, 270, 868), (3.2, 106, 670), (5.2, 270, 880), (7.2, 270, 850)],
            v="Ménage, repassage, nettoyage : quatre gestes.")
ONLINE = dict(id="dispo", kind="online", d=4.8, lib="Prestataire : Disponible", desc="Prestataire : un geste sur « Disponible » et il apparaît sur la carte des clients.",
              msgs=[dict(id="m1", lines=["Prestataire : passez Disponible"], at=0.2, style="cap")],
              taps=[(2.0, 436, 777)], v="Un geste, et vous apparaissez sur la carte des clients.")
TRUST = dict(id="crainte", kind="trust", d=6.5, lib="La crainte (client)", desc="« Un inconnu chez vous ? » puis le profil vérifié par PING, les avis.",
             msgs=[dict(id="m1", lines=["Un inconnu chez vous ?"], at=0.2, until=3.1, style="q"),
                   dict(id="m2", lines=["Profil vérifié par PING"], at=3.55, style="a")],
             v="Chez vous, la confiance compte : profils contrôlés, avis d’autres clients.")
DEMANDS = dict(id="demandes", kind="demands", d=5.0, lib="Prestataire : demandes autour de moi", desc="La carte des demandes autour de moi ; on touche une demande.",
               msgs=[dict(id="m1", lines=["Demandes autour de moi"], at=0.2, style="cap")], taps=[(1.4, 328, 550)],
               v="Voyez les demandes autour de vous.")
SCAN = dict(id="qr", kind="scan", d=6.0, lib="QR arrivée et départ", desc="Le QR code enregistre l'arrivée puis le départ : l'heure fait foi.",
            msgs=[dict(id="m1", lines=["QR à l’arrivée", "et au départ"], at=0.2, style="cap")],
            v="Un QR code enregistre les heures, à l’arrivée et au départ.")

FILMS = {
    "tiktok": dict(out="proposition-tiktok.html", voice="proposition-tiktok.mp3", title="PING sur TikTok : clients et prestataires", who="client", code="ins",
                   qr=None, urltext="nexto-eta.vercel.app/l/ins", rng=(20, 28), nscenes=(4, 4),
                   lead="Un seul film pour les deux côtés : la tagline, le client qui trouve et réserve en 4 appuis, le prestataire qui passe Disponible, puis l'inscription. Gain de temps, fluidité, proximité.",
                   scenes=[hook(5.9), FIND, ONLINE, final()]),
    "facebook": dict(out="proposition-facebook.html", voice="proposition-facebook.mp3", title="PING sur Facebook : clients et prestataires", who="client", code="ins",
                     qr=None, urltext="nexto-eta.vercel.app/l/ins", rng=(35, 45), nscenes=(6, 8),
                     lead="Film plus complet, sous-titres activables (lecture sans le son) : tagline, confiance, 4 appuis pour réserver, demandes autour du prestataire, Disponible, QR d'arrivée et de départ, inscription.",
                     scenes=[hook(5.9), TRUST, FIND, DEMANDS, ONLINE, SCAN, final()]),
    "qr": dict(out="proposition-qr.html", voice="proposition-qr.mp3", title="PING : le film du QR code", who="client", code="ins",
               qr=URL_HUB_QR, urltext="nexto-eta.vercel.app", rng=(12, 15.6), nscenes=(3, 3),
               lead="Film court en boucle, à montrer sur un téléphone à quelqu'un qui vient de flasher le QR : la tagline, le prestataire qui passe Disponible, puis « Inscrivez-vous » avec le QR du lien d'inscription du hub.",
               scenes=[hook(5.9), dict(ONLINE, d=3.6, taps=[(1.2, 436, 777)], v="Un geste, et vous êtes visible."), final(6.1)]),
}


def controle():
    """Mêmes règles que brand/anim-courte (lecture, touchers, voix) ; seules les durées totales et le nombre de scènes changent par film."""
    SC.VIDEOS = {k: dict(v) for k, v in FILMS.items()}
    rep, errs = SC.check()
    errs = [e for e in errs if "hors de 35 à 45 s" not in e and "(6 à 8 attendues)" not in e]
    for k, v in FILMS.items():
        tot = sum(s["d"] for s in v["scenes"])
        if not v["rng"][0] <= tot <= v["rng"][1]:
            errs.append(f"{k} : durée {tot:.1f} s hors de {v['rng'][0]} à {v['rng'][1]} s")
        for s in v["scenes"]:
            for m in s["msgs"]:
                for ln in m["lines"]:
                    for mot in ("certifi", "garanti", "meilleur", "n°1", "séquestre", "urssaf"):
                        if mot in ln.lower():
                            errs.append(f"{k}/{s['id']} : mot interdit « {mot} »")
    return errs


if __name__ == "__main__":
    e = controle()
    for k, v in FILMS.items():
        print(k, round(sum(s["d"] for s in v["scenes"]), 1), "s", len(v["scenes"]), "scènes")
    print("\n".join(e) if e else "contrôle OK")
