import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions } from 'react-native';
import { colors, typography } from '../theme';
import type { Theme } from '../theme';
import { useTranslation } from '../i18n';

interface SimpleCalendarProps {
  onDayPress: (date: { dateString: string }) => void;
  selectedDate?: string;
  palette?: Pick<Theme, 'background' | 'text' | 'textSecondary' | 'primary'>;
}

const SCREEN_WIDTH = Dimensions.get('window').width;
const WEEK_WIDTH = SCREEN_WIDTH - 40; // padding horizontal

export const SimpleCalendar: React.FC<SimpleCalendarProps> = ({ onDayPress, selectedDate, palette = colors }) => {
  const { t, direction } = useTranslation();
  const styles = calendarStyles(palette, palette === colors ? colors.background : '#FFFFFF');
  const scrollViewRef = useRef<ScrollView>(null);

  function getWeekStart(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    // Convertir dimanche (0) en 7 pour faciliter le calcul
    const dayOfWeek = day === 0 ? 7 : day;
    // Calculer la différence pour atteindre lundi (jour 1)
    const diff = d.getDate() - dayOfWeek + 1;
    return new Date(d.setDate(diff));
  }

  const generateWeeks = () => {
    const weeks = [];
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 56); // 8 semaines avant
    
    const firstWeekStart = getWeekStart(startDate);
    
    // Générer 24 semaines (8 avant + semaine actuelle + 15 après)
    for (let weekOffset = 0; weekOffset < 24; weekOffset++) {
      const weekStart = new Date(firstWeekStart);
      weekStart.setDate(firstWeekStart.getDate() + (weekOffset * 7));
      const week = [];
      
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + dayOffset);
        week.push(date);
      }
      
      weeks.push(week);
    }
    
    return weeks;
  };

  useEffect(() => {
    // Défiler automatiquement vers la semaine courante (index 8)
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        x: WEEK_WIDTH * 8,
        y: 0,
        animated: false,
      });
    }, 100);
  }, []);

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const weeks = generateWeeks();
  const dayNames = [
    t('weekDaysShort.mon'),
    t('weekDaysShort.tue'),
    t('weekDaysShort.wed'),
    t('weekDaysShort.thu'),
    t('weekDaysShort.fri'),
    t('weekDaysShort.sat'),
    t('weekDaysShort.sun')
  ];

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollViewRef}
        style={styles.weekScroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={WEEK_WIDTH}
        contentContainerStyle={styles.scrollContent}
      >
        {weeks.map((week, weekIndex) => (
          <View key={weekIndex} style={[styles.weekRow, { width: WEEK_WIDTH, direction }]}>
            {week.map((date, dayIndex) => {
              const dateString = formatDate(date);
              const isSelected = dateString === selectedDate;
              const isToday = formatDate(new Date()) === dateString;
              const dayNumber = date.getDate();
              
              return (
                <TouchableOpacity
                  key={dayIndex}
                  accessibilityRole="button"
                  accessibilityLabel={date.toLocaleDateString(t('common.locale'), { weekday: 'long', day: 'numeric', month: 'long' })}
                  accessibilityState={{ selected: isSelected }}
                  style={styles.dayContainer}
                  onPress={() => onDayPress({ dateString })}
                >
                  <Text style={[styles.dayName, isSelected && styles.selectedDayName]}>
                    {dayNames[dayIndex]}
                  </Text>
                  <View style={[
                    styles.dayCircle,
                    isToday && styles.todayCircle,
                    isSelected && styles.selectedDayCircle
                  ]}>
                    <Text style={[
                      styles.dayNumber,
                      isSelected && styles.selectedDayNumber
                    ]}>
                      {dayNumber}
                    </Text>
                  </View>
                  {isSelected && <View style={styles.indicator} />}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const calendarStyles = (colors: NonNullable<SimpleCalendarProps['palette']>, selectedText: string) => StyleSheet.create({
  weekScroller: { direction: 'ltr' },
  container: {
    paddingVertical: 16,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
  },
  dayContainer: {
    alignItems: 'center',
    flex: 1,
  },
  dayName: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 8,
    fontSize: 13,
  },
  selectedDayName: {
    color: colors.primary,
  },
  dayCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  todayCircle: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  selectedDayCircle: {
    backgroundColor: colors.primary,
  },
  dayNumber: {
    ...typography.body,
    color: colors.text,
    fontSize: 18,
  },
  selectedDayNumber: {
    color: selectedText,
    fontWeight: '600',
  },
  indicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
    marginTop: 6,
  },
});
