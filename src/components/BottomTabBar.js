import React from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Compass, Paperclip, User, Settings } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

const TABS = [
  { id: 'home', labelKey: 'tab.home', Icon: Home },
  { id: 'explore', labelKey: 'tab.explore', Icon: Compass },
  { id: 'resources', labelKey: 'tab.resources', Icon: Paperclip },
  { id: 'profile', labelKey: 'tab.profile', Icon: User },
  { id: 'settings', labelKey: 'tab.settings', Icon: Settings },
];

export default function BottomTabBar({ activeTab, onSelectTab }) {
  const insets = useSafeAreaInsets();
  const { colors, isTerminal, monoFont } = useTheme();
  const { t } = useI18n();
  return (
    <View
      style={{
        backgroundColor: colors.sidebar,
        borderTopWidth: 1,
        borderTopColor: colors.borderSubtle,
        paddingBottom: insets.bottom > 0 ? insets.bottom + 8 : Platform.OS === 'ios' ? 24 : 12,
        paddingTop: 10,
        paddingHorizontal: 10,
      }}
      className="flex-row items-center justify-around"
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const IconComponent = tab.Icon;

        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => onSelectTab(tab.id)}
            activeOpacity={0.75}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 7,
              paddingHorizontal: 4,
              marginHorizontal: 2,
              borderRadius: isTerminal ? 8 : 16,
              backgroundColor: isActive ? colors.activeTabBg : 'transparent',
              borderWidth: isTerminal && isActive ? 1 : 0,
              borderColor: isTerminal && isActive ? colors.primaryBorder : 'transparent',
            }}
          >
            <IconComponent
              size={20}
              color={isActive ? colors.activeTabIcon : colors.subtleForeground}
              strokeWidth={isActive ? 2.2 : 1.75}
            />
            <Text
              numberOfLines={1}
              style={{
                color: isActive ? colors.activeTabText : colors.subtleForeground,
                fontFamily: monoFont,
                fontSize: isTerminal ? 10 : 11,
                fontWeight: isActive ? '600' : '400',
                marginTop: 3,
              }}
            >
              {t(tab.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
