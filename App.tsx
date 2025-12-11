import React, { useState, useMemo, useCallback, createContext, useContext, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  Platform,
  Dimensions,
  SafeAreaView,
  StatusBar,
  useColorScheme,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// --- CURRENCY CONFIGURATION ---

interface Currency {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

const CURRENCIES: Currency[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'PKR', symbol: '₨', name: 'Pakistani Rupee', locale: 'en-PK' },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', locale: 'en-BD' },
  { code: 'NPR', symbol: 'रू', name: 'Nepali Rupee', locale: 'en-NP' }, // Nepali Rupee added
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
];
const DEFAULT_CURRENCY = CURRENCIES[0];

// --- THEME MANAGEMENT ---

interface ThemeColors {
  primary: string;
  primaryLight: string;
  background: string;
  card: string;
  text: string;
  subtleText: string;
  accent: string;
  inputBorder: string;
  shadowColor: string;
}

type ThemeMode = 'light' | 'dark';

const LightTheme: ThemeColors = {
  primary: '#5C6BC0', // Indigo
  primaryLight: '#8C9EFF',
  background: '#F5F7FA',
  card: '#FFFFFF',
  text: '#212121',
  subtleText: '#757575',
  accent: '#FF7043', // Deep Orange for Interest
  inputBorder: '#E0E0E0',
  shadowColor: '#000000',
};

const DarkTheme: ThemeColors = {
  primary: '#7986CB', // Lighter Indigo
  primaryLight: '#9FA8DA',
  background: '#121212',
  card: '#1E1E1E',
  text: '#E0E0E0',
  subtleText: '#A0A0A0',
  accent: '#FFB74D', // Amber for Interest
  inputBorder: '#3A3A3A',
  shadowColor: '#FFFFFF',
};

interface AppContextType {
  theme: ThemeColors;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  currency: Currency;
  setCurrency: (currency: Currency) => void;
}

const ThemeContext = createContext<AppContextType>({
  theme: LightTheme,
  mode: 'light',
  setMode: () => {},
  currency: DEFAULT_CURRENCY,
  setCurrency: () => {},
});

const useApp = () => useContext(ThemeContext);

const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme() || 'light';
  const [mode, setModeState] = useState<ThemeMode>(systemScheme);
  const [currency, setCurrency] = useState<Currency>(DEFAULT_CURRENCY);

  const theme = useMemo(() => (mode === 'dark' ? DarkTheme : LightTheme), [mode]);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, mode, setMode, currency, setCurrency }}>
      {children}
    </ThemeContext.Provider>
  );
};

// --- UTILITIES & TYPES ---

const { width } = Dimensions.get('window');

interface LoanResult {
  emi: number;
  totalInterest: number;
  totalPayment: number;
}

