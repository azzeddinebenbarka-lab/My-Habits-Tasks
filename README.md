# 📱 My Habits & Tasks

Une application React Native complète de gestion des habitudes et des tâches avec suivi de streaks, statistiques et gamification.

## ✨ Fonctionnalités

### 🏠 Dashboard
- Profil utilisateur avec système de niveaux et XP
- Statistiques globales (tâches, habitudes, sessions focus)
- Graphique des tâches complétées par semaine
- Cartes de statistiques rapides (Focus, Tasks Done, Top Streak)

### ✅ Gestion des Tâches
- Création et gestion de tâches
- Calendrier interactif
- Timeline avec tâches par heure
- Catégories colorées (Personal, Education, Work, Health, Home)
- Durée personnalisable (15m, 30m, 45m, 1h, 1.5h)
- Répétitions (quotidiennes, hebdomadaires, personnalisées)

### 🔁 Gestion des Habitudes
- Création d'habitudes avec emojis
- Système de streaks (jours consécutifs)
- Calendrier de suivi
- Vue détaillée avec :
  - Current Streak & Total Completions
  - Vue hebdomadaire
  - Heatmap annuel de progression
- Rappels personnalisables
- Couleurs personnalisables

### 📊 Statistiques & Gamification
- Système de niveaux avec XP
- Calcul automatique des streaks
- Top streak par habitude
- Visualisation des progressions

## 🛠️ Technologies

- **React Native** avec **Expo**
- **TypeScript**
- **SQLite** (expo-sqlite) pour la base de données locale
- **React Navigation** (Bottom Tabs + Stack)
- **React Native Calendars** pour les calendriers
- **React Native Chart Kit** pour les graphiques
- **DateTimePicker** pour la sélection de dates/heures

## 📦 Installation

\`\`\`bash
# Installer les dépendances
npm install

# Démarrer le projet
npm start

# Pour Android
npm run android

# Pour iOS
npm run ios

# Pour Web
npm run web
\`\`\`

## 📁 Structure du Projet

\`\`\`
src/
├── database/
│   ├── database.ts       # Configuration SQLite
│   ├── queries.ts        # Requêtes CRUD
│   └── index.ts
├── navigation/
│   ├── RootNavigator.tsx # Navigation principale
│   ├── TabNavigator.tsx  # Bottom Tabs
│   └── types.ts          # Types de navigation
├── screens/
│   ├── HomeScreen.tsx           # Dashboard
│   ├── TasksScreen.tsx          # Liste des tâches
│   ├── HabitsScreen.tsx         # Liste des habitudes
│   ├── HabitDetailsScreen.tsx   # Détails d'une habitude
│   ├── NewHabitScreen.tsx       # Création d'habitude
│   ├── NewTaskScreen.tsx        # Création de tâche
│   ├── NotesScreen.tsx          # Notes (à venir)
│   └── FocusScreen.tsx          # Timer Pomodoro (à venir)
├── theme/
│   ├── colors.ts         # Palette de couleurs
│   ├── typography.ts     # Styles de texte
│   └── index.ts
├── types/
│   └── index.ts          # Types TypeScript
└── utils/
    ├── helpers.ts        # Fonctions utilitaires
    └── index.ts
\`\`\`

## 🗄️ Base de Données

### Tables

#### **categories**
- id, name, color, icon, created_at

#### **tasks**
- id, title, description, due_date, due_time, duration
- priority, status, category_id, repeat, repeat_days
- created_at, updated_at

#### **habits**
- id, title, description, emoji, frequency_type
- frequency_value, repeat_days, reminders, color
- start_date, category_id, created_at

#### **habit_logs**
- id, habit_id, date, status, created_at

#### **user_profile**
- id, name, level, xp, created_at

## 🎨 Design

- **Dark Mode** par défaut
- Palette de couleurs iOS-inspired
- Typographie San Francisco-like
- Animations fluides
- UI moderne et épurée

## 🚀 Prochaines Fonctionnalités

- [ ] Notes avec rich text editor
- [ ] Timer Pomodoro/Focus
- [ ] Notifications push
- [ ] Synchronisation cloud
- [ ] Export des données
- [ ] Thèmes personnalisables
- [ ] Widgets
- [ ] Statistiques avancées

## 📝 Utilisation

### Créer une Habitude
1. Aller sur l'onglet "Habits"
2. Appuyer sur le bouton "+"
3. Choisir un nom et un emoji
4. Sélectionner les jours de répétition
5. Ajouter des rappels (optionnel)
6. Choisir une couleur
7. Appuyer sur "Add"

### Créer une Tâche
1. Aller sur l'onglet "Tasks"
2. Appuyer sur le bouton "+"
3. Entrer un titre
4. Choisir date et heure
5. Définir la durée
6. Sélectionner une catégorie
7. Appuyer sur "Add"

### Valider une Habitude
1. Aller sur "Habits"
2. Cliquer sur une habitude pour voir les détails
3. Dans "This Week", cliquer sur le jour à valider

## 📄 Licence

MIT

## 👨‍💻 Auteur

Créé avec ❤️ par GitHub Copilot
