"""Source unique de la PROPOSITION de présentation de PING (15/12/2026) : trois films, un scénario chacun.
Lue par build.py (maquette jouable public/proposition-presentation.html + tableaux du fichier docs/claude/PROPOSITION-PRESENTATION-2026-12-15.md).

Un plan = {a, b (secondes), bg 'dark'|'light', vis (visuel), lines (texte à l'écran, 15 mots maximum avec acc),
acc (ligne d'accent verte), vo (voix off ; sous-titres = voix off), capture (écran réel de l'app à utiliser au montage),
son (musique / effets : style seulement)}. Une valeur peut être {client: ..., pro: ...} : deux versions de l'accroche.
Aucune couleur, aucune police, aucun logo nouveau : jetons de brand/tokens.css, polices de brand/fonts."""

URL_INSCRIPTION = "https://nexto-eta.vercel.app/auth/signup?utm_source=hub_ping&utm_medium=qr&utm_campaign=prospection"
PILOTE = "Version pilote : les paiements ne sont pas encore activés"

FORMATS = {
    "A": {
        "nom": "TikTok / Reels / Shorts",
        "court": "TikTok",
        "ratio": "9:16 (1080 x 1920)",
        "W": 540, "H": 960, "dur": 18.0, "boucle": False,
        "ton": "tutoiement, direct",
        "message": {"client": "Quelqu'un est tout près de toi : réserve.", "pro": "Tes prochains clients sont à côté : sois visible."},
        "musique": "Boucle instrumentale rythmée, légère et chaleureuse (pulsation douce, claviers ou guitare claire), sans voix ; un « ping » discret à l'accroche. Style seulement : musique libre de droits ou bibliothèque du réseau, à choisir et à valider.",
        "voix": "Voix off facultative, voix chaleureuse, rythme vif (environ 2,5 mots par seconde).",
        "cta": "Inscris-toi. Lien dans la bio (lien général d'inscription du hub, utm_medium=social_tiktok à créer).",
        "shots": [
            {"a": 0.0, "b": 2.6, "bg": "dark", "vis": "hook",
             "lines": {"client": ["Besoin d'un", "coup de main ?"], "pro": ["Tes prochains clients", "habitent à côté."]},
             "acc": {"client": ["Quelqu'un est peut-être", "à 300 m de toi."], "pro": ["Sois visible là où", "tu interviens."]},
             "vo": {"client": "Besoin d'un coup de main ? Quelqu'un est peut-être à trois cents mètres de toi.",
                    "pro": "Tes prochains clients habitent à côté. Sois visible là où tu interviens."},
             "capture": "Aucune : cercles du signe PING qui s'élargissent depuis le point vert, puis deux épingles avec leur distance (illustration).",
             "son": "Un « ping » net à 0,2 s, puis la boucle démarre."},
            {"a": 2.6, "b": 6.2, "bg": "light", "vis": "map",
             "lines": {"client": ["De 5 m à 10 km :", "tu zoomes sur ton quartier."], "pro": ["Les demandes autour de toi,", "de 5 m à 10 km."]},
             "vo": {"client": "De cinq mètres à dix kilomètres : tu zoomes sur ton quartier.",
                    "pro": "Les demandes autour de toi, de cinq mètres à dix kilomètres."},
             "capture": {"client": "Carte du client (/map) : curseur de rayon, épingles des prestataires.",
                         "pro": "Carte du prestataire (/pro/carte) : fiches des demandes autour de soi."},
             "son": "Léger glissando pendant le zoom."},
            {"a": 6.2, "b": 9.8, "bg": "light", "vis": "profile",
             "lines": {"client": ["Le prestataire fixe son prix.", "Identité et assurance vérifiées."], "pro": ["Tu fixes ton prix.", "Pièces vérifiées : ça rassure."]},
             "vo": {"client": "Le prestataire fixe son prix. Identité et assurance sont vérifiées.",
                    "pro": "Tu fixes ton prix. Tes pièces sont vérifiées : ça rassure tes clients."},
             "capture": "Fiche prestataire ouverte depuis la carte : photo de profil, pièces, tarifs (comptes de test QA).",
             "son": "Trois petits tintements, un par pastille."},
            {"a": 9.8, "b": 13.2, "bg": "light", "vis": "bookagenda",
             "lines": {"client": ["Tu réserves, il accepte :", "c'est dans ton agenda."], "pro": ["Tu acceptes la demande :", "c'est dans ton agenda."]},
             "vo": {"client": "Tu réserves, le prestataire accepte : le rendez-vous est dans ton agenda.",
                    "pro": "Tu acceptes la demande : le rendez-vous est dans ton agenda."},
             "capture": "Écran Réserver (/mission/new) puis onglet Agenda (/agenda) avec le rendez-vous.",
             "son": "Un appui net sur « Réserver »."},
            {"a": 13.2, "b": 15.6, "bg": "light", "vis": "address",
             "lines": {"client": ["Ton adresse reste protégée", "jusqu'à la mission", "confirmée et payée."], "pro": ["Adresse du client protégée", "jusqu'à la mission", "confirmée et payée."]},
             "vo": {"client": "Ton adresse reste protégée jusqu'à la mission confirmée et payée.",
                    "pro": "L'adresse du client reste protégée jusqu'à la mission confirmée et payée."},
             "capture": "Mission avant et après confirmation : adresse masquée, puis visible (comptes QA).",
             "son": "Déclic de cadenas."},
            {"a": 15.6, "b": 18.0, "bg": "dark", "vis": "cta", "cta": {"qr": False, "btn": {"client": "Je m'inscris", "pro": "Je deviens prestataire"}, "link": "Lien dans la bio"},
             "lines": {"client": ["Inscris-toi."], "pro": ["Inscris-toi."]},
             "acc": {"client": ["Trouve près de chez toi."], "pro": ["Propose tes services."]},
             "vo": {"client": "Inscris-toi sur PING. Le lien est dans la bio.",
                    "pro": "Inscris-toi sur PING. Le lien est dans la bio."},
             "capture": "Aucune : logotype PING (brand/wordmark.svg), bouton, mention Côte d'Azur et version pilote.",
             "son": "Le « ping » de l'ouverture, plus grave, en conclusion."},
        ],
    },
    "B": {
        "nom": "Facebook / média",
        "court": "Facebook",
        "ratio": "4:5 (1080 x 1350) ; 1:1 par recadrage",
        "W": 540, "H": 675, "dur": 45.0, "boucle": False,
        "ton": "vouvoiement, posé",
        "message": {"client": "Un service tout près de chez vous, avec des garde-fous.", "pro": "Des clients autour de vous, vos prix, votre agenda."},
        "musique": "Bande instrumentale douce, tempo moyen, ambiance claire et rassurante (piano ou guitare, nappes légères), volume bas sous la voix ; sans voix chantée. Style seulement : musique libre de droits à choisir et à valider.",
        "voix": "Voix off posée, chaleureuse, environ 2 mots par seconde. Les sous-titres reprennent la voix off mot pour mot ; la vidéo se comprend sans le son.",
        "cta": "Je m'inscris. Bouton « S'inscrire » de la publication, lien général d'inscription du hub (utm_medium=social_facebook à créer).",
        "shots": [
            {"a": 0.0, "b": 4.0, "bg": "dark", "vis": "hook",
             "lines": {"client": ["Et si ce que vous cherchez", "se trouvait juste"], "pro": ["Et si vos prochains clients", "habitaient juste"]},
             "acc": {"client": ["à côté ?"], "pro": ["à côté ?"]},
             "vo": {"client": "Un ménage, un repassage, un coup de main : et si la personne était juste à côté de chez vous ?",
                    "pro": "Vos prochains clients habitent peut-être à quelques minutes de l'endroit où vous travaillez déjà."},
             "capture": "Aucune : cercles du signe PING et épingles (illustration).", "son": "Un « ping » à l'ouverture."},
            {"a": 4.0, "b": 9.0, "bg": "light", "vis": "map",
             "lines": {"client": ["Les prestataires autour de vous,", "de 5 mètres à 10 km."], "pro": ["Les demandes autour de vous,", "de 5 mètres à 10 km."]},
             "vo": {"client": "Sur la carte PING, vous voyez les prestataires proches, de cinq mètres à dix kilomètres. Zoomez sur votre quartier.",
                    "pro": "Côté prestataire, la carte montre les demandes autour de vous. Soyez visible à chaque endroit où vous intervenez."},
             "capture": {"client": "Carte du client (/map).", "pro": "Carte du prestataire (/pro/carte)."}, "son": "Légère montée pendant le zoom."},
            {"a": 9.0, "b": 14.0, "bg": "light", "vis": "profile", "focus": "prices",
             "lines": {"client": ["Chaque prestataire", "fixe librement ses prix."], "pro": ["Vous fixez librement", "vos prix."]},
             "vo": {"client": "Chaque prestataire fixe ses prix librement. Vous les voyez avant de réserver.",
                    "pro": "Vous fixez librement vos prix : à l'heure, au vêtement ou au mètre carré."},
             "capture": {"client": "Fiche prestataire : liste des tarifs.", "pro": "Mes tarifs (/pro/tarifs) : modes heure, vêtement, m²."}, "son": "Rien de plus que la bande."},
            {"a": 14.0, "b": 19.0, "bg": "light", "vis": "booking",
             "lines": {"client": ["Plusieurs services,", "avec leurs quantités."], "pro": ["Vos services, vos quantités :", "tout dans une commande."]},
             "vo": {"client": "Ménage, repassage, nettoyage : commandez plusieurs services du même prestataire, avec leurs quantités.",
                    "pro": "Vos clients peuvent commander plusieurs de vos services d'un coup, avec leurs quantités."},
             "capture": "Écran Réserver (/mission/new) : une prestation, sa quantité, « Ajouter une prestation ».", "son": "Petits clics sur les quantités."},
            {"a": 19.0, "b": 23.0, "bg": "light", "vis": "agenda",
             "lines": {"client": ["Réservation presque immédiate,", "rendez-vous dans l'agenda."], "pro": ["Vous acceptez, le rendez-vous", "s'inscrit dans l'agenda."]},
             "vo": {"client": "Vous réservez, le prestataire accepte : le rendez-vous apparaît dans votre agenda.",
                    "pro": "Vous acceptez la demande : le rendez-vous s'inscrit dans votre agenda."},
             "capture": "Onglet Agenda (/agenda) avec un rendez-vous confirmé.", "son": "Un appui net."},
            {"a": 23.0, "b": 28.0, "bg": "light", "vis": "profile", "focus": "trust",
             "lines": {"client": ["Pièce d'identité et assurance", "vérifiées, photo de profil."], "pro": ["Pièce d'identité et assurance", "vérifiées, photo de profil."]},
             "vo": {"client": "Pièce d'identité et assurance sont vérifiées, pour la sécurité du client comme du prestataire.",
                    "pro": "Pièce d'identité et assurance sont vérifiées, pour votre sécurité comme pour celle de vos clients."},
             "capture": "Fiche prestataire : pastilles de pièces et photo (profil QA avec pièce valide).", "son": "Trois tintements."},
            {"a": 28.0, "b": 32.0, "bg": "light", "vis": "address",
             "lines": {"client": ["Adresse protégée jusqu'à", "la mission confirmée et payée."], "pro": ["Adresse du client protégée", "jusqu'à la mission", "confirmée et payée."]},
             "vo": {"client": "Votre adresse reste protégée jusqu'à ce que la mission soit confirmée et payée.",
                    "pro": "L'adresse du client reste protégée jusqu'à ce que la mission soit confirmée et payée."},
             "capture": "Mission avant / après confirmation.", "son": "Déclic de cadenas."},
            {"a": 32.0, "b": 36.0, "bg": "light", "vis": "qr",
             "lines": {"client": ["Suivi par QR code", "à l'arrivée du prestataire."], "pro": ["Suivi par QR code", "à votre arrivée."]},
             "vo": {"client": "À l'arrivée, un QR code confirme la présence : l'heure fait foi.",
                    "pro": "À votre arrivée, vous scannez le QR code du client : l'heure fait foi."},
             "capture": "« Afficher mon QR code » (client, /mission/[id]/qrcodes) et scan (prestataire, /mission/[id]/scan).", "son": "Bip de scan."},
            {"a": 36.0, "b": 40.0, "bg": "light", "vis": "litige",
             "lines": {"client": ["Un désaccord ?", "Le litige est médié."], "pro": ["Un désaccord ?", "Le litige est médié."]},
             "vo": {"client": "En cas de désaccord, le litige est médié : chacun peut s'exprimer.",
                    "pro": "En cas de désaccord, le litige est médié : chacun peut s'exprimer."},
             "capture": "Dossier de litige (/litiges/[id]) avec un cas QA.", "son": "Rien de plus que la bande."},
            {"a": 40.0, "b": 45.0, "bg": "dark", "vis": "cta", "cta": {"qr": False, "btn": {"client": "Je m'inscris", "pro": "Je deviens prestataire"}, "link": "nexto-eta.vercel.app"},
             "lines": {"client": ["Rejoignez PING."], "pro": ["Rejoignez PING."]},
             "acc": {"client": ["Ménage, repassage, nettoyage", "Côte d'Azur"], "pro": ["Ménage, repassage, nettoyage", "Côte d'Azur"]},
             "vo": {"client": "PING : ménage, repassage, nettoyage, sur la Côte d'Azur. Inscrivez-vous.",
                    "pro": "PING : ménage, repassage, nettoyage, sur la Côte d'Azur. Inscrivez-vous comme prestataire."},
             "capture": "Aucune : logotype, bouton de la publication.", "son": "Le « ping » de l'ouverture, plus grave."},
        ],
    },
    "C": {
        "nom": "Film QR code (boucle)",
        "court": "QR",
        "ratio": "9:16 (1080 x 1920)",
        "W": 540, "H": 960, "dur": 14.4, "boucle": True,
        "ton": "tutoiement, direct",
        "message": {"client": "Tu viens de scanner : voici PING en 12 secondes.", "pro": "Tu viens de scanner : voici PING en 12 secondes."},
        "musique": "Aucune musique obligatoire : le film est montré dans la rue, sur un téléphone, souvent sans le son. Si une bande est ajoutée : même style que le format A, très basse.",
        "voix": "Pas de voix off : le film se lit seul. Un seul film pour clients et prestataires (QR général du hub).",
        "cta": "Inscris-toi : bouton tactile + QR du lien général d'inscription du hub, /auth/signup avec utm_source=hub_ping, utm_medium=qr, utm_campaign=prospection. La fin reste affichée 2,5 s, puis le film reboucle.",
        "shots": [
            {"a": 0.0, "b": 2.2, "bg": "dark", "vis": "hook",
             "lines": ["Tu viens de scanner."], "acc": ["PING en 12 secondes."],
             "vo": "", "capture": "Aucune : cercles du signe PING (illustration).", "son": "Pas de son requis."},
            {"a": 2.2, "b": 4.6, "bg": "light", "vis": "map",
             "lines": ["Des prestataires autour de toi,", "de 5 m à 10 km."], "vo": "",
             "capture": "Carte du client (/map).", "son": ""},
            {"a": 4.6, "b": 7.2, "bg": "light", "vis": "profile",
             "lines": ["Prix fixés par le prestataire.", "Identité et assurance vérifiées."], "vo": "",
             "capture": "Fiche prestataire (QA).", "son": ""},
            {"a": 7.2, "b": 9.4, "bg": "light", "vis": "bookagenda",
             "lines": ["Réservation presque immédiate.", "Rendez-vous dans l'agenda."], "vo": "",
             "capture": "Réserver (/mission/new), puis Agenda (/agenda).", "son": ""},
            {"a": 9.4, "b": 11.4, "bg": "light", "vis": "address",
             "lines": ["Adresse protégée jusqu'à", "la mission confirmée et payée."], "vo": "",
             "capture": "Mission avant / après confirmation.", "son": ""},
            {"a": 11.4, "b": 14.4, "bg": "dark", "vis": "cta", "cta": {"qr": True, "btn": "Inscris-toi", "link": "nexto-eta.vercel.app"},
             "lines": ["Inscris-toi."], "acc": ["Client ou prestataire :", "même application."], "vo": "",
             "capture": "Aucune : logotype, bouton tactile et QR (lien général d'inscription).", "son": ""},
        ],
    },
}