// Function to format numbers as currency using Intl.NumberFormat
const formatCurrency = (value: number | string, currency: Currency): string => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return `${currency.symbol} 0.00`;

  // Use Intl.NumberFormat for locale-specific formatting (e.g., Indian/Nepali grouping)
  try {
    return new Intl.NumberFormat(currency.locale, {
      style: 'currency',
      currency: currency.code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch (e) {
    // Fallback to simple symbol + toLocaleString
    return `${currency.symbol} ${num.toLocaleString(currency.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
  }
};

const Header: React.FC<{ title: string; onSettingsPress?: () => void; onBackPress?: () => void }> = ({ title, onSettingsPress, onBackPress }) => {
  const { theme } = useApp();

  return (
    <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.inputBorder, shadowColor: theme.shadowColor }]}>
      <SafeAreaView style={styles.headerContent}>
        {onBackPress ? (
          <TouchableOpacity onPress={onBackPress} style={styles.headerButton}>
            <Ionicons name="arrow-back" size={24} color={theme.primary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerButtonPlaceholder} />
        )}
        <Text style={[styles.headerTitle, { color: theme.text }]}>{title}</Text>
        {onSettingsPress ? (
          <TouchableOpacity onPress={onSettingsPress} style={styles.headerButton}>
            <Ionicons name="settings-sharp" size={24} color={theme.primary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerButtonPlaceholder} />
        )}
      </SafeAreaView>
    </View>
  );
};

// --- CORE EMI LOGIC ---

const calculateEMI = (principal: number, annualRate: number, tenureYears: number, tenureMonths: number): LoanResult => {
  const P = principal;
  const totalMonths = tenureYears * 12 + tenureMonths;

  if (P <= 0 || totalMonths <= 0) {
    return { emi: 0, totalInterest: 0, totalPayment: 0 };
  }

  const monthlyRate = annualRate / 12 / 100;

  let emi = 0;
  let totalPayment = 0;
  let totalInterest = 0;

  if (monthlyRate === 0) {
    emi = P / totalMonths;
    totalPayment = P;
    totalInterest = 0;
  } else {
    const powerTerm = Math.pow(1 + monthlyRate, totalMonths);
    emi = P * monthlyRate * (powerTerm / (powerTerm - 1));
    totalPayment = emi * totalMonths;
    totalInterest = totalPayment - P;
  }

  return {
    emi: isNaN(emi) || !isFinite(emi) ? 0 : emi,
    totalInterest: isNaN(totalInterest) || !isFinite(totalInterest) ? 0 : totalInterest,
    totalPayment: isNaN(totalPayment) || !isFinite(totalPayment) ? 0 : totalPayment,
  };
};

// --- COMPONENTS ---

// 1. Input Component
const InputCard: React.FC<{ label: string; icon: keyof typeof Ionicons.glyphMap; value: string; onChangeText: (text: string) => void; unit: string; keyboardType?: 'numeric' | 'decimal-pad' }> = ({ label, icon, value, onChangeText, unit, keyboardType = 'numeric' }) => {
  const { theme } = useApp();

  return (
    <View style={[localStyles.inputCard, { backgroundColor: theme.card, shadowColor: theme.shadowColor }]}>
      <Text style={[localStyles.inputLabel, { color: theme.subtleText }]}>{label}</Text>
      <View style={[localStyles.inputContainer, { borderColor: theme.inputBorder }]}>
        <Ionicons name={icon} size={20} color={theme.primary} style={{ marginRight: 10 }} />
        <TextInput
          style={[localStyles.input, { color: theme.text }]}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          placeholder={`Enter ${label}`}
          placeholderTextColor={theme.subtleText + '88'}
        />
        <Text style={[localStyles.unitText, { color: theme.primary }]}>{unit}</Text>
      </View>
    </View>
  );
};

// 2. Result Display Card
const ResultCard: React.FC<{ label: string; value: number; type: 'emi' | 'interest' | 'payable' }> = ({ label, value, type }) => {
  const { theme, currency } = useApp();
  const isPayable = type === 'payable';

  const colorStyle = useMemo(() => {
    switch (type) {
      case 'emi': return { color: theme.primary, icon: 'calculator' };
      case 'interest': return { color: theme.accent, icon: 'trending-up' };
      case 'payable': return { color: theme.text, icon: 'cash' };
      default: return { color: theme.text, icon: 'information-circle' };
    }
  }, [type, theme]);

  // Style logic for the full-width, stacked boxes
  const cardStyle = isPayable ? localStyles.resultCardFull : localStyles.stackedResultCard;
  const valueFontSize = isPayable ? 30 : 24; // Keep large fonts

  return (
    <View 
      style={[
        cardStyle, 
        { 
          // Only show background and border for non-highlighted cards (EMI, Interest)
          backgroundColor: isPayable ? 'transparent' : theme.card, 
          borderColor: isPayable ? 'transparent' : theme.inputBorder,
          borderWidth: isPayable ? 0 : 1, 
        }
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name={colorStyle.icon as keyof typeof Ionicons.glyphMap} size={18} color={theme.subtleText} style={{ marginRight: 8 }} />
        <Text style={[localStyles.resultLabel, { color: theme.subtleText }]}>{label}</Text>
      </View>
      <Text 
        style={[{ fontSize: valueFontSize, fontWeight: '800', marginTop: 5, flexWrap: 'wrap', maxWidth: '100%' }, colorStyle]}
        numberOfLines={2}
        adjustsFontSizeToFit
      >
        {formatCurrency(value, currency)}
      </Text>
    </View>
  );
};

// 3. Simple Text Page (for policies)
const PolicyPage: React.FC<{ title: string; content: string; onBackPress: () => void }> = ({ title, content, onBackPress }) => {
  const { theme } = useApp();
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Header title={title} onBackPress={onBackPress} />
      <ScrollView contentContainerStyle={localStyles.policyContainer}>
        <Text style={[localStyles.policyTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[localStyles.policyText, { color: theme.subtleText }]}>
          {content}
        </Text>
      </ScrollView>
    </View>
  );
};

// 4. Currency Picker Modal
const CurrencyPickerModal: React.FC<{ isVisible: boolean; onClose: () => void; onSelect: (currency: Currency) => void; currentCurrency: Currency }> = ({ isVisible, onClose, onSelect, currentCurrency }) => {
  const { theme } = useApp();

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={isVisible}
      onRequestClose={onClose}
    >
      <View style={localStyles.modalOverlay}>
        <View style={[localStyles.modalContent, { backgroundColor: theme.background }]}>
          <View style={[localStyles.modalHeader, { borderBottomColor: theme.inputBorder }]}>
            <Text style={[localStyles.modalTitle, { color: theme.text }]}>Select Currency</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.subtleText} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={localStyles.modalScroll}>
            {CURRENCIES.map((item) => (
              <TouchableOpacity
                key={item.code}
                style={[localStyles.currencyItem, { borderBottomColor: theme.inputBorder, backgroundColor: currentCurrency.code === item.code ? theme.primaryLight + '20' : theme.card }]}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
              >
                <Text style={[localStyles.currencyText, { color: theme.text }]}>
                  {item.symbol} {item.name} ({item.code})
                </Text>
                {currentCurrency.code === item.code && (
                  <Ionicons name="checkmark-circle" size={22} color={theme.primary} />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};


// --- SCREENS ---

// 1. Calculator Screen
const CalculatorScreen: React.FC<{ onSettingsPress: () => void }> = ({ onSettingsPress }) => {
  const { theme, currency } = useApp();

  const [principal, setPrincipal] = useState('500000');
  const [rate, setRate] = useState('8.5');
  const [years, setYears] = useState('5');
  const [months, setMonths] = useState('0');

  const handleTextChange = (setter: React.Dispatch<React.SetStateAction<string>>, text: string) => {
    const numericText = text.replace(/[^0-9.]/g, '');
    setter(numericText);
  };

  const loanResult = useMemo<LoanResult>(() => {
    const P = parseFloat(principal || '0');
    const R = parseFloat(rate || '0');
    const Y = parseFloat(years || '0');
    const M = parseFloat(months || '0');

    return calculateEMI(P, R, Y, M);
  }, [principal, rate, years, months]);

  const totalTenureMonths = parseFloat(years || '0') * 12 + parseFloat(months || '0');

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Header title="EMI Calculator" onSettingsPress={onSettingsPress} />
      <ScrollView contentContainerStyle={localStyles.scrollContainer}>
        {/* Loan Inputs */}
        <View style={localStyles.inputGroup}>
          <InputCard
            label={`Principal Amount (${currency.symbol})`}
            icon="wallet-outline"
            value={principal}
            onChangeText={(t) => handleTextChange(setPrincipal, t)}
            unit={currency.symbol}
            keyboardType="decimal-pad"
          />
          <InputCard
            label="Annual Interest Rate"
            icon="percent-outline"
            value={rate}
            onChangeText={(t) => handleTextChange(setRate, t)}
            unit="%"
            keyboardType="decimal-pad"
          />
        </View>

        {/* Tenure Inputs */}
        <View style={localStyles.tenureContainer}>
          <InputCard
            label="Tenure (Years)"
            icon="calendar-outline"
            value={years}
            onChangeText={(t) => handleTextChange(setYears, t)}
            unit="Yrs"
          />
          <InputCard
            label="Tenure (Months)"
            icon="time-outline"
            value={months}
            onChangeText={(t) => handleTextChange(setMonths, t)}
            unit="Mths"
          />
        </View>

        {/* Calculation Summary (Stacked Layout - One box per line) */}
        <View style={[localStyles.resultBox, { backgroundColor: theme.card, shadowColor: theme.shadowColor }]}>
          <Text style={[localStyles.resultBoxTitle, { color: theme.text }]}>Calculation Summary</Text>

          {/* Stacking the results */}
          <ResultCard label="Monthly EMI" value={loanResult.emi} type="emi" />
          <ResultCard label="Total Interest" value={loanResult.totalInterest} type="interest" />

          {/* Total Payable (Highlighted) */}
          <View style={[localStyles.totalPayableCard, { backgroundColor: theme.primaryLight + '20' }]}>
            <ResultCard label="Total Payment (P + I)" value={loanResult.totalPayment} type="payable" />
          </View>

          <View style={[localStyles.resultFooter, { borderTopColor: theme.inputBorder }]}>
            <Text style={[localStyles.footerText, { color: theme.subtleText }]}>
              {loanResult.emi > 0 ? `This calculation spans ${totalTenureMonths} months.` : 'Enter loan details above to calculate the EMI.'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[localStyles.button, { backgroundColor: theme.primary, shadowColor: theme.primary }]}
          onPress={() => {
            if (loanResult.emi > 0) {
              Alert.alert("Calculation Complete", `Your Monthly EMI is ${formatCurrency(loanResult.emi, currency)}.`, [
                { text: "OK" },
              ]);
            } else {
              Alert.alert("Invalid Input", "Please enter valid Principal, Rate, and Tenure.", [
                { text: "OK" },
              ]);
            }
          }}
        >
          <Text style={localStyles.buttonText}>VIEW AMORTIZATION SCHEDULE</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
};

// 2. Settings Screen
const SettingsScreen: React.FC<{ onBackPress: () => void; onNavigate: (page: SettingsPage) => void }> = ({ onBackPress, onNavigate }) => {
  const { theme, mode, setMode, currency, setCurrency } = useApp();
  const [isCurrencyModalVisible, setCurrencyModalVisible] = useState(false);
  const isDark = mode === 'dark';

  const SettingItem: React.FC<{ label: string; icon: keyof typeof Ionicons.glyphMap; onPress?: () => void; isSwitch?: boolean; isToggled?: boolean; onToggle?: (value: boolean) => void; valueText?: string }> = ({
    label,
    icon,
    onPress,
    isSwitch = false,
    isToggled,
    onToggle,
    valueText,
  }) => (
    <TouchableOpacity
      style={[localStyles.settingItem, { backgroundColor: theme.card, borderBottomColor: theme.inputBorder }]}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={isSwitch || !onPress}
    >
      <View style={localStyles.settingLeft}>
        <Ionicons name={icon} size={22} color={theme.primary} />
        <Text style={[localStyles.settingLabel, { color: theme.text }]}>{label}</Text>
      </View>
      {isSwitch ? (
        <Switch
          trackColor={{ false: theme.inputBorder, true: theme.primary }}
          thumbColor={isDark ? theme.text : theme.card}
          ios_backgroundColor={theme.inputBorder}
          onValueChange={onToggle}
          value={isToggled}
        />
      ) : valueText ? (
        <Text style={[localStyles.valueText, { color: theme.subtleText }]}>{valueText}</Text>
      ) : (
        <Ionicons name="chevron-forward" size={20} color={theme.subtleText} />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Header title="Settings" onBackPress={onBackPress} />
      <ScrollView contentContainerStyle={localStyles.scrollContainerSettings}>

        {/* General Settings */}
        <Text style={[localStyles.sectionTitle, { color: theme.subtleText }]}>THEME & DISPLAY</Text>
        <View style={[localStyles.settingGroup, {backgroundColor: theme.card, shadowColor: theme.shadowColor}]}>
          <SettingItem
            label="Dark Mode"
            icon="moon"
            isSwitch
            isToggled={isDark}
            onToggle={() => setMode(isDark ? 'light' : 'dark')}
          />
          <SettingItem
            label="Currency Format"
            icon="cash"
            onPress={() => setCurrencyModalVisible(true)}
            valueText={`${currency.symbol} (${currency.code})`}
          />
        </View>

        {/* Information Section */}
        <Text style={[localStyles.sectionTitle, { color: theme.subtleText, marginTop: 20 }]}>LEGAL & SUPPORT</Text>
        <View style={[localStyles.settingGroup, {backgroundColor: theme.card, shadowColor: theme.shadowColor}]}>
          <SettingItem
            label="Privacy Policy"
            icon="document-text"
            onPress={() => onNavigate('PrivacyPolicy')}
          />
          <SettingItem
            label="Terms & Conditions"
            icon="book"
            onPress={() => onNavigate('TermsAndConditions')}
          />
          <SettingItem
            label="Contact Us"
            icon="mail"
            onPress={() => onNavigate('ContactUs')}
          />
        </View>
        
        {/* About App */}
        <Text style={[localStyles.sectionTitle, { color: theme.subtleText, marginTop: 20 }]}>ABOUT</Text>
        <View style={[localStyles.settingGroup, {backgroundColor: theme.card, shadowColor: theme.shadowColor}]}>
          <SettingItem
            label="App Version"
            icon="information-circle"
            valueText="v1.0.0"
            onPress={() => Alert.alert('App Information', 'Advanced EMI Calculator\nReady for Google Play')}
          />
        </View>
      </ScrollView>

      <CurrencyPickerModal
        isVisible={isCurrencyModalVisible}
        onClose={() => setCurrencyModalVisible(false)}
        onSelect={setCurrency}
        currentCurrency={currency}
      />
    </View>
  );
};

// 3. Policy Pages Content (Mock Data)
const POLICY_CONTENT = {
  PrivacyPolicy: {
    title: 'Privacy Policy',
    content: `
      Your privacy is paramount. This application (intended for Google Play) operates purely on-device. No personal data, loan amounts, or calculation results are ever collected, transmitted, or stored on external servers. We are committed to a non-intrusive experience.
      \n\nUsage: We use non-personal, anonymous crash logs and feature usage statistics (which do not contain any user input) to ensure app stability and improvement.
      \n\nContact: For any policy questions, please use the contact information provided in the "Contact Us" section.
      \n\nEffective Date: December 2025
    `,
  },
  TermsAndConditions: {
    title: 'Terms & Conditions',
    content: `
      1. Accuracy Disclaimer: The EMI calculations are based on standard financial formulas and are for estimation purposes only. Always verify figures with your financial institution or lending professional before making any financial commitment.
      \n\n2. Liability: The developer is not liable for any financial losses or decisions resulting from the use or misuse of this application.
      \n\n3. Use Restrictions: You agree not to reverse-engineer or attempt to copy the application structure or logic.
      \n\n4. Updates: Terms may be updated periodically. Continued use constitutes acceptance of the new terms.
    `,
  },
  ContactUs: {
    title: 'Contact Us',
    content: `
      We welcome feedback, bug reports, and suggestions!
      \n\nEmail: support@emicalcapp.com (Simulated Contact)
      \n\nThank you for choosing the Advanced EMI Calculator. Your success is our goal!
    `,
  },
};

// --- APP NAVIGATION ---

type Screen = 'Calculator' | 'Settings' | SettingsPage;
type SettingsPage = 'PrivacyPolicy' | 'TermsAndConditions' | 'ContactUs';

const AppContent: React.FC = () => {
  const [currentScreen, setCurrentScreen] = useState<Screen>('Calculator');
  const { theme } = useApp();

  const policyContent = currentScreen !== 'Calculator' && currentScreen !== 'Settings' ? POLICY_CONTENT[currentScreen as SettingsPage] : null;

  const navigateTo = useCallback((screen: Screen) => {
    setCurrentScreen(screen);
  }, []);

  const goBack = useCallback(() => {
    if (currentScreen === 'Settings' || policyContent) {
      setCurrentScreen('Calculator');
    }
  }, [currentScreen, policyContent]);

  let componentToRender;
  if (currentScreen === 'Calculator') {
    componentToRender = <CalculatorScreen onSettingsPress={() => navigateTo('Settings')} />;
  } else if (currentScreen === 'Settings') {
    componentToRender = <SettingsScreen onBackPress={goBack} onNavigate={navigateTo} />;
  } else if (policyContent) {
    componentToRender = <PolicyPage {...policyContent} onBackPress={goBack} />;
  }

  const isDarkThemeActive = theme === DarkTheme;
  const barStyle = isDarkThemeActive ? 'light-content' : 'dark-content';

  return (
    <>
      <StatusBar
        barStyle={barStyle}
        backgroundColor={theme.card}
      />
      {componentToRender}
    </>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

// --- STYLESHEET ---

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    borderBottomWidth: 1,
    borderBottomColor: 'transparent',
    // iOS Shadow for Header (more subtle)
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    // Android Elevation for Header
    elevation: 3,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 10,
    height: Platform.OS === 'ios' ? 44 : 56,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif-medium',
  },
  headerButton: {
    padding: 5,
  },
  headerButtonPlaceholder: {
    width: 34,
  },
});

const localStyles = StyleSheet.create({
  scrollContainer: {
    padding: 15,
    paddingBottom: 40,
  },
  scrollContainerSettings: {
    padding: 15,
    paddingBottom: 40,
  },
  inputGroup: {
    marginBottom: 10,
  },
  tenureContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  inputCard: {
    flex: 1,
    padding: 15,
    borderRadius: 15,
    marginHorizontal: 5,
    marginVertical: 5,
    // Enhanced Card Shadow
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 8,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderWidth: 1,
    borderRadius: 10,
  },
  input: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 5,
  },
  unitText: {
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 5,
  },
  resultBox: {
    borderRadius: 15,
    padding: 20,
    marginTop: 10,
    borderWidth: 0,
    // Result Box Shadow (prominent)
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 12,
  },
  resultBoxTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'left',
    paddingLeft: 5,
  },
  // Replaced resultGrid and resultCardHalf with stackedResultCard
  stackedResultCard: {
    width: '100%',
    padding: 15,
    borderRadius: 12,
    alignItems: 'flex-start',
    marginVertical: 5, // Vertical spacing between stacked cards
  },
  totalPayableCard: {
    borderRadius: 12,
    padding: 15,
    marginTop: 10,
    marginBottom: 5,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  resultCardFull: {
    width: '100%',
    alignItems: 'flex-start',
  },
  resultLabel: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  resultFooter: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  footerText: {
    fontSize: 12,
    textAlign: 'center',
  },
  // Settings Styles
  settingGroup: {
    borderRadius: 15,
    marginBottom: 20,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
    overflow: 'hidden', // Ensures borders/shadows don't bleed through
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 10,
    textTransform: 'uppercase',
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingLabel: {
    fontSize: 16,
    marginLeft: 15,
    fontWeight: '500',
  },
  valueText: {
    fontSize: 16,
    fontWeight: '600',
  },
  // Policy Styles
  policyContainer: {
    padding: 20,
  },
  policyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  policyText: {
    fontSize: 16,
    lineHeight: 24,
  },
  button: {
    padding: 16,
    borderRadius: 15,
    marginTop: 30,
    alignItems: 'center',
    // Button Shadow
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 15,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  modalScroll: {
    paddingBottom: 20,
  },
  currencyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  currencyText: {
    fontSize: 16,
    fontWeight: '500',
  },
});