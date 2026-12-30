import React, { useState, useMemo, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import {
  Search,
  SlidersHorizontal,
  Link,
  CheckSquare,
  Code,
  Hash,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react-native';
import {
  generateRecentDays,
  generateMonthGrid,
  formatDateKeyLabel,
} from '../utils/memoFilters';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

function FilterBar({
  searchQuery,
  onChangeSearch,
  selectedDate,
  onSelectDate,
  selectedType,
  onSelectType,
  selectedTag,
  onSelectTag,
  onResetFilters,
  stats,
  totalCount = 0,
  filteredCount = 0,
}) {
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const [showFullCalendar, setShowFullCalendar] = useState(false);

  const now = new Date();
  const [calendarYear, setCalendarYear] = useState(now.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(now.getMonth());

  const { activityMap = {}, counts = { links: 0, todo: 0, code: 0 }, tags = [] } =
    stats || {};

  const recentDays = useMemo(() => generateRecentDays(14, language), [language]);

  const monthGrid = useMemo(
    () => generateMonthGrid(calendarYear, calendarMonth, language),
    [calendarYear, calendarMonth, language]
  );

  const hasActiveFilter = Boolean(
    (searchQuery && searchQuery.trim().length > 0) ||
      selectedDate ||
      selectedType ||
      selectedTag
  );

  const activeFilterCount =
    (searchQuery && searchQuery.trim().length > 0 ? 1 : 0) +
    (selectedDate ? 1 : 0) +
    (selectedType ? 1 : 0) +
    (selectedTag ? 1 : 0);

  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const toggleDate = (dateKey) => {
    if (selectedDate === dateKey) {
      onSelectDate(null);
    } else {
      onSelectDate(dateKey);
    }
  };

  const toggleType = (typeKey) => {
    if (selectedType === typeKey) {
      onSelectType(null);
    } else {
      onSelectType(typeKey);
    }
  };

  const toggleTag = (tagName) => {
    if (selectedTag && selectedTag.toLowerCase() === tagName.toLowerCase()) {
      onSelectTag(null);
    } else {
      onSelectTag(tagName);
    }
  };

  const quickFilters = [
    {
      key: 'links',
      label: t('filter.links'),
      count: counts.links || 0,
      Icon: Link,
    },
    {
      key: 'todo',
      label: t('filter.todo'),
      count: counts.todo || 0,
      Icon: CheckSquare,
    },
    {
      key: 'code',
      label: t('filter.code'),
      count: counts.code || 0,
      Icon: Code,
    },
  ];

  return (
    <View className="mb-3">
      {/* 1. Search Bar + Filter/Calendar Toggle Button */}
      <View className="flex-row items-center mb-2.5">
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: searchQuery ? colors.primary : colors.borderSoft,
            borderWidth: 1,
            borderRadius: 16,
          }}
          className="flex-1 flex-row items-center px-3.5 py-2.5 mr-2"
        >
          <Search size={17} color={searchQuery ? colors.primary : colors.mutedForeground} />
          <TextInput
            value={searchQuery}
            onChangeText={onChangeSearch}
            placeholder={t('filter.searchPlaceholder')}
            placeholderTextColor={colors.subtleForeground}
            style={{ color: colors.foreground }}
            className="flex-1 ml-2.5 text-sm p-0"
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => onChangeSearch('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ backgroundColor: colors.border }}
              className="ml-1.5 w-5 h-5 rounded-full items-center justify-center"
            >
              <X size={12} color={colors.foreground} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Filter / Calendar Expand Button */}
        <TouchableOpacity
          onPress={() => setShowFullCalendar((prev) => !prev)}
          style={{
            backgroundColor:
              showFullCalendar || hasActiveFilter ? colors.primary : colors.card,
            borderColor:
              showFullCalendar || hasActiveFilter ? colors.primary : colors.borderSoft,
            borderWidth: 1,
            borderRadius: 16,
          }}
          className="w-11 h-11 items-center justify-center relative"
          accessibilityLabel={t('filter.calendarLabel')}
        >
          <SlidersHorizontal
            size={18}
            color={showFullCalendar || hasActiveFilter ? colors.primaryForeground : colors.mutedForeground}
          />
          {activeFilterCount > 0 && (
            <View
              style={{
                backgroundColor: colors.sidebar,
                borderColor: colors.primary,
                borderWidth: 1,
              }}
              className="absolute -top-1 -right-1 w-4 h-4 rounded-full items-center justify-center"
            >
              <Text style={{ color: colors.tag }} className="text-[9px] font-bold">
                {activeFilterCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* 2. Minimierter Kalender-Streifen (Horizontal Date Strip) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-2.5"
        contentContainerStyle={{ paddingRight: 8, alignItems: 'center' }}
      >
        {/* Button to toggle full month calendar view */}
        <TouchableOpacity
          onPress={() => setShowFullCalendar((prev) => !prev)}
          style={{
            backgroundColor: showFullCalendar ? colors.primary : colors.card,
            borderColor: showFullCalendar ? colors.primary : colors.borderSoft,
            borderWidth: 1,
            borderRadius: 14,
            marginRight: 6,
          }}
          className="h-12 px-3 items-center justify-center flex-row"
        >
          <CalendarDays
            size={15}
            color={showFullCalendar ? colors.primaryForeground : colors.primary}
          />
          <Text
            className="text-xs font-semibold ml-1.5"
            style={{ color: showFullCalendar ? colors.primaryForeground : colors.foreground }}
          >
            {t('common.month')}
          </Text>
        </TouchableOpacity>

        {recentDays.map((day) => {
          const isSelected = selectedDate === day.dateKey;
          const memoCount = activityMap[day.dateKey] || 0;
          const hasActivity = memoCount > 0;

          return (
            <TouchableOpacity
              key={day.dateKey}
              onPress={() => toggleDate(day.dateKey)}
              style={{
                backgroundColor: isSelected ? colors.primary : colors.card,
                borderColor: isSelected
                  ? colors.primary
                  : hasActivity
                  ? colors.primaryBorderStrong
                  : colors.borderSoft,
                borderWidth: 1,
                borderRadius: 14,
                marginRight: 6,
                minWidth: 44,
              }}
              className="h-12 px-2.5 items-center justify-center relative"
            >
              <Text
                style={{
                  color: isSelected
                    ? colors.primaryForeground
                    : day.isToday
                    ? colors.foreground
                    : colors.mutedForeground,
                }}
                className="text-[10px] font-medium leading-tight"
              >
                {day.isToday ? t('common.today') : day.weekdayShort}
              </Text>
              <Text
                style={{
                  color: isSelected
                    ? colors.primaryForeground
                    : hasActivity
                    ? colors.foreground
                    : colors.mutedForeground,
                }}
                className="text-xs font-bold leading-tight mt-0.5"
              >
                {day.dayNumber}
              </Text>

              {/* Activity Indicator Dot for days with memos */}
              {hasActivity && (
                <View
                  style={{
                    backgroundColor: isSelected ? colors.primaryForeground : colors.primary,
                  }}
                  className="w-1.5 h-1.5 rounded-full mt-0.5"
                />
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Optional Expandable Full Month Calendar (Memos Sidebar Style) */}
      {showFullCalendar && (
        <Animated.View
          entering={FadeIn.duration(150)}
          exiting={FadeOut.duration(80)}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-3.5 mb-2.5"
        >
          {/* Month Header */}
          <View className="flex-row items-center justify-between mb-3">
            <Text style={{ color: colors.foreground }} className="text-sm font-semibold">
              {monthGrid.monthTitle}
            </Text>
            <View className="flex-row items-center">
              <TouchableOpacity
                onPress={handlePrevMonth}
                style={{ backgroundColor: colors.background }}
                className="w-7 h-7 rounded-lg items-center justify-center mr-1.5"
              >
                <ChevronLeft size={15} color={colors.mutedForeground} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const current = new Date();
                  setCalendarYear(current.getFullYear());
                  setCalendarMonth(current.getMonth());
                }}
                style={{ backgroundColor: colors.background }}
                className="px-2 h-7 rounded-lg items-center justify-center mr-1.5"
              >
                <Text style={{ color: colors.mutedForeground }} className="text-[11px]">{t('common.today')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleNextMonth}
                style={{ backgroundColor: colors.background }}
                className="w-7 h-7 rounded-lg items-center justify-center"
              >
                <ChevronRight size={15} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Weekday Headers */}
          <View className="flex-row justify-between mb-1.5">
            {monthGrid.weekdays.map((wd) => (
              <View key={wd} className="w-[13.5%] items-center">
                <Text style={{ color: colors.subtleForeground }} className="text-[11px] font-medium">
                  {wd}
                </Text>
              </View>
            ))}
          </View>

          {/* Calendar Grid Cells */}
          <View className="flex-row flex-wrap justify-start">
            {monthGrid.cells.map((cell, idx) => {
              if (!cell) {
                return (
                  <View
                    key={`empty-${idx}`}
                    style={{ width: '14.28%' }}
                    className="h-9 items-center justify-center"
                  />
                );
              }

              const isSelected = selectedDate === cell.dateKey;
              const count = activityMap[cell.dateKey] || 0;
              const hasActivity = count > 0;

              return (
                <View
                  key={cell.dateKey}
                  style={{ width: '14.28%' }}
                  className="h-9 items-center justify-center p-0.5"
                >
                  <TouchableOpacity
                    onPress={() => toggleDate(cell.dateKey)}
                    style={{
                      backgroundColor: isSelected
                        ? colors.primary
                        : hasActivity
                        ? colors.primarySoftStrong
                        : 'transparent',
                      borderColor: isSelected
                        ? colors.primary
                        : hasActivity
                        ? colors.primary
                        : cell.isToday
                        ? colors.inputBorder
                        : 'transparent',
                      borderWidth: isSelected || hasActivity || cell.isToday ? 1 : 0,
                    }}
                    className="w-8 h-8 rounded-lg items-center justify-center relative"
                  >
                    <Text
                      style={{
                        color: isSelected
                          ? colors.primaryForeground
                          : hasActivity
                          ? colors.foreground
                          : cell.isToday
                          ? colors.foreground
                          : colors.mutedForeground,
                      }}
                      className="text-xs font-semibold"
                    >
                      {cell.dayNumber}
                    </Text>
                    {hasActivity && (
                      <View
                        style={{
                          backgroundColor: isSelected ? colors.primaryForeground : colors.primary,
                        }}
                        className="w-1 h-1 rounded-full absolute bottom-1"
                      />
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </Animated.View>
      )}

      {/* 3. Quick-Filter-Pills (Links / To-do / Code) + Horizontal Tag Bar (#tags) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingRight: 8, alignItems: 'center' }}
      >
        {quickFilters.map(({ key, label, count, Icon }) => {
          const isActive = selectedType === key;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => toggleType(key)}
              style={{
                backgroundColor: isActive ? colors.primary : colors.card,
                borderColor: isActive ? colors.primary : colors.borderSoft,
                borderWidth: 1,
                borderRadius: 999,
                marginRight: 8,
              }}
              className="flex-row items-center px-3 py-1.5"
            >
              <Icon
                size={14}
                color={isActive ? colors.primaryForeground : colors.mutedForeground}
              />
              <Text
                style={{ color: isActive ? colors.primaryForeground : colors.mutedForeground }}
                className="text-xs font-semibold ml-1.5"
              >
                {label}
              </Text>
              <View
                style={{
                  backgroundColor: isActive ? 'rgba(0, 0, 0, 0.16)' : colors.background,
                  borderRadius: 999,
                }}
                className="ml-1.5 px-1.5 py-0.5"
              >
                <Text
                  style={{ color: isActive ? colors.primaryForeground : colors.mutedForeground }}
                  className="text-[11px] font-semibold"
                >
                  {count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {/* Divider if tags exist */}
        {tags.length > 0 && (
          <View
            style={{ backgroundColor: colors.border }}
            className="w-[1px] h-5 mr-2"
          />
        )}

        {/* Extracted #tags Pills */}
        {tags.map((tagObj) => {
          const isActive =
            selectedTag &&
            selectedTag.toLowerCase() === tagObj.name.toLowerCase();
          return (
            <TouchableOpacity
              key={tagObj.name}
              onPress={() => toggleTag(tagObj.name)}
              style={{
                backgroundColor: isActive ? colors.primary : colors.card,
                borderColor: isActive ? colors.primary : colors.borderSoft,
                borderWidth: 1,
                borderRadius: 999,
                marginRight: 8,
              }}
              className="flex-row items-center px-3 py-1.5"
            >
              <Hash size={13} color={isActive ? colors.primaryForeground : colors.mutedForeground} />
              <Text
                style={{ color: isActive ? colors.primaryForeground : colors.mutedForeground }}
                className="text-xs font-semibold ml-0.5"
              >
                {tagObj.name}
              </Text>
              {tagObj.count > 1 && (
                <Text
                  style={{
                    color: isActive ? colors.primaryForeground : colors.subtleForeground,
                  }}
                  className="text-[11px] ml-1.5 font-semibold"
                >
                  {tagObj.count}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* 4. Active Filter Indicator & "Filter zurücksetzen" (X) Button */}
      {hasActiveFilter && (
        <Animated.View
          entering={FadeIn.duration(150)}
          exiting={FadeOut.duration(80)}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.primary,
            borderWidth: 1,
          }}
          className="flex-row items-center justify-between px-3 py-2 rounded-xl mt-2.5"
        >
          <View className="flex-1 flex-row items-center flex-wrap mr-2">
            <Text style={{ color: colors.mutedForeground }} className="text-xs mr-1.5">
              {t('filter.filteredCount', { filtered: filteredCount, total: totalCount })}
            </Text>
            {selectedDate && (
              <View
                style={{ backgroundColor: colors.primary }}
                className="px-2 py-0.5 rounded-md mr-1.5 my-0.5 flex-row items-center"
              >
                <Text style={{ color: colors.primaryForeground }} className="text-[11px] font-medium">
                  {formatDateKeyLabel(selectedDate, language)}
                </Text>
              </View>
            )}
            {selectedType && (
              <View
                style={{ backgroundColor: colors.primary }}
                className="px-2 py-0.5 rounded-md mr-1.5 my-0.5 flex-row items-center"
              >
                <Text style={{ color: colors.primaryForeground }} className="text-[11px] font-medium">
                  {selectedType === 'links'
                    ? t('filter.links')
                    : selectedType === 'todo'
                    ? t('filter.todo')
                    : t('filter.code')}
                </Text>
              </View>
            )}
            {selectedTag && (
              <View
                style={{ backgroundColor: colors.primary }}
                className="px-2 py-0.5 rounded-md mr-1.5 my-0.5 flex-row items-center"
              >
                <Text style={{ color: colors.primaryForeground }} className="text-[11px] font-medium">
                  #{selectedTag}
                </Text>
              </View>
            )}
            {searchQuery && searchQuery.trim().length > 0 && (
              <View
                style={{ backgroundColor: colors.primary }}
                className="px-2 py-0.5 rounded-md mr-1.5 my-0.5 flex-row items-center"
              >
                <Text
                  style={{ color: colors.primaryForeground }}
                  className="text-[11px] font-medium"
                  numberOfLines={1}
                >
                  „{searchQuery.trim()}“
                </Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            onPress={onResetFilters}
            style={{ backgroundColor: colors.primary, borderRadius: 999 }}
            className="flex-row items-center px-3 py-1.5"
          >
            <X size={13} color={colors.primaryForeground} />
            <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold ml-1">
              {t('common.reset')}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
}

export default memo(FilterBar);
