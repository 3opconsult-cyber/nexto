# Fabrique des maquettes jouables (session « PING · Design 2 », 7/12/2026).
# Sources : socle.html (téléphone, volets, navigation, moteur) + un corps par profil (client.js, prestataire.js, admin.js).
# Sorties : docs/maquette/jouable.html (les trois profils réunis, bascule par le menu comme dans l'app),
#           docs/maquette/jouable-client.html, -prestataire.html, -admin.html (un profil chacun),
#           et leurs copies identiques dans public/ (maquette-jouable*.html).
# Lancer depuis la racine du dépôt : python3 docs/maquette/jouable-src/build.py
import os, re
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.abspath(os.path.join(ICI, '..', '..', '..'))
lire = lambda n: open(os.path.join(ICI, n), encoding='utf8').read()
SOCLE = lire('socle.html')
CORPS = {p: lire(p + '.js') for p in ('client', 'prestataire', 'admin')}
DEPART = {'client': 'login', 'prestataire': 'signup', 'admin': 'login'}
NOM = {'client': 'Client', 'prestataire': 'Prestataire', 'admin': 'Admin'}
TEAL = 'stroke="#12B39C" stroke-width="2" opacity=".26"/><circle cx="32" cy="32" r="19.8" fill="none" stroke="#12B39C" stroke-width="2.9" opacity=".55"/>'
OR = 'stroke="#F2A93B" stroke-width="2" opacity=".4"/><circle cx="32" cy="32" r="19.8" fill="none" stroke="#F2A93B" stroke-width="2.9" opacity=".7"/>'

def remplace(s, a, b):
    assert a in s, a[:80]
    return s.replace(a, b)

def entete(s, titre, sous_titre, prof):
    s = remplace(s, '<title>PING · Maquette jouable · Client</title>', f'<title>PING · Maquette jouable · {titre}</title>')
    s = remplace(s, 'profil Client. Demande', f'{sous_titre}. Demande')
    s = remplace(s, 'PING · Client</div>', f'<span id="navTitre">PING · {titre}</span></div>')
    s = remplace(s, '<body>', f'<body data-prof="{prof}">')
    if prof == 'prestataire':
        s = remplace(s, TEAL, OR)
    return s

def corps_seul(prof):
    return CORPS[prof]

def corps_enveloppe(prof):
    c = CORPS[prof]
    # Les deux dernières lignes (buildNav + go) servent à la maquette seule ; la maquette réunie démarre elle-même.
    c = re.sub(r"\nbuildNav\(\);\ngo\(PAGES\.some.*\n?$", "\n", c.rstrip() + "\n")
    assert 'buildNav();' not in c, prof
    return (f"\nREG.{prof}=(function(){{S={{}};PAGES=[];SHEETS={{}};GROUPS=[];ACT={{}};TABS=[];\n{c}\n"
            f"return {{S,PAGES,SHEETS,GROUPS,ACT,TABS,depart:'{DEPART[prof]}',nom:'{NOM[prof]}'}};}})();\n")

BASCULE = r"""
/* ================= Maquette réunie : bascule d'un profil à l'autre ================= */
// Comme dans l'app : on change d'espace depuis le menu (Client <-> Prestataire) ; « Devenir prestataire » ouvre
// l'inscription du prestataire pré-remplie avec les informations du compte. L'Admin peut « Voir comme ».
const LOGOS={client:'#12B39C',prestataire:'#F2A93B',admin:'#12B39C'};
function switchTo(pr,pg,opt){
  const r=REG[pr]; if(!r) return;
  if(PROF&&REG[PROF]) REG[PROF].dernier=cur;   // on reprend chaque profil là où on l'a laissé
  closeSheet(); PROF=pr; ({S,PAGES,SHEETS,GROUPS,ACT,TABS}=r);
  document.body.dataset.prof=pr;
  $('#navTitre').textContent='PING · '+r.nom;
  document.querySelectorAll('.lg circle[stroke]').forEach(c=>c.setAttribute('stroke',LOGOS[pr]));
  document.querySelectorAll('[data-prof-btn]').forEach(b=>{const on=b.dataset.profBtn===pr;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  if(opt==='pre'){Object.assign(S,{prefill:true,ob:1})}
  hist=[]; cur=null; buildNav();
  const id=PAGES.some(p=>p.id===pg)?pg:(r.dernier||r.depart);
  const np=PAGES.find(p=>p.id===id); if(np&&np.init) np.init();
  go(id,{noHist:true});
}
(function(){
  const h=location.hash.slice(1).split('/');
  const pr=REG[h[0]]?h[0]:'client';
  switchTo(pr,h[1]||REG[pr].depart);
})();
"""

SELECTEUR = """<div class="profsw" role="group" aria-label="Profil affiché">
      <button data-prof-btn="client" data-sw="client:">Client</button><button data-prof-btn="prestataire" data-sw="prestataire:">Prestataire</button><button data-prof-btn="admin" data-sw="admin:">Admin</button>
    </div>
    <div id="navList\"></div>"""

def ecrire(nom_docs, nom_public, html):
    for chemin in (os.path.join(RACINE, 'docs', 'maquette', nom_docs), os.path.join(RACINE, 'public', nom_public)):
        open(chemin, 'w', encoding='utf8').write(html)

# Un profil par fichier
for prof in ('client', 'prestataire', 'admin'):
    titre = NOM[prof]
    s = entete(SOCLE, titre, f'profil {titre}', prof)
    s = s.replace('public/maquette-jouable-client.html', f'public/maquette-jouable-{prof}.html')
    s = remplace(s, '/*__CORPS__*/', corps_seul(prof))
    ecrire(f'jouable-{prof}.html', f'maquette-jouable-{prof}.html', s)

# Les trois réunis
s = entete(SOCLE, 'Client', 'trois profils réunis (Client, Prestataire, Admin)', 'client')
s = remplace(s, '<title>PING · Maquette jouable · Client</title>', '<title>PING · Maquette jouable</title>')
s = s.replace('public/maquette-jouable-client.html', 'public/maquette-jouable.html')
s = remplace(s, '<div id="navList"></div>', SELECTEUR)
s = remplace(s, '/*__CORPS__*/', ''.join(corps_enveloppe(p) for p in ('client', 'prestataire', 'admin')) + BASCULE)
ecrire('jouable.html', 'maquette-jouable.html', s)
print('maquettes écrites : jouable.html, jouable-client.html, jouable-prestataire.html, jouable-admin.html (+ copies dans public/)')