def pick(v, aud):
    return v[aud] if isinstance(v, dict) and ("client" in v or "pro" in v) else v


def mots(lignes):
    return sum(len(x.split()) for x in lignes)


def controle():
    """Règles de la demande : 15 mots au plus par écran, durées contiguës, accroche dans les 2 s, durées des formats."""
    err = []
    for k, F in FORMATS.items():
        t = 0.0
        for i, s in enumerate(F["shots"]):
            if abs(s["a"] - t) > 1e-6:
                err.append(f"{k}{i+1}: trou ou chevauchement ({t} -> {s['a']})")
            t = s["b"]
            for aud in ("client", "pro"):
                txt = list(pick(s["lines"], aud)) + list(pick(s.get("acc", []), aud))
                if mots(txt) > 15:
                    err.append(f"{k}{i+1} {aud}: {mots(txt)} mots")
                for ln in txt:
                    if len(ln) > (28 if s["bg"] == "dark" else 38):
                        err.append(f"{k}{i+1} {aud}: ligne trop longue ({len(ln)}) « {ln} »")
                for ln in txt:
                    low = ln.lower()
                    for mot in ("certifi", "garanti", "meilleur", "n°1", "séquestre", "urssaf"):
                        if mot in low:
                            err.append(f"{k}{i+1}: mot interdit « {mot} »")
        if abs(t - F["dur"]) > 1e-6:
            err.append(f"{k}: durée {t} différente de {F['dur']}")
    return err


if __name__ == "__main__":
    e = controle()
    print("\n".join(e) if e else "scénarios : contrôle OK")
