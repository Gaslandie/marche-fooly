# Marché Fooly

Marketplace de Sangarédi. Le code exploité est dans `frontend/` (Next.js) et `backend/` (Express et MongoDB). La maquette HTML historique est dans `maquette-html/`.

## Exécution locale

Utiliser Node.js 24 et des bases de test séparées. Renseigner les modèles `backend/.env.example` et `frontend/.env.example` dans des fichiers locaux non suivis. Les variables principales sont `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN` et `NEXT_PUBLIC_API_URL`. Désactiver l’envoi d’e-mails pour les essais. Aucun compte client réel n’est nécessaire.

Une vente et une annulation nécessitent les transactions multi-documents de MongoDB. Utiliser un replica set ou un cluster compatible. Une instance autonome ne permet pas de garantir la cohérence du stock. Tester le service avec `GET /api/health` (200 si prêt, 503 sinon) et le processus seul avec `GET /api/health/live`.

```sh
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix backend test
npm --prefix frontend run lint
npm --prefix frontend run build
(cd frontend && npm exec tsc -- --noEmit)
npm --prefix backend audit
npm --prefix frontend audit
```

Lancer `npm --prefix backend run dev` et `npm --prefix frontend run dev` dans deux terminaux. Les ports locaux sont 5000 et 3000 par défaut.

Pour la recette transactionnelle, lancer `npm --prefix backend run test:checkout` avec un réplica de test déjà initialisé sur 127.0.0.1, port 27157 ou port indiqué dans `TEST_MONGO_PORT`. La suite utilise un nom de base aléatoire dédié et supprime cette seule base à la fin. Le script historique `backend/tests/order.smoke.sh` écrit des comptes, des articles et des commandes. L’exécuter uniquement sur un serveur et une base jetables, avec une catégorie active et les e-mails désactivés.

## Contrat de commande

1. Le panier envoie les identifiants et quantités à `POST /api/orders/quote`. Les prix, la disponibilité, les frais et l’empreinte de chaque mode sont calculés sur le serveur. La consultation ne réserve aucun article.
2. La caisse soumet `POST /api/orders` avec `attemptId` (UUID v4 stable pour cet achat), `quoteId` (empreinte du mode choisi), les lignes et les données de livraison. Le compte est déterminé par la session. Une modification de prix entraîne un refus 409 et une nouvelle confirmation.
3. La clé est liée au compte par l’identifiant unique de la commande. Une nouvelle tentative identique renvoie la référence existante. Une modification des paramètres sur une commande déjà créée renvoie 409. La première création répond 201, une reprise répond 200. La caisse peut aussi retrouver la référence après une réponse perdue en consultant le devis authentifié.
4. La réservation et la création partagent une transaction. La validation verrouille le profil vendeur approuvé en actualisant sa date de modification. Une annulation et la restitution du stock sont également indivisibles. Les notifications ne partent qu’après validation. Les anciennes commandes conservent leurs identifiants.

## Mise en service et retour arrière

- Avant ouverture, vérifier en préproduction la capacité transactionnelle, la sauvegarde et la restauration d’une commande avec ses stocks et ses photos. Tester une vraie session mobile, le panier, un changement de tarif, la suspension d’une boutique, une annulation concurrente et les e-mails avec des comptes internes.
- Coordonner l’API et l’interface dans la même fenêtre. Préparer les deux versions, activer l’API, vérifier sa disponibilité et le devis puis servir la nouvelle interface. Une ancienne caisse doit être rechargée. Les anciens paniers locaux sans propriétaire restent sur l’appareil et ne sont pas attribués automatiquement à un compte.
- Les anciennes adresses produit ne redirigent que si une seule offre publique correspond. Vérifier le plan du site et les anciennes adresses partagées. Les listes publiques peuvent rester en cache 60 secondes. La fiche et la validation relisent l’offre.
- Suivre les codes 409, 412, 422, 429 et 503, les totaux de stock et les images. En cas de régression, suspendre les validations et rétablir ensemble les versions précédentes du serveur et de l’interface. Réconcilier les commandes déjà passées avant reprise. Ne pas restaurer une ancienne base par-dessus les ventes récentes.
- Vérifier les tarifs avec chaque vendeur. La page d’information sur les conditions décrit le fonctionnement observé. Le responsable de la plateforme doit valider le texte contractuel et les modalités de conservation des données.

## Références vérifiées le 17 décembre 2026

- [Mongoose](https://mongoosejs.com/docs/transactions.html) et [MongoDB](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/) recommandent de grouper les écritures liées dans une transaction et de sérialiser les opérations de la session. La compatibilité dépend de la configuration hébergée.
- [Stripe](https://docs.stripe.com/api/idempotent_requests) identifie les nouvelles tentatives avec une clé stable et contrôle les paramètres. Ce principe sert ici à reprendre un achat après une coupure. Le paiement reste au retrait ou à la livraison.
- [Google Search](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading) recommande des pages accessibles par liens et des adresses distinctes. La boutique trie avant pagination. L’indexation réelle reste à mesurer.
- [Vercel](https://vercel.com/docs/errors/OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED) décrit le refus des nouvelles transformations à quota épuisé. [Next.js](https://nextjs.org/docs/app/api-reference/components/image) peut servir directement les WebP déjà générés. Le volume transféré et les performances doivent être suivis après mise en ligne.
- [npm](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides) permet de limiter un remplacement à un seul outil. La mise à niveau de minimatch est restreinte à nodemon en développement. La réévaluer lors de la prochaine version de nodemon.

## Mesure d’audience facultative

La variable `NEXT_PUBLIC_GA_MEASUREMENT_ID` du frontend reste vide tant que le flux Web de **www.marchefooly.com** n'est pas confirmé. Utiliser la propriété dédiée à Marché Fooly. Avant activation, désactiver les mesures améliorées automatiques du flux, notamment les changements d’historique et les interactions avec les formulaires. Google indique que [les changements d’historique peuvent doubler les vues](https://developers.google.com/analytics/devguides/collection/ga4/views) malgré `send_page_view: false`. Ces réglages sont à vérifier dans la propriété.

Renseigner l’[ID de mesure public](https://support.google.com/analytics/answer/12270356?hl=fr) pour la production, puis reconstruire le site. Une valeur vide et une nouvelle compilation désactivent le suivi. Le navigateur ne charge la balise qu’après accord sur le domaine public. Le choix reste modifiable dans le pied de page. Vérifier le refus puis l’acceptation et le retrait depuis un navigateur de test.

Contrôler les vues et les événements `view_item`, `add_to_cart`, `view_cart` et `begin_checkout` dans Temps réel. L’événement `order_placed` correspond à une création reçue par le navigateur (HTTP 201). Une réponse perdue ou un refus des cookies peut faire manquer une commande. Les commandes enregistrées et les paiements font foi dans l’espace de gestion. Ne pas créer de vente réelle pour tester Analytics.

## Archive de la maquette

La description ci-dessous concerne uniquement le dossier `maquette-html/`.

### Maquette front-end

Maquette statique HTML5 / CSS3 / Bootstrap 5.

#### Structure
- `index.html` : homepage complète
- `boutique.html` : page créée, contenu à développer
- `produit.html` : page créée, contenu à développer
- autres pages FR prévues
- `en/` : pages anglaises prévues
- `assets/css/style.css` : styles globaux
- `assets/js/main.js` : animations légères

#### Lancer localement
Ouvrir `index.html` dans le navigateur.
