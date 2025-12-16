# 📱 Guide d'utilisation - MyHabitsandTasks

## 🚀 Démarrage rapide

### Lancer l'application
```bash
npm start
```

Scannez le QR code avec :
- **Android** : App Expo Go
- **iOS** : App Camera native

## 📋 Navigation

L'application comporte 5 onglets principaux :

### 1. 🏠 Home (Dashboard)
**Vue d'ensemble de vos progrès**
- Profil avec niveau et XP
- Statistiques totales
- Graphique hebdomadaire
- Top streak

### 2. ✅ Tasks (Tâches)
**Gestion de vos tâches quotidiennes**
- Calendrier pour sélectionner un jour
- Timeline des tâches par heure
- Marquer comme complété d'un clic
- Créer une nouvelle tâche avec +

### 3. 🔁 Habits (Habitudes)
**Suivi de vos habitudes**
- Calendrier avec progression
- Liste des habitudes avec streaks
- Valider une habitude du jour
- Créer une nouvelle habitude avec +

### 4. 📝 Notes
**Notes et mémos** (à venir)

### 5. ⏱️ Focus
**Timer Pomodoro** (à venir)

## 🎯 Fonctionnalités principales

### ➕ Créer une habitude

1. Aller dans l'onglet **Habits**
2. Appuyer sur le bouton **+** (bleu, en bas à droite)
3. Remplir le formulaire :
   - **Nom** : Titre de l'habitude
   - **Emoji** : Choisir un emoji dans la grille
   - **Repeat** : 
     - "All days" pour tous les jours
     - Ou sélectionner des jours spécifiques (Mon, Tue, Wed...)
   - **Reminders** : Ajouter des rappels (ex: 13:00, 21:00)
   - **Color** : Choisir une couleur parmi les 9 proposées
4. Appuyer sur **Add**

### ✅ Valider une habitude

**Méthode 1 : Depuis Habits Screen**
1. Aller dans **Habits**
2. Cliquer sur l'habitude
3. Dans "This Week", cliquer sur le jour à valider
4. Une coche verte apparaît ✓

**Méthode 2 : Depuis le calendrier**
1. Les jours validés apparaissent avec des points colorés

### 📊 Voir les détails d'une habitude

1. Cliquer sur une habitude dans la liste
2. Vous verrez :
   - **Current Streak** : Nombre de jours consécutifs
   - **Total Completions** : Nombre total de fois validée
   - **This Week** : Vue de la semaine actuelle
   - **Year Progress** : Heatmap annuel (style GitHub)

### ➕ Créer une tâche

1. Aller dans l'onglet **Tasks**
2. Appuyer sur le bouton **+**
3. Remplir le formulaire :
   - **Title** : Nom de la tâche
   - **When** : 
     - Heure (cliquer sur l'icône horloge)
     - Date (cliquer sur l'icône calendrier)
   - **How long** : Durée (15m, 30m, 45m, 1h, 1.5h)
   - **Repeat** : 
     - "All days" ou jours spécifiques
     - "This week" / "This month" / "Custom"
   - **Category** : Choisir parmi :
     - 👤 Personal (vert)
     - 🎓 Education (bleu)
     - 💼 Work (rouge)
     - ❤️ Health (bleu foncé)
     - 🏠 Home (vert eau)
4. Appuyer sur **Add**

### ✓ Compléter une tâche

1. Dans la timeline, cliquer sur le cercle à gauche de la tâche
2. Le cercle devient vert avec une coche ✓
3. Le texte de la tâche est barré

### 📅 Naviguer dans le calendrier

**Tasks Screen**
- Cliquer sur un jour du calendrier
- La timeline affiche les tâches de ce jour
- Les jours avec tâches ont un point bleu

**Habits Screen**
- Cliquer sur un jour du calendrier
- Les points colorés = jours où une habitude est validée
- Chaque habitude a sa couleur propre

## 🎮 Système de gamification

### Niveaux et XP
- Chaque action vous fait gagner des **XP**
- 200 XP = 1 niveau
- Votre niveau apparaît sur le Dashboard

### Streaks 🔥
- **Current Streak** : Nombre de jours consécutifs où vous avez validé l'habitude
- **Top Streak** : Votre meilleur streak actuel (affiché sur le Dashboard)
- Si vous sautez un jour, le streak est remis à 0

### Badges
- Les habitudes actives aujourd'hui ont une **bordure jaune**
- Le badge **fire** 🔥 indique le nombre de jours de streak

## 📊 Statistiques

### Dashboard
- **Tasks Done** : Nombre total de tâches complétées
- **Habits Done** : Nombre total de validations d'habitudes
- **Focus Sessions** : Nombre de sessions de focus (Pomodoro)
- **Top Streak** : Votre meilleur streak actuel
- **Weekly Tasks** : Graphique des tâches complétées cette semaine

### Habit Details
- **Current Streak** : Jours consécutifs actuels
- **Total Completions** : Nombre total de fois validée
- **Year Progress** : Heatmap annuel avec tous les jours de l'année
  - Case grise = jour non validé
  - Case colorée = jour validé

## 🎨 Personnalisation

### Couleurs des habitudes
9 couleurs disponibles :
- 🟣 Violet
- 🔵 Bleu
- 🔷 Bleu clair
- 🟡 Jaune
- 🟢 Vert
- 🔴 Rouge
- 🌸 Rose
- 🟠 Orange
- ⚪ Autre vert

### Emojis
12 emojis par défaut :
📚 💪 🚶 💧 🧘 🏃 🎯 ✍️ 🎨 🎵 🍎 💤

### Catégories de tâches
5 catégories pré-configurées avec icônes et couleurs

## 💡 Astuces

### Pour maximiser les streaks
- Validez vos habitudes tous les jours avant minuit
- Configurez des rappels (reminders)
- Consultez le Dashboard régulièrement pour voir votre top streak

### Pour organiser vos tâches
- Utilisez les catégories pour filtrer visuellement
- Définissez des durées réalistes
- Planifiez vos tâches avec le calendrier

### Pour visualiser vos progrès
- Consultez le heatmap annuel dans Habit Details
- Regardez le graphique hebdomadaire sur le Dashboard
- Suivez l'évolution de votre niveau et XP

## ⚙️ Paramètres

### Réinitialiser l'application
1. Supprimer l'app de votre téléphone
2. Réinstaller avec Expo Go
3. Les données par défaut seront recréées

### Modifier le profil
- Le profil se trouve sur le Dashboard
- Pour le moment, "Your Name" est fixe
- Le niveau et XP évoluent automatiquement

## 🐛 Dépannage

### L'app ne démarre pas
```bash
# Nettoyer le cache
npx expo start --clear
```

### Erreurs TypeScript
```bash
# Réinstaller les dépendances
rm -rf node_modules
npm install
```

### Base de données corrompue
```bash
# Supprimer et réinstaller l'app sur le téléphone
```

## 🚀 Fonctionnalités à venir

- [ ] Notifications push pour les rappels
- [ ] Notes avec rich text editor
- [ ] Timer Pomodoro/Focus
- [ ] Synchronisation cloud
- [ ] Export des données
- [ ] Thèmes personnalisables (Light mode)
- [ ] Widgets pour l'écran d'accueil
- [ ] Statistiques avancées avec IA
- [ ] Partage de progrès

## 📞 Support

Pour toute question ou bug :
- Ouvrir une issue sur GitHub
- Consulter la documentation (README.md)

---

**Profitez de MyHabitsandTasks pour améliorer vos habitudes et votre productivité ! 🎯**
